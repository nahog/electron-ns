import { app, BrowserWindow, ipcMain, shell } from 'electron';
import * as path from 'path';

// Enable live reload for development
if (process.env.NODE_ENV === 'development') {
  try {
    require('electron-reload')(__dirname, {
      electron: path.join(__dirname, '..', '..', 'node_modules', '.bin', 'electron'),
      hardResetMethod: 'exit'
    });
  } catch (error) {
    console.warn('Could not enable electron-reload:', error instanceof Error ? error.message : String(error));
  }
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
      this.mainWindow.loadFile(path.join(__dirname, '../../renderer/index.html'));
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
    // App info handlers
    ipcMain.handle('app:getVersion', () => {
      return app.getVersion();
    });

    ipcMain.handle('app:getPlatform', () => {
      return process.platform;
    });

    // Import services for IPC handlers
    this.setupSettingsHandlers();
    this.setupDataHandlers();
    this.setupApiHandlers();
    this.setupSyncHandlers();
    this.setupStatsHandlers();
    this.setupUtilsHandlers();
    this.setupRealTimeHandlers();
    this.setupNotificationHandlers();
    this.setupConflictHandlers();
    this.setupDiagnosticHandlers();
    this.setupShellHandlers();
  }

  private setupSettingsHandlers(): void {
    const SettingsManager = require('./services/SettingsManager').SettingsManager;
    const settingsManager = SettingsManager.getInstance();
    
    // Initialize settings manager
    settingsManager.initialize().catch(console.error);

    ipcMain.handle('settings:getSettings', async () => {
      return await settingsManager.getSettings();
    });

    ipcMain.handle('settings:saveSettings', async (_, settings) => {
      try {
        const result = await settingsManager.saveSettings(settings);
        
        // Refresh API services when settings change
        if (result.isValid) {
          // Refresh SyncManager API service
          const { SyncManager } = require('./services/SyncManager');
          const syncManager = SyncManager.getInstance();
          await syncManager.refreshApiService();
        }
        
        return result;
      } catch (error) {
        console.error('IPC: settings:saveSettings error:', error);
        throw error;
      }
    });

    ipcMain.handle('settings:getSetting', async (_, key) => {
      return await settingsManager.getSetting(key);
    });

    ipcMain.handle('settings:setSetting', async (_, key, value) => {
      return await settingsManager.setSetting(key, value);
    });

    ipcMain.handle('settings:encryptCredentials', async (_, credentials) => {
      return await settingsManager.encryptCredentials(credentials);
    });

    ipcMain.handle('settings:decryptCredentials', async () => {
      return await settingsManager.decryptCredentials();
    });

    ipcMain.handle('settings:getUnits', async () => {
      return await settingsManager.getUnits();
    });

    ipcMain.handle('settings:setUnits', async (_, units) => {
      return await settingsManager.setUnits(units);
    });

    ipcMain.handle('settings:getApiEndpoint', async () => {
      return await settingsManager.getApiEndpoint();
    });

    ipcMain.handle('settings:setApiEndpoint', async (_, url) => {
      return await settingsManager.setApiEndpoint(url);
    });

    ipcMain.handle('settings:getSyncInterval', async () => {
      return await settingsManager.getSyncInterval();
    });

    ipcMain.handle('settings:setSyncInterval', async (_, minutes) => {
      return await settingsManager.setSyncInterval(minutes);
    });

    ipcMain.handle('settings:isDevelopmentMode', async () => {
      return await settingsManager.isDevelopmentMode();
    });

    ipcMain.handle('settings:setDevelopmentMode', async (_, enabled) => {
      return await settingsManager.setDevelopmentMode(enabled);
    });

    ipcMain.handle('settings:resetToDefaults', async () => {
      return await settingsManager.resetToDefaults();
    });

    ipcMain.handle('settings:isEncryptionAvailable', () => {
      return settingsManager.isEncryptionAvailable();
    });

    ipcMain.handle('settings:validateSettings', (_, settings) => {
      return settingsManager.validateSettings(settings);
    });

    ipcMain.handle('settings:isConfigured', async () => {
      return await settingsManager.isConfigured();
    });

    ipcMain.handle('settings:exportSettings', async (_, includeSensitive) => {
      return await settingsManager.exportSettings(includeSensitive);
    });

    ipcMain.handle('settings:importSettings', async (_, settings) => {
      return await settingsManager.importSettings(settings);
    });
  }

  private setupDataHandlers(): void {
    const { DataStore } = require('./store/DataStore');
    const dataStore = new DataStore();

    // Initialize data store
    dataStore.initialize().catch(console.error);

    ipcMain.handle('data:getEntries', async (_, dateRange, limit) => {
      return await dataStore.getEntries(dateRange, limit);
    });

    ipcMain.handle('data:getLatestEntry', async () => {
      return await dataStore.getLatestEntry();
    });

    ipcMain.handle('data:getTreatments', async (_, dateRange, eventType) => {
      return await dataStore.getTreatments(dateRange, eventType);
    });

    ipcMain.handle('data:getUnsyncedTreatments', async () => {
      return await dataStore.getUnsyncedTreatments();
    });

    ipcMain.handle('data:getDatabaseStats', async () => {
      return await dataStore.getDatabaseStats();
    });

    ipcMain.handle('data:cleanupOldData', async (_, options) => {
      return await dataStore.cleanupOldData(options);
    });
  }

  private setupApiHandlers(): void {
    const { ApiService } = require('./services/ApiService');
    const { MockApiService } = require('./services/MockApiService');
    const SettingsManager = require('./services/SettingsManager').SettingsManager;
    const settingsManager = SettingsManager.getInstance();

    let apiService: any = null;
    let lastSettings: any = null;

    const getApiService = async () => {
      const settings = await settingsManager.getSettings();
      
      // Check if settings have changed and force re-initialization
      const settingsChanged = !lastSettings || 
        lastSettings.developmentMode !== settings.developmentMode ||
        lastSettings.nightscoutUrl !== settings.nightscoutUrl ||
        lastSettings.apiSecret !== settings.apiSecret;
      
      if (settingsChanged) {
        apiService = null; // Force re-initialization
        lastSettings = { ...settings };
      }
      
      if (settings.developmentMode) {
        if (!apiService || !(apiService instanceof MockApiService)) {
          console.log('Initializing MockApiService for development mode');
          apiService = new MockApiService();
        }
      } else if (settings.nightscoutUrl && settings.apiSecret) {
        if (!apiService || apiService instanceof MockApiService || 
            apiService.getBaseUrl() !== settings.nightscoutUrl) {
          console.log('Initializing ApiService for production mode');
          apiService = new ApiService(settings.nightscoutUrl, settings.apiSecret);
        }
      } else {
        apiService = null;
      }
      
      return apiService;
    };

    ipcMain.handle('api:validateConnection', async () => {
      const service = await getApiService();
      if (!service) {
        return { isConnected: false, lastSync: 0, error: 'API service not configured' };
      }
      return await service.validateConnection();
    });

    ipcMain.handle('api:testAuthentication', async () => {
      const service = await getApiService();
      if (!service) {
        throw new Error('API service not configured');
      }
      return await service.testAuthentication();
    });

    ipcMain.handle('api:getServerStatus', async () => {
      const service = await getApiService();
      if (!service) {
        throw new Error('API service not configured');
      }
      return await service.getServerStatus();
    });

    ipcMain.handle('api:getEntries', async (_, count, dateRange) => {
      const service = await getApiService();
      if (!service) {
        throw new Error('API service not configured');
      }
      return await service.getEntries(count, dateRange);
    });

    ipcMain.handle('api:getTreatments', async (_, dateRange) => {
      const service = await getApiService();
      if (!service) {
        throw new Error('API service not configured');
      }
      return await service.getTreatments(dateRange);
    });

    ipcMain.handle('api:postTreatment', async (_, treatment) => {
      const service = await getApiService();
      if (!service) {
        throw new Error('API service not configured');
      }
      return await service.postTreatment(treatment);
    });
  }

  private setupSyncHandlers(): void {
    const { SyncManager } = require('./services/SyncManager');
    const syncManager = SyncManager.getInstance();

    // Initialize sync manager
    syncManager.initialize().catch(console.error);

    ipcMain.handle('sync:syncData', async () => {
      return await syncManager.syncData();
    });

    ipcMain.handle('sync:startPeriodicSync', async () => {
      return await syncManager.startPeriodicSync();
    });

    ipcMain.handle('sync:stopPeriodicSync', () => {
      return syncManager.stopPeriodicSync();
    });

    ipcMain.handle('sync:syncPendingTreatments', async () => {
      return await syncManager.syncPendingTreatments();
    });

    ipcMain.handle('sync:handleOfflineQueue', async () => {
      return await syncManager.handleOfflineQueue();
    });

    ipcMain.handle('sync:queueTreatment', async (_, treatment) => {
      return await syncManager.queueTreatment(treatment);
    });

    ipcMain.handle('sync:getSyncStatus', () => {
      return syncManager.getSyncStatus();
    });

    ipcMain.handle('sync:getOfflineQueueStatus', async () => {
      return await syncManager.getOfflineQueueStatus();
    });

    ipcMain.handle('sync:forceSync', async () => {
      return await syncManager.forcSync();
    });

    ipcMain.handle('sync:cleanupOldData', async () => {
      return await syncManager.cleanupOldData();
    });

    ipcMain.handle('sync:updateSyncConfig', (_, config) => {
      return syncManager.updateSyncConfig(config);
    });
  }

  private setupStatsHandlers(): void {
    const { StatisticsService } = require('./services/StatisticsService');
    const { DataStore } = require('./store/DataStore');
    
    const dataStore = new DataStore();
    dataStore.initialize().catch(console.error);

    // Statistics calculation handlers
    ipcMain.handle('stats:calculateStats', async (_, entries, periodHours, units) => {
      const statsService = new StatisticsService();
      
      // Update config for units if needed
      if (units === 'mmol/L') {
        const config = statsService.getConfigForUnits('mmol/L');
        statsService.updateConfig(config);
      }
      
      return statsService.calculateStats(entries, periodHours);
    });

    ipcMain.handle('stats:getDailyStats', async (_, date, units) => {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const entries = await dataStore.getEntries({ start: startOfDay, end: endOfDay });
      
      const statsService = new StatisticsService();
      if (units === 'mmol/L') {
        const config = statsService.getConfigForUnits('mmol/L');
        statsService.updateConfig(config);
      }
      
      return statsService.calculateStats(entries, 24);
    });

    ipcMain.handle('stats:getWeeklyStats', async (_, startDate, units) => {
      const endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 7);
      
      const entries = await dataStore.getEntries({ start: startDate, end: endDate });
      
      const statsService = new StatisticsService();
      if (units === 'mmol/L') {
        const config = statsService.getConfigForUnits('mmol/L');
        statsService.updateConfig(config);
      }
      
      return statsService.calculateWeeklyStats(entries);
    });

    ipcMain.handle('stats:calculateDailyStats', async (_, days, units) => {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - days);
      
      const entries = await dataStore.getEntries({ start: startDate, end: endDate });
      
      const statsService = new StatisticsService();
      if (units === 'mmol/L') {
        const config = statsService.getConfigForUnits('mmol/L');
        statsService.updateConfig(config);
      }
      
      return statsService.calculateDailyStats(entries, days);
    });

    ipcMain.handle('stats:updateConfig', (_, config) => {
      // This will be handled per-request since StatisticsService is stateless
      return { success: true };
    });
  }

  private setupUtilsHandlers(): void {
    const { UnitsConverter } = require('./utils/UnitsConverter');
    const { validateGlucoseEntry, validateTreatment } = require('./utils/validation');

    ipcMain.handle('utils:convertUnits', (_, value, fromUnits, toUnits) => {
      if (fromUnits === toUnits) return value;
      if (fromUnits === 'mg/dL' && toUnits === 'mmol/L') {
        return UnitsConverter.mgdlToMmol(value);
      }
      if (fromUnits === 'mmol/L' && toUnits === 'mg/dL') {
        return UnitsConverter.mmolToMgdl(value);
      }
      return value;
    });

    ipcMain.handle('utils:formatGlucose', (_, value, units) => {
      return UnitsConverter.formatGlucose(value, units);
    });

    ipcMain.handle('utils:validateGlucoseEntry', (_, entry) => {
      return validateGlucoseEntry(entry);
    });

    ipcMain.handle('utils:validateTreatment', (_, treatment) => {
      return validateTreatment(treatment);
    });
  }

  private setupRealTimeHandlers(): void {
    const { RealTimeDataService } = require('./services/RealTimeDataService');
    const realTimeService = RealTimeDataService.getInstance();

    // Initialize real-time service
    realTimeService.initialize().catch(console.error);

    ipcMain.handle('realtime:start', () => {
      realTimeService.start();
      return { success: true };
    });

    ipcMain.handle('realtime:stop', () => {
      realTimeService.stop();
      return { success: true };
    });

    ipcMain.handle('realtime:forceRefresh', async () => {
      await realTimeService.forceRefresh();
      return { success: true };
    });

    ipcMain.handle('realtime:getStatus', () => {
      return realTimeService.getStatus();
    });

    ipcMain.handle('realtime:getConfig', () => {
      return realTimeService.getConfig();
    });

    ipcMain.handle('realtime:updateConfig', (_, config) => {
      realTimeService.updateConfig(config);
      return { success: true };
    });

    ipcMain.handle('realtime:setAdaptivePolling', (_, enabled) => {
      realTimeService.setAdaptivePolling(enabled);
      return { success: true };
    });

    ipcMain.handle('realtime:setDataFreshnessThreshold', (_, minutes) => {
      realTimeService.setDataFreshnessThreshold(minutes);
      return { success: true };
    });

    // Set up data update forwarding to renderer
    realTimeService.on('dataUpdate', (event: any) => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('realtime:dataUpdate', event);
      }
    });
  }

  private setupNotificationHandlers(): void {
    const { NotificationService } = require('./services/NotificationService');
    const notificationService = NotificationService.getInstance();

    // Initialize notification service
    notificationService.initialize();

    ipcMain.handle('notifications:getConfig', () => {
      return notificationService.getConfig();
    });

    ipcMain.handle('notifications:updateConfig', (_, config) => {
      notificationService.updateConfig(config);
      return { success: true };
    });

    ipcMain.handle('notifications:getHistory', (_, limit) => {
      return notificationService.getHistory(limit);
    });

    ipcMain.handle('notifications:clearHistory', () => {
      notificationService.clearHistory();
      return { success: true };
    });

    ipcMain.handle('notifications:getUnreadCount', () => {
      return notificationService.getUnreadCount();
    });

    // Forward notifications to renderer
    notificationService.on('notification', (notification: any) => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('notification:received', notification);
      }
    });
  }

  private setupConflictHandlers(): void {
    const { SyncConflictResolver } = require('./services/SyncConflictResolver');
    const conflictResolver = SyncConflictResolver.getInstance();

    ipcMain.handle('conflicts:getPendingConflicts', () => {
      return conflictResolver.getPendingConflicts();
    });

    ipcMain.handle('conflicts:getConflict', (_, id) => {
      return conflictResolver.getConflict(id);
    });

    ipcMain.handle('conflicts:resolveConflict', (_, conflictId, resolvedData) => {
      return conflictResolver.manuallyResolveConflict(conflictId, resolvedData);
    });

    ipcMain.handle('conflicts:setDefaultStrategy', (_, strategy) => {
      conflictResolver.setDefaultStrategy(strategy);
      return { success: true };
    });

    ipcMain.handle('conflicts:getDefaultStrategy', () => {
      return conflictResolver.getDefaultStrategy();
    });

    ipcMain.handle('conflicts:clearPendingConflicts', () => {
      conflictResolver.clearPendingConflicts();
      return { success: true };
    });
  }

  private setupDiagnosticHandlers(): void {
    const { DiagnosticService } = require('./services/DiagnosticService');
    const diagnosticService = DiagnosticService.getInstance();

    ipcMain.handle('diagnostics:runDiagnostics', async () => {
      return await diagnosticService.runDiagnostics();
    });

    ipcMain.handle('diagnostics:testConnection', async (_, url, timeout) => {
      return await diagnosticService.testConnection(url, timeout);
    });

    ipcMain.handle('diagnostics:getSystemInfo', async () => {
      return await diagnosticService.getSystemInfo();
    });

    ipcMain.handle('diagnostics:getLogs', (_, limit, level) => {
      return diagnosticService.getLogs(limit, level);
    });

    ipcMain.handle('diagnostics:clearLogs', () => {
      diagnosticService.clearLogs();
      return { success: true };
    });

    ipcMain.handle('diagnostics:reportError', async (_, errorReport) => {
      await diagnosticService.reportError(errorReport);
      return { success: true };
    });

    ipcMain.handle('diagnostics:getErrorReports', async (_, limit) => {
      return await diagnosticService.getErrorReports(limit);
    });

    ipcMain.handle('diagnostics:clearErrorReports', async () => {
      await diagnosticService.clearErrorReports();
      return { success: true };
    });
  }

  private setupShellHandlers(): void {
    ipcMain.handle('shell:openExternal', async (_, url) => {
      await shell.openExternal(url);
      return { success: true };
    });
  }

}

// Initialize the application
new App();