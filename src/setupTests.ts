import '@testing-library/jest-dom';

// Mock electron APIs for testing
const mockElectronAPI = {
  getVersion: jest.fn().mockResolvedValue('1.0.0'),
  getPlatform: jest.fn().mockResolvedValue('darwin'),
  
  settings: {
    getSettings: jest.fn(),
    saveSettings: jest.fn(),
    getSetting: jest.fn(),
    setSetting: jest.fn(),
    encryptCredentials: jest.fn(),
    decryptCredentials: jest.fn(),
    getUnits: jest.fn(),
    setUnits: jest.fn(),
    getApiEndpoint: jest.fn(),
    setApiEndpoint: jest.fn(),
    getSyncInterval: jest.fn(),
    setSyncInterval: jest.fn(),
    isDevelopmentMode: jest.fn(),
    setDevelopmentMode: jest.fn(),
    resetToDefaults: jest.fn(),
    isEncryptionAvailable: jest.fn(),
    validateSettings: jest.fn(),
    isConfigured: jest.fn(),
    exportSettings: jest.fn(),
    importSettings: jest.fn(),
  },
  
  data: {
    getEntries: jest.fn(),
    getLatestEntry: jest.fn(),
    getTreatments: jest.fn(),
    getUnsyncedTreatments: jest.fn(),
    getDatabaseStats: jest.fn(),
    cleanupOldData: jest.fn(),
  },
  
  api: {
    validateConnection: jest.fn(),
    testAuthentication: jest.fn(),
    getServerStatus: jest.fn(),
    getEntries: jest.fn(),
    getTreatments: jest.fn(),
    postTreatment: jest.fn(),
  },
  
  sync: {
    syncData: jest.fn(),
    startPeriodicSync: jest.fn(),
    stopPeriodicSync: jest.fn(),
    syncPendingTreatments: jest.fn(),
    handleOfflineQueue: jest.fn(),
    queueTreatment: jest.fn(),
    getSyncStatus: jest.fn(),
    getOfflineQueueStatus: jest.fn(),
    forceSync: jest.fn(),
    cleanupOldData: jest.fn(),
    updateSyncConfig: jest.fn(),
  },
  
  stats: {
    calculateGlucoseStats: jest.fn(),
    getDailyStats: jest.fn(),
    getWeeklyStats: jest.fn(),
  },
  
  utils: {
    convertUnits: jest.fn(),
    formatGlucose: jest.fn(),
    validateGlucoseEntry: jest.fn(),
    validateTreatment: jest.fn(),
  },
};

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true,
});

// Mock window.electronAPI for TypeScript
declare global {
  interface Window {
    electronAPI: typeof mockElectronAPI;
  }
}