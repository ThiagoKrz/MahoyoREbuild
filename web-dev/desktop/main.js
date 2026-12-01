// main.js - Offline desktop app (Windows/macOS/Linux) for MahoyoREbuild.
const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, powerSaveBlocker, protocol, screen, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { TextFeed, portOf, ClipboardFeed, clipboardModeOf } = require("./textfeed.js");

const HOST = "mahoyo.desktop";
const HOME = `app://${HOST}/`;
const SHELL = 1;
const flag = (name) => { const a = process.argv.find((v) => v.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : null; };
const WWW = !app.isPackaged && flag("www") ? path.resolve(flag("www")) : null;
const TEST_DIR = flag("test-dir") ? path.resolve(flag("test-dir")) : null;
const TEXT_PORT = portOf(flag("text-port"));
const CLIPBOARD = clipboardModeOf(flag("clipboard"));
const WEB = path.join(__dirname, "..", "..", "web");
const APP_DIR = app.isPackaged ? path.join(process.resourcesPath, "www") : WWW || path.join(WEB, "app");
const ASSETS_DIR = app.isPackaged || WWW ? path.join(APP_DIR, "assets") : path.join(WEB, "assets");
const TYPES = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  json: "application/json", svg: "image/svg+xml", avif: "image/avif", webp: "image/webp", png: "image/png", jpg: "image/jpeg",
  ico: "image/x-icon", ogg: "audio/ogg", mp4: "video/mp4", otf: "font/otf", ttf: "font/ttf", woff: "font/woff", woff2: "font/woff2",
  webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8", pack: "application/octet-stream",
};
const WHOLE = 4 << 20;

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

const plain = (status, text) => new Response(text, { status, headers: { "Content-Type": "text/plain" } });

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header || "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  const a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const b = m[1] && m[2] ? Number(m[2]) : size - 1;
  return a < size && a <= b ? [a, Math.min(b, size - 1)] : null;
}

async function serve(request) {
  let url, rel;
  try { url = new URL(request.url); rel = decodeURIComponent(url.pathname); } catch { return plain(400, "bad request"); }
  if (url.host !== HOST) return plain(403, "forbidden");
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405, "method not allowed");
  if (rel === "/") rel = "/index.html";
  const [base, name] = rel.startsWith("/assets/") ? [ASSETS_DIR, rel.slice(8)] : [APP_DIR, rel.slice(1)];
  const full = path.normalize(path.join(base, name));
  if (!full.startsWith(base + path.sep)) return plain(404, "not found");
  let size;
  try {
    const st = await fs.promises.stat(full);
    if (!st.isFile()) return plain(404, "not found");
    size = st.size;
  } catch { return plain(404, "not found"); }

  const range = parseRange(request.headers.get("Range"), size);
  const [a, b] = range || [0, size - 1];
  const length = b - a + 1;
  const headers = {
    "Content-Type": TYPES[path.extname(full).slice(1).toLowerCase()] || "application/octet-stream",
    "Content-Length": String(length),
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
  };
  if (range) headers["Content-Range"] = `bytes ${a}-${b}/${size}`;
  const status = range ? 206 : 200;
  if (request.method === "HEAD" || length <= 0) return new Response(null, { status, headers });
  if (length <= WHOLE) {
    if (!range) return new Response(await fs.promises.readFile(full), { status, headers });
    const fh = await fs.promises.open(full, "r");
    try {
      const buf = Buffer.allocUnsafe(length);
      const { bytesRead } = await fh.read(buf, 0, length, a);
      return new Response(buf.subarray(0, bytesRead), { status, headers });
    } finally { await fh.close(); }
  }
  return new Response(Readable.toWeb(fs.createReadStream(full, { start: a, end: b, highWaterMark: 1 << 20 })), { status, headers });
}

let win = null;
let closing = false;
let feed = null, feedStarted = Promise.resolve(false);
let clip = null;
const feedInfo = () => { const ws = feed?.info(), cb = clip?.info(); return ws || cb ? { port: ws?.port ?? null, clipboard: cb?.mode ?? null } : null; };

const host = {
  info: async () => { await feedStarted; return { kind: "desktop", shell: SHELL, version: app.getVersion(), update: null, text: feedInfo() }; },
  text: ({ line }) => { const s = typeof line === "string" ? line : ""; feed?.send(s); clip?.send(s); return {}; },
  open: ({ url }) => { outside(String(url)); return {}; },
  saveFile: async ({ name, data }) => {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(name) || typeof data !== "string" || data.length > 24 << 20) throw Error("not a file to save");
    let to = TEST_DIR ? path.join(TEST_DIR, name) : null;
    if (!to) {
      const asked = await dialog.showSaveDialog(win, { title: "Exportar Saves (Mahoyo)", defaultPath: path.join(app.getPath("downloads"), name) });
      if (closing || asked.canceled || !asked.filePath || !win || win.isDestroyed()) return { saved: false };
      to = asked.filePath;
    }
    await fs.promises.writeFile(to, Buffer.from(data, "base64"));
    return { saved: true, name: path.basename(to) };
  },
};

function outside(target) {
  if (!/^https:\/\//i.test(target)) return;
  if (TEST_DIR) fs.appendFileSync(path.join(TEST_DIR, "opened.txt"), target + "\n"); else shell.openExternal(target);
}

function createWindow() {
  closing = false;
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.max(640, Math.min(1600, Math.floor((area.width * 0.85) / 16) * 16, Math.floor((area.height * 0.85) / 9) * 16));
  win = new BrowserWindow({
    width, height: (width / 16) * 9, minWidth: 640, minHeight: 360, useContentSize: true, center: true,
    title: "WITCH ON THE HOLY NIGHT — Mahoyo", icon: path.join(__dirname, "build", "icon.png"), backgroundColor: "#000000", show: false, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, preload: path.join(__dirname, "preload.js"),
      devTools: !app.isPackaged || process.argv.includes("--devtools") },
  });
  win.once("ready-to-show", () => win.show());
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { win = null; });
  let leaving = false;
  win.on("close", (e) => {
    closing = true;
    if (leaving) return;
    e.preventDefault();
    leaving = true;
    const saved = win.webContents.executeJavaScript("globalThis.appSuspend && globalThis.appSuspend(), 1").catch(() => {});
    Promise.race([saved, new Promise((ok) => setTimeout(ok, 2000))]).then(() => { if (win && !win.isDestroyed()) win.close(); });
  });

  if (process.platform !== "darwin") {
    win.webContents.on("before-input-event", (e, input) => {
      if (input.type === "keyDown" && input.key === "F4" && input.alt && !input.control && !input.shift && !input.meta) { e.preventDefault(); win.close(); }
    });
  }

  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, target) => { if (!target.startsWith(HOME)) { e.preventDefault(); outside(target); } });

  let awake = null;
  const keepAwake = (on) => {
    if (on && awake === null) awake = powerSaveBlocker.start("prevent-display-sleep");
    else if (!on && awake !== null) { powerSaveBlocker.stop(awake); awake = null; }
  };
  win.on("focus", () => keepAwake(true));
  win.on("blur", () => keepAwake(false));
  win.on("closed", () => keepAwake(false));

  if (process.argv.includes("--mute")) win.webContents.setAudioMuted(true);
  if (process.argv.includes("--devtools")) win.webContents.openDevTools({ mode: "detach" });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    feed = new TextFeed({ port: TEXT_PORT });
    feedStarted = feed.start().catch(() => false);
    clip = new ClipboardFeed({ mode: CLIPBOARD, write: TEST_DIR ? (t) => fs.appendFileSync(path.join(TEST_DIR, "clipboard.jsonl"), JSON.stringify(t) + "\n") : (t) => clipboard.writeText(t) });
    protocol.handle("app", (request) => serve(request).catch((e) => plain(500, String(e))));
    ipcMain.handle("host", async (event, name, args) => {
      if (!event.senderFrame || !String(event.senderFrame.url).startsWith(HOME) || !Object.hasOwn(host, name)) throw Error("not available");
      return host[name](args && typeof args === "object" ? args : {}, (value) => { if (!event.sender.isDestroyed()) event.sender.send("host-event", value); });
    });
    const ses = session.defaultSession;
    ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (details, done) => done({ cancel: true }));
    const allowed = new Set(["fullscreen", "keyboardLock", "pointerLock"]);
    ses.setPermissionRequestHandler((contents, permission, done) => done(allowed.has(permission)));
    ses.setPermissionCheckHandler((contents, permission) => allowed.has(permission));
    Menu.setApplicationMenu(null);
    createWindow();
    app.on("activate", () => { if (!win) createWindow(); });
  });
  app.on("before-quit", () => { closing = true; });
  app.on("will-quit", () => { feed?.close(); clip?.close(); });
  app.on("window-all-closed", () => { session.defaultSession.flushStorageData(); app.quit(); });
}
