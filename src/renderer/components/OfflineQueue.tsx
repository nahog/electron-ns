/**
 * OfflineQueue component for displaying pending treatments and sync status
 * Requirements: 6.1 - Offline queue display for pending treatments
 */

import React, { useState, useEffect } from 'react';
import { Treatment } from '../types/data-models';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useSyncContext } from '../contexts/SyncContext';
import '../styles/OfflineQueue.css';

interface OfflineQueueStats {
  pendingTreatments: number;
  queueSize: number;
  oldestPendingItem: Date | null;
  estimatedSyncTime: number;
}

interface OfflineQueueProps {
  variant?: 'full' | 'compact' | 'badge';
  showSyncButton?: boolean;
  maxItems?: number;
}

/**
 * Component for displaying offline queue status and pending items
 */
const OfflineQueue: React.FC<OfflineQueueProps> = ({
  variant = 'full',
  showSyncButton = true,
  maxItems = 10
}) => {
  const [pendingTreatments, setPendingTreatments] = useState<Treatment[]>([]);
  const [queueStats, setQueueStats] = useState<OfflineQueueStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { isOffline } = useNetworkStatus();
  const { syncTreatments } = useSyncContext();

  // Load pending treatments and queue stats
  useEffect(() => {
    const loadQueueData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        if ((window as any).electronAPI?.offlineData?.getPendingTreatments) {
          const treatments = await (window as any).electronAPI.offlineData.getPendingTreatments();
          setPendingTreatments(treatments);
        }

        if ((window as any).electronAPI?.offlineData?.getOfflineQueueStats) {
          const stats = await (window as any).electronAPI.offlineData.getOfflineQueueStats();
          setQueueStats(stats);
        }
      } catch (error) {
        console.error('Failed to load offline queue data:', error);
        setError('Failed to load offline queue');
      } finally {
        setIsLoading(false);
      }
    };

    loadQueueData();

    // Refresh every 30 seconds
    const interval = setInterval(loadQueueData, 30000);
    return () => clearInterval(interval);
  }, []);

  // Handle sync button click
  const handleSync = async () => {
    if (isOffline) {
      setError('Cannot sync while offline');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      await syncTreatments();
      
      // Reload queue data after sync
      if ((window as any).electronAPI?.offlineData?.getPendingTreatments) {
        const treatments = await (window as any).electronAPI.offlineData.getPendingTreatments();
        setPendingTreatments(treatments);
      }
      
      if ((window as any).electronAPI?.offlineData?.getOfflineQueueStats) {
        const stats = await (window as any).electronAPI.offlineData.getOfflineQueueStats();
        setQueueStats(stats);
      }
    } catch (error) {
      console.error('Sync failed:', error);
      setError('Sync failed: ' + (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  // Format treatment for display
  const formatTreatment = (treatment: Treatment): string => {
    const date = new Date(treatment.created_at).toLocaleString();
    const notes = treatment.notes ? ` - ${treatment.notes}` : '';
    return `${treatment.eventType} (${date})${notes}`;
  };

  // Format estimated sync time
  const formatSyncTime = (seconds: number): string => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
  };

  // Don't show anything if no pending items and not offline
  if (!isOffline && pendingTreatments.length === 0) {
    return null;
  }

  if (variant === 'badge') {
    return (
      <div className="offline-queue badge">
        {pendingTreatments.length > 0 && (
          <div className="queue-badge" title={`${pendingTreatments.length} pending treatments`}>
            <span className="queue-icon">📤</span>
            <span className="queue-count">{pendingTreatments.length}</span>
          </div>
        )}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="offline-queue compact">
        {pendingTreatments.length > 0 && (
          <div className="queue-summary">
            <div className="queue-header">
              <span className="queue-icon">📤</span>
              <span className="queue-title">Pending Sync</span>
              <span className="queue-count">{pendingTreatments.length}</span>
            </div>
            {showSyncButton && !isOffline && (
              <button 
                className="sync-button compact"
                onClick={handleSync}
                disabled={isLoading}
              >
                {isLoading ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="offline-queue full">
      <div className="queue-header">
        <h3>Offline Queue</h3>
        {queueStats && (
          <div className="queue-stats">
            <span className="stat-item">
              <span className="stat-label">Pending:</span>
              <span className="stat-value">{queueStats.pendingTreatments}</span>
            </span>
            {queueStats.estimatedSyncTime > 0 && (
              <span className="stat-item">
                <span className="stat-label">Est. sync time:</span>
                <span className="stat-value">{formatSyncTime(queueStats.estimatedSyncTime)}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="queue-error">
          <span className="error-icon">⚠️</span>
          <span className="error-message">{error}</span>
        </div>
      )}

      {isLoading && (
        <div className="queue-loading">
          <span className="loading-spinner"></span>
          <span>Loading queue...</span>
        </div>
      )}

      {pendingTreatments.length === 0 ? (
        <div className="queue-empty">
          <span className="empty-icon">✅</span>
          <span className="empty-message">All treatments synced</span>
        </div>
      ) : (
        <div className="queue-content">
          <div className="queue-list">
            {pendingTreatments.slice(0, maxItems).map((treatment, index) => (
              <div key={treatment._id || index} className="queue-item">
                <div className="item-icon">📝</div>
                <div className="item-content">
                  <div className="item-title">{treatment.eventType}</div>
                  <div className="item-details">
                    <span className="item-date">
                      {new Date(treatment.created_at).toLocaleString()}
                    </span>
                    {treatment.notes && (
                      <span className="item-notes">{treatment.notes}</span>
                    )}
                  </div>
                </div>
                <div className="item-status">
                  <span className="status-pending">Pending</span>
                </div>
              </div>
            ))}
            
            {pendingTreatments.length > maxItems && (
              <div className="queue-item more-items">
                <div className="item-content">
                  <span>... and {pendingTreatments.length - maxItems} more items</span>
                </div>
              </div>
            )}
          </div>

          {showSyncButton && (
            <div className="queue-actions">
              <button 
                className="sync-button"
                onClick={handleSync}
                disabled={isLoading || isOffline}
                title={isOffline ? 'Cannot sync while offline' : 'Sync pending treatments'}
              >
                {isLoading ? (
                  <>
                    <span className="button-spinner"></span>
                    Syncing...
                  </>
                ) : (
                  <>
                    <span className="button-icon">🔄</span>
                    Sync {pendingTreatments.length} Items
                  </>
                )}
              </button>
              
              {isOffline && (
                <div className="offline-notice">
                  Items will sync automatically when connection is restored
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {queueStats?.oldestPendingItem && (
        <div className="queue-footer">
          <span className="oldest-item">
            Oldest pending: {new Date(queueStats.oldestPendingItem).toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
};

export default OfflineQueue;