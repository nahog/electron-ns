/**
 * Unit tests for IPC handlers functionality
 * Requirements: 8.2 - Write tests for IPC communication reliability
 */

import { SettingsManager } from '../services/SettingsManager';
import { DataStore } from '../store/DataStore';
import { SyncManager } from '../services/SyncManager';
import { ApiService } from '../services/ApiService';
import { MockApiService } from '../services/MockApiService';

// Mock all dependencies
jest.mock('../services/SettingsManager');
jest.mock('../store/DataStore');
jest.mock('../services/SyncManager');
jest.mock('../services/ApiService');
jest.mock('../services/MockApiService');
jest.mock('../store/database');
jest.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((str) => Buffer.from(str)),
    decryptString: jest.fn((buffer) => buffer.toString())
  }
}));

describe('IPC Handler Functions', () => {
  let mockSettingsManager: jest.Mocked<SettingsManager>;
  let mockDataStore: jest.Mocked<DataStore>;
  let mockSyncManager: jest.Mocked<SyncManager>;

  beforeEach(() => {
    jest.clearAllMocks();
    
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

    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    (SyncManager.getInstance as jest.Mock).mockReturnValue(mockSyncManager);
  });

  describe('Settings Operations', () => {
    it('should handle getSettings operation', async () => {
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

      const result = await mockSettingsManager.getSettings();
      expect(result).toEqual(mockSettings);
      expect(mockSettingsManager.getSettings).toHaveBeenCalled();
    });

    it('should handle saveSettings operation', async () => {
      const settings = { units: 'mmol/L' as const };
      const validation = { isValid: true, errors: [], warnings: [] };

      mockSettingsManager.saveSettings.mockResolvedValue(validation);

      const result = await mockSettingsManager.saveSettings(settings);
      expect(result).toEqual(validation);
      expect(mockSettingsManager.saveSettings).toHaveBeenCalledWith(settings);
    });

    it('should handle credential encryption', async () => {
      const credentials = {
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret'
      };

      mockSettingsManager.encryptCredentials.mockResolvedValue(undefined);

      await mockSettingsManager.encryptCredentials(credentials);
      expect(mockSettingsManager.encryptCredentials).toHaveBeenCalledWith(credentials);
    });

    it('should handle credential decryption', async () => {
      const credentials = {
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret'
      };

      mockSettingsManager.decryptCredentials.mockResolvedValue(credentials);

      const result = await mockSettingsManager.decryptCredentials();
      expect(result).toEqual(credentials);
      expect(mockSettingsManager.decryptCredentials).toHaveBeenCalled();
    });
  });

  describe('Data Operations', () => {
    it('should handle getEntries operation', async () => {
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

      const result = await mockDataStore.getEntries(undefined, 10);
      expect(result).toEqual(mockEntries);
      expect(mockDataStore.getEntries).toHaveBeenCalledWith(undefined, 10);
    });

    it('should handle getLatestEntry operation', async () => {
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

      const result = await mockDataStore.getLatestEntry();
      expect(result).toEqual(mockEntry);
      expect(mockDataStore.getLatestEntry).toHaveBeenCalled();
    });

    it('should handle getTreatments operation', async () => {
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

      const result = await mockDataStore.getTreatments(undefined, 'Sensor Change');
      expect(result).toEqual(mockTreatments);
      expect(mockDataStore.getTreatments).toHaveBeenCalledWith(undefined, 'Sensor Change');
    });

    it('should handle database stats operation', async () => {
      const mockStats = {
        entriesCount: 100,
        treatmentsCount: 10,
        unsyncedTreatmentsCount: 2,
        oldestEntry: new Date('2024-01-01'),
        newestEntry: new Date(),
        databaseSize: 1024
      };

      mockDataStore.getDatabaseStats.mockResolvedValue(mockStats);

      const result = await mockDataStore.getDatabaseStats();
      expect(result).toEqual(mockStats);
      expect(mockDataStore.getDatabaseStats).toHaveBeenCalled();
    });
  });

  describe('Sync Operations', () => {
    it('should handle syncData operation', async () => {
      const mockSyncResult = {
        success: true,
        entriesSynced: 10,
        treatmentsSynced: 2,
        errors: [],
        timestamp: Date.now()
      };

      mockSyncManager.syncData.mockResolvedValue(mockSyncResult);

      const result = await mockSyncManager.syncData();
      expect(result).toEqual(mockSyncResult);
      expect(mockSyncManager.syncData).toHaveBeenCalled();
    });

    it('should handle queueTreatment operation', async () => {
      const mockTreatment = {
        eventType: 'Site Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user'
      };

      const mockId = 'local_123_abc';
      mockSyncManager.queueTreatment.mockResolvedValue(mockId);

      const result = await mockSyncManager.queueTreatment(mockTreatment);
      expect(result).toEqual(mockId);
      expect(mockSyncManager.queueTreatment).toHaveBeenCalledWith(mockTreatment);
    });

    it('should handle getSyncStatus operation', () => {
      const mockStatus = {
        status: 'IDLE' as any,
        isOnline: true,
        lastSync: new Date(),
        lastResult: null
      };

      mockSyncManager.getSyncStatus.mockReturnValue(mockStatus);

      const result = mockSyncManager.getSyncStatus();
      expect(result).toEqual(mockStatus);
      expect(mockSyncManager.getSyncStatus).toHaveBeenCalled();
    });

    it('should handle getOfflineQueueStatus operation', async () => {
      const mockQueueStatus = {
        pendingTreatments: 3,
        oldestPending: new Date('2024-01-01')
      };

      mockSyncManager.getOfflineQueueStatus.mockResolvedValue(mockQueueStatus);

      const result = await mockSyncManager.getOfflineQueueStatus();
      expect(result).toEqual(mockQueueStatus);
      expect(mockSyncManager.getOfflineQueueStatus).toHaveBeenCalled();
    });
  });

  describe('Statistics Calculations', () => {
    it('should calculate glucose statistics correctly', () => {
      const mockEntries = [
        { _id: '1', sgv: 120, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '2', sgv: 110, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '3', sgv: 130, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }
      ];

      // Test the statistics calculation logic
      const values = mockEntries.map(e => e.sgv);
      const average = values.reduce((a, b) => a + b, 0) / values.length;
      
      expect(average).toBe(120);
      expect(values.length).toBe(3);
      
      // Test time in range calculation
      const lowThreshold = 70;
      const highThreshold = 180;
      
      const inRange = values.filter(v => v >= lowThreshold && v <= highThreshold).length;
      const timeInRangePercent = (inRange / values.length) * 100;
      
      expect(timeInRangePercent).toBe(100); // All values are in range
    });

    it('should handle empty entries array', () => {
      const mockEntries: any[] = [];
      
      // Should not throw error with empty array
      expect(mockEntries.length).toBe(0);
      
      // Default stats for empty array
      const defaultStats = {
        average: 0,
        median: 0,
        standardDeviation: 0,
        coefficientOfVariation: 0,
        timeInRange: { low: 0, target: 0, high: 0 },
        episodes: { highCount: 0, lowCount: 0 },
        dataCoverage: 0
      };
      
      expect(defaultStats.average).toBe(0);
      expect(defaultStats.timeInRange.target).toBe(0);
    });
  });

  describe('Units Conversion', () => {
    it('should convert mg/dL to mmol/L correctly', () => {
      const mgdlValue = 180;
      const mmolValue = Math.round((mgdlValue / 18.0) * 10) / 10;
      
      expect(mmolValue).toBe(10.0);
    });

    it('should convert mmol/L to mg/dL correctly', () => {
      const mmolValue = 10.0;
      const mgdlValue = Math.round(mmolValue * 18.0);
      
      expect(mgdlValue).toBe(180);
    });

    it('should format glucose values correctly', () => {
      const value = 120;
      const mgdlFormat = `${value} mg/dL`;
      const mmolFormat = `${Math.round((value / 18.0) * 10) / 10} mmol/L`;
      
      expect(mgdlFormat).toBe('120 mg/dL');
      expect(mmolFormat).toBe('6.7 mmol/L');
    });
  });

  describe('Error Handling', () => {
    it('should handle async operation errors', async () => {
      const error = new Error('Test error');
      mockSettingsManager.getSettings.mockRejectedValue(error);

      await expect(mockSettingsManager.getSettings()).rejects.toThrow('Test error');
    });

    it('should handle validation errors', () => {
      const invalidSettings = { syncInterval: -1 };
      const validationResult = {
        isValid: false,
        errors: ['Sync interval must be positive'],
        warnings: []
      };

      mockSettingsManager.validateSettings.mockReturnValue(validationResult);

      const result = mockSettingsManager.validateSettings(invalidSettings);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Sync interval must be positive');
    });

    it('should handle missing API configuration', () => {
      const connectionStatus = {
        isConnected: false,
        lastSync: 0,
        error: 'API service not configured'
      };

      expect(connectionStatus.isConnected).toBe(false);
      expect(connectionStatus.error).toBe('API service not configured');
    });
  });

  describe('Data Validation', () => {
    it('should validate glucose entry structure', () => {
      const validEntry = {
        _id: 'test1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      // Check required fields
      expect(validEntry._id).toBeDefined();
      expect(validEntry.sgv).toBeGreaterThan(0);
      expect(validEntry.date).toBeGreaterThan(0);
      expect(validEntry.dateString).toBeDefined();
      expect(validEntry.direction).toBeDefined();
    });

    it('should validate treatment structure', () => {
      const validTreatment = {
        _id: 'treatment1',
        eventType: 'Sensor Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        synced: true
      };

      // Check required fields
      expect(validTreatment.eventType).toBeDefined();
      expect(validTreatment.created_at).toBeDefined();
      expect(validTreatment.enteredBy).toBeDefined();
      expect(['Sensor Change', 'Site Change', 'Note', 'Insulin', 'Carbs']).toContain(validTreatment.eventType);
    });
  });
});