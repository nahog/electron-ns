/**
 * Tests for NotificationService
 * Requirements: 2.3, 6.2 - Background sync and notifications
 */

import { NotificationService, NotificationType } from '../NotificationService';

// Mock Electron's Notification
jest.mock('electron', () => {
  const mockNotificationInstance = {
    show: jest.fn(),
    on: jest.fn()
  };

  const mockNotification = jest.fn().mockImplementation(() => mockNotificationInstance);
  (mockNotification as any).isSupported = jest.fn(() => true);

  return {
    Notification: mockNotification
  };
});

describe('NotificationService', () => {
  let notificationService: NotificationService;

  beforeEach(() => {
    // Reset singleton instance
    NotificationService.resetInstance();
    notificationService = NotificationService.getInstance();
    notificationService.initialize();
    
    // Clear all mocks
    jest.clearAllMocks();
  });

  afterEach(() => {
    notificationService.shutdown();
  });

  describe('initialization', () => {
    it('should initialize successfully', () => {
      expect(notificationService).toBeDefined();
      expect(notificationService.getConfig()).toBeDefined();
    });

    it('should return the same instance (singleton)', () => {
      const instance1 = NotificationService.getInstance();
      const instance2 = NotificationService.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('configuration management', () => {
    it('should update configuration', () => {
      const newConfig = {
        enabled: false,
        syncNotifications: false
      };

      notificationService.updateConfig(newConfig);
      const config = notificationService.getConfig();

      expect(config.enabled).toBe(false);
      expect(config.syncNotifications).toBe(false);
    });

    it('should get current configuration', () => {
      const config = notificationService.getConfig();

      expect(config).toHaveProperty('enabled');
      expect(config).toHaveProperty('syncNotifications');
      expect(config).toHaveProperty('connectionNotifications');
      expect(config).toHaveProperty('glucoseAlerts');
      expect(config).toHaveProperty('soundEnabled');
      expect(config).toHaveProperty('showInTray');
    });
  });

  describe('notification display', () => {
    it('should show notification when enabled', async () => {
      const notificationData = {
        type: NotificationType.SYNC_SUCCESS,
        title: 'Test Notification',
        message: 'This is a test',
        priority: 'normal' as const
      };

      await notificationService.showNotification(notificationData);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].title).toBe('Test Notification');
    });

    it('should not show notification when disabled', async () => {
      notificationService.updateConfig({ enabled: false });

      const notificationData = {
        type: NotificationType.SYNC_SUCCESS,
        title: 'Test Notification',
        message: 'This is a test',
        priority: 'normal' as const
      };

      await notificationService.showNotification(notificationData);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });

    it('should respect notification type settings', async () => {
      notificationService.updateConfig({ 
        enabled: true,
        syncNotifications: false 
      });

      const notificationData = {
        type: NotificationType.SYNC_SUCCESS,
        title: 'Sync Notification',
        message: 'Sync completed',
        priority: 'normal' as const
      };

      await notificationService.showNotification(notificationData);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });

    it('should handle cooldown period', async () => {
      const notificationData = {
        type: NotificationType.SYNC_SUCCESS,
        title: 'Test Notification',
        message: 'This is a test',
        priority: 'normal' as const
      };

      // Show first notification
      await notificationService.showNotification(notificationData);
      
      // Try to show same type immediately (should be blocked by cooldown)
      await notificationService.showNotification(notificationData);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
    });
  });

  describe('sync result handling', () => {
    it('should handle successful sync result', async () => {
      const syncResult = {
        success: true,
        entriesSynced: 5,
        treatmentsSynced: 2,
        errors: [],
        timestamp: Date.now()
      };

      await notificationService.handleSyncResult(syncResult);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.SYNC_SUCCESS);
    });

    it('should handle failed sync result', async () => {
      const syncResult = {
        success: false,
        entriesSynced: 0,
        treatmentsSynced: 0,
        errors: ['Network error'],
        timestamp: Date.now()
      };

      await notificationService.handleSyncResult(syncResult);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.SYNC_ERROR);
    });

    it('should not show success notification for empty sync', async () => {
      const syncResult = {
        success: true,
        entriesSynced: 0,
        treatmentsSynced: 0,
        errors: [],
        timestamp: Date.now()
      };

      await notificationService.handleSyncResult(syncResult);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });
  });

  describe('connection change handling', () => {
    it('should handle connection restored', async () => {
      await notificationService.handleConnectionChange(true, false);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.CONNECTION_RESTORED);
    });

    it('should handle connection lost', async () => {
      await notificationService.handleConnectionChange(false, true);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.CONNECTION_LOST);
    });

    it('should not notify if connection state unchanged', async () => {
      await notificationService.handleConnectionChange(true, true);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });
  });

  describe('glucose alerts', () => {
    it('should handle low glucose alert', async () => {
      await notificationService.handleGlucoseAlert(65, 'mg/dL');

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.LOW_GLUCOSE);
      expect(history[0].priority).toBe('critical');
    });

    it('should handle high glucose alert', async () => {
      await notificationService.handleGlucoseAlert(300, 'mg/dL');

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.HIGH_GLUCOSE);
      expect(history[0].priority).toBe('critical');
    });

    it('should handle mmol/L units', async () => {
      await notificationService.handleGlucoseAlert(3.5, 'mmol/L');

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.LOW_GLUCOSE);
    });

    it('should not alert for normal glucose values', async () => {
      await notificationService.handleGlucoseAlert(120, 'mg/dL');

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });

    it('should respect glucose alert settings', async () => {
      notificationService.updateConfig({ glucoseAlerts: false });

      await notificationService.handleGlucoseAlert(65, 'mg/dL');

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });
  });

  describe('offline queue handling', () => {
    it('should handle offline queue processed', async () => {
      await notificationService.handleOfflineQueueProcessed(3);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.OFFLINE_QUEUE_PROCESSED);
    });

    it('should not notify for empty queue processing', async () => {
      await notificationService.handleOfflineQueueProcessed(0);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });
  });

  describe('history management', () => {
    it('should maintain notification history', async () => {
      const notifications = [
        { type: NotificationType.SYNC_SUCCESS, title: 'Test 1', message: 'Message 1', priority: 'normal' as const },
        { type: NotificationType.SYNC_ERROR, title: 'Test 2', message: 'Message 2', priority: 'high' as const },
        { type: NotificationType.CONNECTION_RESTORED, title: 'Test 3', message: 'Message 3', priority: 'normal' as const }
      ];

      for (const notification of notifications) {
        await notificationService.showNotification(notification);
      }

      const history = notificationService.getHistory();
      expect(history).toHaveLength(3);
    });

    it('should limit history size', async () => {
      // Create more notifications than the max history size
      for (let i = 0; i < 150; i++) {
        await notificationService.showNotification({
          type: NotificationType.SYNC_SUCCESS,
          title: `Test ${i}`,
          message: `Message ${i}`,
          priority: 'normal'
        });
      }

      const history = notificationService.getHistory();
      expect(history.length).toBeLessThanOrEqual(100); // Max history size
    });

    it('should clear history', () => {
      // Add some notifications first
      notificationService.showNotification({
        type: NotificationType.SYNC_SUCCESS,
        title: 'Test',
        message: 'Message',
        priority: 'normal'
      });

      notificationService.clearHistory();

      const history = notificationService.getHistory();
      expect(history).toHaveLength(0);
    });

    it('should get limited history', async () => {
      // Temporarily disable cooldown for this test
      (notificationService as any).notificationCooldown = 0;
      
      const notifications = Array.from({ length: 10 }, (_, i) => ({
        type: NotificationType.SYNC_SUCCESS,
        title: `Test ${i}`,
        message: `Message ${i}`,
        priority: 'normal' as const
      }));

      for (const notification of notifications) {
        await notificationService.showNotification(notification);
      }

      const limitedHistory = notificationService.getHistory(5);
      expect(limitedHistory).toHaveLength(5);
    });
  });

  describe('conflict handling', () => {
    it('should handle sync conflicts', async () => {
      const conflictData = {
        type: 'glucose_entries',
        conflicts: [{ id: '1', type: 'DATA_MISMATCH' }]
      };

      await notificationService.handleSyncConflict(conflictData);

      const history = notificationService.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe(NotificationType.DATA_CONFLICT);
      expect(history[0].priority).toBe('high');
    });
  });
});