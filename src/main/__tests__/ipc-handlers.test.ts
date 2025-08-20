/**
 * Tests for IPC handlers to ensure reliable communication between main and renderer processes
 * Requirements: 8.2 - Write tests for IPC communication reliability
 */

import { ipcMain } from 'electron';
import { SettingsManager } from '../services/SettingsManager';
import { DataStore } from '../store/DataStore';
import { SyncManager } from '../services/SyncManager';
import { SyncStatus } from '../../shared/types';

// Mock Electron modules
jest.mock('electron', () => ({
  ipcMain: {
    handle: jest.fn(),
    removeHandler: jest.fn()
  },
  app: {
    getVersion: jest.fn(() => '1.0.0'),
    getPath: jest.fn(() => '/mock/path'),
    whenReady: jest.fn(() => Promise.resolve()),
    on: jest.fn(),
    quit: jest.fn()
  },
  BrowserWindow: jest.fn().mockImplementation(() => ({
    loadURL: jest.fn(),
    loadFile: jest.fn(),
    once: jest.fn(),
    on: jest.fn(),
    webContents: {
      openDevTools: jest.fn()
    }
  })),
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((str) => Buffer.from(str)),
    decryptString: jest.fn((buffer) => buffer.toString())
  }
}));

// Mock path module
jest.mock('path', () => ({
  join: jest.fn((...args) => args.join('/')),
  __dirname: '/mock/dir'
}));

// Mock services
jest.mock('../services/SettingsManager');
jest.mock('../store/DataStore');
jest.mock('../services/SyncManager');
jest.mock('../store/database');

describe('IPC Handlers', () => {
  let mockSettingsManager: jest.Mocked<SettingsManager>;
  let mockDataStore: jest.Mocked<DataStore>;
  let mockSyncManager: jest.Mocked<SyncManager>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mocked instances
    mockSettingsManager = {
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
      importSettings: jest.fn()
    } as any;

    mockDataStore = {
      initialize: jest.fn(),
      getEntries: jest.fn(),
      getLatestEntry: jest.fn(),
      getTreatments: jest.fn(),
      getUnsyncedTreatments: jest.fn(),
      getDatabaseStats: jest.fn(),
      cleanupOldData: jest.fn()
    } as any;

    mockSyncManager = {
      initialize: jest.fn(),
      syncData: jest.fn(),
      startPeriodicSync: jest.fn(),
      stopPeriodicSync: jest.fn(),
      syncPendingTreatments: jest.fn(),
      handleOfflineQueue: jest.fn(),
      queueTreatment: jest.fn(),
      getSyncStatus: jest.fn(),
      getOfflineQueueStatus: jest.fn(),
      forcSync: jest.fn(),
      cleanupOldData: jest.fn(),
      updateSyncConfig: jest.fn()
    } as any;

    // Mock static getInstance methods
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    (SyncManager.getInstance as jest.Mock).mockReturnValue(mockSyncManager);
  });

  describe('Settings Handlers', () => {
    it('should handle settings:getSettings', async () => {
      const mockSettings = {
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret',
        units: 'mg/dL' as const,
        syncInterval: 5,
        developmentMode: false,
        theme: 'system' as const,
        notifications: true,
        autoStart: false
      };

      mockSettingsManager.getSettings.mockResolvedValue(mockSettings);

      // Import the main app to register handlers
      require('../main');

      // Find the handler that was registered
      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'settings:getSettings'
      );
      
      expect(handleCall).toBeDefined();
      
      // Execute the handler
      const handler = handleCall[1];
      const result = await handler();
      
      expect(result).toEqual(mockSettings);
      expect(mockSettingsManager.getSettings).toHaveBeenCalled();
    });

    it('should handle settings:saveSettings', async () => {
      const mockSettings = { units: 'mmol/L' as const };
      const mockValidation = { isValid: true, errors: [], warnings: [] };

      mockSettingsManager.saveSettings.mockResolvedValue(mockValidation);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'settings:saveSettings'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler(null, mockSettings);
      
      expect(result).toEqual(mockValidation);
      expect(mockSettingsManager.saveSettings).toHaveBeenCalledWith(mockSettings);
    });

    it('should handle settings:encryptCredentials', async () => {
      const credentials = {
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret'
      };

      mockSettingsManager.encryptCredentials.mockResolvedValue(undefined);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'settings:encryptCredentials'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      await handler(null, credentials);
      
      expect(mockSettingsManager.encryptCredentials).toHaveBeenCalledWith(credentials);
    });
  });

  describe('Data Handlers', () => {
    it('should handle data:getEntries', async () => {
      const mockEntries = [
        {
          _id: 'test1',
          sgv: 120,
          date: Date.now(),
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        }
      ];

      mockDataStore.getEntries.mockResolvedValue(mockEntries);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'data:getEntries'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler(null, undefined, 10);
      
      expect(result).toEqual(mockEntries);
      expect(mockDataStore.getEntries).toHaveBeenCalledWith(undefined, 10);
    });

    it('should handle data:getLatestEntry', async () => {
      const mockEntry = {
        _id: 'latest',
        sgv: 110,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      mockDataStore.getLatestEntry.mockResolvedValue(mockEntry);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'data:getLatestEntry'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler();
      
      expect(result).toEqual(mockEntry);
      expect(mockDataStore.getLatestEntry).toHaveBeenCalled();
    });

    it('should handle data:getTreatments', async () => {
      const mockTreatments = [
        {
          _id: 'treatment1',
          eventType: 'Sensor Change' as const,
          created_at: new Date().toISOString(),
          enteredBy: 'test-user',
          synced: true
        }
      ];

      mockDataStore.getTreatments.mockResolvedValue(mockTreatments);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'data:getTreatments'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler(null, undefined, 'Sensor Change');
      
      expect(result).toEqual(mockTreatments);
      expect(mockDataStore.getTreatments).toHaveBeenCalledWith(undefined, 'Sensor Change');
    });
  });

  describe('Sync Handlers', () => {
    it('should handle sync:syncData', async () => {
      const mockSyncResult = {
        success: true,
        entriesSynced: 10,
        treatmentsSynced: 2,
        errors: [],
        timestamp: Date.now()
      };

      mockSyncManager.syncData.mockResolvedValue(mockSyncResult);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'sync:syncData'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler();
      
      expect(result).toEqual(mockSyncResult);
      expect(mockSyncManager.syncData).toHaveBeenCalled();
    });

    it('should handle sync:queueTreatment', async () => {
      const mockTreatment = {
        eventType: 'Site Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user'
      };

      const mockId = 'local_123_abc';
      mockSyncManager.queueTreatment.mockResolvedValue(mockId);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'sync:queueTreatment'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler(null, mockTreatment);
      
      expect(result).toEqual(mockId);
      expect(mockSyncManager.queueTreatment).toHaveBeenCalledWith(mockTreatment);
    });

    it('should handle sync:getSyncStatus', () => {
      const mockStatus = {
        status: SyncStatus.IDLE,
        isOnline: true,
        lastSync: new Date(),
        lastResult: null
      };

      mockSyncManager.getSyncStatus.mockReturnValue(mockStatus);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'sync:getSyncStatus'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = handler();
      
      expect(result).toEqual(mockStatus);
      expect(mockSyncManager.getSyncStatus).toHaveBeenCalled();
    });
  });

  describe('Statistics Handlers', () => {
    it('should handle stats:calculateGlucoseStats', () => {
      const mockEntries = [
        { _id: '1', sgv: 120, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '2', sgv: 110, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '3', sgv: 130, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }
      ];

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'stats:calculateGlucoseStats'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = handler(null, mockEntries, 'mg/dL');
      
      expect(result).toHaveProperty('average');
      expect(result).toHaveProperty('timeInRange');
      expect(result).toHaveProperty('episodes');
      expect(result.average).toBe(120);
    });
  });

  describe('Utils Handlers', () => {
    it('should handle utils:convertUnits', () => {
      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'utils:convertUnits'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      
      // Test mg/dL to mmol/L conversion
      const result1 = handler(null, 180, 'mg/dL', 'mmol/L');
      expect(result1).toBe(10.0);
      
      // Test same units (no conversion)
      const result2 = handler(null, 120, 'mg/dL', 'mg/dL');
      expect(result2).toBe(120);
    });

    it('should handle utils:formatGlucose', () => {
      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'utils:formatGlucose'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = handler(null, 120, 'mg/dL');
      
      expect(typeof result).toBe('string');
      expect(result).toContain('120');
      expect(result).toContain('mg/dL');
    });
  });

  describe('Error Handling', () => {
    it('should handle errors in async handlers gracefully', async () => {
      const error = new Error('Test error');
      mockSettingsManager.getSettings.mockRejectedValue(error);

      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'settings:getSettings'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      
      await expect(handler()).rejects.toThrow('Test error');
    });

    it('should handle missing API service gracefully', async () => {
      require('../main');

      const handleCall = (ipcMain.handle as jest.Mock).mock.calls.find(
        call => call[0] === 'api:validateConnection'
      );
      
      expect(handleCall).toBeDefined();
      
      const handler = handleCall[1];
      const result = await handler();
      
      expect(result).toEqual({
        isConnected: false,
        lastSync: 0,
        error: 'API service not configured'
      });
    });
  });

  describe('IPC Handler Registration', () => {
    it('should register all required IPC handlers', () => {
      require('../main');

      const registeredHandlers = (ipcMain.handle as jest.Mock).mock.calls.map(call => call[0]);
      
      // Check that all expected handlers are registered
      const expectedHandlers = [
        'app:getVersion',
        'app:getPlatform',
        'settings:getSettings',
        'settings:saveSettings',
        'settings:getSetting',
        'settings:setSetting',
        'settings:encryptCredentials',
        'settings:decryptCredentials',
        'data:getEntries',
        'data:getLatestEntry',
        'data:getTreatments',
        'data:getUnsyncedTreatments',
        'api:validateConnection',
        'api:testAuthentication',
        'api:getServerStatus',
        'sync:syncData',
        'sync:startPeriodicSync',
        'sync:queueTreatment',
        'sync:getSyncStatus',
        'stats:calculateGlucoseStats',
        'utils:convertUnits',
        'utils:formatGlucose'
      ];

      expectedHandlers.forEach(handler => {
        expect(registeredHandlers).toContain(handler);
      });
    });
  });
});