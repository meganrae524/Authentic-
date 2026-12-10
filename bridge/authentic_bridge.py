#!/usr/bin/env python3
"""
Authentic Mac bridge: syncs your iMessages into your private Authentic account,
and sends the replies you approve in Authentic through the Messages app.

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


def tick() -> None:
    """Every minute: sync new messages, draft replies, send the ones you approved."""
    cfg = _read(CONFIG, None)
    if not cfg:
        sys.exit("Not set up yet. Run: python3 authentic_bridge.py setup")
    sync()
    token, _ = _access_token(cfg)
    draft_replies(cfg, token)
    send_approved(cfg, token)


def status() -> None:
    st = _read(STATE, {})
    print("Set up:", "yes" if CONFIG.exists() and SESSION.exists() else "no")
    print("Last sync:", st.get("last_sync", "never"))
    print("Last message id:", st.get("last_rowid", 0))


LABEL = "com.authentic.bridge"
PLIST = HOME / "Library" / "LaunchAgents" / f"{LABEL}.plist"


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
    {"setup": setup, "sync": sync, "tick": tick, "send": send_approved, "status": status, "install": install, "uninstall": uninstall}.get(
        cmd, lambda: sys.exit(__doc__)
    )()
