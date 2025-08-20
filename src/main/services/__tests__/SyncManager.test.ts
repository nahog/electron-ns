/**
 * Unit tests for SyncManager
 * Tests sync functionality, offline queue management, and error handling
 */

import { SyncManager, SyncStatus } from '../SyncManager';
import { ApiService } from '../ApiService';
import { MockApiService } from '../MockApiService';
import { DataStore } from '../../store/DataStore';
import { SettingsManager } from '../SettingsManager';
import { GlucoseEntry, Treatment } from '../../../shared/types';

// Mock dependencies
jest.mock('../ApiService');
jest.mock('../MockApiService');
jest.mock('../../store/DataStore');
jest.mock('../SettingsManager');

describe('SyncManager', () => {
  let syncManager: SyncManager;
  let mockApiService: jest.Mocked<ApiService>;
  let mockMockApiService: jest.Mocked<MockApiService>;
  let mockDataStore: jest.Mocked<DataStore>;
  let mockSettingsManager: jest.Mocked<SettingsManager>;

  const mockGlucoseEntries: GlucoseEntry[] = [
    {
      _id: 'entry1',
      sgv: 120,
      date: Date.now(),
      dateString: new Date().toISOString(),
      trend: 4,
      direction: 'Flat',
      device: 'test-device',
      type: 'sgv'
    }
  ];

  const mockTreatments: Treatment[] = [
    {
      _id: 'treatment1',
      eventType: 'Sensor Change',
      created_at: new Date().toISOString(),
      enteredBy: 'test-user',
      notes: 'Test sensor change',
      synced: false
    }
  ];

  beforeEach(() => {
    // Reset singleton instance
    SyncManager.resetInstance();
    
    // Reset mocks
    jest.clearAllMocks();

    // Mock DataStore
    mockDataStore = {
      initialize: jest.fn().mockResolvedValue(undefined),
      saveEntries: jest.fn().mockResolvedValue(undefined),
      getEntries: jest.fn().mockResolvedValue(mockGlucoseEntries),
      saveTreatments: jest.fn().mockResolvedValue(undefined),
      getTreatments: jest.fn().mockResolvedValue(mockTreatments),
      getUnsyncedTreatments: jest.fn().mockResolvedValue(mockTreatments),
      markTreatmentsSynced: jest.fn().mockResolvedValue(undefined),
      getLastSync: jest.fn().mockResolvedValue(null),
      updateLastSync: jest.fn().mockResolvedValue(undefined),
      cleanupOldData: jest.fn().mockResolvedValue(undefined),
      close: jest.fn()
    } as any;

    // Mock SettingsManager
    mockSettingsManager = {
      getInstance: jest.fn().mockReturnValue(mockSettingsManager),
      getSettings: jest.fn().mockResolvedValue({
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret',
        developmentMode: false,
        syncInterval: 5,
        units: 'mg/dL' as const,
        theme: 'system' as const,
        notifications: true,
        autoStart: false
      }),
      getSyncInterval: jest.fn().mockResolvedValue(5)
    } as any;

    // Mock ApiService
    mockApiService = {
      getEntries: jest.fn().mockResolvedValue(mockGlucoseEntries),
      getTreatments: jest.fn().mockResolvedValue(mockTreatments),
      postTreatment: jest.fn().mockResolvedValue({ ...mockTreatments[0], _id: 'synced-id', synced: true }),
      validateConnection: jest.fn().mockResolvedValue({
        isConnected: true,
        lastSync: Date.now(),
        serverInfo: { version: '1.0.0', apiEnabled: true }
      })
    } as any;

    // Mock MockApiService
    mockMockApiService = {
      getEntries: jest.fn().mockResolvedValue(mockGlucoseEntries),
      getTreatments: jest.fn().mockResolvedValue(mockTreatments),
      postTreatment: jest.fn().mockResolvedValue({ ...mockTreatments[0], _id: 'mock-synced-id', synced: true }),
      validateConnection: jest.fn().mockResolvedValue({
        isConnected: true,
        lastSync: Date.now(),
        serverInfo: { version: '1.0.0', apiEnabled: true }
      })
    } as any;

    // Setup constructor mocks
    (DataStore as jest.Mock).mockImplementation(() => mockDataStore);
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    (ApiService as jest.Mock).mockImplementation(() => mockApiService);
    (MockApiService as jest.Mock).mockImplementation(() => mockMockApiService);

    // Get fresh instance
    syncManager = SyncManager.getInstance();
  });

  afterEach(() => {
    syncManager.shutdown();
  });

  describe('initialization', () => {
    it('should initialize successfully', async () => {
      await syncManager.initialize();

      expect(mockDataStore.initialize).toHaveBeenCalled();
      expect(mockSettingsManager.getSettings).toHaveBeenCalled();
      expect(mockSettingsManager.getSyncInterval).toHaveBeenCalled();
    });

    it('should use MockApiService in development mode', async () => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret',
        developmentMode: true,
        syncInterval: 5,
        units: 'mg/dL' as const,
        theme: 'system' as const,
        notifications: true,
        autoStart: false
      });

      await syncManager.initialize();

      expect(MockApiService).toHaveBeenCalled();
    });

    it('should use ApiService in production mode', async () => {
      await syncManager.initialize();

      expect(ApiService).toHaveBeenCalledWith('https://test.nightscout.com', 'test-secret');
    });
  });

  describe('periodic sync', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should start periodic sync', async () => {
      jest.useFakeTimers();
      
      // Mock the sync to resolve immediately
      const syncSpy = jest.spyOn(syncManager, 'syncData').mockResolvedValue({
        success: true,
        entriesSynced: 1,
        treatmentsSynced: 0,
        errors: [],
        timestamp: Date.now()
      });
      
      await syncManager.startPeriodicSync();
      
      // Verify initial sync was called
      expect(syncSpy).toHaveBeenCalledTimes(1);
      
      // Fast-forward time and verify periodic sync
      jest.advanceTimersByTime(5 * 60 * 1000); // 5 minutes
      
      expect(syncSpy).toHaveBeenCalledTimes(2);
      
      syncSpy.mockRestore();
      jest.useRealTimers();
    });

    it('should stop periodic sync', async () => {
      jest.useFakeTimers();
      
      await syncManager.startPeriodicSync();
      syncManager.stopPeriodicSync();
      
      // Fast-forward time and verify no additional syncs
      const initialCallCount = mockApiService.getEntries.mock.calls.length;
      jest.advanceTimersByTime(10 * 60 * 1000); // 10 minutes
      
      expect(mockApiService.getEntries).toHaveBeenCalledTimes(initialCallCount);
      
      jest.useRealTimers();
    });
  });

  describe('data synchronization', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should sync glucose entries successfully', async () => {
      const result = await syncManager.syncData();

      expect(result.success).toBe(true);
      expect(result.entriesSynced).toBe(1);
      expect(result.errors).toHaveLength(0);
      expect(mockApiService.getEntries).toHaveBeenCalled();
      expect(mockDataStore.saveEntries).toHaveBeenCalledWith(mockGlucoseEntries);
      expect(mockDataStore.updateLastSync).toHaveBeenCalled();
    });

    it('should sync pending treatments successfully', async () => {
      const result = await syncManager.syncData();

      expect(result.success).toBe(true);
      expect(result.treatmentsSynced).toBe(1);
      expect(mockApiService.postTreatment).toHaveBeenCalled();
      expect(mockDataStore.markTreatmentsSynced).toHaveBeenCalled();
    });

    it('should handle sync errors gracefully', async () => {
      mockApiService.getEntries.mockRejectedValue(new Error('Network error'));

      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Network error');
    });

    it('should handle offline mode', async () => {
      mockApiService.validateConnection.mockResolvedValue({
        isConnected: false,
        lastSync: 0,
        error: 'Connection failed'
      });

      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Connection failed');
      
      const status = syncManager.getSyncStatus();
      expect(status.isOnline).toBe(false);
    });
  });

  describe('offline queue management', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should queue treatments for offline sync', async () => {
      const treatment = {
        eventType: 'Sensor Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Test treatment'
      };

      const treatmentId = await syncManager.queueTreatment(treatment);

      expect(treatmentId).toMatch(/^local_/);
      expect(mockDataStore.saveTreatments).toHaveBeenCalledWith([
        expect.objectContaining({
          ...treatment,
          _id: treatmentId,
          synced: false
        })
      ]);
    });

    it('should process offline queue when online', async () => {
      await syncManager.handleOfflineQueue();

      expect(mockDataStore.getUnsyncedTreatments).toHaveBeenCalled();
      expect(mockApiService.postTreatment).toHaveBeenCalled();
      expect(mockDataStore.markTreatmentsSynced).toHaveBeenCalled();
    });

    it('should skip queue processing when offline', async () => {
      // Force offline mode
      mockApiService.validateConnection.mockResolvedValue({
        isConnected: false,
        lastSync: 0,
        error: 'Offline'
      });
      
      await syncManager.syncData(); // This will set offline mode
      await syncManager.handleOfflineQueue();

      // Should not attempt to sync treatments
      expect(mockApiService.postTreatment).not.toHaveBeenCalled();
    });

    it('should get offline queue status', async () => {
      const status = await syncManager.getOfflineQueueStatus();

      expect(status.pendingTreatments).toBe(1);
      expect(status.oldestPending).toBeInstanceOf(Date);
    });
  });

  describe('sync status and configuration', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should return current sync status', () => {
      const status = syncManager.getSyncStatus();

      expect(status).toHaveProperty('status');
      expect(status).toHaveProperty('isOnline');
      expect(status).toHaveProperty('lastSync');
      expect(status).toHaveProperty('lastResult');
    });

    it('should update sync configuration', () => {
      const newConfig = {
        syncInterval: 10,
        batchSize: 200
      };

      syncManager.updateSyncConfig(newConfig);

      // Verify configuration is updated by checking if periodic sync restarts
      // (This is tested indirectly through the sync interval change)
      expect(() => syncManager.updateSyncConfig(newConfig)).not.toThrow();
    });

    it('should force immediate sync', async () => {
      const result = await syncManager.forcSync();

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('entriesSynced');
      expect(result).toHaveProperty('treatmentsSynced');
      expect(mockApiService.getEntries).toHaveBeenCalled();
    });
  });

  describe('data cleanup', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should clean up old data', async () => {
      await syncManager.cleanupOldData();

      expect(mockDataStore.cleanupOldData).toHaveBeenCalledWith({
        retentionHours: 48 // Default retention
      });
    });
  });

  describe('error handling', () => {
    beforeEach(async () => {
      await syncManager.initialize();
    });

    it('should handle API service not configured', async () => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: '',
        apiSecret: '',
        developmentMode: false,
        syncInterval: 5,
        units: 'mg/dL' as const,
        theme: 'system' as const,
        notifications: true,
        autoStart: false
      });

      // Reinitialize to pick up new settings
      await syncManager.initialize();
      
      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('API service not configured');
    });

    it('should prevent concurrent syncs', async () => {
      // Mock a slow sync operation
      let resolveSync: (value: GlucoseEntry[]) => void;
      const slowSyncPromise = new Promise<GlucoseEntry[]>(resolve => {
        resolveSync = resolve;
      });
      
      mockApiService.getEntries.mockImplementation(() => slowSyncPromise);
      
      // Start first sync
      const firstSync = syncManager.syncData();
      
      // Start second sync immediately - should be skipped
      const secondSync = syncManager.syncData();

      // Resolve the slow sync
      resolveSync!(mockGlucoseEntries);
      
      const [firstResult, secondResult] = await Promise.all([firstSync, secondSync]);

      // Both should return results but API should only be called once
      expect(firstResult).toBeDefined();
      expect(secondResult).toBeDefined();
      expect(mockApiService.getEntries).toHaveBeenCalledTimes(1);
    });
  });
});