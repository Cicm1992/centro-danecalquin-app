const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');
const log = require('electron-log');
const { autoUpdater } = require('electron-updater');

let mainWindow;
let updateDownloaded = false;

log.transports.file.level = 'info';
autoUpdater.logger = log;
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on('checking-for-update', () => {
  log.info('Buscando actualizaciones...');
});

autoUpdater.on('update-available', (info) => {
  log.info('Actualización disponible:', info?.version || info);
  if (mainWindow && !mainWindow.isDestroyed()) {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Actualización disponible',
      message: 'Se encontró una nueva versión y comenzará a descargarse automáticamente.',
      detail: info?.version ? `Nueva versión: ${info.version}` : 'La descarga comenzará en segundo plano.',
      buttons: ['Entendido']
    }).catch(() => {});
  }
});

autoUpdater.on('update-not-available', (info) => {
  log.info('No hay actualizaciones disponibles:', info?.version || info);
});

autoUpdater.on('error', (err) => {
  log.error('Error en autoUpdater:', err);
  if (mainWindow && !mainWindow.isDestroyed()) {
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Actualización',
      message: 'No se pudo comprobar o descargar la actualización.',
      detail: String(err == null ? '' : err)
    }).catch(() => {});
  }
});

autoUpdater.on('download-progress', (progress) => {
  const percent = Math.round(progress?.percent || 0);
  log.info(`Descargando actualización: ${percent}%`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setProgressBar(percent / 100);
  }
});

autoUpdater.on('update-downloaded', async (info) => {
  updateDownloaded = true;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setProgressBar(-1);
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Actualización lista',
      message: 'La actualización ya se descargó.',
      detail: info?.version
        ? `Versión ${info.version} lista para instalar. Reinicia la app para completar la actualización.`
        : 'Reinicia la app para completar la actualización.',
      buttons: ['Reiniciar ahora', 'Más tarde'],
      defaultId: 0,
      cancelId: 1
    }).catch(() => ({ response: 1 }));

    if (result.response === 0) {
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
    }
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 860,
    minHeight: 620,
    title: 'Centro Danecalquin',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#f5f7fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch((err) => {
        log.error('No se pudo iniciar la búsqueda de actualizaciones:', err);
      });
    }, 2500);
  });

  mainWindow.loadFile(path.join(__dirname, 'app', 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (updateDownloaded) {
    log.info('Cerrando aplicación para instalar actualización descargada.');
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
