const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { isAllowedSensorUrl } = require('./local-address.cjs');
const { labels } = require('./platform.cjs');
const L = labels(process.platform);

// The web app is served from app://app so it behaves like a normal secure website (Firebase, IndexedDB).
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const DIST = path.join(__dirname, '..', 'dist');
let win = null;
let tray = null;
let quitting = false;
let told = false;

function serve(req) {
  const url = new URL(req.url);
  let file = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 }); // no path tricks
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html'); // app routes like /home
  return net.fetch(pathToFileURL(file).toString());
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, title: 'Nexus AI', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, // keep sensor polling and the alarm timers running while hidden
    },
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadURL('app://app/home');
  // Links to the outside open in the normal browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://app/')) e.preventDefault(); });
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); // closing hides to the tray so the app keeps watching
    win.hide();
    if (!told && tray) {
      told = true;
      const title = 'Nexus AI is still running';
      const content = `It keeps watching sensors from ${L.where}. This is not a certified fire alarm.`;
      if (L.canBalloon) tray.displayBalloon?.({ title, content });
      else if (Notification.isSupported()) new Notification({ title, body: content }).show();
    }
  });
}

function show() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function buildTray() {
  let img = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'tray.png'));
  if (L.template) { img = img.resize({ width: L.trayIconSize, height: L.trayIconSize }); img.setTemplateImage(true); }
  tray = new Tray(img);
  tray.setToolTip('Nexus AI');
  const menu = () => Menu.buildFromTemplate([
    { label: 'Open Nexus AI', click: show },
    { label: L.startLabel, type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: 'Quit (stops watching)', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu());
  tray.on('click', show);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', show);
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    ipcMain.handle('sensor:fetch', async (_e, url) => {
      if (!isAllowedSensorUrl(url)) return null; // never reach the internet or odd addresses for the page
      try {
        const res = await net.fetch(url, { signal: AbortSignal.timeout(2000) });
        return res.ok ? await res.json() : null;
      } catch { return null; }
    });
    ipcMain.on('window:raise', () => { show(); win?.flashFrame(true); });
    createWindow();
    buildTray();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('activate', show); // clicking the Dock icon brings the window back
  app.on('window-all-closed', () => { /* stay alive in the tray */ });
}
