import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ConnectionStatus from '../ConnectionStatus';
import { ConnectionStatus as ConnectionStatusType } from '../../types/data-models';

// Mock connection status data
const mockConnectedStatus: ConnectionStatusType = {
  isConnected: true,
  lastSync: Date.now() - 2 * 60 * 1000, // 2 minutes ago
  serverInfo: {
    version: '14.2.6',
    apiEnabled: true
  }
};

const mockDisconnectedStatus: ConnectionStatusType = {
  isConnected: false,
  lastSync: Date.now() - 30 * 60 * 1000 // 30 minutes ago
};

const mockErrorStatus: ConnectionStatusType = {
  isConnected: false,
  lastSync: Date.now() - 60 * 60 * 1000, // 1 hour ago
  error: 'Authentication failed: Invalid API secret'
};

const mockConnectedNoApiStatus: ConnectionStatusType = {
  isConnected: true,
  lastSync: Date.now() - 5 * 60 * 1000,
  serverInfo: {
    version: '14.2.6',
    apiEnabled: false
  }
};

describe('ConnectionStatus', () => {
  describe('Connected state', () => {
    it('displays connected status', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      expect(screen.getByText('Connected')).toBeInTheDocument();
      expect(screen.getByText('●')).toBeInTheDocument();
    });

    it('applies connected CSS class', () => {
      const { container } = render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      expect(container.firstChild).toHaveClass('connected');
    });

    it('displays last sync time', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      expect(screen.getByText('Last sync:')).toBeInTheDocument();
      expect(screen.getByText('2 min ago')).toBeInTheDocument();
    });

    it('displays server information', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      expect(screen.getByText('Nightscout v14.2.6')).toBeInTheDocument();
    });

    it('shows API warning when API is disabled', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedNoApiStatus} />);
      
      expect(screen.getByText('⚠ API access may be limited')).toBeInTheDocument();
    });
  });

  describe('Disconnected state', () => {
    it('displays disconnected status', () => {
      render(<ConnectionStatus connectionStatus={mockDisconnectedStatus} />);
      
      expect(screen.getByText('Disconnected')).toBeInTheDocument();
      expect(screen.getByText('○')).toBeInTheDocument();
    });

    it('applies disconnected CSS class', () => {
      const { container } = render(<ConnectionStatus connectionStatus={mockDisconnectedStatus} />);
      
      expect(container.firstChild).toHaveClass('disconnected');
    });

    it('displays last sync time even when disconnected', () => {
      render(<ConnectionStatus connectionStatus={mockDisconnectedStatus} />);
      
      expect(screen.getByText('Last sync:')).toBeInTheDocument();
      expect(screen.getByText('30 min ago')).toBeInTheDocument();
    });
  });

  describe('Error state', () => {
    it('displays error status', () => {
      render(<ConnectionStatus connectionStatus={mockErrorStatus} />);
      
      expect(screen.getByText('Connection Error')).toBeInTheDocument();
      expect(screen.getByText('⚠')).toBeInTheDocument();
    });

    it('applies error CSS class', () => {
      const { container } = render(<ConnectionStatus connectionStatus={mockErrorStatus} />);
      
      expect(container.firstChild).toHaveClass('error');
    });

    it('displays error message', () => {
      render(<ConnectionStatus connectionStatus={mockErrorStatus} />);
      
      expect(screen.getByText('Authentication failed: Invalid API secret')).toBeInTheDocument();
    });
  });

  describe('Compact mode', () => {
    it('renders in compact mode', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} compact={true} />);
      
      expect(screen.getByText('Connected')).toBeInTheDocument();
      expect(screen.getByText('●')).toBeInTheDocument();
    });

    it('applies compact CSS class', () => {
      const { container } = render(<ConnectionStatus connectionStatus={mockConnectedStatus} compact={true} />);
      
      expect(container.firstChild).toHaveClass('compact');
    });

    it('does not show detailed information in compact mode', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} compact={true} />);
      
      expect(screen.queryByText('Last sync:')).not.toBeInTheDocument();
      expect(screen.queryByText('Nightscout v14.2.6')).not.toBeInTheDocument();
    });

    it('shows error in tooltip for compact mode', () => {
      render(<ConnectionStatus connectionStatus={mockErrorStatus} compact={true} />);
      
      const statusElement = screen.getByText('Connection Error').parentElement;
      expect(statusElement).toHaveAttribute('title', expect.stringContaining('Authentication failed'));
    });
  });

  describe('Last sync prop override', () => {
    it('uses lastSync prop when provided', () => {
      const customLastSync = Date.now() - 10 * 60 * 1000; // 10 minutes ago
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} lastSync={customLastSync} />);
      
      expect(screen.getByText('10 min ago')).toBeInTheDocument();
    });

    it('falls back to connectionStatus.lastSync when lastSync prop is null', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} lastSync={null} />);
      
      expect(screen.getByText('2 min ago')).toBeInTheDocument();
    });
  });

  describe('Time formatting', () => {
    it('formats sync times correctly', () => {
      const now = Date.now();
      const timeTests = [
        { timestamp: now - 30 * 1000, expected: 'Just now' },
        { timestamp: now - 60 * 1000, expected: '1 min ago' },
        { timestamp: now - 5 * 60 * 1000, expected: '5 min ago' },
        { timestamp: now - 60 * 60 * 1000, expected: '1 hour ago' },
        { timestamp: now - 2 * 60 * 60 * 1000, expected: '2 hours ago' },
        { timestamp: now - 24 * 60 * 60 * 1000, expected: '1 day ago' },
        { timestamp: now - 3 * 24 * 60 * 60 * 1000, expected: '3 days ago' }
      ];

      timeTests.forEach(({ timestamp, expected }) => {
        const testStatus = { ...mockConnectedStatus, lastSync: timestamp };
        const { rerender } = render(<ConnectionStatus connectionStatus={testStatus} />);
        
        expect(screen.getByText(expected)).toBeInTheDocument();
        
        rerender(<div />); // Clear for next test
      });
    });
  });

  describe('No sync time', () => {
    it('does not display sync info when lastSync is 0', () => {
      const noSyncStatus = { ...mockConnectedStatus, lastSync: 0 };
      render(<ConnectionStatus connectionStatus={noSyncStatus} />);
      
      expect(screen.queryByText('Last sync:')).not.toBeInTheDocument();
    });

    it('does not display sync info when both lastSync prop and status lastSync are 0', () => {
      const noSyncStatus = { ...mockConnectedStatus, lastSync: 0 };
      render(<ConnectionStatus connectionStatus={noSyncStatus} lastSync={0} />);
      
      expect(screen.queryByText('Last sync:')).not.toBeInTheDocument();
    });
  });

  describe('Server info variations', () => {
    it('does not display server info when not available', () => {
      const noServerInfoStatus = { ...mockConnectedStatus, serverInfo: undefined };
      render(<ConnectionStatus connectionStatus={noServerInfoStatus} />);
      
      expect(screen.queryByText(/Nightscout v/)).not.toBeInTheDocument();
    });

    it('displays server version without API warning when API is enabled', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      expect(screen.getByText('Nightscout v14.2.6')).toBeInTheDocument();
      expect(screen.queryByText('⚠ API access may be limited')).not.toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('provides tooltip with full timestamp for sync time', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} />);
      
      const syncTimeElement = screen.getByText('2 min ago');
      expect(syncTimeElement).toHaveAttribute('title', expect.stringContaining('2025'));
    });

    it('provides tooltip with error message in compact mode', () => {
      render(<ConnectionStatus connectionStatus={mockErrorStatus} compact={true} />);
      
      const statusElement = screen.getByText('Connection Error').parentElement;
      expect(statusElement).toHaveAttribute('title', expect.stringContaining('Authentication failed'));
    });

    it('provides tooltip with status text in compact mode when no error', () => {
      render(<ConnectionStatus connectionStatus={mockConnectedStatus} compact={true} />);
      
      const statusElement = screen.getByText('Connected').parentElement;
      expect(statusElement).toHaveAttribute('title', 'Connected');
    });
  });

  describe('Error message handling', () => {
    it('handles long error messages', () => {
      const longErrorStatus = {
        ...mockErrorStatus,
        error: 'This is a very long error message that should be displayed properly and wrapped correctly in the error message container without breaking the layout'
      };
      
      render(<ConnectionStatus connectionStatus={longErrorStatus} />);
      
      expect(screen.getByText(/This is a very long error message/)).toBeInTheDocument();
    });

    it('handles error messages with special characters', () => {
      const specialCharErrorStatus = {
        ...mockErrorStatus,
        error: 'Error: Connection failed @ https://example.com/api/v1 - 401 Unauthorized'
      };
      
      render(<ConnectionStatus connectionStatus={specialCharErrorStatus} />);
      
      expect(screen.getByText(/Error: Connection failed @ https:\/\/example.com/)).toBeInTheDocument();
    });
  });
});