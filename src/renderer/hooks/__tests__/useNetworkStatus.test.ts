/**
 * Tests for useNetworkStatus hook
 * Requirements: 6.3 - Offline mode detection and UI indicators
 */

import { renderHook, act } from '@testing-library/react';
import { useNetworkStatus, useBrowserNetworkStatus, formatOfflineDuration } from '../useNetworkStatus';
import { useAppContext } from '../../contexts/AppContext';
import { AppState } from '../../contexts/AppContext';

// Mock the AppContext
jest.mock('../../contexts/AppContext');
const mockUseAppContext = useAppContext as jest.MockedFunction<typeof useAppContext>;

describe('useNetworkStatus', () => {
  const mockState: AppState = {
    glucoseEntries: [],
    currentGlucose: null,
    glucoseStats: null,
    treatments: [],
    settings: null,
    connectionStatus: {
      isConnected: true,
      lastSync: Date.now() - 60000, // 1 minute ago
      error: undefined,
      serverInfo: undefined
    },
    isLoading: false,
    error: null,
    lastSync: Date.now() - 60000
  };

  beforeEach(() => {
    mockUseAppContext.mockReturnValue({
      state: mockState,
      dispatch: jest.fn(),
      actions: {} as any
    });
    jest.clearAllMocks();
  });

  it('should return online status when connected', () => {
    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(true);
    expect(result.current.isOffline).toBe(false);
    expect(result.current.offlineDuration).toBe(0);
  });

  it('should return offline status when disconnected', () => {
    mockUseAppContext.mockReturnValue({
      state: {
        ...mockState,
        connectionStatus: {
          ...mockState.connectionStatus,
          isConnected: false
        }
      },
      dispatch: jest.fn(),
      actions: {} as any
    });

    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(false);
    expect(result.current.isOffline).toBe(true);
  });

  it('should track offline duration when offline', async () => {
    const lastOnlineTime = Date.now() - 30000; // 30 seconds ago
    
    mockUseAppContext.mockReturnValue({
      state: {
        ...mockState,
        connectionStatus: {
          ...mockState.connectionStatus,
          isConnected: false,
          lastSync: lastOnlineTime
        }
      },
      dispatch: jest.fn(),
      actions: {} as any
    });

    const { result } = renderHook(() => useNetworkStatus());

    // Wait for the effect to set up the interval and update duration
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 1100)); // Wait longer than 1 second
    });

    expect(result.current.isOffline).toBe(true);
    expect(result.current.lastOnlineTime).toBe(lastOnlineTime);
    expect(result.current.offlineDuration).toBeGreaterThan(0);
  });

  it('should reset offline duration when coming back online', () => {
    const { result, rerender } = renderHook(() => useNetworkStatus());

    // Start offline
    mockUseAppContext.mockReturnValue({
      state: {
        ...mockState,
        connectionStatus: {
          ...mockState.connectionStatus,
          isConnected: false
        }
      },
      dispatch: jest.fn(),
      actions: {} as any
    });

    rerender();

    // Come back online
    mockUseAppContext.mockReturnValue({
      state: mockState,
      dispatch: jest.fn(),
      actions: {} as any
    });

    rerender();

    expect(result.current.isOnline).toBe(true);
    expect(result.current.offlineDuration).toBe(0);
  });
});

describe('useBrowserNetworkStatus', () => {
  const originalNavigator = global.navigator;

  beforeEach(() => {
    // Mock navigator.onLine
    Object.defineProperty(global, 'navigator', {
      value: { onLine: true },
      writable: true
    });

    // Mock addEventListener and removeEventListener
    global.addEventListener = jest.fn();
    global.removeEventListener = jest.fn();
  });

  afterEach(() => {
    global.navigator = originalNavigator;
  });

  it('should return navigator.onLine status', () => {
    const { result } = renderHook(() => useBrowserNetworkStatus());
    expect(result.current).toBe(true);
  });

  it('should set up event listeners for online/offline events', () => {
    renderHook(() => useBrowserNetworkStatus());

    expect(global.addEventListener).toHaveBeenCalledWith('online', expect.any(Function));
    expect(global.addEventListener).toHaveBeenCalledWith('offline', expect.any(Function));
  });

  it('should clean up event listeners on unmount', () => {
    const { unmount } = renderHook(() => useBrowserNetworkStatus());

    unmount();

    expect(global.removeEventListener).toHaveBeenCalledWith('online', expect.any(Function));
    expect(global.removeEventListener).toHaveBeenCalledWith('offline', expect.any(Function));
  });
});

describe('formatOfflineDuration', () => {
  it('should format durations correctly', () => {
    expect(formatOfflineDuration(30000)).toBe('Just now'); // 30 seconds
    expect(formatOfflineDuration(120000)).toBe('2 min ago'); // 2 minutes
    expect(formatOfflineDuration(3600000)).toBe('1h 0m ago'); // 1 hour
    expect(formatOfflineDuration(7200000)).toBe('2h 0m ago'); // 2 hours
    expect(formatOfflineDuration(90000000)).toBe('1d 1h ago'); // 25 hours
  });

  it('should handle edge cases', () => {
    expect(formatOfflineDuration(0)).toBe('Just now');
    expect(formatOfflineDuration(59999)).toBe('Just now'); // Just under 1 minute
    expect(formatOfflineDuration(60000)).toBe('1 min ago'); // Exactly 1 minute
  });
});