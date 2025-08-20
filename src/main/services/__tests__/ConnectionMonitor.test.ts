/**
 * Unit tests for ConnectionMonitor
 * Tests connection monitoring, automatic retry, and conflict resolution
 */

import { ConnectionMonitor, ConnectionState } from '../ConnectionMonitor';
import { ApiService } from '../ApiService';
import { MockApiService } from '../MockApiService';
import { SyncManager } from '../SyncManager';
import { SettingsManager } from '../SettingsManager';
import { ConnectionStatus } from '../../../shared/types';

// Mock dependencies
jest.mock('../ApiService');
jest.mock('../MockApiService');
jest.mock('../SyncManager');
jest.mock('../SettingsManager');

describe('ConnectionMonitor', () => {
  let connectionMonitor: ConnectionMonitor;
  let mockApiService: jest.Mocked<ApiService>;
  let mockMockApiService: jest.Mocked<MockApiService>;
  let mockSyncManager: jest.Mocked<SyncManager>;
  let mockSettingsManager: jest.Mocked<SettingsManager>;

  const mockConnectionStatus: ConnectionStatus = {
    isConnected: true,
    lastSync: Date.now(),
    serverInfo: { version: '1.0.0', apiEnabled: true }
  };

  beforeEach(() => {
    // Reset singleton instance
    ConnectionMonitor.resetInstance();
    
    // Reset mocks
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Mock SyncManager
    mockSyncManager = {
      getInstance: jest.fn().mockReturnValue(mockSyncManager),
      handleOfflineQueue: jest.fn().mockResolvedValue(undefined),
      syncData: jest.fn().mockResolvedValue({
        success: true,
        entriesSynced: 1,
        treatmentsSynced: 0,
        errors: [],
        timestamp: Date.now()
      })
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
      })
    } as any;

    // Mock ApiService
    mockApiService = {
      validateConnection: jest.fn().mockResolvedValue(mockConnectionStatus)
    } as any;

    // Mock MockApiService
    mockMockApiService = {
      validateConnection: jest.fn().mockResolvedValue(mockConnectionStatus)
    } as any;

    // Setup constructor mocks
    (SyncManager.getInstance as jest.Mock).mockReturnValue(mockSyncManager);
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    (ApiService as jest.Mock).mockImplementation(() => mockApiService);
    (MockApiService as jest.Mock).mockImplementation(() => mockMockApiService);

    // Get fresh instance
    connectionMonitor = ConnectionMonitor.getInstance();
  });

  afterEach(() => {
    connectionMonitor.shutdown();
    jest.useRealTimers();
  });

  describe('initialization', () => {
    it('should initialize successfully', async () => {
      await connectionMonitor.initialize();

      expect(mockSettingsManager.getSettings).toHaveBeenCalled();
      expect(ApiService).toHaveBeenCalledWith('https://test.nightscout.com', 'test-secret');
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

      await connectionMonitor.initialize();

      expect(MockApiService).toHaveBeenCalled();
    });
  });

  describe('connection monitoring', () => {
    beforeEach(async () => {
      await connectionMonitor.initialize();
    });

    it('should start monitoring and perform initial connection check', async () => {
      const connectionChangedSpy = jest.fn();
      connectionMonitor.on('connection-changed', connectionChangedSpy);

      await connectionMonitor.startMonitoring();

      expect(mockApiService.validateConnection).toHaveBeenCalled();
      expect(connectionChangedSpy).toHaveBeenCalledWith(
        ConnectionState.ONLINE,
        mockConnectionStatus
      );
    });

    it('should perform periodic connection checks', async () => {
      await connectionMonitor.startMonitoring();

      // Clear initial call
      mockApiService.validateConnection.mockClear();

      // Fast-forward time to trigger periodic check
      jest.advanceTimersByTime(30000); // 30 seconds

      expect(mockApiService.validateConnection).toHaveBeenCalled();
    });

    it('should stop monitoring', async () => {
      await connectionMonitor.startMonitoring();
      connectionMonitor.stopMonitoring();

      // Clear initial calls
      mockApiService.validateConnection.mockClear();

      // Fast-forward time - should not trigger checks
      jest.advanceTimersByTime(60000); // 1 minute

      expect(mockApiService.validateConnection).not.toHaveBeenCalled();
    });

    it('should handle connection lost', async () => {
      const connectionLostSpy = jest.fn();
      connectionMonitor.on('connection-lost', connectionLostSpy);

      // First establish connection
      await connectionMonitor.startMonitoring();

      // Then simulate connection failure
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));

      jest.advanceTimersByTime(30000); // Trigger next check

      await new Promise(resolve => setTimeout(resolve, 0)); // Let promises resolve

      expect(connectionLostSpy).toHaveBeenCalledWith('Network error');
      expect(connectionMonitor.isOffline()).toBe(true);
    });

    it('should handle connection restored', async () => {
      const connectionRestoredSpy = jest.fn();
      connectionMonitor.on('connection-restored', connectionRestoredSpy);

      // Start offline
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      // Then restore connection
      mockApiService.validateConnection.mockResolvedValue(mockConnectionStatus);
      jest.advanceTimersByTime(30000);

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(connectionRestoredSpy).toHaveBeenCalledWith(mockConnectionStatus);
      expect(connectionMonitor.isOnline()).toBe(true);
    });
  });

  describe('automatic retry', () => {
    beforeEach(async () => {
      await connectionMonitor.initialize();
    });

    it('should retry connection attempts with exponential backoff', async () => {
      const retryAttemptSpy = jest.fn();
      connectionMonitor.on('retry-attempt', retryAttemptSpy);

      // Start with failed connection
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      // Should schedule first retry
      expect(retryAttemptSpy).toHaveBeenCalledWith(1, 5);

      // Fast-forward to trigger retry
      jest.advanceTimersByTime(5000); // 5 seconds
      await new Promise(resolve => setTimeout(resolve, 0));

      // Should schedule second retry with longer delay
      expect(retryAttemptSpy).toHaveBeenCalledWith(2, 5);
    });

    it('should stop retrying after max attempts', async () => {
      // Configure for fewer retry attempts
      connectionMonitor.updateConfig({ maxRetryAttempts: 2 });

      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      // Fast-forward through all retry attempts
      for (let i = 0; i < 3; i++) {
        jest.advanceTimersByTime(10000); // 10 seconds
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      const status = connectionMonitor.getConnectionStatus();
      expect(status.retryAttempts).toBe(2);
    });

    it('should reset retry attempts when connection is restored', async () => {
      // Start with failed connection
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      // Trigger a retry
      jest.advanceTimersByTime(5000);
      await new Promise(resolve => setTimeout(resolve, 0));

      // Restore connection
      mockApiService.validateConnection.mockResolvedValue(mockConnectionStatus);
      jest.advanceTimersByTime(5000);
      await new Promise(resolve => setTimeout(resolve, 0));

      const status = connectionMonitor.getConnectionStatus();
      expect(status.retryAttempts).toBe(0);
    });
  });

  describe('sync integration', () => {
    beforeEach(async () => {
      await connectionMonitor.initialize();
    });

    it('should trigger sync when connection is restored', async () => {
      // Start offline
      mockApiService.validateConnection.mockRejectedValue(new Error('Network error'));
      await connectionMonitor.startMonitoring();

      // Restore connection
      mockApiService.validateConnection.mockResolvedValue(mockConnectionStatus);
      jest.advanceTimersByTime(30000);
      await new Promise(resolve => setTimeout(resolve, 0));

      // Fast-forward past the auto-sync delay
      jest.advanceTimersByTime(2000);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(mockSyncManager.handleOfflineQueue).toHaveBeenCalled();
      expect(mockSyncManager.syncData).toHaveBeenCalled();
    });
  });

  describe('conflict resolution', () => {
    beforeEach(async () => {
      await connectionMonitor.initialize();
    });

    it('should detect sync conflicts', () => {
      const localData = [
        {
          _id: 'test1',
          created_at: '2023-01-01T10:00:00Z',
          eventType: 'Sensor Change'
        }
      ];

      const remoteData = [
        {
          _id: 'test1',
          created_at: '2023-01-01T10:02:00Z', // 2 minutes difference
          eventType: 'Sensor Change'
        }
      ];

      const conflicts = connectionMonitor.detectSyncConflicts(localData, remoteData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('treatment');
      expect(conflicts[0].resolved).toBe(false);
    });

    it('should resolve conflicts with local preference', async () => {
      const conflict = {
        type: 'treatment' as const,
        localData: { _id: 'test1', eventType: 'Sensor Change' },
        remoteData: { _id: 'test1', eventType: 'Site Change' },
        timestamp: Date.now(),
        resolved: false
      };

      await connectionMonitor.resolveSyncConflict(conflict, 'local');

      expect(conflict.resolved).toBe(true);
    });

    it('should resolve conflicts with remote preference', async () => {
      const conflict = {
        type: 'treatment' as const,
        localData: { _id: 'test1', eventType: 'Sensor Change' },
        remoteData: { _id: 'test1', eventType: 'Site Change' },
        timestamp: Date.now(),
        resolved: false
      };

      await connectionMonitor.resolveSyncConflict(conflict, 'remote');

      expect(conflict.resolved).toBe(true);
    });
  });

  describe('status and configuration', () => {
    beforeEach(async () => {
      await connectionMonitor.initialize();
    });

    it('should return current connection status', async () => {
      await connectionMonitor.startMonitoring();

      const status = connectionMonitor.getConnectionStatus();

      expect(status.state).toBe(ConnectionState.ONLINE);
      expect(status.status).toEqual(mockConnectionStatus);
      expect(status.retryAttempts).toBe(0);
      expect(status.maxRetryAttempts).toBe(5);
    });

    it('should update configuration', () => {
      const newConfig = {
        checkInterval: 60000,
        maxRetryAttempts: 10
      };

      connectionMonitor.updateConfig(newConfig);

      const config = connectionMonitor.getConfig();
      expect(config.checkInterval).toBe(60000);
      expect(config.maxRetryAttempts).toBe(10);
    });

    it('should force connection check', async () => {
      const status = await connectionMonitor.forceConnectionCheck();

      expect(mockApiService.validateConnection).toHaveBeenCalled();
      expect(status).toEqual(mockConnectionStatus);
    });

    it('should check online/offline status', async () => {
      await connectionMonitor.startMonitoring();

      expect(connectionMonitor.isOnline()).toBe(true);
      expect(connectionMonitor.isOffline()).toBe(false);
      expect(connectionMonitor.isConnecting()).toBe(false);
    });
  });
});