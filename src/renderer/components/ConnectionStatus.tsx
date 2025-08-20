import React from 'react';
import { ConnectionStatus as ConnectionStatusType } from '../types/data-models';
import { useNetworkStatus, formatOfflineDuration } from '../hooks/useNetworkStatus';
import { useSettings } from '../contexts/AppContext';
import '../styles/ConnectionStatus.css';

interface ConnectionStatusProps {
  connectionStatus: ConnectionStatusType;
  lastSync?: number | null;
  compact?: boolean;
}

/**
 * Formats the last sync timestamp into a human-readable string
 */
const formatLastSync = (timestamp: number): string => {
  const now = Date.now();
  const diffMinutes = Math.floor((now - timestamp) / (1000 * 60));
  
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes === 1) return '1 min ago';
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
};

/**
 * Gets the appropriate status class based on connection state
 */
const getStatusClass = (status: ConnectionStatusType): string => {
  if (status.isConnected) {
    return 'connected';
  } else if (status.error) {
    return 'error';
  } else {
    return 'disconnected';
  }
};

/**
 * Gets the status icon based on connection state
 */
const getStatusIcon = (status: ConnectionStatusType): string => {
  if (status.isConnected) {
    return '●'; // Connected
  } else if (status.error) {
    return '⚠'; // Error
  } else {
    return '○'; // Disconnected
  }
};

/**
 * Gets the status text based on connection state
 */
const getStatusText = (status: ConnectionStatusType): string => {
  if (status.isConnected) {
    return 'Connected';
  } else if (status.error) {
    return 'Connection Error';
  } else {
    return 'Disconnected';
  }
};

const ConnectionStatus: React.FC<ConnectionStatusProps> = ({ 
  connectionStatus, 
  lastSync,
  compact = false 
}) => {
  const { isOffline, offlineDuration } = useNetworkStatus();
  const settings = useSettings();
  const statusClass = getStatusClass(connectionStatus);
  const statusIcon = getStatusIcon(connectionStatus);
  const statusText = getStatusText(connectionStatus);
  const syncTime = lastSync || connectionStatus.lastSync;
  const isDevelopmentMode = settings?.developmentMode || false;

  if (compact) {
    return (
      <div className={`connection-status compact ${statusClass}`} 
           title={`${statusText}${connectionStatus.error ? `: ${connectionStatus.error}` : ''}`}>
        <span className="status-icon">{statusIcon}</span>
        <span className="status-text">{statusText}</span>
      </div>
    );
  }

  return (
    <div className={`connection-status ${statusClass}`}>
      <div className="status-header">
        <span className="status-icon">{statusIcon}</span>
        <span className="status-text">{statusText}</span>
      </div>
      
      {syncTime > 0 && (
        <div className="sync-info">
          <span className="sync-label">Last sync:</span>
          <span className="sync-time" title={new Date(syncTime).toLocaleString()}>
            {formatLastSync(syncTime)}
          </span>
        </div>
      )}
      
      {isOffline && offlineDuration > 0 && (
        <div className="offline-info">
          <span className="offline-label">Offline for:</span>
          <span className="offline-duration">
            {formatOfflineDuration(offlineDuration)}
          </span>
        </div>
      )}
      
      {isDevelopmentMode && (
        <div className="development-mode-info">
          <div className="dev-mode-indicator">
            🧪 Development Mode Active
          </div>
          <div className="dev-mode-description">
            Using mock data for testing
          </div>
        </div>
      )}
      
      {connectionStatus.serverInfo && (
        <div className="server-info">
          <div className="server-version">
            Nightscout v{connectionStatus.serverInfo.version}
          </div>
          {!connectionStatus.serverInfo.apiEnabled && (
            <div className="api-warning">
              ⚠ API access may be limited
            </div>
          )}
        </div>
      )}
      
      {connectionStatus.error && (
        <div className="error-message" title={connectionStatus.error}>
          {connectionStatus.error}
        </div>
      )}
    </div>
  );
};

export default ConnectionStatus;