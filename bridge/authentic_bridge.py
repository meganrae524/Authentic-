#!/usr/bin/env python3
# Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
"""
Authentic Mac bridge: syncs your iMessages into your private Authentic account,
sends the replies you approve in Authentic through the Messages app, and runs the
command-center steps you approve (Authentic plans them; this Mac does them).

Apple only lets a Mac read iMessages (from ~/Library/Messages/chat.db), so this runs on
your Mac. It reads new messages, matches phone numbers/emails to names from your Mac's
Contacts, and uploads them to Supabase under your account (row-level security: only you
can read them). Every Mac you run it on merges into the same account; duplicates are
skipped because each message has a unique Apple ID.

Uses only Python's standard library. It never edits or deletes your messages. It only sends
replies you approved in Authentic (or people you set to auto-reply), to that one person.

  python3 authentic_bridge.py setup    # one time: Supabase URL, key, and your sign-in
  python3 authentic_bridge.py tick     # sync, draft replies, send approved replies (what runs every minute)
  python3 authentic_bridge.py sync     # just sync new messages now
  python3 authentic_bridge.py send     # just send approved replies now
  python3 authentic_bridge.py commands # run the command-center steps you approved, now
  python3 authentic_bridge.py trust on|off  # on: approved steps that change things skip the Mac prompt
  python3 authentic_bridge.py brain on|off  # let this Mac answer (with Ollama) when the online engines run out
  python3 authentic_bridge.py status   # show what's been synced
  python3 authentic_bridge.py install  # run tick automatically every minute
  python3 authentic_bridge.py uninstall
"""
from __future__ import annotations

import getpass
import glob
import json
import os
import re
import shutil
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Authentic's server: the public project address and public (publishable) key, same as in the app.
AUTHENTIC_URL = "https://fnjxtrlnvdahcpeqvxcg.supabase.co"
AUTHENTIC_KEY = "sb_publishable_J9fPW8_9ot_mNXJWVnr7Vw_8RWW4XHO"

HOME = Path.home()
APP_DIR = HOME / ".authentic"
CONFIG = APP_DIR / "config.json"
SESSION = APP_DIR / "session.json"
STATE = APP_DIR / "state.json"
CHAT_DB = HOME / "Library" / "Messages" / "chat.db"
ADDRESS_BOOK_GLOBS = [
    str(HOME / "Library/Application Support/AddressBook/AddressBook-v22.abcddb"),
    str(HOME / "Library/Application Support/AddressBook/Sources/*/AddressBook-v22.abcddb"),
]
APPLE_EPOCH = datetime(2001, 1, 1, tzinfo=timezone.utc)
FIRST_RUN_DAYS = 30
BATCH = 300


# ---------------------------------------------------------------- small helpers
def _read(path: Path, default):
    try:
        return json.loads(path.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def _write(path: Path, data) -> None:
    APP_DIR.mkdir(mode=0o700, exist_ok=True)
    path.write_text(json.dumps(data, indent=2))
    os.chmod(path, 0o600)


def _ssl_context():
    # Python from python.org on a Mac ships without certificates ("CERTIFICATE_VERIFY_FAILED").
    # Use Python's own store when it has one, otherwise the Mac's built-in one.
    ctx = ssl.create_default_context()
    if not ctx.get_ca_certs():
        for cafile in ("/etc/ssl/cert.pem", "/private/etc/ssl/cert.pem"):
            if os.path.exists(cafile):
                ctx = ssl.create_default_context(cafile=cafile)
                break
    return ctx


_SSL = None


def _http(method: str, url: str, headers: dict, body=None):
    global _SSL
    if _SSL is None:
        _SSL = _ssl_context()
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=60, context=_SSL) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{e.code} {e.reason}: {e.read().decode(errors='replace')[:400]}") from None


# ---------------------------------------------------------------- auth
def setup() -> None:
    print("Authentic Mac bridge setup\n")
    # Authentic's own server (public address + public key). Only your email and password are asked.
    cfg = _read(CONFIG, {})
    url = os.environ.get("AUTHENTIC_URL") or cfg.get("url") or AUTHENTIC_URL
    key = os.environ.get("AUTHENTIC_KEY") or cfg.get("key") or AUTHENTIC_KEY
    if not str(url).startswith("https://") or not str(key).startswith("sb_"):
        url, key = AUTHENTIC_URL, AUTHENTIC_KEY
    _write(CONFIG, {"url": url.rstrip("/"), "key": key})
    email = input("Your Authentic email: ").strip()
    password = getpass.getpass("Your Authentic password (not saved): ")
    tok = _http("POST", f"{url.rstrip('/')}/auth/v1/token?grant_type=password", {"apikey": key}, {"email": email, "password": password})
    _write(SESSION, {"refresh_token": tok["refresh_token"], "user_id": tok["user"]["id"]})
    print("\nSigned in. Your password was not stored, only a sign-in token in ~/.authentic (readable by you only).")
    check_access()
    print("Running a first sync of the last 30 days...")
    sync()
    print("\nTurning on automatic sync (every minute)...")
    install()


def _access_token(cfg: dict) -> tuple[str, str]:
    # The minute sync and the local brain are separate processes sharing one rotating sign-in: take turns.
    import fcntl
    APP_DIR.mkdir(mode=0o700, exist_ok=True)
    with open(APP_DIR / "session.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return _refresh_session(cfg)


def _refresh_session(cfg: dict) -> tuple[str, str]:
    sess = _read(SESSION, None)
    if not sess:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    tok = _http("POST", f"{cfg['url']}/auth/v1/token?grant_type=refresh_token", {"apikey": cfg["key"]}, {"refresh_token": sess["refresh_token"]})
    _write(SESSION, {"refresh_token": tok["refresh_token"], "user_id": tok["user"]["id"]})  # tokens rotate
    return tok["access_token"], tok["user"]["id"]


# ---------------------------------------------------------------- reading Messages
def check_access() -> None:
    try:
        with open(CHAT_DB, "rb"):
            pass
    except PermissionError:
        sys.exit(
            "\nmacOS blocked access to Messages.\n"
            "Fix: System Settings → Privacy & Security → Full Disk Access → turn ON Terminal\n"
            f"(and for the automatic sync, click + , press Cmd+Shift+G, paste {sys.executable} , Open, and turn it ON).\n"
            "Then run this again."
        )
    except FileNotFoundError:
        sys.exit("No Messages database found. Open Messages on this Mac and sign in with your Apple ID first.")


def _snapshot(db: Path) -> tuple[sqlite3.Connection, str]:
    """Copy the live database (plus its WAL files) so we never lock or touch the real one."""
    tmp = tempfile.mkdtemp(prefix="authentic-")
    for suffix in ("", "-wal", "-shm"):
        src = Path(str(db) + suffix)
        if src.exists():
            shutil.copy2(src, Path(tmp) / (db.name + suffix))
    return sqlite3.connect(f"file:{Path(tmp) / db.name}?mode=ro", uri=True), tmp


def decode_attributed_body(blob: bytes | None) -> str | None:
    """Newer macOS stores many message texts only in 'attributedBody' (a serialized NSAttributedString)."""
    if not blob:
        return None
    i = blob.find(b"NSString")
    if i < 0:
        return None
    j = i + len(b"NSString") + 5
    if j >= len(blob):
        return None
    length = blob[j]
    j += 1
    if length == 0x81:
        length = int.from_bytes(blob[j:j + 2], "little")
        j += 2
    elif length == 0x82:
        length = int.from_bytes(blob[j:j + 3], "little")
        j += 3
    text = blob[j:j + length].decode("utf-8", errors="ignore").strip()
    return text or None


def apple_time(value: int) -> datetime:
    seconds = value / 1e9 if value > 1e11 else value  # nanoseconds on modern macOS
    return APPLE_EPOCH + timedelta(seconds=seconds)


def to_apple(dt: datetime) -> int:
    return int((dt - APPLE_EPOCH).total_seconds() * 1e9)


def _digits(s: str) -> str:
    d = re.sub(r"\D", "", s or "")
    return d[-10:] if len(d) >= 10 else d


def load_contact_names() -> dict[str, str]:
    """Map phone (last 10 digits) and email → name, from every Contacts account on this Mac."""
    names: dict[str, str] = {}
    for pattern in ADDRESS_BOOK_GLOBS:
        for path in glob.glob(pattern):
            try:
                con, tmp = _snapshot(Path(path))
            except OSError:
                continue
            try:
                rows = con.execute(
                    "SELECT r.Z_PK, TRIM(COALESCE(r.ZFIRSTNAME,'') || ' ' || COALESCE(r.ZLASTNAME,'')), r.ZORGANIZATION FROM ZABCDRECORD r"
                ).fetchall()
                who = {pk: (full.strip() or (org or "")) for pk, full, org in rows}
                for owner, num in con.execute("SELECT ZOWNER, ZFULLNUMBER FROM ZABCDPHONENUMBER"):
                    if who.get(owner) and num:
                        names[_digits(num)] = who[owner]
                for owner, addr in con.execute("SELECT ZOWNER, ZADDRESS FROM ZABCDEMAILADDRESS"):
                    if who.get(owner) and addr:
                        names[addr.lower()] = who[owner]
            except sqlite3.Error:
                pass
            finally:
                con.close()
                shutil.rmtree(tmp, ignore_errors=True)
    return names


def read_new_messages(last_rowid: int, since: datetime | None, db_path: Path = CHAT_DB) -> list[dict]:
    con, tmp = _snapshot(db_path)
    try:
        where = "m.ROWID > ? AND COALESCE(m.associated_message_type, 0) = 0"  # skip tapbacks/reactions
        args: list = [last_rowid]
        if since is not None:
            where += " AND m.date > ?"
            args.append(to_apple(since))
        rows = con.execute(
            f"""
            SELECT m.ROWID, m.guid, m.text, m.attributedBody, m.is_from_me, m.date,
                   h.id, c.display_name, c.chat_identifier
            FROM message m
            LEFT JOIN handle h ON h.ROWID = m.handle_id
            LEFT JOIN chat_message_join cmj ON cmj.message_id = m.ROWID
            LEFT JOIN chat c ON c.ROWID = cmj.chat_id
            WHERE {where}
            ORDER BY m.ROWID
            LIMIT 20000
            """,
            args,
        ).fetchall()
    finally:
        con.close()
        shutil.rmtree(tmp, ignore_errors=True)

    out, seen = [], set()
    for rowid, guid, text, attributed, from_me, date, handle, display, ident in rows:
        if guid in seen:
            continue
        seen.add(guid)
        body = (text or "").replace("￼", "").strip() or decode_attributed_body(attributed)
        if not body:
            continue
        out.append({
            "rowid": rowid, "guid": guid, "body": body[:4000], "is_from_me": bool(from_me),
            "sent_at": apple_time(date or 0).isoformat(), "handle": handle or ident,
            "chat": display or ident or handle,
        })
    return out


# ---------------------------------------------------------------- sync
def sync() -> None:
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    check_access()
    state = _read(STATE, {"last_rowid": 0})
    first_run = state["last_rowid"] == 0
    since = datetime.now(timezone.utc) - timedelta(days=FIRST_RUN_DAYS) if first_run else None

    msgs = read_new_messages(state["last_rowid"], since)
    if not msgs:
        print("Up to date. No new messages.")
        return

    names = load_contact_names()
    token, user_id = _access_token(cfg)
    headers = {"apikey": cfg["key"], "Authorization": f"Bearer {token}", "Prefer": "resolution=merge-duplicates,return=minimal"}

    sent = 0
    for i in range(0, len(msgs), BATCH):
        chunk = msgs[i:i + BATCH]
        rows = []
        for m in chunk:
            h = m["handle"] or ""
            rows.append({
                "user_id": user_id, "guid": m["guid"], "chat": m["chat"], "handle": h,
                "contact_name": names.get(h.lower()) or names.get(_digits(h)),
                "is_from_me": m["is_from_me"], "body": m["body"], "sent_at": m["sent_at"],
            })
        _http("POST", f"{cfg['url']}/rest/v1/imessages?on_conflict=user_id,guid", headers, rows)
        sent += len(rows)
        _write(STATE, {"last_rowid": chunk[-1]["rowid"], "last_sync": datetime.now(timezone.utc).isoformat()})
    print(f"Synced {sent} messages.")


# ---------------------------------------------------------------- replies (draft + send)
SEND_SCRIPT = """on run argv
  set theHandle to item 1 of argv
  set theText to item 2 of argv
  tell application "Messages"
    try
      set svc to 1st account whose service type = iMessage
      send theText to participant theHandle of svc
    on error
      set svc to 1st account whose service type = SMS
      send theText to participant theHandle of svc
    end try
  end tell
end run
"""


def _send_imessage(handle: str, text: str) -> None:
    """Send through the Messages app. macOS asks once to let this control Messages: click OK."""
    script = APP_DIR / "send.applescript"
    APP_DIR.mkdir(mode=0o700, exist_ok=True)
    script.write_text(SEND_SCRIPT)
    r = subprocess.run(["osascript", str(script), handle, text], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout or "Messages didn't send it").strip()[:300])


def draft_replies(cfg: dict, token: str) -> None:
    """Ask Authentic to draft replies to new messages (in your voice)."""
    try:
        r = _http("POST", f"{cfg['url']}/functions/v1/reply", {"apikey": cfg["key"], "Authorization": f"Bearer {token}"}, {"action": "scan"})
        if r and (r.get("drafted") or r.get("skipped")):
            print(f"Drafted {r.get('drafted', 0)} replies, skipped {r.get('skipped', 0)}.")
        if r and r.get("error"):
            print("Drafting:", r["error"])
    except RuntimeError as e:
        print("Drafting failed:", e)


def send_approved(cfg: dict | None = None, token: str | None = None) -> None:
    """Send every approved iMessage reply, exactly once."""
    cfg = cfg or _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    if token is None:
        token, _ = _access_token(cfg)
    base = {"apikey": cfg["key"], "Authorization": f"Bearer {token}"}
    rows = _http("GET", f"{cfg['url']}/rest/v1/replies?status=eq.approved&channel=eq.imessage&select=id,handle,draft&order=created_at", base) or []
    now = lambda: datetime.now(timezone.utc).isoformat()
    for row in rows:
        if not row.get("handle") or not (row.get("draft") or "").strip():
            continue
        # Claim it first, so two Macs never send the same reply.
        claimed = _http("PATCH", f"{cfg['url']}/rest/v1/replies?id=eq.{row['id']}&status=eq.approved",
                        {**base, "Prefer": "return=representation"}, {"status": "sending", "updated_at": now()})
        if not claimed:
            continue
        try:
            _send_imessage(row["handle"], row["draft"].strip())
            _http("PATCH", f"{cfg['url']}/rest/v1/replies?id=eq.{row['id']}", {**base, "Prefer": "return=minimal"},
                  {"status": "sent", "sent_at": now(), "updated_at": now(), "error": None})
            print("Sent reply to", row["handle"])
        except Exception as e:  # noqa: BLE001
            _http("PATCH", f"{cfg['url']}/rest/v1/replies?id=eq.{row['id']}", {**base, "Prefer": "return=minimal"},
                  {"status": "failed", "error": str(e)[:300], "updated_at": now()})
            print("Couldn't send to", row["handle"], "-", e)


# ---------------------------------------------------------------- command center
# You ask Authentic (app or web) to get something done. Authentic plans the steps; this helper runs the
# steps you approved, one at a time, and sends back what happened so Authentic can plan the next ones.
#
#   Look-only steps (list files, open an app or a site) run once you approve them in the app.
#   Steps that change something also ask you here on the Mac ("Run it?") unless you turn on
#   `python3 authentic_bridge.py trust on`. That switch lives only on this Mac: nobody can flip it remotely.
#   Blocked steps (sudo, wiping disks, passwords/keys, Mac security, this helper's own files) never run,
#   even if the server says they're approved: checked again right here.

STEP_TIMEOUT = 180
WATCH_SECONDS = 50

BLOCKED = [
    (r"(^|[\s;&|(`])(sudo|su|doas)\s", "Needs admin rights (sudo)."),
    (r"\brm\s+(-[a-z]*\s+)*(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*\s+(/|~|\$HOME|\*)(\s|/?\*?$|/\s)", "Would delete your whole disk or home folder."),
    (r"\b(mkfs|newfs_\w+|fdisk|gpt)\b|diskutil\s+(erase|zero|secureErase|partition|reformat)|\bdd\s+[^|]*of=/dev/", "Would erase or reformat a disk."),
    (r"\b(shutdown|halt|reboot)\b|pmset\s+(sleepnow|restoredefaults)", "Would shut down or restart the Mac."),
    (r"\b(csrutil|spctl\s+--master-disable|spctl\s+--global-disable|tccutil\s+reset|fdesetup|nvram)\b", "Would change the Mac's built-in security."),
    (r"\bsecurity\s+(find-(generic|internet)-password|dump-keychain|export|unlock-keychain|delete-keychain)", "Would read your saved passwords."),
    (r"(\.ssh/|\.aws/|\.gnupg/|\.netrc|\.config/gh/hosts|Keychains?/|Cookies|Login Data|\.npmrc|\.pypirc|\.docker/config\.json|\.kube/config|id_(rsa|ed25519|ecdsa))", "Would touch your keys, passwords or browser sign-ins."),
    (r"\.authentic\b|com\.authentic\.(bridge|brain)", "Would change Authentic's own sign-in or helper."),
    (r"\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|da|fi|k)?sh\b|\b(ba|z)?sh\s+-c\s+[\"']?\$\((curl|wget)", "Runs a downloaded script without looking at it first."),
    (r":\(\)\s*\{\s*:\|:&\s*\}\s*;\s*:", "That's a fork bomb."),
    (r"\bchmod\s+(-R\s+)?[0-7]*777\s+/(\s|$)|\bchown\s+-R\s+\S+\s+/(\s|$)", "Would change permissions on the whole disk."),
    (r"\bdscl\s+\S+\s+-(passwd|create|delete)|\bsysadminctl\b|\bdseditgroup\b", "Would change Mac user accounts or passwords."),
    (r"\bcrontab\s+-r\b", "Would wipe all scheduled jobs."),
    (r"\bkillall\s+(-9\s+)?(loginwindow|WindowServer|launchd)\b|\bkill\s+(-9\s+)?1\b", "Would crash or log out the Mac."),
    (r"\bhistory\s+-c\b|\brm\b[^;|&]*\.(zsh|bash)_history", "Would erase your command history."),
]


def blocked_reason(command: str) -> str | None:
    cmd = (command or "").strip()
    if not cmd or len(cmd) > 2000:
        return "Empty or too long to check safely."
    for pattern, why in BLOCKED:
        if re.search(pattern, cmd, re.IGNORECASE):
            return why
    return None


def _device(cfg: dict) -> dict:
    """A stable id for this Mac (kept in ~/.authentic/config.json), plus its name and macOS version."""
    if not cfg.get("device"):
        import uuid
        cfg["device"] = f"mac-{uuid.uuid4().hex[:12]}"
        _write(CONFIG, cfg)
    try:
        name = subprocess.run(["scutil", "--get", "ComputerName"], capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:  # noqa: BLE001
        name = ""
    import platform
    return {"device": cfg["device"], "name": name or platform.node() or "Mac", "os": platform.mac_ver()[0] or "", "trusted": bool(cfg.get("trust_changes"))}


def _ask_on_mac(title: str, command: str) -> bool:
    """A native "Run it?" prompt. No answer in 5 minutes counts as no."""
    script = [
        "on run argv",
        'set msg to "Authentic wants to run this on your Mac:" & return & return & item 1 of argv & return & return & item 2 of argv',
        'set r to display dialog msg buttons {"Don\'t run", "Run"} default button "Don\'t run" with title "Authentic" with icon caution giving up after 300',
        'if gave up of r then return "no"',
        'if button returned of r is "Run" then return "yes"',
        'return "no"',
        "end run",
    ]
    args = ["osascript"]
    for line in script:
        args += ["-e", line]
    try:
        r = subprocess.run(args + [title[:200], command[:1500]], capture_output=True, text=True, timeout=320)
        return r.stdout.strip() == "yes"
    except Exception:  # noqa: BLE001
        return False


def _run_step(command: str) -> tuple[int, str]:
    env = dict(os.environ)
    env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + env.get("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
    try:
        r = subprocess.run(["/bin/zsh", "-lc", command], cwd=str(HOME), env=env, capture_output=True, text=True,
                           timeout=STEP_TIMEOUT, stdin=subprocess.DEVNULL)
        out = (r.stdout or "") + (("\n" + r.stderr) if r.stderr else "")
        code = r.returncode
    except subprocess.TimeoutExpired as e:
        out = ((e.stdout or b"").decode(errors="replace") if isinstance(e.stdout, bytes) else (e.stdout or "")) + f"\n(stopped after {STEP_TIMEOUT // 60} minutes)"
        code = 124
    except Exception as e:  # noqa: BLE001
        out, code = f"Couldn't start it: {e}", 127
    out = out.strip()
    if len(out) > 12000:
        out = out[:4000] + "\n…\n" + out[-8000:]
    return code, out


def run_commands(cfg: dict | None = None, token: str | None = None, watch: int = WATCH_SECONDS) -> None:
    """Run approved command-center steps. Keeps watching for `watch` seconds while a task is active."""
    import time
    cfg = cfg or _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    if token is None:
        token, user_id = _access_token(cfg)
    else:
        user_id = (_read(SESSION, {}) or {}).get("user_id")
    dev = _device(cfg)
    base = {"apikey": cfg["key"], "Authorization": f"Bearer {token}"}
    # "I'm here": lets the app show this Mac as connected.
    try:
        _http("POST", f"{cfg['url']}/rest/v1/agent_devices?on_conflict=user_id,device", {**base, "Prefer": "resolution=merge-duplicates,return=minimal"},
              {"user_id": user_id, **dev, "last_seen": datetime.now(timezone.utc).isoformat()})
    except RuntimeError as e:
        print("Command center not ready on the server yet:", e)
        return
    agent = f"{cfg['url']}/functions/v1/agent"
    deadline = time.time() + watch
    while True:
        active = _http("GET", f"{cfg['url']}/rest/v1/agent_tasks?status=in.(thinking,waiting,ready,running)&select=id,status,device&limit=20", base) or []
        mine = [t for t in active if not t.get("device") or t.get("device") == dev["device"]]
        if any(t["status"] == "ready" for t in mine):
            job = _http("POST", agent, base, {"action": "claim", **dev}) or {}
            step = job.get("step")
            if step:
                print(f"Command center: {step['title']}  $ {step['command']}")
                why = blocked_reason(step["command"])
                if why:
                    _http("POST", agent, base, {"action": "result", "task_id": job["task_id"], "step_id": step["id"], "exit_code": 126, "output": f"Refused on this Mac: {why}"})
                    continue
                if step.get("risk") != "safe" and not cfg.get("trust_changes") and not _ask_on_mac(step["title"], step["command"]):
                    _http("POST", agent, base, {"action": "result", "task_id": job["task_id"], "step_id": step["id"], "declined": True})
                    continue
                code, out = _run_step(step["command"])
                _http("POST", agent, base, {"action": "result", "task_id": job["task_id"], "step_id": step["id"], "exit_code": code, "output": out})
                deadline = max(deadline, time.time() + 20)  # keep going while there's work
                continue
        if not mine or time.time() > deadline:
            return
        time.sleep(3)


def trust(arg: str = "") -> None:
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    if arg in ("on", "off"):
        cfg["trust_changes"] = arg == "on"
        _write(CONFIG, cfg)
    on = bool(cfg.get("trust_changes"))
    print("Steps that change things:", "run as soon as you approve them in the app (no Mac prompt)." if on else "also ask you on this Mac before they run.")
    print("Change it: python3 authentic_bridge.py trust on   (or off)")


def tick() -> None:
    """Every minute: run approved command-center steps, sync new messages, draft replies, send the ones you approved."""
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    token, _ = _access_token(cfg)
    try:
        run_commands(cfg, token)
    except Exception as e:  # noqa: BLE001
        print("Command center:", e)
    try:
        sync()
    except SystemExit as e:  # no Messages access shouldn't stop the rest
        print(e)
    token, _ = _access_token(cfg)
    draft_replies(cfg, token)
    send_approved(cfg, token)


# ---------------------------------------------------------------- local brain (Ollama)
# When every online engine is used up, Authentic leaves the question in your private account and this
# Mac answers it with Ollama. The Mac reaches out for work; nothing here listens to the internet. A question
# is only ever read by the model as text: it can't run commands or open files.
OLLAMA = "http://127.0.0.1:11434"
DEFAULT_MODEL = "llama3.2:3b"  # about 2 GB; runs on most Macs with 8 GB of memory
BRAIN_POLL = 3
BRAIN_CHECKIN = 30
TOKEN_LIFE = 45 * 60


def _ollama_models() -> list[str] | None:
    """Installed model names, or None if Ollama isn't running."""
    try:
        with urllib.request.urlopen(f"{OLLAMA}/api/tags", timeout=5) as r:
            return [m["name"] for m in json.loads(r.read()).get("models") or []]
    except (OSError, ValueError):
        return None


def _ollama_stream(path: str, body: dict, timeout: int):
    req = urllib.request.Request(f"{OLLAMA}{path}", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        for line in r:
            if line.strip():
                ev = json.loads(line)
                if ev.get("error"):
                    raise RuntimeError(str(ev["error"]))
                yield ev


def answer_job(cfg: dict, base: dict, model: str) -> bool:
    """Answer the oldest waiting question, if there is one."""
    import time
    jobs = f"{cfg['url']}/rest/v1/local_ai_jobs"
    waiting = _http("GET", f"{jobs}?status=eq.queued&select=id&order=created_at&limit=1", base)
    if not waiting:
        return False
    row = f"{jobs}?id=eq.{waiting[0]['id']}"
    keep = {**base, "Prefer": "return=representation"}
    # Claim it first, so two Macs never answer the same question.
    got = _http("PATCH", f"{row}&status=eq.queued&select=messages,max_tokens", keep, {"status": "running", "model": model})
    if not got:
        return True
    text, last = "", time.time()
    try:
        for ev in _ollama_stream("/api/chat", {
            "model": model, "messages": got[0]["messages"], "stream": True, "keep_alive": "10m",
            "options": {"num_ctx": 6144, "num_predict": got[0]["max_tokens"], "temperature": 0.6},
        }, timeout=120):
            text += (ev.get("message") or {}).get("content") or ""
            if text and time.time() - last > 0.8:
                last = time.time()
                if not _http("PATCH", f"{row}&select=id", keep, {"text": text}):
                    return True  # Authentic stopped waiting
        _http("PATCH", f"{row}&select=id", keep, {"text": text, "status": "done"})
        print("Answered one question on this Mac.", flush=True)
    except Exception as e:  # noqa: BLE001
        print("Local answer failed:", e, flush=True)
        _http("PATCH", f"{row}&select=id", keep, {"text": text, "status": "failed", "error": str(e)[:300]})
    return True


def _check_in(cfg: dict, base: dict, user_id: str, model: str | None) -> None:
    _http("POST", f"{cfg['url']}/rest/v1/agent_devices?on_conflict=user_id,device",
          {**base, "Prefer": "resolution=merge-duplicates,return=minimal"},
          {"user_id": user_id, **_device(cfg), "local_model": model,
           "local_seen": datetime.now(timezone.utc).isoformat() if model else None})


def brain_run() -> None:
    """Stay on and answer questions as they come in. macOS restarts this if it ever stops."""
    import time
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    base, user_id, token_at, checked_at, model = {}, "", 0.0, 0.0, None
    while True:
        try:
            if time.time() - token_at > TOKEN_LIFE:
                token, user_id = _access_token(cfg)
                base, token_at = {"apikey": cfg["key"], "Authorization": f"Bearer {token}"}, time.time()
            if time.time() - checked_at > BRAIN_CHECKIN:
                want = cfg.get("local_model") or DEFAULT_MODEL
                model = want if want in (_ollama_models() or []) else None
                _check_in(cfg, base, user_id, model)
                checked_at = time.time()
            if model and answer_job(cfg, base, model):
                continue
            time.sleep(BRAIN_POLL if model else BRAIN_CHECKIN)
        except Exception as e:  # noqa: BLE001 - offline, asleep, or signed out: wait and try again
            print("Local brain:", e, flush=True)
            if str(e).startswith("401"):
                token_at = 0.0
            time.sleep(BRAIN_CHECKIN)


def brain(arg: str = "", model: str = "") -> None:
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    if arg == "run":
        brain_run()
    elif arg == "on":
        have = _ollama_models()
        if have is None:
            sys.exit("Ollama isn't running. Install it from https://ollama.com/download (needs macOS 14 or newer), open it once, then run this again.")
        want = model or cfg.get("local_model") or DEFAULT_MODEL
        if ":" not in want:
            want += ":latest"
        if want not in have:
            print(f"Downloading {want} (one time, a few minutes)...")
            shown = ""
            for ev in _ollama_stream("/api/pull", {"model": want}, timeout=600):
                now = ev.get("status", "")
                if ev.get("total") and ev.get("completed"):
                    now += f" {ev['completed'] * 100 // ev['total'] // 10 * 10}%"
                if now != shown:
                    print("  ", now)
                    shown = now
        cfg["local_model"] = want
        _write(CONFIG, cfg)
        _write_agent(BRAIN_PLIST, BRAIN_LABEL, ["brain", "run"], "brain.log")
        print(f"On. When the online engines run out, this Mac answers with {want}.")
        print("It works while the Mac is awake, online and Ollama is open. Check it in the app: E-Way > Your Mac.")
    elif arg == "off":
        os.system(f"launchctl unload '{BRAIN_PLIST}' 2>/dev/null")
        BRAIN_PLIST.unlink(missing_ok=True)
        token, user_id = _access_token(cfg)
        _check_in(cfg, {"apikey": cfg["key"], "Authorization": f"Bearer {token}"}, user_id, None)
        print("Off. This Mac won't answer questions.")
    else:
        print("Local brain:", f"on ({cfg.get('local_model')})" if BRAIN_PLIST.exists() else "off")
        print("Ollama:", "running" if _ollama_models() is not None else "not running")
        print("Change it: python3 authentic_bridge.py brain on   (or off)")


def status() -> None:
    st = _read(STATE, {})
    print("Set up:", "yes" if CONFIG.exists() and SESSION.exists() else "no")
    print("Last sync:", st.get("last_sync", "never"))
    print("Last message id:", st.get("last_rowid", 0))


LABEL = "com.authentic.bridge"
PLIST = HOME / "Library" / "LaunchAgents" / f"{LABEL}.plist"
BRAIN_LABEL = "com.authentic.brain"
BRAIN_PLIST = HOME / "Library" / "LaunchAgents" / f"{BRAIN_LABEL}.plist"


def _write_agent(plist: Path, label: str, args: list[str], log: str) -> None:
    """Install a macOS LaunchAgent that keeps this file running with `args`, and start it."""
    import plistlib
    APP_DIR.mkdir(mode=0o700, exist_ok=True)
    plist.parent.mkdir(parents=True, exist_ok=True)
    plist.write_bytes(plistlib.dumps({
        "Label": label, "ProgramArguments": [sys.executable, "-u", str(Path(__file__).resolve()), *args],
        "KeepAlive": True, "RunAtLoad": True,
        "StandardOutPath": str(APP_DIR / log), "StandardErrorPath": str(APP_DIR / log),
    }))
    os.system(f"launchctl unload '{plist}' 2>/dev/null; launchctl load '{plist}'")


def install() -> None:
    """Run `tick` every minute in the background (macOS LaunchAgent)."""
    script = Path(__file__).resolve()
    APP_DIR.mkdir(mode=0o700, exist_ok=True)
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    PLIST.write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>{LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>{sys.executable}</string><string>{script}</string><string>tick</string></array>
  <key>StartInterval</key><integer>60</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>{APP_DIR / "bridge.log"}</string>
  <key>StandardErrorPath</key><string>{APP_DIR / "bridge.log"}</string>
</dict>
</plist>
""")
    os.system(f"launchctl unload {PLIST} 2>/dev/null; launchctl load {PLIST}")
    print("Installed. Every minute it syncs, drafts replies, and sends the ones you approve. Log:", APP_DIR / "bridge.log")
    print("The first time it sends, macOS asks to let it control Messages: click OK.")
    print("Give Full Disk Access to this Python so it can run on its own:")
    print("  ", sys.executable)


def uninstall() -> None:
    os.system(f"launchctl unload {PLIST} 2>/dev/null")
    PLIST.unlink(missing_ok=True)
    print("Removed automatic sync.")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "sync"
    if cmd == "brain":
        brain(*sys.argv[2:4])
        sys.exit(0)
    if cmd == "trust":
        trust(sys.argv[2] if len(sys.argv) > 2 else "")
        sys.exit(0)
    {"setup": setup, "sync": sync, "tick": tick, "send": send_approved, "commands": run_commands, "status": status,
     "install": install, "uninstall": uninstall}.get(cmd, lambda: sys.exit(__doc__))()
