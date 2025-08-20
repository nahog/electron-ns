import React, { createContext, useContext, useCallback, useEffect, ReactNode } from 'react';
import { useAppContext } from './AppContext';
import { useRealTimeData } from '../hooks/useRealTimeData';
import { Treatment } from '../../shared/types';

// Sync context interface
interface SyncContextType {
  // Sync operations
  syncData: () => Promise<void>;
  syncTreatments: () => Promise<void>;
  submitTreatment: (treatment: Omit<Treatment, '_id' | 'synced'>) => Promise<void>;
  
  // Auto-sync control (legacy - now handled by real-time service)
  startAutoSync: (intervalMinutes?: number) => void;
  stopAutoSync: () => void;
  isAutoSyncEnabled: boolean;
  
  // Real-time data control
  startRealTimeUpdates: () => Promise<void>;
  stopRealTimeUpdates: () => Promise<void>;
  forceRefresh: () => Promise<void>;
  isRealTimeEnabled: boolean;
}

// Create context
const SyncContext = createContext<SyncContextType | undefined>(undefined);

// Provider component
interface SyncProviderProps {
  children: ReactNode;
}

export const SyncProvider: React.FC<SyncProviderProps> = ({ children }) => {
  const { state, actions } = useAppContext();
  const [autoSyncInterval, setAutoSyncInterval] = React.useState<NodeJS.Timeout | null>(null);
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = React.useState(false);
  
  // Use real-time data hook
  const realTimeData = useRealTimeData();

  // Sync glucose data and treatments
  const syncData = useCallback(async () => {
    if (!state.settings?.nightscoutUrl || !window.electronAPI?.sync?.syncData) {
      return;
    }

    try {
      actions.setLoading(true);
      actions.setError(null);

      // Trigger sync through IPC
      const result = await window.electronAPI.sync.syncData();
      
      if (result.success) {
        // Reload data after successful sync
        const endDate = new Date();
        const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);
        const entries = await window.electronAPI.data.getEntries({ start: startDate, end: endDate });
        actions.setGlucoseEntries(entries);
        
        const treatments = await window.electronAPI.data.getTreatments();
        actions.setTreatments(treatments);
        
        actions.setLastSync(Date.now());
        
        // Update connection status
        const status = await window.electronAPI.api.validateConnection();
        actions.setConnectionStatus(status);
      } else {
        actions.setError('Sync failed: ' + result.errors.join(', '));
      }
    } catch (error) {
      console.error('Sync failed:', error);
      actions.setError('Sync failed: ' + (error as Error).message);
    } finally {
      actions.setLoading(false);
    }
  }, [state.settings, actions]);

  // Sync only treatments (for offline queue)
  const syncTreatments = useCallback(async () => {
    if (!window.electronAPI?.sync?.syncPendingTreatments) {
      return;
    }

    try {
      const result = await window.electronAPI.sync.syncPendingTreatments();
      
      if (result.count > 0) {
        // Reload treatments after successful sync
        const treatments = await window.electronAPI.data.getTreatments();
        actions.setTreatments(treatments);
      }
    } catch (error) {
      console.error('Treatment sync failed:', error);
    }
  }, [actions]);

  // Submit a new treatment
  const submitTreatment = useCallback(async (treatmentData: Omit<Treatment, '_id' | 'synced'>) => {
    if (!window.electronAPI?.sync?.queueTreatment) {
      throw new Error('Treatment submission not available');
    }

    try {
      actions.setLoading(true);
      actions.setError(null);

      const treatment: Omit<Treatment, '_id' | 'synced'> = {
        ...treatmentData,
        created_at: new Date().toISOString(),
        enteredBy: 'desktop-client'
      };

      // Queue treatment for submission
      const treatmentId = await window.electronAPI.sync.queueTreatment(treatment);
      
      // Add to local state immediately with the generated ID
      const localTreatment: Treatment = {
        ...treatment,
        _id: treatmentId,
        synced: false
      };
      actions.addTreatment(localTreatment);
      
      // Try to sync if online
      if (state.connectionStatus.isConnected) {
        await syncTreatments();
      }
    } catch (error) {
      console.error('Treatment submission failed:', error);
      actions.setError('Failed to submit treatment: ' + (error as Error).message);
      throw error;
    } finally {
      actions.setLoading(false);
    }
  }, [actions, state.connectionStatus.isConnected, syncTreatments]);

  // Start automatic sync
  const startAutoSync = useCallback((intervalMinutes: number = 5) => {
    if (autoSyncInterval) {
      clearInterval(autoSyncInterval);
    }

    const interval = setInterval(() => {
      if (state.connectionStatus.isConnected) {
        syncData();
      }
    }, intervalMinutes * 60 * 1000);

    setAutoSyncInterval(interval);
    setIsAutoSyncEnabled(true);
  }, [autoSyncInterval, state.connectionStatus.isConnected, syncData]);

  // Stop automatic sync
  const stopAutoSync = useCallback(() => {
    if (autoSyncInterval) {
      clearInterval(autoSyncInterval);
      setAutoSyncInterval(null);
    }
    setIsAutoSyncEnabled(false);
  }, [autoSyncInterval]);

  // Real-time data operations
  const startRealTimeUpdates = useCallback(async () => {
    await realTimeData.start();
  }, [realTimeData]);

  const stopRealTimeUpdates = useCallback(async () => {
    await realTimeData.stop();
  }, [realTimeData]);

  const forceRefresh = useCallback(async () => {
    await realTimeData.forceRefresh();
  }, [realTimeData]);

  // Setup auto-sync based on settings - now uses real-time service
  useEffect(() => {
    if (state.settings?.syncInterval && state.settings.syncInterval > 0) {
      // Use real-time service instead of legacy auto-sync
      if (!realTimeData.isEnabled) {
        startRealTimeUpdates();
      }
      
      // Update real-time config to match settings
      realTimeData.updateConfig({
        baseInterval: state.settings.syncInterval * 60 * 1000
      });
    } else {
      stopRealTimeUpdates();
    }
  }, [state.settings?.syncInterval, realTimeData, startRealTimeUpdates, stopRealTimeUpdates]);

  // Sync when connection is restored
  useEffect(() => {
    if (state.connectionStatus.isConnected && state.lastSync) {
      const timeSinceLastSync = Date.now() - state.lastSync;
      const fiveMinutes = 5 * 60 * 1000;
      
      // Sync if it's been more than 5 minutes since last sync
      if (timeSinceLastSync > fiveMinutes) {
        syncData();
      }
    }
  }, [state.connectionStatus.isConnected, state.lastSync, syncData]);

  const contextValue: SyncContextType = {
    syncData,
    syncTreatments,
    submitTreatment,
    startAutoSync,
    stopAutoSync,
    isAutoSyncEnabled,
    startRealTimeUpdates,
    stopRealTimeUpdates,
    forceRefresh,
    isRealTimeEnabled: realTimeData.isEnabled
  };

  return (
    <SyncContext.Provider value={contextValue}>
      {children}
    </SyncContext.Provider>
  );
};

// Custom hook to use the sync context
export const useSyncContext = (): SyncContextType => {
  const context = useContext(SyncContext);
  if (context === undefined) {
    throw new Error('useSyncContext must be used within a SyncProvider');
  }
  return context;
};

// Convenience hooks for specific sync operations
export const useDataSync = () => {
  const { syncData, isAutoSyncEnabled } = useSyncContext();
  return { syncData, isAutoSyncEnabled };
};

export const useTreatmentSubmission = () => {
  const { submitTreatment, syncTreatments } = useSyncContext();
  return { submitTreatment, syncTreatments };
};