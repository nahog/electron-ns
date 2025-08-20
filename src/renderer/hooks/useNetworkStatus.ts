/**
 * Network status hook for detecting online/offline state
 * Requirements: 6.3 - Offline mode detection and UI indicators
 */

import { useState, useEffect } from 'react';
import { useAppContext } from '../contexts/AppContext';

export interface NetworkStatus {
  isOnline: boolean;
  isOffline: boolean;
  lastOnlineTime: number | null;
  offlineDuration: number; // milliseconds
}

/**
 * Hook for monitoring network connectivity status
 */
export const useNetworkStatus = (): NetworkStatus => {
  const { state } = useAppContext();
  const [lastOnlineTime, setLastOnlineTime] = useState<number | null>(null);
  const [offlineDuration, setOfflineDuration] = useState<number>(0);

  const isOnline = state.connectionStatus.isConnected;
  const isOffline = !isOnline;

  // Track when we go online/offline
  useEffect(() => {
    if (isOnline) {
      setLastOnlineTime(Date.now());
      setOfflineDuration(0);
    } else if (lastOnlineTime) {
      // Update offline duration periodically
      const interval = setInterval(() => {
        setOfflineDuration(Date.now() - lastOnlineTime);
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [isOnline, lastOnlineTime]);

  // Initialize last online time from connection status
  useEffect(() => {
    if (state.connectionStatus.lastSync > 0 && !lastOnlineTime) {
      setLastOnlineTime(state.connectionStatus.lastSync);
    }
  }, [state.connectionStatus.lastSync, lastOnlineTime]);

  return {
    isOnline,
    isOffline,
    lastOnlineTime,
    offlineDuration
  };
};

/**
 * Hook for browser's navigator.onLine API (fallback)
 */
export const useBrowserNetworkStatus = (): boolean => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
};

/**
 * Format offline duration into human-readable string
 */
export const formatOfflineDuration = (duration: number): string => {
  if (duration < 60000) { // Less than 1 minute
    return 'Just now';
  }

  const minutes = Math.floor(duration / 60000);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ${minutes % 60}m ago`;
  }

  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ago`;
};