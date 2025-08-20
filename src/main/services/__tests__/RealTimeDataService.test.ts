/**
 * Tests for RealTimeDataService
 * Requirements: 1.3, 5.6 - Real-time updates and periodic data fetching
 */

import { RealTimeDataService } from '../RealTimeDataService';
import { SyncManager, SyncStatus } from '../SyncManager';
import { DataStore } from '../../store/DataStore';
import { SettingsManager } from '../SettingsManager';

// Mock dependencies
jest.mock('../SyncManager');
jest.mock('../../store/DataStore');
jest.mock('../SettingsManager');

describe('RealTimeDataService', () => {
  let realTimeService: RealTimeDataService;
  let mockSyncManager: jest.Mocked<SyncManager>;
  let mockDataStore: jest.Mocked<DataStore>;
  let mockSettingsManager: jest.Mocked<SettingsManager>;

  beforeEach(() => {
    // Reset singleton instance
    RealTimeDataService.resetInstance();
    
    // Create mocks
    mockSyncManager = {
      syncData: jest.fn(),
      getSyncStatus: jest.fn(),
    } as any;

    mockDataStore = {
      initialize: jest.fn(),
      getEntries: jest.fn(),
      getTreatments: jest.fn(),
    } as any;

    mockSettingsManager = {
      getSyncInterval: jest.fn(),
    } as any;

    // Mock static getInstance methods
    (SyncManager.getInstance as jest.Mock).mockReturnValue(mockSyncManager);
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);

    // Mock DataStore constructor
    (DataStore as jest.Mock).mockImplementation(() => mockDataStore);

    realTimeService = RealTimeDataService.getInstance();
  });

  afterEach(() => {
    realTimeService.stop();
    jest.clearAllMocks();
    jest.clearAllTimers();
  });

  describe('initialization', () => {
    it('should initialize successfully', async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(5);

      await realTimeService.initialize();

      expect(mockDataStore.initialize).toHaveBeenCalled();
      expect(mockSettingsManager.getSyncInterval).toHaveBeenCalled();
    });

    it('should handle settings loading failure gracefully', async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockRejectedValue(new Error('Settings error'));

      await expect(realTimeService.initialize()).resolves.not.toThrow();
    });
  });

  describe('start and stop', () => {
    beforeEach(async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(5);
      await realTimeService.initialize();
    });

    it('should start real-time updates', () => {
      jest.useFakeTimers();
      
      realTimeService.start();
      
      const status = realTimeService.getStatus();
      expect(status.isRunning).toBe(true);
      
      jest.useRealTimers();
    });

    it('should stop real-time updates', () => {
      jest.useFakeTimers();
      
      realTimeService.start();
      realTimeService.stop();
      
      const status = realTimeService.getStatus();
      expect(status.isRunning).toBe(false);
      
      jest.useRealTimers();
    });

    it('should not start if already running', () => {
      jest.useFakeTimers();
      
      realTimeService.start();
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      
      realTimeService.start();
      
      expect(consoleSpy).toHaveBeenCalledWith('RealTimeDataService already running');
      consoleSpy.mockRestore();
      
      jest.useRealTimers();
    });
  });

  describe('data refresh', () => {
    beforeEach(async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(5);
      await realTimeService.initialize();
    });

    it('should perform data refresh and emit events', async () => {
      const mockGlucoseEntries = [
        { 
          _id: '1', 
          sgv: 120, 
          date: Date.now(), 
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        }
      ];
      const mockTreatments = [
        { 
          _id: '1', 
          eventType: 'Sensor Change' as const, 
          created_at: new Date().toISOString(),
          enteredBy: 'test-user'
        }
      ];

      mockDataStore.getEntries
        .mockResolvedValueOnce([]) // Initial call
        .mockResolvedValueOnce(mockGlucoseEntries); // After sync
      
      mockDataStore.getTreatments
        .mockResolvedValueOnce([]) // Initial call
        .mockResolvedValueOnce(mockTreatments); // After sync

      mockSyncManager.syncData.mockResolvedValue({
        success: true,
        entriesSynced: 1,
        treatmentsSynced: 1,
        errors: [],
        timestamp: Date.now()
      });

      mockSyncManager.getSyncStatus.mockReturnValue({
        status: SyncStatus.IDLE,
        isOnline: true,
        lastSync: new Date(),
        lastResult: null
      });

      const dataUpdateSpy = jest.fn();
      realTimeService.on('dataUpdate', dataUpdateSpy);

      await realTimeService.forceRefresh();

      expect(mockSyncManager.syncData).toHaveBeenCalled();
      expect(dataUpdateSpy).toHaveBeenCalledTimes(3); // glucose, treatments, sync_status
    });

    it('should handle sync errors gracefully', async () => {
      mockSyncManager.syncData.mockRejectedValue(new Error('Sync failed'));

      await expect(realTimeService.forceRefresh()).rejects.toThrow('Sync failed');
    });
  });

  describe('adaptive polling', () => {
    beforeEach(async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(5);
      await realTimeService.initialize();
    });

    it('should adjust polling interval based on data freshness', () => {
      const config = realTimeService.getConfig();
      
      // Enable adaptive polling
      realTimeService.setAdaptivePolling(true);
      
      // Simulate stale data by setting old timestamp
      const oldTimestamp = Date.now() - (15 * 60 * 1000); // 15 minutes ago
      (realTimeService as any).lastDataTimestamp = oldTimestamp;
      
      // Trigger interval adjustment
      (realTimeService as any).adjustPollingInterval();
      
      const status = realTimeService.getStatus();
      expect(status.currentInterval).toBeLessThan(config.baseInterval);
    });

    it('should back off when data is fresh', () => {
      const config = realTimeService.getConfig();
      
      // Enable adaptive polling
      realTimeService.setAdaptivePolling(true);
      
      // Simulate fresh data
      (realTimeService as any).lastDataTimestamp = Date.now();
      
      // Trigger interval adjustment
      (realTimeService as any).adjustPollingInterval();
      
      const status = realTimeService.getStatus();
      expect(status.currentInterval).toBeGreaterThanOrEqual(config.baseInterval);
    });

    it('should disable adaptive polling when requested', () => {
      realTimeService.setAdaptivePolling(false);
      
      const config = realTimeService.getConfig();
      expect(config.adaptivePolling).toBe(false);
    });
  });

  describe('configuration management', () => {
    beforeEach(async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(5);
      await realTimeService.initialize();
    });

    it('should update configuration', () => {
      const newConfig = {
        baseInterval: 10 * 60 * 1000, // 10 minutes
        adaptivePolling: false
      };

      realTimeService.updateConfig(newConfig);

      const config = realTimeService.getConfig();
      expect(config.baseInterval).toBe(newConfig.baseInterval);
      expect(config.adaptivePolling).toBe(newConfig.adaptivePolling);
    });

    it('should set data freshness threshold', () => {
      realTimeService.setDataFreshnessThreshold(15);

      const config = realTimeService.getConfig();
      expect(config.dataFreshnessThreshold).toBe(15);
    });

    it('should get current status', () => {
      const status = realTimeService.getStatus();

      expect(status).toHaveProperty('isRunning');
      expect(status).toHaveProperty('currentInterval');
      expect(status).toHaveProperty('backoffSteps');
      expect(status).toHaveProperty('lastDataTimestamp');
      expect(status).toHaveProperty('nextRefreshIn');
    });
  });

  describe('periodic refresh', () => {
    beforeEach(async () => {
      mockDataStore.initialize.mockResolvedValue(undefined);
      mockSettingsManager.getSyncInterval.mockResolvedValue(1); // 1 minute for faster testing
      await realTimeService.initialize();
    });

    it('should schedule periodic refreshes', (done) => {
      jest.useFakeTimers();
      
      mockSyncManager.syncData.mockResolvedValue({
        success: true,
        entriesSynced: 0,
        treatmentsSynced: 0,
        errors: [],
        timestamp: Date.now()
      });

      mockDataStore.getEntries.mockResolvedValue([]);
      mockDataStore.getTreatments.mockResolvedValue([]);
      mockSyncManager.getSyncStatus.mockReturnValue({
        status: SyncStatus.IDLE,
        isOnline: true,
        lastSync: new Date(),
        lastResult: null
      });

      realTimeService.start();

      // Fast-forward time to trigger refresh
      setTimeout(() => {
        expect(mockSyncManager.syncData).toHaveBeenCalled();
        done();
      }, 100);

      jest.advanceTimersByTime(60000); // 1 minute
      jest.useRealTimers();
    });

    it('should continue polling even if refresh fails', (done) => {
      jest.useFakeTimers();
      
      mockSyncManager.syncData.mockRejectedValue(new Error('Network error'));

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      realTimeService.start();

      setTimeout(() => {
        expect(consoleSpy).toHaveBeenCalledWith('Data refresh failed:', expect.any(Error));
        consoleSpy.mockRestore();
        done();
      }, 100);

      jest.advanceTimersByTime(60000); // 1 minute
      jest.useRealTimers();
    });
  });

  describe('singleton pattern', () => {
    it('should return the same instance', () => {
      const instance1 = RealTimeDataService.getInstance();
      const instance2 = RealTimeDataService.getInstance();

      expect(instance1).toBe(instance2);
    });

    it('should reset instance for testing', () => {
      const instance1 = RealTimeDataService.getInstance();
      
      RealTimeDataService.resetInstance();
      
      const instance2 = RealTimeDataService.getInstance();
      expect(instance1).not.toBe(instance2);
    });
  });
});