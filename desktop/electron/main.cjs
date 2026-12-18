const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  shell,
  nativeImage,
  ipcMain,
  utilityProcess
} = require('electron');
const { spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { autoUpdater } = require('electron-updater');

const PORT = Number(process.env.VERBATIM_PORT || 4318);
const APP_HOST = '127.0.0.1';

app.setName('Verbatim');

function isMacAdhocSigned() {
  if (process.platform !== 'darwin' || !app.isPackaged) return false;
  try {
    const appBundle = path.resolve(process.execPath, '..', '..', '..');
    const result = spawnSync('codesign', ['-dv', '--verbose=4', appBundle], {
      encoding: 'utf8'
    });
    const out = `${result.stdout || ''}\n${result.stderr || ''}`;
    return /Signature=adhoc/i.test(out) || /flags=.*\badhoc\b/i.test(out);
  } catch {
    return true;
  }
}

function isSignatureUpdateError(message) {
  return /code signature|did not pass validation|code failed to satisfy|specified code requirement/i.test(
    message
  );
}

function appIcon() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(process.resourcesPath || '', 'icon.png')
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const image = nativeImage.createFromPath(file);
    if (!image.isEmpty()) return image;
  }
  return undefined;
}

let mainWindow = null;
/** @type {{ exitCode: number | null, killed: boolean, kill: () => boolean } | null} */
let server = null;
let serverLog = '';
let updateReady = false;

function sendUpdate(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('desktop:update', payload);
}

function setupUpdater() {
  const macAdhoc = isMacAdhocSigned();
  const updateSupported = app.isPackaged && !macAdhoc;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate({ type: 'checking' }));
  autoUpdater.on('update-available', info => {
    sendUpdate({ type: 'available', version: info.version });
  });
  autoUpdater.on('update-not-available', info => {
    sendUpdate({ type: 'not-available', version: info.version || app.getVersion() });
  });
  autoUpdater.on('download-progress', progress => {
    sendUpdate({ type: 'progress', percent: progress.percent || 0 });
  });
  autoUpdater.on('update-downloaded', info => {
    updateReady = true;
    sendUpdate({ type: 'downloaded', version: info.version });
  });
  autoUpdater.on('error', error => {
    const message = error instanceof Error ? error.message : String(error);
    sendUpdate({
      type: 'error',
      message,
      code: isSignatureUpdateError(message) ? 'signature' : undefined
    });
  });

  ipcMain.handle('desktop:getInfo', () => ({
    version: app.getVersion(),
    name: 'Verbatim',
    packaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
    updateSupported,
    updateManualOnly: Boolean(macAdhoc),
    releasesUrl: 'https://github.com/ChrisEdS/verbatim/releases'
  }));

  ipcMain.handle('desktop:checkForUpdates', async () => {
    if (!app.isPackaged) {
      return { ok: false, message: 'Updates nur in der installierten App.' };
    }
    if (macAdhoc) {
      return { ok: false, code: 'unsigned', message: 'unsigned' };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        message,
        code: isSignatureUpdateError(message) ? 'signature' : undefined
      };
    }
  });

  ipcMain.handle('desktop:downloadUpdate', async () => {
    if (!app.isPackaged) {
      return { ok: false, message: 'Updates nur in der installierten App.' };
    }
    if (macAdhoc) {
      return { ok: false, code: 'unsigned', message: 'unsigned' };
    }
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        message,
        code: isSignatureUpdateError(message) ? 'signature' : undefined
      };
    }
  });

  ipcMain.handle('desktop:installUpdate', () => {
    if (!updateReady) {
      return { ok: false, message: 'Noch kein Update geladen.' };
    }
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return { ok: true };
  });
}

function serverRoot() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'verbatim');
  return path.join(__dirname, '..', 'bundle');
}

function remember(chunk) {
  serverLog = (serverLog + chunk.toString()).slice(-6000);
}

function probeServer() {
  return new Promise(resolve => {
    const req = http.get({ hostname: APP_HOST, port: PORT, path: '/api/health', timeout: 800 }, res => {
      res.resume();
      resolve(res.statusCode != null && res.statusCode < 500);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

function waitForServer() {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (server && server.exitCode !== null) {
        reject(new Error(serverLog || 'Der Verbatim-Server ist sofort beendet.'));
        return;
      }
      const req = http.get({ hostname: APP_HOST, port: PORT, path: '/api/health', timeout: 1000 }, res => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - started > 25000) {
          reject(new Error(serverLog || 'Der Verbatim-Server antwortet nicht.'));
          return;
        }
        setTimeout(tick, 250);
      });
    };
    tick();
  });
}

function startServer() {
  const root = serverRoot();
  const entry = path.join(root, 'server.cjs');
  if (!fs.existsSync(entry)) {
    throw new Error(`Server fehlt: ${entry}`);
  }
  const logFile = path.join(app.getPath('userData'), 'server.log');
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  const child = utilityProcess.fork(entry, [], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOSTNAME: APP_HOST,
      PORT: String(PORT),
      VERBATIM_SERVER_ENTRY: '1',
      VERBATIM_WEB_ROOT: path.join(root, 'web'),
      VERBATIM_CLI_CWD: os.homedir(),
      VERBATIM_DESKTOP: '1',
      VERBATIM_VERSION: app.getVersion(),
      PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}`
    },
    stdio: 'pipe',
    serviceName: 'Verbatim Server'
  });
  let exitCode = null;
  let killed = false;
  child.stdout?.on('data', chunk => {
    remember(chunk);
    log.write(chunk);
  });
  child.stderr?.on('data', chunk => {
    remember(chunk);
    log.write(chunk);
  });
  child.on('exit', code => {
    exitCode = typeof code === 'number' ? code : 1;
    if (killed) return;
    if (exitCode && exitCode !== 0 && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showErrorBox(
        'Verbatim',
        `Der Server ist beendet (Code ${exitCode}).\n\n${serverLog.slice(-800)}`
      );
    }
  });
  server = {
    get exitCode() {
      return exitCode;
    },
    get killed() {
      return killed;
    },
    kill() {
      killed = true;
      return child.kill();
    }
  };
}

function installMenu() {
  const isMac = process.platform === 'darwin';
  const view = [
    { role: 'reload', label: 'Neu laden' },
    { role: 'forceReload', label: 'Vollständig neu laden' },
    { type: 'separator' },
    { role: 'resetZoom', label: 'Normalgröße' },
    { role: 'zoomIn', label: 'Vergrößern' },
    { role: 'zoomOut', label: 'Verkleinern' },
    { type: 'separator' },
    { role: 'togglefullscreen', label: 'Vollbildmodus umschalten' }
  ];
  if (!app.isPackaged) {
    view.push({ type: 'separator' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge umschalten' });
  }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(isMac
        ? [
            {
              label: 'Verbatim',
              submenu: [
                { role: 'about', label: 'Über Verbatim' },
                { type: 'separator' },
                {
                  label: 'Einstellungen…',
                  accelerator: 'CmdOrCtrl+,',
                  click: () => mainWindow?.webContents.send('nav:settings')
                },
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide', label: 'Verbatim ausblenden' },
                { role: 'hideOthers', label: 'Andere ausblenden' },
                { role: 'unhide', label: 'Alle einblenden' },
                { type: 'separator' },
                { role: 'quit', label: 'Verbatim beenden' }
              ]
            }
          ]
        : []),
      {
        label: 'Ablage',
        submenu: [
          {
            label: 'Neuer Call…',
            accelerator: 'CmdOrCtrl+N',
            click: () => mainWindow?.webContents.send('action:new-call')
          },
          {
            label: 'Calls anzeigen',
            accelerator: 'CmdOrCtrl+D',
            click: () => mainWindow?.webContents.send('nav:dashboard')
          },
          {
            label: 'To-Dos anzeigen',
            accelerator: 'CmdOrCtrl+T',
            click: () => mainWindow?.webContents.send('nav:todos')
          },
          { type: 'separator' },
          {
            label: 'Drucken / als PDF sichern…',
            accelerator: 'CmdOrCtrl+P',
            click: () => mainWindow?.webContents.print()
          },
          { type: 'separator' },
          isMac ? { role: 'close', label: 'Fenster schließen' } : { role: 'quit', label: 'Beenden' }
        ]
      },
      {
        label: 'Bearbeiten',
        submenu: [
          { role: 'undo', label: 'Widerrufen' },
          { role: 'redo', label: 'Wiederholen' },
          { type: 'separator' },
          { role: 'cut', label: 'Ausschneiden' },
          { role: 'copy', label: 'Kopieren' },
          { role: 'paste', label: 'Einfügen' },
          { role: 'selectAll', label: 'Alles auswählen' }
        ]
      },
      { label: 'Ansicht', submenu: view },
      {
        label: 'Hilfe',
        submenu: [
          {
            label: 'Kurzbefehle',
            click: () => mainWindow?.webContents.send('help:shortcuts')
          },
          {
            label: 'Datenschutz',
            click: () => mainWindow?.webContents.send('help:gdpr')
          },
          { type: 'separator' },
          {
            label: 'Releases auf GitHub',
            click: () => shell.openExternal('https://github.com/ChrisEdS/verbatim/releases')
          }
        ]
      }
    ])
  );
}

function isAppUrl(url) {
  try {
    const parsed = new URL(url);
    return (
      (parsed.hostname === APP_HOST || parsed.hostname === 'localhost') &&
      parsed.port === String(PORT)
    );
  } catch {
    return false;
  }
}

function createWindow() {
  const icon = appIcon();
  if (process.platform === 'darwin' && icon && app.dock) {
    app.dock.setIcon(icon);
  }
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'Verbatim',
    backgroundColor: '#f4f4f5',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 14 },
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isAppUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  if (process.platform === 'darwin') {
    mainWindow.webContents.on('dom-ready', () => {
      mainWindow?.webContents
        .executeJavaScript('document.documentElement.dataset.frame="mac"')
        .catch(() => {});
    });
  }
  mainWindow.loadURL(`http://${APP_HOST}:${PORT}/`);
}

function createApplicationMenu() {
  installMenu();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    setupUpdater();
    createApplicationMenu();
    app.setAboutPanelOptions({
      applicationName: 'Verbatim',
      applicationVersion: app.getVersion(),
      version: process.arch === 'arm64' ? 'Apple Silicon' : process.arch,
      copyright: 'Lokale Transkription und Action Items'
    });
    try {
      const alreadyRunning = await probeServer();
      if (!alreadyRunning) {
        startServer();
        await waitForServer();
      }
      createWindow();
      if (app.isPackaged && !isMacAdhocSigned()) {
        setTimeout(() => {
          autoUpdater.checkForUpdates().catch(() => undefined);
        }, 8000);
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      const busy = raw.includes('EADDRINUSE');
      dialog.showErrorBox(
        'Verbatim',
        busy
          ? `Port ${PORT} ist schon belegt. Beende den anderen Verbatim- oder Dev-Server und starte die App erneut.`
          : raw
      );
      app.quit();
    }
  });
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (server && !server.killed) server.kill();
});
