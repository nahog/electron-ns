/**
 * Tests for OfflineQueue component
 * Requirements: 6.1 - Offline queue display for pending treatments
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import OfflineQueue from '../OfflineQueue';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useSyncContext } from '../../contexts/SyncContext';

// Mock the hooks
jest.mock('../../hooks/useNetworkStatus');
jest.mock('../../contexts/SyncContext');

const mockUseNetworkStatus = useNetworkStatus as jest.MockedFunction<typeof useNetworkStatus>;
const mockUseSyncContext = useSyncContext as jest.MockedFunction<typeof useSyncContext>;

// Mock electron API
const mockElectronAPI = {
  offlineData: {
    getPendingTreatments: jest.fn(),
    getOfflineQueueStats: jest.fn()
  }
};

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true
});

describe('OfflineQueue', () => {
  const mockSyncTreatments = jest.fn();

  const mockTreatments = [
    {
      _id: '1',
      eventType: 'Sensor Change' as const,
      created_at: new Date(Date.now() - 300000).toISOString(), // 5 minutes ago
      enteredBy: 'test-user',
      notes: 'Test sensor change',
      synced: false
    },
    {
      _id: '2',
      eventType: 'Site Change' as const,
      created_at: new Date(Date.now() - 600000).toISOString(), // 10 minutes ago
      enteredBy: 'test-user',
      synced: false
    }
  ];

  const mockQueueStats = {
    pendingTreatments: 2,
    queueSize: 2,
    oldestPendingItem: new Date(mockTreatments[1].created_at),
    estimatedSyncTime: 2
  };

  beforeEach(() => {
    mockUseSyncContext.mockReturnValue({
      syncData: jest.fn(),
      syncTreatments: mockSyncTreatments,
      submitTreatment: jest.fn(),
      startAutoSync: jest.fn(),
      stopAutoSync: jest.fn(),
      isAutoSyncEnabled: false
    });

    mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValue(mockTreatments);
    mockElectronAPI.offlineData.getOfflineQueueStats.mockResolvedValue(mockQueueStats);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('full variant', () => {
    it('should render offline queue with pending treatments', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Offline Queue')).toBeInTheDocument();
      });

      expect(screen.getByText('Pending:')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('Est. sync time:')).toBeInTheDocument();
      expect(screen.getByText('2s')).toBeInTheDocument();
    });

    it('should display pending treatments list', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Sensor Change')).toBeInTheDocument();
      });

      expect(screen.getByText('Site Change')).toBeInTheDocument();
      expect(screen.getByText('Test sensor change')).toBeInTheDocument();
      expect(screen.getAllByText('Pending')).toHaveLength(2);
    });

    it('should show sync button when online', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Sync 2 Items')).toBeInTheDocument();
      });

      const syncButton = screen.getByText('Sync 2 Items');
      expect(syncButton).not.toBeDisabled();
    });

    it('should disable sync button when offline', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Sync 2 Items')).toBeInTheDocument();
      });

      const syncButton = screen.getByText('Sync 2 Items');
      expect(syncButton).toBeDisabled();
      expect(screen.getByText('Items will sync automatically when connection is restored')).toBeInTheDocument();
    });

    it('should handle sync button click', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      mockSyncTreatments.mockResolvedValue(undefined);
      mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValueOnce(mockTreatments)
        .mockResolvedValueOnce([]); // After sync, no pending treatments

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Sync 2 Items')).toBeInTheDocument();
      });

      const syncButton = screen.getByText('Sync 2 Items');
      fireEvent.click(syncButton);

      expect(mockSyncTreatments).toHaveBeenCalled();
    });

    it('should show empty state when no pending treatments', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValue([]);
      mockElectronAPI.offlineData.getOfflineQueueStats.mockResolvedValue({
        pendingTreatments: 0,
        queueSize: 0,
        oldestPendingItem: null,
        estimatedSyncTime: 0
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('All treatments synced')).toBeInTheDocument();
      });

      expect(screen.getByText('✅')).toBeInTheDocument();
    });

    it('should show oldest pending item timestamp', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText(/Oldest pending:/)).toBeInTheDocument();
      });
    });

    it('should limit displayed items based on maxItems prop', async () => {
      const manyTreatments = Array.from({ length: 15 }, (_, i) => ({
        _id: `${i + 1}`,
        eventType: 'Sensor Change' as const,
        created_at: new Date(Date.now() - i * 60000).toISOString(),
        enteredBy: 'test-user',
        synced: false
      }));

      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValue(manyTreatments);

      render(<OfflineQueue variant="full" maxItems={5} />);

      await waitFor(() => {
        expect(screen.getByText('... and 10 more items')).toBeInTheDocument();
      });
    });
  });

  describe('compact variant', () => {
    it('should render compact queue display', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="compact" />);

      await waitFor(() => {
        expect(screen.getByText('Pending Sync')).toBeInTheDocument();
      });

      expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('should show compact sync button when online', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      render(<OfflineQueue variant="compact" />);

      await waitFor(() => {
        expect(screen.getByText('Sync Now')).toBeInTheDocument();
      });
    });
  });

  describe('badge variant', () => {
    it('should render badge with pending count', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="badge" />);

      await waitFor(() => {
        expect(screen.getByText('📤')).toBeInTheDocument();
      });

      expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('should have tooltip with pending treatments info', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      render(<OfflineQueue variant="badge" />);

      await waitFor(() => {
        const badge = screen.getByText('📤').closest('.queue-badge');
        expect(badge).toHaveAttribute('title', '2 pending treatments');
      });
    });
  });

  describe('error handling', () => {
    it('should display error when loading fails', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      mockElectronAPI.offlineData.getPendingTreatments.mockRejectedValue(new Error('Load failed'));

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Failed to load offline queue')).toBeInTheDocument();
      });

      expect(screen.getByText('⚠️')).toBeInTheDocument();
    });

    it('should show error when sync fails', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      mockSyncTreatments.mockRejectedValue(new Error('Sync failed'));

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Sync 2 Items')).toBeInTheDocument();
      });

      const syncButton = screen.getByText('Sync 2 Items');
      fireEvent.click(syncButton);

      await waitFor(() => {
        expect(screen.getByText(/Sync failed:/)).toBeInTheDocument();
      });
    });
  });

  describe('visibility conditions', () => {
    it('should not render when online and no pending treatments', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: true,
        isOffline: false,
        lastOnlineTime: Date.now(),
        offlineDuration: 0
      });

      mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValue([]);

      const { container } = render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(container.firstChild).toBeNull();
      });
    });

    it('should render when offline even with no pending treatments', async () => {
      mockUseNetworkStatus.mockReturnValue({
        isOnline: false,
        isOffline: true,
        lastOnlineTime: Date.now() - 300000,
        offlineDuration: 300000
      });

      mockElectronAPI.offlineData.getPendingTreatments.mockResolvedValue([]);

      render(<OfflineQueue variant="full" />);

      await waitFor(() => {
        expect(screen.getByText('Offline Queue')).toBeInTheDocument();
      });
    });
  });
});