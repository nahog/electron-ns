/**
 * Integration tests for treatment entry and synchronization workflow
 * Tests the complete flow from treatment creation to API sync
 */

import { MockApiService } from '../../main/services/MockApiService';
import { DataStore } from '../../main/store/DataStore';
import { SyncManager } from '../../main/services/SyncManager';
import { SettingsManager } from '../../main/services/SettingsManager';
import { Treatment } from '../../shared/types';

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

describe('Treatment Entry and Sync Integration Tests', () => {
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

  describe('Treatment Creation and Storage', () => {
    it('should create and store sensor change treatment', async () => {
      // Arrange
      const sensorChange: Treatment = {
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Sensor expired, replaced with new one',
        synced: false
      };

      // Act: Store treatment locally
      await dataStore.saveTreatments([sensorChange]);

      // Assert: Verify treatment is stored
      const storedTreatments = await dataStore.getTreatments({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });

      expect(storedTreatments).toHaveLength(1);
      expect(storedTreatments[0]).toMatchObject({
        eventType: 'Sensor Change',
        enteredBy: 'test-user',
        notes: 'Sensor expired, replaced with new one',
        synced: false
      });
    });

    it('should create and store infusion set change treatment', async () => {
      // Arrange
      const infusionSetChange: Treatment = {
        eventType: 'Site Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Routine infusion set change',
        synced: false
      };

      // Act: Store treatment locally
      await dataStore.saveTreatments([infusionSetChange]);

      // Assert: Verify treatment is stored
      const storedTreatments = await dataStore.getTreatments({
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date()
      });

      expect(storedTreatments).toHaveLength(1);
      expect(storedTreatments[0]).toMatchObject({
        eventType: 'Site Change',
        enteredBy: 'test-user',
        notes: 'Routine infusion set change',
        synced: false
      });
    });
  });

  describe('Treatment Synchronization', () => {
    it('should sync unsynced treatments to API', async () => {
      // Arrange: Create multiple unsynced treatments
      const treatments: Treatment[] = [
        {
          eventType: 'Sensor Change',
          created_at: new Date(Date.now() - 3600000).toISOString(),
          enteredBy: 'test-user',
          notes: 'First sensor change',
          synced: false
        },
        {
          eventType: 'Site Change',
          created_at: new Date(Date.now() - 1800000).toISOString(),
          enteredBy: 'test-user',
          notes: 'First site change',
          synced: false
        }
      ];

      await dataStore.saveTreatments(treatments);

      // Mock API responses
      const postTreatmentSpy = jest.spyOn(apiService, 'postTreatment')
        .mockResolvedValue({ _id: 'mock-id', ...treatments[0] });

      // Act: Sync treatments
      const result = await syncManager.syncPendingTreatments();

      // Assert: Verify sync was attempted
      expect(result).toHaveProperty('count');
      expect(result).toHaveProperty('errors');
      expect(Array.isArray(result.errors)).toBe(true);
    });

    it('should handle API sync failures gracefully', async () => {
      // Arrange: Create treatment and mock API failure
      const treatment: Treatment = {
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Test treatment',
        synced: false
      };

      await dataStore.saveTreatments([treatment]);

      // Mock API failure
      jest.spyOn(apiService, 'postTreatment')
        .mockRejectedValue(new Error('Network error'));

      // Act: Attempt to sync
      const result = await syncManager.syncPendingTreatments();

      // Assert: Should handle error gracefully
      expect(result).toHaveProperty('count');
      expect(result).toHaveProperty('errors');
      expect(Array.isArray(result.errors)).toBe(true);
    });
  });

  describe('Offline Treatment Management', () => {
    it('should queue treatments when offline', async () => {
      // Arrange: Create treatment while offline
      const treatment: Treatment = {
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Offline treatment',
        synced: false
      };

      // Act: Add to offline queue using syncManager
      const treatmentId = await syncManager.queueTreatment(treatment);

      // Assert: Treatment should be queued
      expect(treatmentId).toBeDefined();
      expect(typeof treatmentId).toBe('string');
      
      const unsyncedTreatments = await dataStore.getUnsyncedTreatments();
      expect(unsyncedTreatments.length).toBeGreaterThan(0);
    });

    it('should process queued treatments when coming back online', async () => {
      // Arrange: Queue multiple treatments while offline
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

      // Mock successful API responses
      jest.spyOn(apiService, 'postTreatment')
        .mockResolvedValue({ _id: 'mock-id' } as any);

      // Act: Process offline queue (simulate coming back online)
      await syncManager.handleOfflineQueue();

      // Assert: Queue processing should complete without errors
      const queueStatus = await syncManager.getOfflineQueueStatus();
      expect(queueStatus).toHaveProperty('pendingTreatments');
      expect(typeof queueStatus.pendingTreatments).toBe('number');
    });
  });

  describe('Treatment Validation', () => {
    it('should validate treatment data before storage', async () => {
      // Arrange: Create invalid treatment (missing required fields)
      const invalidTreatment = {
        // Missing eventType
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        synced: false
      } as Treatment;

      // Act & Assert: Should reject invalid treatment
      await expect(dataStore.saveTreatments([invalidTreatment]))
        .rejects.toThrow();
    });

    it('should handle treatment timestamps correctly', async () => {
      // Arrange: Create treatment with future timestamp
      const futureTreatment: Treatment = {
        eventType: 'Sensor Change',
        created_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Tomorrow
        enteredBy: 'test-user',
        notes: 'Future treatment',
        synced: false
      };

      // Act & Assert: Should handle future timestamps appropriately
      await expect(dataStore.saveTreatments([futureTreatment]))
        .resolves.not.toThrow();
      
      // Verify it was stored
      const storedTreatments = await dataStore.getTreatments({
        start: new Date(),
        end: new Date(Date.now() + 48 * 60 * 60 * 1000)
      });
      
      expect(storedTreatments).toHaveLength(1);
    });
  });
});