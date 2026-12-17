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

  // Handle OAuth popup inside Electron for 1-click Google->OpenRouter free login; open external docs in default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://openrouter.ai/auth')) {
      const authWin = new BrowserWindow({
        width: 540,
        height: 740,
        parent: win,
        modal: true,
        title: 'Google 帳號一鍵授權 — Lobster Office AI',
        backgroundColor: '#090c18',
        autoHideMenuBar: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      const handleCallbackUrl = (targetUrl) => {
        try {
          const parsed = new URL(targetUrl);
          const code = parsed.searchParams.get('code');
          if (code && parsed.hostname.endsWith('github.io')) {
            win.webContents
              .executeJavaScript(
                `window.dispatchEvent(new CustomEvent('lobster-oauth-code', { detail: ${JSON.stringify(code)} }))`,
              )
              .catch(() => {});
            authWin.close();
            return true;
          }
        } catch {
          // ignore invalid URL
        }
        return false;
      };

      authWin.webContents.on('will-redirect', (event, redirectUrl) => {
        if (handleCallbackUrl(redirectUrl)) event.preventDefault();
      });
      authWin.webContents.on('will-navigate', (event, navUrl) => {
        if (handleCallbackUrl(navUrl)) event.preventDefault();
      });
      authWin.loadURL(url);
      return { action: 'deny' };
    }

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
