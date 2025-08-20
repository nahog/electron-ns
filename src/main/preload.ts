import { contextBridge, ipcRenderer } from 'electron';
import { GlucoseEntry, Treatment, AppSettings, ConnectionStatus } from '../shared/types';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // App info
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getPlatform: () => ipcRenderer.invoke('app:getPlatform'),

  // Settings management
  settings: {
    getSettings: () => ipcRenderer.invoke('settings:getSettings'),
    saveSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:saveSettings', settings),
    getSetting: (key: keyof AppSettings) => ipcRenderer.invoke('settings:getSetting', key),
    setSetting: (key: keyof AppSettings, value: any) => ipcRenderer.invoke('settings:setSetting', key, value),
    encryptCredentials: (credentials: { nightscoutUrl: string; apiSecret: string }) => 
      ipcRenderer.invoke('settings:encryptCredentials', credentials),
    decryptCredentials: () => ipcRenderer.invoke('settings:decryptCredentials'),
    getUnits: () => ipcRenderer.invoke('settings:getUnits'),
    setUnits: (units: 'mg/dL' | 'mmol/L') => ipcRenderer.invoke('settings:setUnits', units),
    getApiEndpoint: () => ipcRenderer.invoke('settings:getApiEndpoint'),
    setApiEndpoint: (url: string) => ipcRenderer.invoke('settings:setApiEndpoint', url),
    getSyncInterval: () => ipcRenderer.invoke('settings:getSyncInterval'),
    setSyncInterval: (minutes: number) => ipcRenderer.invoke('settings:setSyncInterval', minutes),
    isDevelopmentMode: () => ipcRenderer.invoke('settings:isDevelopmentMode'),
    setDevelopmentMode: (enabled: boolean) => ipcRenderer.invoke('settings:setDevelopmentMode', enabled),
    resetToDefaults: () => ipcRenderer.invoke('settings:resetToDefaults'),
    isEncryptionAvailable: () => ipcRenderer.invoke('settings:isEncryptionAvailable'),
    validateSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:validateSettings', settings),
    isConfigured: () => ipcRenderer.invoke('settings:isConfigured'),
    exportSettings: (includeSensitive?: boolean) => ipcRenderer.invoke('settings:exportSettings', includeSensitive),
    importSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:importSettings', settings)
  },

  // Data operations
  data: {
    getEntries: (dateRange?: { start: Date; end: Date }, limit?: number) => 
      ipcRenderer.invoke('data:getEntries', dateRange, limit),
    getLatestEntry: () => ipcRenderer.invoke('data:getLatestEntry'),
    getTreatments: (dateRange?: { start: Date; end: Date }, eventType?: string) => 
      ipcRenderer.invoke('data:getTreatments', dateRange, eventType),
    getUnsyncedTreatments: () => ipcRenderer.invoke('data:getUnsyncedTreatments'),
    getDatabaseStats: () => ipcRenderer.invoke('data:getDatabaseStats'),
    cleanupOldData: (options: { retentionHours: number; maxEntries?: number }) => 
      ipcRenderer.invoke('data:cleanupOldData', options)
  },

  // API operations
  api: {
    validateConnection: () => ipcRenderer.invoke('api:validateConnection'),
    testAuthentication: () => ipcRenderer.invoke('api:testAuthentication'),
    getServerStatus: () => ipcRenderer.invoke('api:getServerStatus'),
    getEntries: (count?: number, dateRange?: { start: Date; end: Date }) => 
      ipcRenderer.invoke('api:getEntries', count, dateRange),
    getTreatments: (dateRange?: { start: Date; end: Date }) => 
      ipcRenderer.invoke('api:getTreatments', dateRange),
    postTreatment: (treatment: Omit<Treatment, '_id' | 'synced'>) => 
      ipcRenderer.invoke('api:postTreatment', treatment)
  },

  // Sync operations
  sync: {
    syncData: () => ipcRenderer.invoke('sync:syncData'),
    startPeriodicSync: () => ipcRenderer.invoke('sync:startPeriodicSync'),
    stopPeriodicSync: () => ipcRenderer.invoke('sync:stopPeriodicSync'),
    syncPendingTreatments: () => ipcRenderer.invoke('sync:syncPendingTreatments'),
    handleOfflineQueue: () => ipcRenderer.invoke('sync:handleOfflineQueue'),
    queueTreatment: (treatment: Omit<Treatment, '_id' | 'synced'>) => 
      ipcRenderer.invoke('sync:queueTreatment', treatment),
    getSyncStatus: () => ipcRenderer.invoke('sync:getSyncStatus'),
    getOfflineQueueStatus: () => ipcRenderer.invoke('sync:getOfflineQueueStatus'),
    forceSync: () => ipcRenderer.invoke('sync:forceSync'),
    cleanupOldData: () => ipcRenderer.invoke('sync:cleanupOldData'),
    updateSyncConfig: (config: any) => ipcRenderer.invoke('sync:updateSyncConfig', config)
  },

  // Statistics operations
  stats: {
    calculateStats: (entries: GlucoseEntry[], periodHours?: number, units?: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('stats:calculateStats', entries, periodHours, units),
    getDailyStats: (date: Date, units: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('stats:getDailyStats', date, units),
    getWeeklyStats: (startDate: Date, units: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('stats:getWeeklyStats', startDate, units),
    calculateDailyStats: (days: number, units: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('stats:calculateDailyStats', days, units),
    updateConfig: (config: any) => ipcRenderer.invoke('stats:updateConfig', config)
  },

  // Utility operations
  utils: {
    convertUnits: (value: number, fromUnits: 'mg/dL' | 'mmol/L', toUnits: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('utils:convertUnits', value, fromUnits, toUnits),
    formatGlucose: (value: number, units: 'mg/dL' | 'mmol/L') => 
      ipcRenderer.invoke('utils:formatGlucose', value, units),
    validateGlucoseEntry: (entry: any) => ipcRenderer.invoke('utils:validateGlucoseEntry', entry),
    validateTreatment: (treatment: any) => ipcRenderer.invoke('utils:validateTreatment', treatment)
  },

  // Real-time data operations
  realtime: {
    start: () => ipcRenderer.invoke('realtime:start'),
    stop: () => ipcRenderer.invoke('realtime:stop'),
    forceRefresh: () => ipcRenderer.invoke('realtime:forceRefresh'),
    getStatus: () => ipcRenderer.invoke('realtime:getStatus'),
    getConfig: () => ipcRenderer.invoke('realtime:getConfig'),
    updateConfig: (config: any) => ipcRenderer.invoke('realtime:updateConfig', config),
    setAdaptivePolling: (enabled: boolean) => ipcRenderer.invoke('realtime:setAdaptivePolling', enabled),
    setDataFreshnessThreshold: (minutes: number) => ipcRenderer.invoke('realtime:setDataFreshnessThreshold', minutes),
    
    // Event listeners for real-time updates
    onDataUpdate: (callback: (event: any) => void) => {
      ipcRenderer.on('realtime:dataUpdate', (_, event) => callback(event));
    },
    removeDataUpdateListener: (callback: (event: any) => void) => {
      ipcRenderer.removeListener('realtime:dataUpdate', callback);
    }
  },

  // Notification operations
  notifications: {
    getConfig: () => ipcRenderer.invoke('notifications:getConfig'),
    updateConfig: (config: any) => ipcRenderer.invoke('notifications:updateConfig', config),
    getHistory: (limit?: number) => ipcRenderer.invoke('notifications:getHistory', limit),
    clearHistory: () => ipcRenderer.invoke('notifications:clearHistory'),
    getUnreadCount: () => ipcRenderer.invoke('notifications:getUnreadCount'),
    
    // Event listeners for notifications
    onNotification: (callback: (notification: any) => void) => {
      ipcRenderer.on('notification:received', (_, notification) => callback(notification));
    },
    removeNotificationListener: (callback: (notification: any) => void) => {
      ipcRenderer.removeListener('notification:received', callback);
    }
  },

  // Conflict resolution operations
  conflicts: {
    getPendingConflicts: () => ipcRenderer.invoke('conflicts:getPendingConflicts'),
    getConflict: (id: string) => ipcRenderer.invoke('conflicts:getConflict', id),
    resolveConflict: (conflictId: string, resolvedData: any) => 
      ipcRenderer.invoke('conflicts:resolveConflict', conflictId, resolvedData),
    setDefaultStrategy: (strategy: string) => ipcRenderer.invoke('conflicts:setDefaultStrategy', strategy),
    getDefaultStrategy: () => ipcRenderer.invoke('conflicts:getDefaultStrategy'),
    clearPendingConflicts: () => ipcRenderer.invoke('conflicts:clearPendingConflicts')
  },

  // Diagnostic operations
  diagnostics: {
    runDiagnostics: () => ipcRenderer.invoke('diagnostics:runDiagnostics'),
    testConnection: (url: string, timeout?: number) => 
      ipcRenderer.invoke('diagnostics:testConnection', url, timeout),
    getSystemInfo: () => ipcRenderer.invoke('diagnostics:getSystemInfo'),
    getLogs: (limit?: number, level?: string) => 
      ipcRenderer.invoke('diagnostics:getLogs', limit, level),
    clearLogs: () => ipcRenderer.invoke('diagnostics:clearLogs'),
    reportError: (errorReport: any) => ipcRenderer.invoke('diagnostics:reportError', errorReport),
    getErrorReports: (limit?: number) => ipcRenderer.invoke('diagnostics:getErrorReports', limit),
    clearErrorReports: () => ipcRenderer.invoke('diagnostics:clearErrorReports')
  },

  // Shell operations for opening external links
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url)
  }
});

// Type definitions are in src/renderer/types/electron.d.ts