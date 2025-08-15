import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';

// Enable live reload for development
if (process.env.NODE_ENV === 'development') {
  require('electron-reload')(__dirname, {
    electron: path.join(__dirname, '..', 'node_modules', '.bin', 'electron'),
    hardResetMethod: 'exit'
  });
}

class App {
  private mainWindow: BrowserWindow | null = null;

  constructor() {
    this.initializeApp();
  }

  private initializeApp(): void {
    // Handle app ready
    app.whenReady().then(() => {
      this.createMainWindow();
      this.setupIpcHandlers();
    });

    // Handle window closed
    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    // Handle app activate (macOS)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createMainWindow();
      }
    });
  }

  private createMainWindow(): void {
    this.mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600,
      webPreferences: {
        // Security: Enable context isolation (required for secure IPC)
        contextIsolation: true,
        // Security: Disable node integration in renderer process
        nodeIntegration: false,
        // Security: Remote module is disabled by default in newer Electron versions
        // Security: Disable web security only in development
        webSecurity: process.env.NODE_ENV !== 'development',
        // Security: Disable node integration in worker threads
        nodeIntegrationInWorker: false,
        // Security: Disable node integration in sub frames
        nodeIntegrationInSubFrames: false,
        // Security: Enable sandbox mode for additional security
        sandbox: false, // Disabled for now, will enable in production
        // Preload script for secure IPC communication
        preload: path.join(__dirname, 'preload.js'),
        // Security: Disable experimental features
        experimentalFeatures: false,
        // Security: Disable blinking features
        enableBlinkFeatures: '',
        // Security: Disable web security features that could be exploited
        allowRunningInsecureContent: false,
        // Security: Disable plugins
        plugins: false
      },
      // icon: path.join(__dirname, '../../assets/icon.png'), // TODO: Add application icon
      show: false, // Don't show until ready
      titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default'
    });

    // Load the renderer
    const isDev = process.env.NODE_ENV === 'development';
    if (isDev) {
      this.mainWindow.loadURL('http://localhost:3000');
      this.mainWindow.webContents.openDevTools();
    } else {
      this.mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    // Show window when ready
    this.mainWindow.once('ready-to-show', () => {
      this.mainWindow?.show();
    });

    // Handle window closed
    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });
  }

  private setupIpcHandlers(): void {
    // Placeholder for IPC handlers - will be implemented in later tasks
    ipcMain.handle('app:getVersion', () => {
      return app.getVersion();
    });

    ipcMain.handle('app:getPlatform', () => {
      return process.platform;
    });
  }
}

// Initialize the application
new App();