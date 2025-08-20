/**
 * useRealTimeData hook for managing automatic data refresh and real-time updates
 * Requirements: 1.3, 5.6 - Real-time UI updates and periodic data fetching
 */

import React, { useEffect, useCallback, useRef } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { GlucoseEntry, Treatment } from '../../shared/types';

/**
 * Real-time data configuration
 */
export interface RealTimeConfig {
  enabled: boolean;
  adaptivePolling: boolean;
  dataFreshnessThreshold: number; // minutes
  baseInterval: number; // milliseconds
}

/**
 * Real-time data status
 */
export interface RealTimeStatus {
  isRunning: boolean;
  currentInterval: number;
  backoffSteps: number;
  lastDataTimestamp: number;
  nextRefreshIn: number;
}

/**
 * Hook return type
 */
export interface UseRealTimeDataReturn {
  status: RealTimeStatus | null;
  config: RealTimeConfig | null;
  isEnabled: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  forceRefresh: () => Promise<void>;
  updateConfig: (config: Partial<RealTimeConfig>) => Promise<void>;
  setAdaptivePolling: (enabled: boolean) => Promise<void>;
  setDataFreshnessThreshold: (minutes: number) => Promise<void>;
}

/**
 * Custom hook for real-time data management
 */
export const useRealTimeData = (): UseRealTimeDataReturn => {
  const { state, actions } = useAppContext();
  const [status, setStatus] = React.useState<RealTimeStatus | null>(null);
  const [config, setConfig] = React.useState<RealTimeConfig | null>(null);
  const [isEnabled, setIsEnabled] = React.useState(false);
  const dataUpdateCallbackRef = useRef<((event: any) => void) | null>(null);

  // Handle data updates from the main process
  const handleDataUpdate = useCallback((event: {
    type: 'glucose' | 'treatments' | 'sync_status';
    data: any;
    timestamp: number;
    isNewData: boolean;
  }) => {
    console.log('Real-time data update received:', event.type, event.isNewData);

    switch (event.type) {
      case 'glucose':
        if (event.isNewData && Array.isArray(event.data)) {
          actions.setGlucoseEntries(event.data as GlucoseEntry[]);
          
          // Update last sync timestamp
          actions.setLastSync(event.timestamp);
          
          // Clear any existing errors
          if (state.error) {
            actions.setError(null);
          }
        }
        break;

      case 'treatments':
        if (event.isNewData && Array.isArray(event.data)) {
          actions.setTreatments(event.data as Treatment[]);
        }
        break;

      case 'sync_status':
        if (event.data) {
          const syncStatus = event.data;
          
          // Update connection status based on sync status
          const connectionStatus = {
            isConnected: syncStatus.isOnline,
            lastSync: syncStatus.lastSync ? new Date(syncStatus.lastSync).getTime() : 0,
            error: syncStatus.lastResult?.errors?.join(', ') || undefined
          };
          
          actions.setConnectionStatus(connectionStatus);
          
          // Update last sync if successful
          if (syncStatus.lastResult?.success) {
            actions.setLastSync(syncStatus.lastResult.timestamp);
          }
        }
        break;
    }
  }, [actions, state.error]);

  // Start real-time data updates
  const start = useCallback(async () => {
    if (!window.electronAPI?.realtime) {
      console.warn('Real-time API not available');
      return;
    }

    try {
      // Set up data update listener
      if (dataUpdateCallbackRef.current) {
        window.electronAPI.realtime.removeDataUpdateListener(dataUpdateCallbackRef.current);
      }
      
      dataUpdateCallbackRef.current = handleDataUpdate;
      window.electronAPI.realtime.onDataUpdate(handleDataUpdate);

      // Start the real-time service
      await window.electronAPI.realtime.start();
      setIsEnabled(true);
      
      console.log('Real-time data updates started');
    } catch (error) {
      console.error('Failed to start real-time updates:', error);
      actions.setError('Failed to start real-time updates');
    }
  }, [handleDataUpdate, actions]);

  // Stop real-time data updates
  const stop = useCallback(async () => {
    if (!window.electronAPI?.realtime) {
      return;
    }

    try {
      // Remove data update listener
      if (dataUpdateCallbackRef.current) {
        window.electronAPI.realtime.removeDataUpdateListener(dataUpdateCallbackRef.current);
        dataUpdateCallbackRef.current = null;
      }

      // Stop the real-time service
      await window.electronAPI.realtime.stop();
      setIsEnabled(false);
      
      console.log('Real-time data updates stopped');
    } catch (error) {
      console.error('Failed to stop real-time updates:', error);
    }
  }, []);

  // Force immediate refresh
  const forceRefresh = useCallback(async () => {
    if (!window.electronAPI?.realtime) {
      return;
    }

    try {
      actions.setLoading(true);
      await window.electronAPI.realtime.forceRefresh();
      console.log('Force refresh completed');
    } catch (error) {
      console.error('Force refresh failed:', error);
      actions.setError('Failed to refresh data');
    } finally {
      actions.setLoading(false);
    }
  }, [actions]);

  // Update configuration
  const updateConfig = useCallback(async (newConfig: Partial<RealTimeConfig>) => {
    if (!window.electronAPI?.realtime) {
      return;
    }

    try {
      await window.electronAPI.realtime.updateConfig(newConfig);
      
      // Reload current config
      const updatedConfig = await window.electronAPI.realtime.getConfig();
      setConfig({
        enabled: isEnabled,
        adaptivePolling: updatedConfig.adaptivePolling,
        dataFreshnessThreshold: updatedConfig.dataFreshnessThreshold,
        baseInterval: updatedConfig.baseInterval
      });
      
      console.log('Real-time configuration updated');
    } catch (error) {
      console.error('Failed to update real-time configuration:', error);
    }
  }, [isEnabled]);

  // Set adaptive polling
  const setAdaptivePolling = useCallback(async (enabled: boolean) => {
    if (!window.electronAPI?.realtime) {
      return;
    }

    try {
      await window.electronAPI.realtime.setAdaptivePolling(enabled);
      
      // Update local config
      if (config) {
        setConfig({ ...config, adaptivePolling: enabled });
      }
      
      console.log(`Adaptive polling ${enabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      console.error('Failed to set adaptive polling:', error);
    }
  }, [config]);

  // Set data freshness threshold
  const setDataFreshnessThreshold = useCallback(async (minutes: number) => {
    if (!window.electronAPI?.realtime) {
      return;
    }

    try {
      await window.electronAPI.realtime.setDataFreshnessThreshold(minutes);
      
      // Update local config
      if (config) {
        setConfig({ ...config, dataFreshnessThreshold: minutes });
      }
      
      console.log(`Data freshness threshold set to ${minutes} minutes`);
    } catch (error) {
      console.error('Failed to set data freshness threshold:', error);
    }
  }, [config]);

  // Load initial status and config
  useEffect(() => {
    const loadInitialData = async () => {
      if (!window.electronAPI?.realtime) {
        return;
      }

      try {
        const [currentStatus, currentConfig] = await Promise.all([
          window.electronAPI.realtime.getStatus(),
          window.electronAPI.realtime.getConfig()
        ]);

        setStatus(currentStatus);
        setConfig({
          enabled: currentStatus.isRunning,
          adaptivePolling: currentConfig.adaptivePolling,
          dataFreshnessThreshold: currentConfig.dataFreshnessThreshold,
          baseInterval: currentConfig.baseInterval
        });
        setIsEnabled(currentStatus.isRunning);
      } catch (error) {
        console.error('Failed to load real-time data status:', error);
      }
    };

    loadInitialData();
  }, []);

  // Update status periodically when enabled
  useEffect(() => {
    if (!isEnabled || !window.electronAPI?.realtime) {
      return;
    }

    const updateStatus = async () => {
      try {
        const currentStatus = await window.electronAPI.realtime.getStatus();
        setStatus(currentStatus);
      } catch (error) {
        console.error('Failed to update real-time status:', error);
      }
    };

    // Update status every 30 seconds
    const statusInterval = setInterval(updateStatus, 30000);

    return () => {
      clearInterval(statusInterval);
    };
  }, [isEnabled]);

  // Auto-start based on settings
  useEffect(() => {
    const autoStart = async () => {
      if (state.settings?.syncInterval && state.settings.syncInterval > 0 && !isEnabled) {
        await start();
      }
    };

    autoStart();
  }, [state.settings?.syncInterval, isEnabled, start]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (dataUpdateCallbackRef.current && window.electronAPI?.realtime) {
        window.electronAPI.realtime.removeDataUpdateListener(dataUpdateCallbackRef.current);
      }
    };
  }, []);

  return {
    status,
    config,
    isEnabled,
    start,
    stop,
    forceRefresh,
    updateConfig,
    setAdaptivePolling,
    setDataFreshnessThreshold
  };
};

/**
 * Hook for accessing real-time status only
 */
export const useRealTimeStatus = () => {
  const { status, isEnabled } = useRealTimeData();
  return { status, isEnabled };
};

/**
 * Hook for force refresh functionality
 */
export const useForceRefresh = () => {
  const { forceRefresh } = useRealTimeData();
  return forceRefresh;
};