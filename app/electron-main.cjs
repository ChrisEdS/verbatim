const { app, BrowserWindow, Menu, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'CallSummarizer Desktop – KI Transkription & Action Items',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 14 },
    backgroundColor: '#090a0f',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'electron-preload.cjs')
    }
  });

  const distPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadFile(path.join(__dirname, 'index.html'));
  }

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  createApplicationMenu();
}

function createApplicationMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac ? [{
      label: 'CallSummarizer',
      submenu: [
        { role: 'about', label: 'Über CallSummarizer Desktop' },
        { type: 'separator' },
        { label: 'Einstellungen…', accelerator: 'CmdOrCtrl+,', click: () => mainWindow?.webContents.send('nav:settings') },
        { label: 'Google CLI Authentifizierung…', accelerator: 'CmdOrCtrl+G', click: () => mainWindow?.webContents.send('auth:google-cli') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'CallSummarizer ausblenden' },
        { role: 'hideOthers', label: 'Andere ausblenden' },
        { role: 'unhide', label: 'Alle einblenden' },
        { type: 'separator' },
        { role: 'quit', label: 'CallSummarizer beenden' }
      ]
    }] : []),
    {
      label: 'Ablage',
      submenu: [
        { label: 'Neuer Call erfassen…', accelerator: 'CmdOrCtrl+N', click: () => mainWindow?.webContents.send('action:new-call') },
        { label: 'Dashboard anzeigen', accelerator: 'CmdOrCtrl+D', click: () => mainWindow?.webContents.send('nav:dashboard') },
        { label: 'Meine To-Dos anzeigen', accelerator: 'CmdOrCtrl+T', click: () => mainWindow?.webContents.send('nav:todos') },
        { type: 'separator' },
        { label: 'Zusammenfassung drucken / PDF exportieren…', accelerator: 'CmdOrCtrl+P', click: () => mainWindow?.webContents.print() },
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
    {
      label: 'Google CLI',
      submenu: [
        { label: 'Google CLI Status prüfen…', accelerator: 'CmdOrCtrl+G', click: () => mainWindow?.webContents.send('auth:google-cli') },
        { label: 'Token verifizieren / Neu verbinden', click: () => mainWindow?.webContents.send('auth:google-cli-test') },
        { label: 'Gemini 1.5 Pro Modell aktivieren', click: () => mainWindow?.webContents.send('model:gemini-pro') }
      ]
    },
    {
      label: 'Ansicht',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { role: 'forceReload', label: 'Vollständig neu laden' },
        { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge umschalten' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Normalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbildmodus umschalten' }
      ]
    },
    {
      label: 'Hilfe',
      submenu: [
        {
          label: 'Dokumentation & Kurzbefehle',
          click: () => mainWindow?.webContents.send('help:shortcuts')
        },
        {
          label: 'DSGVO & EU-Datenschutzbericht',
          click: () => mainWindow?.webContents.send('help:gdpr')
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
