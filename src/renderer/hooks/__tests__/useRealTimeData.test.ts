/**
 * Tests for useRealTimeData hook
 * Requirements: 1.3, 5.6 - Real-time UI updates and periodic data fetching
 */

import { renderHook, act } from '@testing-library/react';
import { useRealTimeData } from '../useRealTimeData';
import { useAppContext } from '../../contexts/AppContext';

// Mock dependencies
jest.mock('../../contexts/AppContext');

// Mock electron API
const mockElectronAPI = {
  realtime: {
    start: jest.fn(),
    stop: jest.fn(),
    forceRefresh: jest.fn(),
    getStatus: jest.fn(),
    getConfig: jest.fn(),
    updateConfig: jest.fn(),
    setAdaptivePolling: jest.fn(),
    setDataFreshnessThreshold: jest.fn(),
    onDataUpdate: jest.fn(),
    removeDataUpdateListener: jest.fn(),
  }
};

// Mock window.electronAPI
Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true
});

// Extend Window interface for tests
declare global {
  interface Window {
    electronAPI: typeof mockElectronAPI;
  }
}

describe('useRealTimeData', () => {
  const mockActions = {
    setGlucoseEntries: jest.fn(),
    setTreatments: jest.fn(),
    setConnectionStatus: jest.fn(),
    setLastSync: jest.fn(),
    setError: jest.fn(),
    setLoading: jest.fn(),
  };

  const mockState = {
    error: null,
    settings: {
      syncInterval: 5
    }
  };

  beforeEach(() => {
    (useAppContext as jest.Mock).mockReturnValue({
      state: mockState,
      actions: mockActions
    });

    // Reset all mocks
    Object.values(mockElectronAPI.realtime).forEach(mock => {
      if (jest.isMockFunction(mock)) {
        mock.mockReset();
      }
    });
    Object.values(mockActions).forEach(mock => mock.mockReset());
  });

  describe('initialization', () => {
    it('should load initial status and config', async () => {
      const mockStatus = {
        isRunning: false,
        currentInterval: 300000,
        backoffSteps: 0,
        lastDataTimestamp: 0,
        nextRefreshIn: 0
      };

      const mockConfig = {
        baseInterval: 300000,
        maxInterval: 900000,
        minInterval: 60000,
        adaptivePolling: true,
        dataFreshnessThreshold: 10,
        backoffMultiplier: 1.5,
        maxBackoffSteps: 3
      };

      mockElectronAPI.realtime.getStatus.mockResolvedValue(mockStatus);
      mockElectronAPI.realtime.getConfig.mockResolvedValue(mockConfig);

      const { result } = renderHook(() => useRealTimeData());

      // Wait for initial load
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });

      expect(mockElectronAPI.realtime.getStatus).toHaveBeenCalled();
      expect(mockElectronAPI.realtime.getConfig).toHaveBeenCalled();
      expect(result.current.isEnabled).toBe(false);
    });

    it('should handle API unavailability gracefully', async () => {
      // Remove electronAPI
      delete (window as any).electronAPI;

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      // Should not throw error
      expect(result.current.isEnabled).toBe(false);
    });
  });

  describe('start and stop operations', () => {
    it('should start real-time updates', async () => {
      mockElectronAPI.realtime.start.mockResolvedValue({ success: true });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      expect(mockElectronAPI.realtime.start).toHaveBeenCalled();
      expect(mockElectronAPI.realtime.onDataUpdate).toHaveBeenCalled();
      expect(result.current.isEnabled).toBe(true);
    });

    it('should stop real-time updates', async () => {
      mockElectronAPI.realtime.stop.mockResolvedValue({ success: true });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.stop();
      });

      expect(mockElectronAPI.realtime.stop).toHaveBeenCalled();
      expect(mockElectronAPI.realtime.removeDataUpdateListener).toHaveBeenCalled();
      expect(result.current.isEnabled).toBe(false);
    });

    it('should handle start errors', async () => {
      mockElectronAPI.realtime.start.mockRejectedValue(new Error('Start failed'));

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      expect(mockActions.setError).toHaveBeenCalledWith('Failed to start real-time updates');
    });
  });

  describe('force refresh', () => {
    it('should perform force refresh', async () => {
      mockElectronAPI.realtime.forceRefresh.mockResolvedValue({ success: true });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.forceRefresh();
      });

      expect(mockElectronAPI.realtime.forceRefresh).toHaveBeenCalled();
      expect(mockActions.setLoading).toHaveBeenCalledWith(true);
      expect(mockActions.setLoading).toHaveBeenCalledWith(false);
    });

    it('should handle force refresh errors', async () => {
      mockElectronAPI.realtime.forceRefresh.mockRejectedValue(new Error('Refresh failed'));

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.forceRefresh();
      });

      expect(mockActions.setError).toHaveBeenCalledWith('Failed to refresh data');
      expect(mockActions.setLoading).toHaveBeenCalledWith(false);
    });
  });

  describe('configuration management', () => {
    it('should update configuration', async () => {
      const newConfig = { baseInterval: 600000 };
      const updatedConfig = {
        baseInterval: 600000,
        adaptivePolling: true,
        dataFreshnessThreshold: 10
      };

      mockElectronAPI.realtime.updateConfig.mockResolvedValue({ success: true });
      mockElectronAPI.realtime.getConfig.mockResolvedValue(updatedConfig);

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.updateConfig(newConfig);
      });

      expect(mockElectronAPI.realtime.updateConfig).toHaveBeenCalledWith(newConfig);
      expect(mockElectronAPI.realtime.getConfig).toHaveBeenCalled();
    });

    it('should set adaptive polling', async () => {
      mockElectronAPI.realtime.setAdaptivePolling.mockResolvedValue({ success: true });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.setAdaptivePolling(false);
      });

      expect(mockElectronAPI.realtime.setAdaptivePolling).toHaveBeenCalledWith(false);
    });

    it('should set data freshness threshold', async () => {
      mockElectronAPI.realtime.setDataFreshnessThreshold.mockResolvedValue({ success: true });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.setDataFreshnessThreshold(15);
      });

      expect(mockElectronAPI.realtime.setDataFreshnessThreshold).toHaveBeenCalledWith(15);
    });
  });

  describe('data update handling', () => {
    it('should handle glucose data updates', async () => {
      const mockGlucoseData = [
        { 
          _id: '1', 
          sgv: 120, 
          date: Date.now(), 
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        }
      ];

      let dataUpdateCallback: (event: any) => void;
      mockElectronAPI.realtime.onDataUpdate.mockImplementation((callback) => {
        dataUpdateCallback = callback;
      });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      // Simulate data update
      act(() => {
        dataUpdateCallback!({
          type: 'glucose',
          data: mockGlucoseData,
          timestamp: Date.now(),
          isNewData: true
        });
      });

      expect(mockActions.setGlucoseEntries).toHaveBeenCalledWith(mockGlucoseData);
      expect(mockActions.setLastSync).toHaveBeenCalled();
    });

    it('should handle treatment data updates', async () => {
      const mockTreatmentData = [
        { 
          _id: '1', 
          eventType: 'Sensor Change' as const, 
          created_at: new Date().toISOString(),
          enteredBy: 'test-user'
        }
      ];

      let dataUpdateCallback: (event: any) => void;
      mockElectronAPI.realtime.onDataUpdate.mockImplementation((callback) => {
        dataUpdateCallback = callback;
      });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      // Simulate data update
      act(() => {
        dataUpdateCallback!({
          type: 'treatments',
          data: mockTreatmentData,
          timestamp: Date.now(),
          isNewData: true
        });
      });

      expect(mockActions.setTreatments).toHaveBeenCalledWith(mockTreatmentData);
    });

    it('should handle sync status updates', async () => {
      const mockSyncStatus = {
        isOnline: true,
        lastSync: new Date(),
        lastResult: { success: true, timestamp: Date.now() }
      };

      let dataUpdateCallback: (event: any) => void;
      mockElectronAPI.realtime.onDataUpdate.mockImplementation((callback) => {
        dataUpdateCallback = callback;
      });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      // Simulate sync status update
      act(() => {
        dataUpdateCallback!({
          type: 'sync_status',
          data: mockSyncStatus,
          timestamp: Date.now(),
          isNewData: true
        });
      });

      expect(mockActions.setConnectionStatus).toHaveBeenCalled();
      expect(mockActions.setLastSync).toHaveBeenCalled();
    });

    it('should ignore updates when isNewData is false', async () => {
      const mockGlucoseData = [
        { 
          _id: '1', 
          sgv: 120, 
          date: Date.now(), 
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test',
          type: 'sgv'
        }
      ];

      let dataUpdateCallback: (event: any) => void;
      mockElectronAPI.realtime.onDataUpdate.mockImplementation((callback) => {
        dataUpdateCallback = callback;
      });

      const { result } = renderHook(() => useRealTimeData());

      await act(async () => {
        await result.current.start();
      });

      // Simulate data update with isNewData: false
      act(() => {
        dataUpdateCallback!({
          type: 'glucose',
          data: mockGlucoseData,
          timestamp: Date.now(),
          isNewData: false
        });
      });

      expect(mockActions.setGlucoseEntries).not.toHaveBeenCalled();
    });
  });

  describe('auto-start behavior', () => {
    it('should auto-start when sync interval is configured', async () => {
      mockElectronAPI.realtime.start.mockResolvedValue({ success: true });
      mockElectronAPI.realtime.getStatus.mockResolvedValue({
        isRunning: false,
        currentInterval: 300000,
        backoffSteps: 0,
        lastDataTimestamp: 0,
        nextRefreshIn: 0
      });
      mockElectronAPI.realtime.getConfig.mockResolvedValue({
        baseInterval: 300000,
        adaptivePolling: true,
        dataFreshnessThreshold: 10
      });

      const { rerender } = renderHook(() => useRealTimeData());

      // Wait for initial load
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });

      // Update state to have sync interval
      (useAppContext as jest.Mock).mockReturnValue({
        state: { ...mockState, settings: { syncInterval: 5 } },
        actions: mockActions
      });

      rerender();

      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });

      expect(mockElectronAPI.realtime.start).toHaveBeenCalled();
    });
  });

  describe('cleanup', () => {
    it('should cleanup listeners on unmount', () => {
      const { unmount } = renderHook(() => useRealTimeData());

      unmount();

      expect(mockElectronAPI.realtime.removeDataUpdateListener).toHaveBeenCalled();
    });
  });
});