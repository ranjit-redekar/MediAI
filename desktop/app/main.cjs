const { app, BrowserWindow, Menu, dialog, net, protocol, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveAsset, destination } = require('./navigation.cjs');
const root = path.join(__dirname, 'renderer');
const smoke = process.argv.includes('--mediai-smoke');
app.setName('MediAI');
if (smoke)
  app.setPath('userData', require('node:fs').mkdtempSync(path.join(app.getPath('temp'), 'mediai-test-')));
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mediai',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

async function handleRequest(request) {
  try {
    const file = resolveAsset(request.url, root);
    if (!file || request.method !== 'GET') return new Response(null, { status: 403 });
    const response = await net.fetch(pathToFileURL(file).href);
    if (file !== path.join(root, 'index.html')) return response;
    const headers = new Headers(response.headers);
    headers.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: https:",
        "font-src 'self' https://fonts.gstatic.com",
        "connect-src 'self' https: wss: http://127.0.0.1:* ws://127.0.0.1:*",
        "object-src 'none'",
        "frame-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join('; '),
    );
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(response.body, { headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

async function openExternal(win, raw) {
  const kind = destination(raw);
  if (kind !== 'browser' && kind !== 'contact') return;
  const host =
    kind === 'browser' ? new URL(raw).host : raw.startsWith('tel:') ? 'your calling app' : 'your email app';
  const answer = await dialog.showMessageBox(win, {
    type: 'question',
    message: 'Open ' + host + '?',
    detail: 'This will leave MediAI and open the link in your default application.',
    buttons: ['Cancel', 'Open'],
    defaultId: 0,
    cancelId: 0,
  });
  if (answer.response === 1)
    await shell.openExternal(raw).catch(() => dialog.showErrorBox('MediAI', 'Unable to open the link.'));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 860,
    minHeight: 620,
    show: false,
    title: 'MediAI',
    backgroundColor: '#e7ebf3',
    icon: path.join(root, 'desktop.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
    },
  });
  const contents = win.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    void openExternal(win, url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (destination(url) === 'app') return;
    event.preventDefault();
    void openExternal(win, url);
  });
  contents.on('will-redirect', (event, url) => {
    if (destination(url) !== 'app') event.preventDefault();
  });
  win.once('ready-to-show', () => {
    if (!smoke) win.show();
  });
  if (smoke) {
    const timeout = setTimeout(() => app.exit(1), 20000);
    const mounted = new Promise((resolve) => {
      contents.on('console-message', (details) => {
        if (details.level === 'error') console.error(details.message);
        if (details.message === 'MediAI login mounted') resolve();
      });
    });
    Promise.all([mounted, win.loadURL('mediai://app/login?desktop-smoke')])
      .then(() => {
        clearTimeout(timeout);
        console.log('MediAI packaged renderer mounted');
        app.exit(0);
      })
      .catch(() => app.exit(1));
    return;
  }
  win.loadURL('mediai://app/').catch(() => {
    dialog.showErrorBox('MediAI', 'Could not open the bundled application.');
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) createWindow();
    else {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    protocol.handle('mediai', handleRequest);
    const mac = process.platform === 'darwin';
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(mac ? [{ role: 'appMenu' }] : []),
        { label: 'File', submenu: [{ role: mac ? 'close' : 'quit' }] },
        { role: 'editMenu' },
        {
          label: 'Navigate',
          submenu: [
            {
              label: 'Back',
              accelerator: mac ? 'Cmd+[' : 'Alt+Left',
              click: (_, win) => win?.webContents.navigationHistory.goBack(),
            },
            {
              label: 'Forward',
              accelerator: mac ? 'Cmd+]' : 'Alt+Right',
              click: (_, win) => win?.webContents.navigationHistory.goForward(),
            },
          ],
        },
        {
          label: 'View',
          submenu: [
            { role: 'reload' },
            { type: 'separator' },
            { role: 'resetZoom' },
            { role: 'zoomIn' },
            { role: 'zoomOut' },
            { role: 'togglefullscreen' },
          ],
        },
        { role: 'windowMenu' },
      ]),
    );
    createWindow();
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
