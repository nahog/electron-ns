/**
 * Offline indicator component for showing offline status throughout the UI
 * Requirements: 6.3 - Offline mode indicators, 1.5 - Connection status display
 */

import React from 'react';
import { useNetworkStatus, formatOfflineDuration } from '../hooks/useNetworkStatus';
import { useAppContext } from '../contexts/AppContext';
import '../styles/OfflineIndicator.css';

interface OfflineIndicatorProps {
  variant?: 'banner' | 'badge' | 'icon';
  showLastSync?: boolean;
  className?: string;
}

/**
 * Component for displaying offline status and last sync information
 */
const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  variant = 'banner',
  showLastSync = true,
  className = ''
}) => {
  const { state } = useAppContext();
  const { isOffline, lastOnlineTime, offlineDuration } = useNetworkStatus();

  // Don't show anything if we're online
  if (!isOffline) {
    return null;
  }

  const lastSyncTime = state.lastSync || state.connectionStatus.lastSync;
  const hasLastSync = lastSyncTime > 0;

  const renderBanner = () => (
    <div className={`offline-indicator banner ${className}`}>
      <div className="offline-content">
        <div className="offline-icon">📡</div>
        <div className="offline-text">
          <div className="offline-title">You're offline</div>
          <div className="offline-subtitle">
            {hasLastSync && showLastSync ? (
              <>Last sync: {formatOfflineDuration(Date.now() - lastSyncTime)}</>
            ) : (
              'Changes will sync when connection is restored'
            )}
          </div>
        </div>
        <div className="offline-status">
          {lastOnlineTime && (
            <span className="offline-duration">
              Offline for {formatOfflineDuration(offlineDuration)}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  const renderBadge = () => (
    <div className={`offline-indicator badge ${className}`}>
      <span className="offline-icon">📡</span>
      <span className="offline-text">Offline</span>
      {hasLastSync && showLastSync && (
        <span className="offline-sync">
          Last sync: {formatOfflineDuration(Date.now() - lastSyncTime)}
        </span>
      )}
    </div>
  );

  const renderIcon = () => (
    <div 
      className={`offline-indicator icon ${className}`}
      title={`Offline${hasLastSync ? ` - Last sync: ${formatOfflineDuration(Date.now() - lastSyncTime)}` : ''}`}
    >
      <span className="offline-icon">📡</span>
    </div>
  );

  switch (variant) {
    case 'banner':
      return renderBanner();
    case 'badge':
      return renderBadge();
    case 'icon':
      return renderIcon();
    default:
      return renderBanner();
  }
};

export default OfflineIndicator;