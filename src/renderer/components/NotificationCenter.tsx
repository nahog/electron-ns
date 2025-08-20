/**
 * NotificationCenter component for displaying sync notifications and alerts
 * Requirements: 2.3, 6.2 - Background sync and notifications
 */

import React, { useState, useEffect, useCallback } from 'react';
import '../styles/NotificationCenter.css';

interface Notification {
  type: string;
  title: string;
  message: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  timestamp: number;
  data?: any;
}

interface NotificationConfig {
  enabled: boolean;
  syncNotifications: boolean;
  connectionNotifications: boolean;
  glucoseAlerts: boolean;
  soundEnabled: boolean;
  showInTray: boolean;
}

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
}

const NotificationCenter: React.FC<NotificationCenterProps> = ({ isOpen, onClose }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [config, setConfig] = useState<NotificationConfig | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Load notifications and config
  const loadData = useCallback(async () => {
    if (!window.electronAPI?.notifications) return;

    try {
      setIsLoading(true);
      const [notificationHistory, notificationConfig, unread] = await Promise.all([
        window.electronAPI.notifications.getHistory(50),
        window.electronAPI.notifications.getConfig(),
        window.electronAPI.notifications.getUnreadCount()
      ]);

      setNotifications(notificationHistory as Notification[]);
      setConfig(notificationConfig);
      setUnreadCount(unread);
    } catch (error) {
      console.error('Failed to load notification data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Handle new notifications
  const handleNewNotification = useCallback((notification: Notification) => {
    setNotifications(prev => [notification, ...prev.slice(0, 49)]); // Keep last 50
    setUnreadCount(prev => prev + 1);
  }, []);

  // Update notification config
  const updateConfig = async (newConfig: Partial<NotificationConfig>) => {
    if (!window.electronAPI?.notifications || !config) return;

    try {
      await window.electronAPI.notifications.updateConfig(newConfig);
      setConfig({ ...config, ...newConfig });
    } catch (error) {
      console.error('Failed to update notification config:', error);
    }
  };

  // Clear notification history
  const clearHistory = async () => {
    if (!window.electronAPI?.notifications) return;

    try {
      await window.electronAPI.notifications.clearHistory();
      setNotifications([]);
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to clear notification history:', error);
    }
  };

  // Format timestamp
  const formatTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString();
  };

  // Get priority class
  const getPriorityClass = (priority: string): string => {
    switch (priority) {
      case 'critical': return 'notification-critical';
      case 'high': return 'notification-high';
      case 'low': return 'notification-low';
      default: return 'notification-normal';
    }
  };

  // Get notification icon
  const getNotificationIcon = (type: string): string => {
    switch (type) {
      case 'SYNC_SUCCESS': return '✅';
      case 'SYNC_ERROR': return '❌';
      case 'CONNECTION_RESTORED': return '🔗';
      case 'CONNECTION_LOST': return '🔌';
      case 'OFFLINE_QUEUE_PROCESSED': return '📤';
      case 'DATA_CONFLICT': return '⚠️';
      case 'LOW_GLUCOSE': return '⬇️';
      case 'HIGH_GLUCOSE': return '⬆️';
      default: return '📢';
    }
  };

  // Setup event listeners
  useEffect(() => {
    if (!window.electronAPI?.notifications) return;

    // Load initial data
    loadData();

    // Listen for new notifications
    window.electronAPI.notifications.onNotification(handleNewNotification);

    return () => {
      window.electronAPI.notifications.removeNotificationListener(handleNewNotification);
    };
  }, [loadData, handleNewNotification]);

  if (!isOpen) return null;

  return (
    <div className="notification-center-overlay" onClick={onClose}>
      <div className="notification-center" onClick={(e) => e.stopPropagation()}>
        <div className="notification-header">
          <h3>Notifications</h3>
          <div className="notification-actions">
            <button 
              className="clear-button"
              onClick={clearHistory}
              disabled={notifications.length === 0}
            >
              Clear All
            </button>
            <button className="close-button" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        {config && (
          <div className="notification-settings">
            <h4>Settings</h4>
            <div className="setting-group">
              <label>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => updateConfig({ enabled: e.target.checked })}
                />
                Enable notifications
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.syncNotifications}
                  onChange={(e) => updateConfig({ syncNotifications: e.target.checked })}
                  disabled={!config.enabled}
                />
                Sync notifications
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.connectionNotifications}
                  onChange={(e) => updateConfig({ connectionNotifications: e.target.checked })}
                  disabled={!config.enabled}
                />
                Connection notifications
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.glucoseAlerts}
                  onChange={(e) => updateConfig({ glucoseAlerts: e.target.checked })}
                  disabled={!config.enabled}
                />
                Glucose alerts
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.soundEnabled}
                  onChange={(e) => updateConfig({ soundEnabled: e.target.checked })}
                  disabled={!config.enabled}
                />
                Sound notifications
              </label>
            </div>
          </div>
        )}

        <div className="notification-list">
          {isLoading ? (
            <div className="notification-loading">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="notification-empty">No notifications</div>
          ) : (
            notifications.map((notification, index) => (
              <div 
                key={`${notification.timestamp}-${index}`}
                className={`notification-item ${getPriorityClass(notification.priority)}`}
              >
                <div className="notification-icon">
                  {getNotificationIcon(notification.type)}
                </div>
                <div className="notification-content">
                  <div className="notification-title">{notification.title}</div>
                  <div className="notification-message">{notification.message}</div>
                  <div className="notification-time">
                    {formatTimestamp(notification.timestamp)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationCenter;