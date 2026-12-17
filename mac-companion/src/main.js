// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic Companion (Mac). Lives in the menu bar.
//   Control+Space        : talk to Authentic. It looks at your screen, points at things, answers, or sends a task.
//   Control+Shift+Space  : dictate into whatever app you're in (cleaned up, no filler words).
//   Press the shortcut again to finish. Esc stops everything.
// All thinking happens on Authentic's free engines (Groq + Gemini). No Claude.
const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, screen, clipboard, desktopCapturer, systemPreferences, shell, nativeImage, Notification, safeStorage } = require("electron");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

const URL_ = "https://fnjxtrlnvdahcpeqvxcg.supabase.co";
const KEY = "sb_publishable_J9fPW8_9ot_mNXJWVnr7Vw_8RWW4XHO";
const KEYS = { command: "Control+Space", dictate: "Control+Shift+Space" };

let tray, overlay, recorder, loginWin;
let state = "idle"; // idle | listening | thinking
let mode = null; // command | dictate
let session = null; // { refresh_token, access_token, exp }
let prefs = { speak: true, speed: "balanced", style: "" };
let hideTimer = null;
let busyToken = 0;

const dataFile = (n) => path.join(app.getPath("userData"), n);
function readJson(n, d) { try { return JSON.parse(fs.readFileSync(dataFile(n), "utf8")); } catch { return d; } }
function writeJson(n, v) { fs.writeFileSync(dataFile(n), JSON.stringify(v), { mode: 0o600 }); }

// ---------------------------------------------------------------- sign-in
function saveSession(s) {
  session = s;
  const raw = JSON.stringify({ refresh_token: s.refresh_token });
  try { fs.writeFileSync(dataFile("session.bin"), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(raw) : Buffer.from(raw), { mode: 0o600 }); } catch {}
}
function loadSession() {
  try {
    const buf = fs.readFileSync(dataFile("session.bin"));
    const raw = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString();
    return JSON.parse(raw);
  } catch { return null; }
}
async function tokenCall(grant, body) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(d.error_description || d.msg || "Couldn't sign in.");
  return { refresh_token: d.refresh_token, access_token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 - 60000 };
}
async function accessToken() {
  if (!session) { const s = loadSession(); if (!s) throw new Error("signin"); session = { ...s, access_token: "", exp: 0 }; }
  if (!session.access_token || Date.now() > session.exp) {
    try { saveSession(await tokenCall("refresh_token", { refresh_token: session.refresh_token })); }
    catch { session = null; try { fs.unlinkSync(dataFile("session.bin")); } catch {} throw new Error("signin"); }
  }
  return session.access_token;
}
async function fn(name, body) {
  const tok = await accessToken();
  const r = await fetch(`${URL_}/functions/v1/${name}`, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok && !d.error) throw new Error(`Something went wrong (${r.status}).`);
  return d;
}

function openLogin() {
  if (loginWin && !loginWin.isDestroyed()) return loginWin.focus();
  loginWin = new BrowserWindow({ width: 380, height: 360, resizable: false, title: "Sign in to Authentic", webPreferences: { preload: path.join(__dirname, "preload.js") } });
  loginWin.setMenuBarVisibility(false);
  loginWin.loadFile(path.join(__dirname, "login.html"));
}
ipcMain.handle("login", async (_e, email, password) => {
  try { saveSession(await tokenCall("password", { email, password })); setTimeout(() => loginWin && !loginWin.isDestroyed() && loginWin.close(), 600); refreshMenu(); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});

// ---------------------------------------------------------------- overlay (pointer, highlights, captions)
function displayNow() { return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); }
function makeOverlay() {
  const d = displayNow();
  overlay = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    frame: false, transparent: true, hasShadow: false, resizable: false, movable: false, focusable: false, skipTaskbar: true, show: false, alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true);
  overlay.loadFile(path.join(__dirname, "overlay.html"));
}
function placeOverlay() {
  const d = displayNow();
  if (!overlay || overlay.isDestroyed()) makeOverlay();
  overlay.setBounds(d.bounds);
  return d;
}
function escOn() { if (!globalShortcut.isRegistered("Escape")) globalShortcut.register("Escape", stopEverything); }
function escOff() { if (globalShortcut.isRegistered("Escape")) globalShortcut.unregister("Escape"); }
function show(msg) {
  escOn();
  const d = placeOverlay();
  const cur = screen.getCursorScreenPoint();
  const send = () => { overlay.showInactive(); overlay.webContents.send("overlay", { ...msg, cursor: { x: cur.x - d.bounds.x, y: cur.y - d.bounds.y } }); };
  if (overlay.webContents.isLoading()) overlay.webContents.once("did-finish-load", send); else send();
}
function clearOverlay(after = 0) {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { if (overlay && !overlay.isDestroyed()) { overlay.webContents.send("overlay", { type: "clear" }); overlay.hide(); }
    if (state === "idle") escOff(); }, after);
}

// ---------------------------------------------------------------- permissions, screen, speech, typing
async function ensureMic() {
  if (systemPreferences.getMediaAccessStatus("microphone") === "granted") return true;
  return await systemPreferences.askForMediaAccess("microphone");
}
async function screenshot() {
  const d = displayNow();
  if (systemPreferences.getMediaAccessStatus("screen") === "denied") return null;
  const longest = Math.max(d.size.width, d.size.height);
  const scale = Math.min(1, 1568 / longest);
  const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(d.size.width * scale), height: Math.round(d.size.height * scale) } });
  const src = sources.find((s) => String(s.display_id) === String(d.id)) || sources[0];
  if (!src || src.thumbnail.isEmpty()) return null;
  return src.thumbnail.toJPEG(70).toString("base64");
}
function frontApp() {
  return new Promise((res) => execFile("osascript", ["-e", 'tell application "System Events" to get name of first application process whose frontmost is true'], { timeout: 1500 }, (e, out) => res(e ? "" : String(out).trim())));
}
function say(text) { if (prefs.speak && text) execFile("say", [text.slice(0, 600)], () => {}); }
function notify(title, body) { try { new Notification({ title, body }).show(); } catch {} }
function pasteText(text) {
  const prev = clipboard.readText();
  clipboard.writeText(text);
  execFile("osascript", ["-e", 'tell application "System Events" to keystroke "v" using command down'], { timeout: 4000 }, (err) => {
    if (err) notify("Dictation copied", "Press ⌘V to paste. (Allow Authentic Companion in Privacy & Security → Accessibility to paste automatically.)");
    else setTimeout(() => clipboard.writeText(prev), 700);
  });
}

// ---------------------------------------------------------------- recording
function makeRecorder() {
  recorder = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, "preload.js") } });
  recorder.loadFile(path.join(__dirname, "recorder.html"));
}
let stopWaiter = null;
ipcMain.on("recorded", (_e, payload) => { if (stopWaiter) { stopWaiter(payload); stopWaiter = null; } });
ipcMain.on("level", (_e, lvl) => { if (state === "listening" && overlay && !overlay.isDestroyed()) overlay.webContents.send("overlay", { type: "level", level: lvl }); });

async function startListening(m) {
  if (!(await ensureMic())) { notify("Microphone is off", "System Settings → Privacy & Security → Microphone → turn on Authentic Companion."); return; }
  try { await accessToken(); } catch { openLogin(); return; }
  mode = m; state = "listening"; busyToken++;
  if (!recorder || recorder.isDestroyed()) { makeRecorder(); await new Promise((r) => recorder.webContents.once("did-finish-load", r)); }
  recorder.webContents.send("rec", "start");
  show({ type: "caption", state: "listening", text: m === "dictate" ? "Dictating… press Ctrl+Shift+Space when you're done" : "Listening… press Ctrl+Space when you're done" });
  clearTimeout(hideTimer);
  setTimeout(() => { if (state === "listening" && mode === m) finish(); }, 90000);
}

async function finish() {
  if (state !== "listening") return;
  const myMode = mode, ticket = busyToken;
  state = "thinking";
  show({ type: "caption", state: "thinking", text: "Thinking…" });
  const audio = await new Promise((resolve) => { stopWaiter = resolve; recorder.webContents.send("rec", "stop"); setTimeout(() => stopWaiter && (stopWaiter(null), (stopWaiter = null)), 4000); });
  if (!audio || audio.bytes < 1500) { state = "idle"; show({ type: "caption", state: "error", text: "I didn't hear anything." }); clearOverlay(1800); return; }
  try {
    if (myMode === "dictate") {
      const r = await fn("companion", { mode: "dictate", audio: audio.b64, mime: audio.mime });
      if (ticket !== busyToken) return;
      if (r.error) throw new Error(r.error);
      state = "idle";
      clearOverlay(0);
      pasteText(r.text);
      return;
    }
    const [shot, appName] = await Promise.all([screenshot(), frontApp()]);
    const d = displayNow();
    const r = await fn("companion", { mode: "command", audio: audio.b64, mime: audio.mime, screenshot: shot || undefined, screen: { w: d.size.width, h: d.size.height }, app: appName, style: prefs.style, speed: prefs.speed === "guide" ? "guide" : undefined });
    if (ticket !== busyToken) return;
    if (r.error) throw new Error(r.error);
    state = "idle";
    await handleCommand(r, d, !shot);
  } catch (e) {
    state = "idle";
    if (String(e.message) === "signin") { clearOverlay(0); openLogin(); return; }
    show({ type: "caption", state: "error", text: String(e.message).slice(0, 200) });
    clearOverlay(4000);
  }
}

async function handleCommand(r, d, noScreen) {
  const extra = noScreen && r.kind === "point" ? " (Allow Screen Recording so I can see your screen.)" : "";
  if (r.kind === "point" && r.targets?.length) {
    const targets = r.targets.map((t) => {
      const [y0, x0, y1, x1] = t.box_2d;
      return { label: t.label, x: (x0 / 1000) * d.bounds.width, y: (y0 / 1000) * d.bounds.height, w: ((x1 - x0) / 1000) * d.bounds.width, h: ((y1 - y0) / 1000) * d.bounds.height };
    });
    show({ type: "point", text: r.say, targets, transcript: r.transcript });
    say(r.say);
    clearOverlay(Math.max(9000, 4000 + targets.length * 3500));
    return;
  }
  if (r.kind === "do" && r.do) {
    if (prefs.speed === "guide") { show({ type: "caption", state: "done", text: r.say + extra }); say(r.say); clearOverlay(6000); return; }
    try {
      const out = await fn("agent", { action: "plan", prompt: r.do });
      if (out.error) throw new Error(out.error);
      const msg = `${r.say} I sent it to your Command center. Approve the steps in Authentic and your Mac helper runs them.`;
      show({ type: "caption", state: "done", text: msg }); say(r.say); clearOverlay(8000);
    } catch (e) { show({ type: "caption", state: "error", text: String(e.message) }); clearOverlay(4000); }
    return;
  }
  show({ type: "caption", state: "done", text: (r.say || "Done.") + extra });
  say(r.say);
  clearOverlay(Math.min(15000, 4000 + (r.say || "").length * 55));
}

function stopEverything() {
  busyToken++;
  if (state === "listening" && recorder && !recorder.isDestroyed()) recorder.webContents.send("rec", "cancel");
  state = "idle";
  execFile("killall", ["say"], () => {});
  clearOverlay(0);
  escOff();
}

function toggle(m) {
  if (state === "listening") return mode === m ? finish() : (stopEverything(), startListening(m));
  if (state === "thinking") return stopEverything();
  startListening(m);
}

// ---------------------------------------------------------------- menu bar
function refreshMenu() {
  const signed = !!(session || loadSession());
  const speedItem = (label, v) => ({ label, type: "radio", checked: prefs.speed === v, click: () => { prefs.speed = v; writeJson("prefs.json", prefs); } });
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: signed ? "Signed in" : "Sign in…", enabled: !signed, click: openLogin },
    { type: "separator" },
    { label: "Talk to Authentic (Ctrl+Space)", click: () => toggle("command") },
    { label: "Dictate (Ctrl+Shift+Space)", click: () => toggle("dictate") },
    { label: "Stop everything (Esc)", click: stopEverything },
    { type: "separator" },
    { label: "Action speed", submenu: [speedItem("Balanced", "balanced"), speedItem("Guide me only (never does things)", "guide")] },
    { label: "Speak answers out loud", type: "checkbox", checked: prefs.speak, click: (i) => { prefs.speak = i.checked; writeJson("prefs.json", prefs); } },
    { label: "Open Command center in Authentic", click: () => shell.openExternal("https://authentic.expo.app/command") },
    { label: "Screen Recording settings…", click: () => shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") },
    { label: "Accessibility settings…", click: () => shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") },
    { type: "separator" },
    { label: "Sign out", enabled: signed, click: () => { session = null; try { fs.unlinkSync(dataFile("session.bin")); } catch {} refreshMenu(); } },
    { label: "Quit", role: "quit" },
  ]));
}

app.whenReady().then(async () => {
  if (app.dock) app.dock.hide();
  prefs = { ...prefs, ...readJson("prefs.json", {}) };
  const icon = nativeImage.createFromPath(path.join(__dirname, "..", "build", "icon.png")).resize({ width: 18, height: 18 });
  tray = new Tray(icon);
  tray.setToolTip("Authentic Companion");
  refreshMenu();
  makeOverlay();
  const ok1 = globalShortcut.register(KEYS.command, () => toggle("command"));
  const ok2 = globalShortcut.register(KEYS.dictate, () => toggle("dictate"));
  if (!ok1) notify("Ctrl+Space is taken", "Another app or macOS (input source switching) is using Ctrl+Space. Turn that off in System Settings → Keyboard → Keyboard Shortcuts → Input Sources.");
  if (!session && !loadSession()) openLogin();
  else notify("Authentic Companion is ready", "Press Ctrl+Space to talk, Ctrl+Shift+Space to dictate.");
});
app.on("window-all-closed", (e) => e.preventDefault());
app.on("will-quit", () => globalShortcut.unregisterAll());
