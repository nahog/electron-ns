/**
 * Tests for OfflineIndicator component
 * Requirements: 6.3 - Offline mode indicators, 1.5 - Connection status display
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import OfflineIndicator from '../OfflineIndicator';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useAppContext } from '../../contexts/AppContext';
import { AppState } from '../../contexts/AppContext';

// Mock the hooks
jest.mock('../../hooks/useNetworkStatus');
jest.mock('../../contexts/AppContext');

const mockUseNetworkStatus = useNetworkStatus as jest.MockedFunction<typeof useNetworkStatus>;
const mockUseAppContext = useAppContext as jest.MockedFunction<typeof useAppContext>;

describe('OfflineIndicator', () => {
  const mockAppState: AppState = {
    glucoseEntries: [],
    currentGlucose: null,
    glucoseStats: null,
    treatments: [],
    settings: null,
    lastSync: Date.now() - 300000, // 5 minutes ago
    connectionStatus: {
      isConnected: false,
      lastSync: Date.now() - 300000,
      error: undefined,
      serverInfo: undefined
    },
    isLoading: false,
    error: null
  };

  beforeEach(() => {
    mockUseAppContext.mockReturnValue({
      state: mockAppState,
      dispatch: jest.fn(),
      actions: {} as any
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should not render when online', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: true,
      isOffline: false,
      lastOnlineTime: Date.now(),
      offlineDuration: 0
    });

    const { container } = render(<OfflineIndicator />);
    expect(container.firstChild).toBeNull();
  });

  it('should render banner variant when offline', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 300000,
      offlineDuration: 300000
    });

    render(<OfflineIndicator variant="banner" />);

    expect(screen.getByText("You're offline")).toBeInTheDocument();
    expect(screen.getByText(/Last sync:/)).toBeInTheDocument();
    expect(screen.getByText(/Offline for/)).toBeInTheDocument();
  });

  it('should render badge variant when offline', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 180000,
      offlineDuration: 180000
    });

    render(<OfflineIndicator variant="badge" />);

    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.getByText(/Last sync:/)).toBeInTheDocument();
  });

  it('should render icon variant when offline', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 120000,
      offlineDuration: 120000
    });

    render(<OfflineIndicator variant="icon" />);

    const iconElement = screen.getByText('📡');
    expect(iconElement).toBeInTheDocument();
    expect(iconElement.closest('.offline-indicator')).toHaveClass('icon');
  });

  it('should show last sync time when available', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 600000, // 10 minutes ago
      offlineDuration: 600000
    });

    render(<OfflineIndicator showLastSync={true} />);

    expect(screen.getByText(/Last sync:/)).toBeInTheDocument();
  });

  it('should hide last sync when showLastSync is false', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 600000,
      offlineDuration: 600000
    });

    render(<OfflineIndicator showLastSync={false} />);

    expect(screen.queryByText(/Last sync:/)).not.toBeInTheDocument();
    expect(screen.getByText('Changes will sync when connection is restored')).toBeInTheDocument();
  });

  it('should apply custom className', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 300000,
      offlineDuration: 300000
    });

    render(<OfflineIndicator className="custom-class" />);

    const indicator = screen.getByText("You're offline").closest('.offline-indicator');
    expect(indicator).toHaveClass('custom-class');
  });

  it('should show fallback message when no last sync available', () => {
    const modifiedState: AppState = {
      ...mockAppState,
      lastSync: null,
      connectionStatus: {
        ...mockAppState.connectionStatus,
        lastSync: 0
      }
    };

    mockUseAppContext.mockReturnValue({
      state: modifiedState,
      dispatch: jest.fn(),
      actions: {} as any
    });

    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: null,
      offlineDuration: 0
    });

    render(<OfflineIndicator />);

    expect(screen.getByText('Changes will sync when connection is restored')).toBeInTheDocument();
  });

  it('should have proper accessibility attributes for icon variant', () => {
    mockUseNetworkStatus.mockReturnValue({
      isOnline: false,
      isOffline: true,
      lastOnlineTime: Date.now() - 300000,
      offlineDuration: 300000
    });

    render(<OfflineIndicator variant="icon" />);

    const indicator = screen.getByText('📡').closest('.offline-indicator');
    expect(indicator).toHaveAttribute('title');
    expect(indicator?.getAttribute('title')).toContain('Offline');
  });
});