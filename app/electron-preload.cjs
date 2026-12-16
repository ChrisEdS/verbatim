const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  onNav: callback => {
    ipcRenderer.on('nav:settings', () => callback('settings'));
    ipcRenderer.on('nav:dashboard', () => callback('dashboard'));
    ipcRenderer.on('nav:todos', () => callback('todos'));
  },
  onAction: callback => {
    const bind = (channel, action) => {
      ipcRenderer.on(channel, () => callback(action));
    };
    bind('action:new-call', 'new-call');
    bind('help:shortcuts', 'shortcuts');
    bind('help:gdpr', 'gdpr');
    bind('auth:google-cli', 'google-cli');
    bind('auth:google-cli-test', 'google-cli');
    bind('model:gemini-pro', 'settings');
  }
});