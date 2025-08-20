/**
 * Tests for OfflineDataManager
 * Requirements: 6.1, 6.5 - Local data retention policies and storage management
 */

import { OfflineDataManager } from '../OfflineDataManager';

// Mock dependencies
jest.mock('../../store/DataStore');
jest.mock('../SettingsManager');

describe('OfflineDataManager', () => {
  let offlineDataManager: OfflineDataManager;

  beforeEach(() => {
    // Reset the singleton instance
    OfflineDataManager.resetInstance();
    offlineDataManager = OfflineDataManager.getInstance();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should get singleton instance', () => {
      const instance1 = OfflineDataManager.getInstance();
      const instance2 = OfflineDataManager.getInstance();
      expect(instance1).toBe(instance2);
    });

    it('should have default retention policy', () => {
      const policy = offlineDataManager.getRetentionPolicy();
      
      expect(policy).toHaveProperty('glucoseDataHours');
      expect(policy).toHaveProperty('treatmentDataDays');
      expect(policy).toHaveProperty('maxGlucoseEntries');
      expect(policy).toHaveProperty('maxTreatments');
      expect(policy).toHaveProperty('cleanupIntervalHours');
      
      expect(policy.glucoseDataHours).toBe(48);
      expect(policy.maxGlucoseEntries).toBe(5000);
    });
  });

  describe('retention policy management', () => {
    it('should update retention policy', async () => {
      const newPolicy = {
        glucoseDataHours: 36,
        maxGlucoseEntries: 3000
      };

      await offlineDataManager.updateRetentionPolicy(newPolicy);

      const policy = offlineDataManager.getRetentionPolicy();
      expect(policy.glucoseDataHours).toBe(36);
      expect(policy.maxGlucoseEntries).toBe(3000);
      // Other properties should remain unchanged
      expect(policy.treatmentDataDays).toBe(30);
    });

    it('should get current retention policy', () => {
      const policy = offlineDataManager.getRetentionPolicy();
      
      expect(policy).toHaveProperty('glucoseDataHours');
      expect(policy).toHaveProperty('treatmentDataDays');
      expect(policy).toHaveProperty('maxGlucoseEntries');
      expect(policy).toHaveProperty('maxTreatments');
      expect(policy).toHaveProperty('cleanupIntervalHours');
    });
  });

  describe('shutdown', () => {
    it('should shutdown cleanly', () => {
      expect(() => offlineDataManager.shutdown()).not.toThrow();
    });
  });
});