const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 680,
    title: 'AI 團隊辦公室 — Lobster Office AI',
    backgroundColor: '#090c18',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'icons', 'icon-512.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // Allows direct browser API calls to independent AI providers (e.g., Manus/Grok) without desktop CORS friction
    },
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // Open official AI registration links in the user's system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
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
