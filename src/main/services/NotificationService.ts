/**
 * NotificationService for handling sync status notifications and error alerts
 * Requirements: 2.3, 6.2 - Background sync and notifications
 */

import { EventEmitter } from 'events';
import { Notification } from 'electron';
import { SyncResult, SyncStatus } from './SyncManager';

/**
 * Notification types
 */
export enum NotificationType {
  SYNC_SUCCESS = 'SYNC_SUCCESS',
  SYNC_ERROR = 'SYNC_ERROR',
  CONNECTION_RESTORED = 'CONNECTION_RESTORED',
  CONNECTION_LOST = 'CONNECTION_LOST',
  OFFLINE_QUEUE_PROCESSED = 'OFFLINE_QUEUE_PROCESSED',
  DATA_CONFLICT = 'DATA_CONFLICT',
  LOW_GLUCOSE = 'LOW_GLUCOSE',
  HIGH_GLUCOSE = 'HIGH_GLUCOSE'
}

/**
 * Notification configuration
 */
export interface NotificationConfig {
  enabled: boolean;
  syncNotifications: boolean;
  connectionNotifications: boolean;
  glucoseAlerts: boolean;
  soundEnabled: boolean;
  showInTray: boolean;
}

/**
 * Notification data interface
 */
export interface NotificationData {
  type: NotificationType;
  title: string;
  message: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  timestamp: number;
  data?: any;
}

/**
 * Default notification configuration
 */
const DEFAULT_CONFIG: NotificationConfig = {
  enabled: true,
  syncNotifications: true,
  connectionNotifications: true,
  glucoseAlerts: true,
  soundEnabled: true,
  showInTray: true
};

/**
 * NotificationService class
 */
export class NotificationService extends EventEmitter {
  private static instance: NotificationService;
  private config: NotificationConfig;
  private notificationHistory: NotificationData[] = [];
  private maxHistorySize: number = 100;
  private lastNotificationTime: Map<NotificationType, number> = new Map();
  private notificationCooldown: number = 5 * 60 * 1000; // 5 minutes

  private constructor() {
    super();
    this.config = { ...DEFAULT_CONFIG };
  }

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  // For testing purposes
  public static resetInstance(): void {
    if (NotificationService.instance) {
      NotificationService.instance.removeAllListeners();
      NotificationService.instance = null as any;
    }
  }

  /**
   * Initialize the notification service
   */
  public initialize(): void {
    console.log('NotificationService initialized');
  }

  /**
   * Show a notification
   */
  public async showNotification(data: Omit<NotificationData, 'timestamp'>): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    // Check if this notification type should be shown
    if (!this.shouldShowNotification(data.type)) {
      return;
    }

    // Check cooldown period
    if (this.isInCooldown(data.type)) {
      return;
    }

    const notification: NotificationData = {
      ...data,
      timestamp: Date.now()
    };

    // Add to history
    this.addToHistory(notification);

    // Update last notification time
    this.lastNotificationTime.set(data.type, notification.timestamp);

    // Show system notification if supported
    if (Notification.isSupported()) {
      try {
        const systemNotification = new Notification({
          title: notification.title,
          body: notification.message,
          silent: !this.config.soundEnabled,
          urgency: this.getUrgencyLevel(notification.priority)
        });

        systemNotification.show();

        // Handle notification click
        systemNotification.on('click', () => {
          this.emit('notificationClick', notification);
        });

      } catch (error) {
        console.error('Failed to show system notification:', error);
      }
    }

    // Emit notification event for UI handling
    this.emit('notification', notification);

    console.log(`Notification: ${notification.title} - ${notification.message}`);
  }

  /**
   * Handle sync result notifications
   */
  public async handleSyncResult(result: SyncResult): Promise<void> {
    if (!this.config.syncNotifications) {
      return;
    }

    if (result.success) {
      // Only show success notification if there was actual data synced
      if (result.entriesSynced > 0 || result.treatmentsSynced > 0) {
        await this.showNotification({
          type: NotificationType.SYNC_SUCCESS,
          title: 'Sync Complete',
          message: `Synced ${result.entriesSynced} glucose entries and ${result.treatmentsSynced} treatments`,
          priority: 'low',
          data: result
        });
      }
    } else {
      await this.showNotification({
        type: NotificationType.SYNC_ERROR,
        title: 'Sync Failed',
        message: result.errors.length > 0 ? result.errors[0] : 'Unknown sync error',
        priority: 'high',
        data: result
      });
    }
  }

  /**
   * Handle connection status changes
   */
  public async handleConnectionChange(isConnected: boolean, previouslyConnected: boolean): Promise<void> {
    if (!this.config.connectionNotifications) {
      return;
    }

    if (isConnected && !previouslyConnected) {
      await this.showNotification({
        type: NotificationType.CONNECTION_RESTORED,
        title: 'Connection Restored',
        message: 'Successfully reconnected to Nightscout server',
        priority: 'normal'
      });
    } else if (!isConnected && previouslyConnected) {
      await this.showNotification({
        type: NotificationType.CONNECTION_LOST,
        title: 'Connection Lost',
        message: 'Lost connection to Nightscout server. Working offline.',
        priority: 'normal'
      });
    }
  }

  /**
   * Handle offline queue processing
   */
  public async handleOfflineQueueProcessed(processedCount: number): Promise<void> {
    if (!this.config.syncNotifications || processedCount === 0) {
      return;
    }

    await this.showNotification({
      type: NotificationType.OFFLINE_QUEUE_PROCESSED,
      title: 'Offline Data Synced',
      message: `Successfully synced ${processedCount} items from offline queue`,
      priority: 'normal',
      data: { processedCount }
    });
  }

  /**
   * Handle glucose alerts
   */
  public async handleGlucoseAlert(glucoseValue: number, units: 'mg/dL' | 'mmol/L'): Promise<void> {
    if (!this.config.glucoseAlerts) {
      return;
    }

    const lowThreshold = units === 'mg/dL' ? 70 : 3.9;
    const highThreshold = units === 'mg/dL' ? 250 : 13.9;

    if (glucoseValue < lowThreshold) {
      await this.showNotification({
        type: NotificationType.LOW_GLUCOSE,
        title: 'Low Glucose Alert',
        message: `Glucose is ${glucoseValue} ${units}`,
        priority: 'critical',
        data: { glucoseValue, units }
      });
    } else if (glucoseValue > highThreshold) {
      await this.showNotification({
        type: NotificationType.HIGH_GLUCOSE,
        title: 'High Glucose Alert',
        message: `Glucose is ${glucoseValue} ${units}`,
        priority: 'critical',
        data: { glucoseValue, units }
      });
    }
  }

  /**
   * Handle sync conflicts
   */
  public async handleSyncConflict(conflictData: any): Promise<void> {
    await this.showNotification({
      type: NotificationType.DATA_CONFLICT,
      title: 'Data Conflict Detected',
      message: 'Some data conflicts were detected during sync. Please review.',
      priority: 'high',
      data: conflictData
    });
  }

  /**
   * Update notification configuration
   */
  public updateConfig(newConfig: Partial<NotificationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('Notification configuration updated:', this.config);
  }

  /**
   * Get current configuration
   */
  public getConfig(): NotificationConfig {
    return { ...this.config };
  }

  /**
   * Get notification history
   */
  public getHistory(limit?: number): NotificationData[] {
    const history = [...this.notificationHistory].reverse(); // Most recent first
    return limit ? history.slice(0, limit) : history;
  }

  /**
   * Clear notification history
   */
  public clearHistory(): void {
    this.notificationHistory = [];
    console.log('Notification history cleared');
  }

  /**
   * Get unread notifications count
   */
  public getUnreadCount(): number {
    // For now, we'll consider all notifications as read immediately
    // This could be enhanced to track read/unread status
    return 0;
  }

  /**
   * Check if notification should be shown based on type and config
   */
  private shouldShowNotification(type: NotificationType): boolean {
    switch (type) {
      case NotificationType.SYNC_SUCCESS:
      case NotificationType.SYNC_ERROR:
      case NotificationType.OFFLINE_QUEUE_PROCESSED:
        return this.config.syncNotifications;
      
      case NotificationType.CONNECTION_RESTORED:
      case NotificationType.CONNECTION_LOST:
        return this.config.connectionNotifications;
      
      case NotificationType.LOW_GLUCOSE:
      case NotificationType.HIGH_GLUCOSE:
        return this.config.glucoseAlerts;
      
      case NotificationType.DATA_CONFLICT:
        return true; // Always show conflict notifications
      
      default:
        return true;
    }
  }

  /**
   * Check if notification type is in cooldown period
   */
  private isInCooldown(type: NotificationType): boolean {
    const lastTime = this.lastNotificationTime.get(type);
    if (!lastTime) {
      return false;
    }

    const timeSinceLastNotification = Date.now() - lastTime;
    return timeSinceLastNotification < this.notificationCooldown;
  }

  /**
   * Add notification to history
   */
  private addToHistory(notification: NotificationData): void {
    this.notificationHistory.push(notification);
    
    // Trim history if it exceeds max size
    if (this.notificationHistory.length > this.maxHistorySize) {
      this.notificationHistory = this.notificationHistory.slice(-this.maxHistorySize);
    }
  }

  /**
   * Get urgency level for system notifications
   */
  private getUrgencyLevel(priority: string): 'low' | 'normal' | 'critical' {
    switch (priority) {
      case 'low':
        return 'low';
      case 'critical':
        return 'critical';
      default:
        return 'normal';
    }
  }

  /**
   * Shutdown the service
   */
  public shutdown(): void {
    this.removeAllListeners();
    console.log('NotificationService shutdown complete');
  }
}