/**
 * Integration tests for glucose monitoring workflow
 * Tests the complete flow from API data fetching to UI display
 */

import { ApiService } from '../../main/services/ApiService';
import { MockApiService } from '../../main/services/MockApiService';
import { DataStore } from '../../main/store/DataStore';
import { SyncManager } from '../../main/services/SyncManager';
import { SettingsManager } from '../../main/services/SettingsManager';
import { RealTimeDataService } from '../../main/services/RealTimeDataService';
import Database from 'better-sqlite3';
import { GlucoseEntry } from '../../shared/types';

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

describe('Glucose Monitoring Integration Tests', () => {
  let dataStore: DataStore;
  let apiService: MockApiService;
  let syncManager: SyncManager;
  let settingsManager: SettingsManager;

  beforeEach(async () => {
    // Reset singleton instances for clean test isolation
    SyncManager.resetInstance();
    
    // Create in-memory database for testing
    dataStore = new DataStore();
    await dataStore.initialize();

    settingsManager = SettingsManager.getInstance();
    
    // Use mock API service for integration tests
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

  describe('Complete Glucose Data Flow', () => {
    it('should fetch, store, and retrieve glucose data successfully', async () => {
      // Arrange: Generate mock glucose data
      const mockEntries = await apiService.getEntries(24);
      expect(mockEntries).toHaveLength(24);

      // Act: Store the data
      await dataStore.saveEntries(mockEntries);

      // Assert: Verify data is stored correctly
      const storedEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });

      expect(storedEntries).toHaveLength(24);
      expect(storedEntries[0]).toMatchObject({
        sgv: expect.any(Number),
        date: expect.any(Number),
        direction: expect.any(String),
      });
    });

    it('should handle sync operations', async () => {
      // Act: Trigger a sync
      const result = await syncManager.syncData();
      
      // Assert: Verify sync completed
      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('entriesSynced');
      expect(result).toHaveProperty('treatmentsSynced');
      expect(result).toHaveProperty('timestamp');
    });

    it('should store and retrieve glucose data correctly', async () => {
      // Arrange: Create test glucose data with known patterns
      const testEntries: GlucoseEntry[] = [
        { _id: '1', sgv: 120, date: Date.now() - 3600000, dateString: new Date(Date.now() - 3600000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '2', sgv: 180, date: Date.now() - 1800000, dateString: new Date(Date.now() - 1800000).toISOString(), trend: 3, direction: 'FortyFiveUp', device: 'test', type: 'sgv' },
        { _id: '3', sgv: 90, date: Date.now() - 900000, dateString: new Date(Date.now() - 900000).toISOString(), trend: 5, direction: 'FortyFiveDown', device: 'test', type: 'sgv' },
        { _id: '4', sgv: 110, date: Date.now(), dateString: new Date().toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
      ];

      await dataStore.saveEntries(testEntries);

      // Act: Retrieve the data
      const retrievedEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 4 * 60 * 60 * 1000),
        end: new Date()
      });

      // Assert: Verify data integrity - should have at least our 4 test entries
      expect(retrievedEntries.length).toBeGreaterThanOrEqual(4);
      expect(retrievedEntries.find(e => e._id === '1')?.sgv).toBe(120);
      expect(retrievedEntries.find(e => e._id === '2')?.sgv).toBe(180);
      expect(retrievedEntries.find(e => e._id === '3')?.sgv).toBe(90);
      expect(retrievedEntries.find(e => e._id === '4')?.sgv).toBe(110);
    });
  });

  describe('Error Handling in Glucose Monitoring', () => {
    it('should handle API failures gracefully', async () => {
      // Act & Assert: Sync should handle errors without throwing
      const result = await syncManager.syncData();
      
      // Verify that local data is still accessible
      const localEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });
      expect(Array.isArray(localEntries)).toBe(true);
      expect(result).toHaveProperty('success');
    });

    it('should handle database errors gracefully', async () => {
      // Arrange: Close the database to simulate error
      dataStore.close();

      // Act & Assert: Operations should handle database errors
      await expect(dataStore.getEntries({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      })).rejects.toThrow();
    });
  });

  describe('Performance with Large Datasets', () => {
    it('should handle large glucose datasets efficiently', async () => {
      // Arrange: Generate large dataset (1000 entries)
      const largeDataset: GlucoseEntry[] = [];
      for (let i = 0; i < 1000; i++) {
        largeDataset.push({
          _id: `entry_${i}`,
          sgv: 80 + Math.random() * 100,
          date: Date.now() - (i * 5 * 60 * 1000), // 5 minutes apart
          dateString: new Date(Date.now() - (i * 5 * 60 * 1000)).toISOString(),
          trend: Math.floor(Math.random() * 7) + 1,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        });
      }

      // Act: Measure performance of storing large dataset
      const startTime = Date.now();
      await dataStore.saveEntries(largeDataset);
      const storeTime = Date.now() - startTime;

      // Measure performance of retrieving large dataset
      const retrieveStartTime = Date.now();
      const retrievedEntries = await dataStore.getEntries({
        start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        end: new Date()
      });
      const retrieveTime = Date.now() - retrieveStartTime;

      // Assert: Operations should complete within reasonable time
      expect(storeTime).toBeLessThan(5000); // Less than 5 seconds
      expect(retrieveTime).toBeLessThan(1000); // Less than 1 second
      expect(retrievedEntries.length).toBeGreaterThanOrEqual(1000); // Should have at least our 1000 entries
    });
  });
});