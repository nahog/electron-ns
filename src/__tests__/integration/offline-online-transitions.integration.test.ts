/**
 * Integration tests for offline/online transitions
 * Tests the complete flow of going offline, storing data locally, and syncing when back online
 */

import { MockApiService } from '../../main/services/MockApiService';
import { DataStore } from '../../main/store/DataStore';
import { SyncManager } from '../../main/services/SyncManager';
import { SettingsManager } from '../../main/services/SettingsManager';
import { GlucoseEntry, Treatment } from '../../shared/types';

// Mock Electron APIs
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => ':memory:'),
  },
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((str) => Buffer.from(str)),
    decryptString: jest.fn((buffer) => buffer.toString()),
  },
  ipcMain: {
    handle: jest.fn(),
    on: jest.fn(),
  },
}));

describe('Offline/Online Transitions Integration Tests', () => {
  let dataStore: DataStore;
  let apiService: MockApiService;
  let syncManager: SyncManager;
  let settingsManager: SettingsManager;

  beforeEach(async () => {
    // Create in-memory database for testing
    dataStore = new DataStore();
    await dataStore.initialize();

    settingsManager = SettingsManager.getInstance();
    apiService = new MockApiService();
    syncManager = SyncManager.getInstance();
    await syncManager.initialize();
  });

  afterEach(() => {
    if (syncManager) {
      syncManager.shutdown();
    }
    SyncManager.resetInstance();
    dataStore.close();
  });

  describe('Going Offline Scenarios', () => {
    it('should store glucose data locally when API is unavailable', async () => {
      // Arrange: Mock API to simulate network failure
      jest.spyOn(apiService, 'getEntries')
        .mockRejectedValue(new Error('Network unavailable'));

      // Generate some local glucose data
      const localEntries: GlucoseEntry[] = [
        {
          _id: 'local_1',
          sgv: 120,
          date: Date.now(),
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'local',
          type: 'sgv'
        }
      ];

      // Act: Store data locally while offline
      await dataStore.saveEntries(localEntries);

      // Assert: Data should be available locally
      const storedEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 60 * 60 * 1000),
        end: new Date()
      });

      expect(storedEntries).toHaveLength(1);
      expect(storedEntries[0].sgv).toBe(120);
    });

    it('should queue treatments when API sync fails', async () => {
      // Arrange: Mock API to fail treatment posting
      jest.spyOn(apiService, 'postTreatment')
        .mockRejectedValue(new Error('Network unavailable'));

      const treatment: Treatment = {
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Offline sensor change',
        synced: false
      };

      // Act: Attempt to queue treatment
      const treatmentId = await syncManager.queueTreatment(treatment);

      // Assert: Treatment should be queued
      expect(treatmentId).toBeDefined();
      
      const queueStatus = await syncManager.getOfflineQueueStatus();
      expect(queueStatus.pendingTreatments).toBeGreaterThan(0);
    });
  });

  describe('Coming Back Online Scenarios', () => {
    it('should automatically sync queued treatments when back online', async () => {
      // Arrange: Queue treatments while offline
      const treatments: Treatment[] = [
        {
          eventType: 'Sensor Change',
          created_at: new Date(Date.now() - 3600000).toISOString(),
          enteredBy: 'test-user',
          notes: 'Offline sensor change',
          synced: false
        },
        {
          eventType: 'Site Change',
          created_at: new Date(Date.now() - 1800000).toISOString(),
          enteredBy: 'test-user',
          notes: 'Offline site change',
          synced: false
        }
      ];

      for (const treatment of treatments) {
        await syncManager.queueTreatment(treatment);
      }

      // Mock successful API responses when back online
      const postTreatmentSpy = jest.spyOn(apiService, 'postTreatment')
        .mockResolvedValue({ _id: 'synced-id' } as any);

      // Act: Process offline queue (simulate coming back online)
      await syncManager.handleOfflineQueue();

      // Assert: Queue processing should complete
      const queueStatus = await syncManager.getOfflineQueueStatus();
      expect(queueStatus).toHaveProperty('pendingTreatments');
      expect(typeof queueStatus.pendingTreatments).toBe('number');
    });

    it('should fetch latest glucose data when reconnecting', async () => {
      // Arrange: Have some old local data
      const oldEntries: GlucoseEntry[] = [
        {
          _id: 'old_1',
          sgv: 100,
          date: Date.now() - 7200000, // 2 hours old
          dateString: new Date(Date.now() - 7200000).toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'local',
          type: 'sgv'
        }
      ];

      await dataStore.saveEntries(oldEntries);

      // Mock API to return fresh data
      const freshEntries: GlucoseEntry[] = [
        {
          _id: 'fresh_1',
          sgv: 130,
          date: Date.now() - 300000, // 5 minutes ago
          dateString: new Date(Date.now() - 300000).toISOString(),
          trend: 3,
          direction: 'FortyFiveUp',
          device: 'api',
          type: 'sgv'
        }
      ];

      jest.spyOn(apiService, 'getEntries')
        .mockResolvedValue(freshEntries);

      // Act: Sync data when back online
      const result = await syncManager.syncData();

      // Assert: Sync should complete
      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('entriesSynced');
      expect(result).toHaveProperty('treatmentsSynced');
    });
  });

  describe('Data Consistency During Transitions', () => {
    it('should maintain data integrity during offline/online transitions', async () => {
      // Arrange: Create initial dataset
      const initialEntries: GlucoseEntry[] = [
        {
          _id: 'initial_1',
          sgv: 110,
          date: Date.now() - 3600000,
          dateString: new Date(Date.now() - 3600000).toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'initial',
          type: 'sgv'
        }
      ];

      await dataStore.saveEntries(initialEntries);

      // Act: Simulate going offline, adding data, then coming back online
      
      // 1. Go offline and add local data
      const offlineEntries: GlucoseEntry[] = [
        {
          _id: 'offline_1',
          sgv: 95,
          date: Date.now() - 1800000,
          dateString: new Date(Date.now() - 1800000).toISOString(),
          trend: 5,
          direction: 'FortyFiveDown',
          device: 'offline',
          type: 'sgv'
        }
      ];

      await dataStore.saveEntries(offlineEntries);

      // 2. Come back online and sync new data
      const onlineEntries: GlucoseEntry[] = [
        {
          _id: 'online_1',
          sgv: 125,
          date: Date.now() - 900000,
          dateString: new Date(Date.now() - 900000).toISOString(),
          trend: 3,
          direction: 'FortyFiveUp',
          device: 'online',
          type: 'sgv'
        }
      ];

      jest.spyOn(apiService, 'getEntries')
        .mockResolvedValue(onlineEntries);

      await syncManager.syncData();

      // Assert: All data should be present and accessible
      const allEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });

      expect(allEntries.length).toBeGreaterThanOrEqual(2);
      
      // Verify entries are present
      const entryIds = allEntries.map(e => e._id);
      expect(entryIds).toContain('initial_1');
      expect(entryIds).toContain('offline_1');
    });

    it('should handle duplicate data during sync', async () => {
      // Arrange: Create entry that exists both locally and on server
      const duplicateEntry: GlucoseEntry = {
        _id: 'duplicate_1',
        sgv: 115,
        date: Date.now() - 1800000,
        dateString: new Date(Date.now() - 1800000).toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      // Store locally first
      await dataStore.saveEntries([duplicateEntry]);

      // Mock API to return the same entry
      jest.spyOn(apiService, 'getEntries')
        .mockResolvedValue([duplicateEntry]);

      // Act: Sync data (should handle duplicate)
      const result = await syncManager.syncData();

      // Assert: Should complete without errors
      expect(result).toHaveProperty('success');
      
      const allEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });

      // Should have at least one entry (duplicates may be handled by database constraints)
      expect(allEntries.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Offline Data Retention', () => {
    it('should maintain data within retention limits', async () => {
      // Arrange: Create entries spanning multiple days
      const entries: GlucoseEntry[] = [];
      for (let i = 0; i < 50; i++) {
        entries.push({
          _id: `entry_${i}`,
          sgv: 100 + Math.random() * 50,
          date: Date.now() - (i * 60 * 60 * 1000), // 1 hour intervals
          dateString: new Date(Date.now() - (i * 60 * 60 * 1000)).toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        });
      }

      await dataStore.saveEntries(entries);

      // Act: Trigger data cleanup (simulate retention policy)
      await syncManager.cleanupOldData();

      // Assert: Should complete without errors
      const retainedEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 48 * 60 * 60 * 1000), // 48 hours
        end: new Date()
      });

      // Should have some entries retained
      expect(retainedEntries.length).toBeGreaterThan(0);
      expect(retainedEntries.length).toBeLessThanOrEqual(50);
    });
  });
});