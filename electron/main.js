const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let serverProcess;

// Comprobar si NUESTRO servidor responde en el puerto (no otro programa que use el mismo puerto)
function isServerRunning(port) {
  return new Promise((resolve) => {
    const req = require('http').get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve(res.statusCode === 200 && body.includes('"ok":true')));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// Iniciar el servidor Express
async function startServer() {
  const port = process.env.PORT || '3000';
  if (await isServerRunning(port)) {
    console.log(`Ya hay un servidor en el puerto ${port}, se reutiliza.`);
    return;
  }
  return new Promise((resolve, reject) => {
    // Determinar la ruta correcta según si está empaquetado o no
    let appPath, serverPath;
    
    if (app.isPackaged) {
      // En producción (asar: false): los archivos están en resources/app
      appPath = path.join(process.resourcesPath, 'app');
      serverPath = path.join(appPath, 'server', 'index.js');
    } else {
      // En desarrollo
      appPath = path.join(__dirname, '..');
      serverPath = path.join(appPath, 'server', 'index.js');
    }

    console.log('Iniciando servidor desde:', serverPath);
    console.log('Working directory:', appPath);
    
    // Usar el Node integrado en Electron: la PC no necesita tener Node.js instalado
    serverProcess = spawn(process.execPath, [serverPath], {
      cwd: appPath,
      windowsHide: true,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        NODE_NO_WARNINGS: '1',
        // Base de datos SQLite en la carpeta de datos del usuario (%APPDATA%\sistema-inventario-pos).
        // Se conserva al actualizar o reinstalar el programa.
        DB_FILE: process.env.DB_FILE || path.join(app.getPath('userData'), 'datos', 'inventario.db'),
        // JWT_SECRET no se fija aquí: el servidor genera uno aleatorio por instalación
        JWT_EXPIRES: process.env.JWT_EXPIRES || '12h',
        TZ_OFFSET: process.env.TZ_OFFSET || '-05:00',
        PORT: process.env.PORT || '3000'
      }
    });

    let errorOutput = '';
    let settled = false;
    const finish = (fn, value) => { if (!settled) { settled = true; fn(value); } };

    serverProcess.stdout.on('data', (data) => console.log(`Servidor: ${data}`));
    serverProcess.stderr.on('data', (data) => {
      errorOutput += data.toString();
      console.error(`Error servidor: ${data}`);
    });
    serverProcess.on('error', (error) => finish(reject, error));
    serverProcess.on('close', (code) => {
      console.log(`Servidor cerrado con código: ${code}`);
      finish(reject, new Error(errorOutput.trim().split('\n').slice(-3).join('\n') || `El servidor se cerró (código ${code})`));
    });

    // Consultar hasta que el servidor responda (máximo 60 s: el antivirus puede demorar el primer inicio)
    const startedAt = Date.now();
    (async function poll() {
      while (!settled) {
        if (await isServerRunning(port)) return finish(resolve);
        if (Date.now() - startedAt > 60000) return finish(reject, new Error('El servidor tardó demasiado en iniciar.'));
        await new Promise((r) => setTimeout(r, 300));
      }
    })();
  });
}

// Pantalla de carga: aparece al instante para que se note que la app está abriendo
let splashWindow;
function createSplash() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 260,
    frame: false,
    resizable: false,
    center: true,
    show: true,
    backgroundColor: '#1e293b',
    icon: path.join(__dirname, '..', 'public', 'img', 'icon.png'),
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;
      background:#1e293b;color:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;user-select:none}
    h1{font-size:20px;margin:0 0 6px} p{margin:0;color:#94a3b8;font-size:13px}
    .s{width:36px;height:36px;border:4px solid #334155;border-top-color:#3b82f6;border-radius:50%;
      animation:r 1s linear infinite;margin-bottom:20px} @keyframes r{to{transform:rotate(360deg)}}
  </style></head><body><div class="s"></div><h1>Sistema de Inventario</h1><p>Iniciando, por favor espera...</p></body></html>`;
  splashWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

// Crear ventana de la aplicación
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    icon: path.join(__dirname, '..', 'public', 'img', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false
    },
    autoHideMenuBar: false,
    show: false, // se muestra cuando la página termina de cargar (ver ready-to-show)
    title: 'Sistema de Inventario y Ventas'
  });

  // Crear menú simple
  const menuTemplate = [
    {
      label: 'Archivo',
      submenu: [
        {
          label: 'Recargar',
          accelerator: 'F5',
          click: () => mainWindow.reload()
        },
        { type: 'separator' },
        {
          label: 'Salir',
          accelerator: 'Alt+F4',
          click: () => app.quit()
        }
      ]
    },
    {
      label: 'Ver',
      submenu: [
        {
          label: 'Pantalla completa',
          accelerator: 'F11',
          click: () => {
            mainWindow.setFullScreen(!mainWindow.isFullScreen());
          }
        },
        {
          label: 'Herramientas de desarrollo',
          accelerator: 'F12',
          click: () => mainWindow.webContents.toggleDevTools()
        }
      ]
    },
    {
      label: 'Ayuda',
      submenu: [
        {
          label: 'Acerca de',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Acerca de',
              message: 'Sistema de Inventario y Ventas',
              detail: 'Versión 1.0.0\n\nSistema completo de gestión de inventario y punto de venta para bodegas y minimarkets.'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);

  // Cargar la aplicación
  mainWindow.loadURL('http://localhost:3000');

  // Eventos de la ventana
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Mostrar mensaje cuando la página cargue
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.executeJavaScript(`
      console.log('Sistema de Inventario cargado en modo escritorio');
    `);
  });
}

// Cuando Electron esté listo
// Una sola instancia: un segundo doble clic solo trae la ventana al frente
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = mainWindow || splashWindow;
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    createSplash();
    try {
      console.log('Iniciando servidor...');
      await startServer();
      console.log('Servidor iniciado, creando ventana...');
      createWindow();
      mainWindow.once('ready-to-show', () => {
        mainWindow.show();
        if (splashWindow) { splashWindow.close(); splashWindow = null; }
      });
    } catch (error) {
      console.error('Error al iniciar la aplicación:', error);
      const { dialog } = require('electron');
      if (splashWindow) { splashWindow.close(); splashWindow = null; }
      dialog.showErrorBox('No se pudo iniciar el sistema',
        `Ocurrió un problema al iniciar el servidor interno.\n\n${error.message}\n\nCierra el programa y vuelve a abrirlo. Si el problema continúa, reinicia la PC.`);
      app.quit();
    }
  });
}

// Cerrar el servidor cuando se cierre la app
app.on('before-quit', () => {
  if (serverProcess) {
    console.log('Cerrando servidor...');
    serverProcess.kill();
  }
});

// Salir cuando todas las ventanas estén cerradas (excepto en macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// En macOS, recrear ventana cuando se hace clic en el dock
app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
  console.error('Error no capturado:', error);
});
