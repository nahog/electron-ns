// Type definitions for Electron API exposed through preload script

import { GlucoseEntry, Treatment, AppSettings, ConnectionStatus, GlucoseStats, SyncResult, SyncStatus } from '../../shared/types';

export interface ElectronAPI {
  // App info
  getVersion: () => Promise<string>;
  getPlatform: () => Promise<string>;

  // Settings management
  settings: {
    getSettings: () => Promise<AppSettings>;
    saveSettings: (settings: Partial<AppSettings>) => Promise<any>;
    getSetting: <K extends keyof AppSettings>(key: K) => Promise<AppSettings[K]>;
    setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<any>;
    encryptCredentials: (credentials: { nightscoutUrl: string; apiSecret: string }) => Promise<void>;
    decryptCredentials: () => Promise<{ nightscoutUrl: string; apiSecret: string }>;
    getUnits: () => Promise<'mg/dL' | 'mmol/L'>;
    setUnits: (units: 'mg/dL' | 'mmol/L') => Promise<void>;
    getApiEndpoint: () => Promise<string>;
    setApiEndpoint: (url: string) => Promise<void>;
    getSyncInterval: () => Promise<number>;
    setSyncInterval: (minutes: number) => Promise<void>;
    isDevelopmentMode: () => Promise<boolean>;
    setDevelopmentMode: (enabled: boolean) => Promise<void>;
    resetToDefaults: () => Promise<void>;
    isEncryptionAvailable: () => Promise<boolean>;
    validateSettings: (settings: Partial<AppSettings>) => Promise<any>;
    isConfigured: () => Promise<boolean>;
    exportSettings: (includeSensitive?: boolean) => Promise<Partial<AppSettings>>;
    importSettings: (settings: Partial<AppSettings>) => Promise<any>;
  };

  // Data operations
  data: {
    getEntries: (dateRange?: { start: Date; end: Date }, limit?: number) => Promise<GlucoseEntry[]>;
    getLatestEntry: () => Promise<GlucoseEntry | null>;
    getTreatments: (dateRange?: { start: Date; end: Date }, eventType?: string) => Promise<Treatment[]>;
    getUnsyncedTreatments: () => Promise<Treatment[]>;
    getDatabaseStats: () => Promise<{
      entriesCount: number;
      treatmentsCount: number;
      unsyncedTreatmentsCount: number;
      oldestEntry: Date | null;
      newestEntry: Date | null;
      databaseSize: number;
    }>;
    cleanupOldData: (options: { retentionHours: number; maxEntries?: number }) => Promise<void>;
  };

  // API operations
  api: {
    validateConnection: () => Promise<ConnectionStatus>;
    testAuthentication: () => Promise<boolean>;
    getServerStatus: () => Promise<any>;
    getEntries: (count?: number, dateRange?: { start: Date; end: Date }) => Promise<GlucoseEntry[]>;
    getTreatments: (dateRange?: { start: Date; end: Date }) => Promise<Treatment[]>;
    postTreatment: (treatment: Omit<Treatment, '_id' | 'synced'>) => Promise<Treatment>;
  };

  // Sync operations
  sync: {
    syncData: () => Promise<SyncResult>;
    startPeriodicSync: () => Promise<void>;
    stopPeriodicSync: () => Promise<void>;
    syncPendingTreatments: () => Promise<{ count: number; errors: string[] }>;
    handleOfflineQueue: () => Promise<void>;
    queueTreatment: (treatment: Omit<Treatment, '_id' | 'synced'>) => Promise<string>;
    getSyncStatus: () => Promise<{
      status: SyncStatus;
      isOnline: boolean;
      lastSync: Date | null;
      lastResult: SyncResult | null;
    }>;
    getOfflineQueueStatus: () => Promise<{
      pendingTreatments: number;
      oldestPending: Date | null;
    }>;
    forceSync: () => Promise<SyncResult>;
    cleanupOldData: () => Promise<void>;
    updateSyncConfig: (config: any) => Promise<void>;
  };

  // Statistics operations
  stats: {
    calculateStats: (entries: GlucoseEntry[], periodHours?: number, units?: 'mg/dL' | 'mmol/L') => Promise<GlucoseStats>;
    getDailyStats: (date: Date, units: 'mg/dL' | 'mmol/L') => Promise<GlucoseStats>;
    getWeeklyStats: (startDate: Date, units: 'mg/dL' | 'mmol/L') => Promise<GlucoseStats>;
    calculateDailyStats: (days: number, units: 'mg/dL' | 'mmol/L') => Promise<GlucoseStats[]>;
    updateConfig: (config: any) => Promise<{ success: boolean }>;
  };

  // Offline data management
  offlineData: {
    getPendingTreatments: () => Promise<Treatment[]>;
    getOfflineQueueStats: () => Promise<{
      pendingTreatments: number;
      queueSize: number;
      oldestPendingItem: Date | null;
      estimatedSyncTime: number;
    }>;
    getStorageUsage: () => Promise<{
      totalSize: number;
      glucoseDataSize: number;
      treatmentDataSize: number;
      availableSpace: number;
      usagePercentage: number;
    }>;
    performDataCleanup: () => Promise<{
      glucoseEntriesRemoved: number;
      treatmentsRemoved: number;
      spaceSaved: number;
    }>;
    getDataRetentionSummary: () => Promise<{
      policy: any;
      currentData: {
        glucoseEntries: number;
        treatments: number;
        unsyncedTreatments: number;
      };
      nextCleanup: Date;
      storageUsage: any;
    }>;
    updateRetentionPolicy: (policy: any) => Promise<void>;
    checkStorageLimits: () => Promise<{
      isNearLimit: boolean;
      percentageUsed: number;
      recommendCleanup: boolean;
    }>;
  };

  // Utility operations
  utils: {
    convertUnits: (value: number, fromUnits: 'mg/dL' | 'mmol/L', toUnits: 'mg/dL' | 'mmol/L') => Promise<number>;
    formatGlucose: (value: number, units: 'mg/dL' | 'mmol/L') => Promise<string>;
    validateGlucoseEntry: (entry: any) => Promise<{ isValid: boolean; errors: string[] }>;
    validateTreatment: (treatment: any) => Promise<{ isValid: boolean; errors: string[] }>;
  };

  // Real-time data operations
  realtime: {
    start: () => Promise<{ success: boolean }>;
    stop: () => Promise<{ success: boolean }>;
    forceRefresh: () => Promise<{ success: boolean }>;
    getStatus: () => Promise<{
      isRunning: boolean;
      currentInterval: number;
      backoffSteps: number;
      lastDataTimestamp: number;
      nextRefreshIn: number;
    }>;
    getConfig: () => Promise<{
      baseInterval: number;
      maxInterval: number;
      minInterval: number;
      adaptivePolling: boolean;
      dataFreshnessThreshold: number;
      backoffMultiplier: number;
      maxBackoffSteps: number;
    }>;
    updateConfig: (config: any) => Promise<{ success: boolean }>;
    setAdaptivePolling: (enabled: boolean) => Promise<{ success: boolean }>;
    setDataFreshnessThreshold: (minutes: number) => Promise<{ success: boolean }>;
    onDataUpdate: (callback: (event: {
      type: 'glucose' | 'treatments' | 'sync_status';
      data: any;
      timestamp: number;
      isNewData: boolean;
    }) => void) => void;
    removeDataUpdateListener: (callback: (event: any) => void) => void;
  };

  // Notification operations
  notifications: {
    getConfig: () => Promise<{
      enabled: boolean;
      syncNotifications: boolean;
      connectionNotifications: boolean;
      glucoseAlerts: boolean;
      soundEnabled: boolean;
      showInTray: boolean;
    }>;
    updateConfig: (config: any) => Promise<{ success: boolean }>;
    getHistory: (limit?: number) => Promise<Array<{
      type: string;
      title: string;
      message: string;
      priority: string;
      timestamp: number;
      data?: any;
    }>>;
    clearHistory: () => Promise<{ success: boolean }>;
    getUnreadCount: () => Promise<number>;
    onNotification: (callback: (notification: any) => void) => void;
    removeNotificationListener: (callback: (notification: any) => void) => void;
  };

  // Conflict resolution operations
  conflicts: {
    getPendingConflicts: () => Promise<Array<{
      id: string;
      type: string;
      localData: any;
      serverData: any;
      timestamp: number;
      resolved: boolean;
      resolution?: string;
      resolvedData?: any;
    }>>;
    getConflict: (id: string) => Promise<any>;
    resolveConflict: (conflictId: string, resolvedData: any) => Promise<boolean>;
    setDefaultStrategy: (strategy: string) => Promise<{ success: boolean }>;
    getDefaultStrategy: () => Promise<string>;
    clearPendingConflicts: () => Promise<{ success: boolean }>;
  };

  // Diagnostic operations
  diagnostics: {
    runDiagnostics: () => Promise<Array<{
      test: string;
      status: 'pass' | 'fail' | 'warning' | 'info';
      message: string;
      details?: any;
      timestamp: number;
      duration?: number;
    }>>;
    testConnection: (url: string, timeout?: number) => Promise<{
      url: string;
      reachable: boolean;
      responseTime?: number;
      statusCode?: number;
      error?: string;
      headers?: Record<string, string>;
    }>;
    getSystemInfo: () => Promise<{
      platform: string;
      arch: string;
      nodeVersion: string;
      electronVersion: string;
      appVersion: string;
      userAgent: string;
      memory: {
        total: number;
        used: number;
        available: number;
      };
      network: {
        online: boolean;
        connectionType?: string;
      };
    }>;
    getLogs: (limit?: number, level?: string) => Promise<Array<{
      timestamp: number;
      level: 'debug' | 'info' | 'warn' | 'error';
      message: string;
      context?: Record<string, any>;
      source?: string;
    }>>;
    clearLogs: () => Promise<{ success: boolean }>;
    reportError: (errorReport: {
      errorId: string;
      message: string;
      stack: string;
      timestamp: number;
      type?: string;
      severity?: string;
      context?: Record<string, any>;
      componentStack?: string;
      userAgent?: string;
      url?: string;
    }) => Promise<{ success: boolean }>;
    getErrorReports: (limit?: number) => Promise<Array<{
      errorId: string;
      message: string;
      stack: string;
      timestamp: number;
      type?: string;
      severity?: string;
      context?: Record<string, any>;
      systemInfo?: any;
    }>>;
    clearErrorReports: () => Promise<{ success: boolean }>;
  };

  // Shell operations
  shell: {
    openExternal: (url: string) => Promise<{ success: boolean }>;
  };
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}