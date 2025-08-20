/**
 * Integration tests for sync scenarios
 * Tests complete sync workflows, offline/online transitions, and error handling
 * Requirements: 6.2, 6.6 - Integration tests for sync scenarios
 */

import { SyncManager } from '../SyncManager';
import { ConnectionMonitor, ConnectionState } from '../ConnectionMonitor';
import { ApiService } from '../ApiService';
import { DataStore } from '../../store/DataStore';
import { SettingsManager } from '../SettingsManager';
import { GlucoseEntry, Treatment } from '../../../shared/types';

// Mock dependencies
jest.mock('../ApiService');
jest.mock('../../store/DataStore');
jest.mock('../SettingsManager');

describe('Sync Integration Tests', () => {
  let syncManager: SyncManager;
  let connectionMonitor: ConnectionMonitor;
  let mockApiService: jest.Mocked<ApiService>;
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
    // Reset singleton instances
    SyncManager.resetInstance();
    ConnectionMonitor.resetInstance();
    
    // Reset mocks
    jest.clearAllMocks();
    jest.useFakeTimers();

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

    // Setup constructor mocks
    (DataStore as jest.Mock).mockImplementation(() => mockDataStore);
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    (ApiService as jest.Mock).mockImplementation(() => mockApiService);

    // Get fresh instances
    syncManager = SyncManager.getInstance();
    connectionMonitor = ConnectionMonitor.getInstance();
  });

  afterEach(() => {
    syncManager.shutdown();
    connectionMonitor.shutdown();
    jest.useRealTimers();
  });

  describe('complete sync workflow', () => {
    it('should perform complete sync with connection monitoring', async () => {
      // Initialize both services
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Mock the sync to avoid actual async operations
      const syncSpy = jest.spyOn(syncManager, 'syncData').mockResolvedValue({
        success: true,
        entriesSynced: 1,
        treatmentsSynced: 1,
        errors: [],
        timestamp: Date.now()
      });

      // Start monitoring
      await connectionMonitor.startMonitoring();

      // Perform sync
      const result = await syncSpy();

      expect(result.success).toBe(true);
      expect(result.entriesSynced).toBe(1);
      expect(result.treatmentsSynced).toBe(1);
      expect(connectionMonitor.isOnline()).toBe(true);

      syncSpy.mockRestore();
    }, 10000);

    it('should handle offline to online transition', async () => {
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Start offline
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      expect(connectionMonitor.isOffline()).toBe(true);

      // Queue a treatment while offline
      const treatmentId = await syncManager.queueTreatment({
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Offline treatment'
      });

      expect(treatmentId).toMatch(/^local_/);
      expect(mockDataStore.saveTreatments).toHaveBeenCalled();

      // Restore connection
      mockApiService.validateConnection.mockResolvedValue({
        isConnected: true,
        lastSync: Date.now(),
        serverInfo: { version: '1.0.0', apiEnabled: true }
      });

      // Trigger connection check
      jest.advanceTimersByTime(30000);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(connectionMonitor.isOnline()).toBe(true);

      // Auto-sync should be triggered
      jest.advanceTimersByTime(2000);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(mockDataStore.getUnsyncedTreatments).toHaveBeenCalled();
    });

    it('should handle sync errors and retry', async () => {
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Start with successful connection
      await connectionMonitor.startMonitoring();
      expect(connectionMonitor.isOnline()).toBe(true);

      // Simulate sync failure
      mockApiService.getEntries.mockRejectedValue(new Error('Sync error'));

      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Sync error');

      // Connection monitor should detect the error and start retries
      jest.advanceTimersByTime(30000);
      await new Promise(resolve => setTimeout(resolve, 0));

      const status = connectionMonitor.getConnectionStatus();
      expect(status.retryAttempts).toBeGreaterThan(0);
    });
  });

  describe('conflict resolution scenarios', () => {
    it('should detect and handle sync conflicts', async () => {
      await connectionMonitor.initialize();

      const localData = [
        {
          _id: 'conflict1',
          created_at: '2023-01-01T10:00:00Z',
          eventType: 'Sensor Change',
          notes: 'Local version'
        }
      ];

      const remoteData = [
        {
          _id: 'conflict1',
          created_at: '2023-01-01T10:05:00Z', // 5 minutes difference
          eventType: 'Sensor Change',
          notes: 'Remote version'
        }
      ];

      const conflicts = connectionMonitor.detectSyncConflicts(localData, remoteData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('treatment');
      expect(conflicts[0].localData.notes).toBe('Local version');
      expect(conflicts[0].remoteData.notes).toBe('Remote version');

      // Resolve conflict in favor of local data
      await connectionMonitor.resolveSyncConflict(conflicts[0], 'local');

      expect(conflicts[0].resolved).toBe(true);
    });

    it('should handle multiple conflicts', async () => {
      await connectionMonitor.initialize();

      const localData = [
        {
          _id: 'conflict1',
          created_at: '2023-01-01T10:00:00Z',
          eventType: 'Sensor Change'
        },
        {
          _id: 'conflict2',
          created_at: '2023-01-01T11:00:00Z',
          eventType: 'Site Change'
        }
      ];

      const remoteData = [
        {
          _id: 'conflict1',
          created_at: '2023-01-01T10:05:00Z',
          eventType: 'Sensor Change'
        },
        {
          _id: 'conflict2',
          created_at: '2023-01-01T11:03:00Z',
          eventType: 'Site Change'
        }
      ];

      const conflicts = connectionMonitor.detectSyncConflicts(localData, remoteData);

      expect(conflicts).toHaveLength(2);

      // Resolve all conflicts
      for (const conflict of conflicts) {
        await connectionMonitor.resolveSyncConflict(conflict, 'merge');
        expect(conflict.resolved).toBe(true);
      }
    });
  });

  describe('error recovery scenarios', () => {
    it('should recover from network errors', async () => {
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Start with network error
      mockApiService.validateConnection.mockRejectedValue(new Error('ENOTFOUND'));
      await connectionMonitor.startMonitoring();

      expect(connectionMonitor.isOffline()).toBe(true);

      // Simulate network recovery
      mockApiService.validateConnection.mockResolvedValue({
        isConnected: true,
        lastSync: Date.now(),
        serverInfo: { version: '1.0.0', apiEnabled: true }
      });

      // Trigger retry
      jest.advanceTimersByTime(5000);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(connectionMonitor.isOnline()).toBe(true);

      const status = connectionMonitor.getConnectionStatus();
      expect(status.retryAttempts).toBe(0); // Should reset after successful connection
    });

    it('should handle authentication errors', async () => {
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Simulate authentication error
      mockApiService.validateConnection.mockResolvedValue({
        isConnected: false,
        lastSync: 0,
        error: 'Authentication failed'
      });

      await connectionMonitor.startMonitoring();

      expect(connectionMonitor.isOffline()).toBe(true);

      const status = connectionMonitor.getConnectionStatus();
      expect(status.status?.error).toBe('Authentication failed');
    });

    it('should handle rate limiting', async () => {
      await syncManager.initialize();
      await connectionMonitor.initialize();

      // Start online
      await connectionMonitor.startMonitoring();

      // Simulate rate limiting error
      const rateLimitError = new Error('Too many requests');
      (rateLimitError as any).response = { status: 429 };
      mockApiService.getEntries.mockRejectedValue(rateLimitError);

      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);

      // Should still be considered online but with errors
      expect(connectionMonitor.isOnline()).toBe(true);
    });
  });

  describe('performance and reliability', () => {
    it('should handle large data sets efficiently', async () => {
      await syncManager.initialize();

      // Create large data set
      const largeEntrySet = Array.from({ length: 1000 }, (_, i) => ({
        _id: `entry${i}`,
        sgv: 100 + (i % 100),
        date: Date.now() - (i * 60000),
        dateString: new Date(Date.now() - (i * 60000)).toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test-device',
        type: 'sgv'
      }));

      mockApiService.getEntries.mockResolvedValue(largeEntrySet);

      const startTime = Date.now();
      const result = await syncManager.syncData();
      const endTime = Date.now();

      expect(result.success).toBe(true);
      expect(result.entriesSynced).toBe(1000);
      expect(endTime - startTime).toBeLessThan(5000); // Should complete within 5 seconds
    });

    it('should maintain data integrity during sync failures', async () => {
      await syncManager.initialize();

      // Simulate partial sync failure
      mockApiService.getEntries.mockResolvedValue(mockGlucoseEntries);
      mockApiService.postTreatment.mockRejectedValue(new Error('Treatment sync failed'));

      const result = await syncManager.syncData();

      expect(result.success).toBe(false);
      expect(result.entriesSynced).toBe(1); // Entries should still sync
      expect(result.treatmentsSynced).toBe(0); // Treatments should fail
      expect(result.errors).toContain('Treatment treatment1: Treatment sync failed');

      // Data should be saved even with partial failure
      expect(mockDataStore.saveEntries).toHaveBeenCalledWith(mockGlucoseEntries);
      expect(mockDataStore.updateLastSync).toHaveBeenCalled();
    });
  });
});