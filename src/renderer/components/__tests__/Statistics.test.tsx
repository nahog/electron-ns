/**
 * Unit tests for Statistics component
 * Tests statistics display, period selection, and data validation
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Statistics from '../Statistics';
import { GlucoseEntry, GlucoseStats, AppSettings } from '../../types/data-models';

// Mock the useAppContext hook
jest.mock('../../contexts/AppContext', () => ({
  useAppContext: jest.fn()
}));

// Mock electron API
const mockElectronAPI = {
  stats: {
    calculateStats: jest.fn(),
    calculateDailyStats: jest.fn(),
    getDailyStats: jest.fn(),
    getWeeklyStats: jest.fn(),
    updateConfig: jest.fn()
  }
};

// Extend global window type
declare global {
  interface Window {
    electronAPI: typeof mockElectronAPI;
  }
}

// Mock window.electronAPI
Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true
});

// Mock data
const mockGlucoseEntries: GlucoseEntry[] = [
  {
    _id: '1',
    sgv: 120,
    date: Date.now() - 60000,
    dateString: new Date(Date.now() - 60000).toISOString(),
    trend: 4,
    direction: 'Flat',
    device: 'test',
    type: 'sgv'
  },
  {
    _id: '2',
    sgv: 150,
    date: Date.now() - 120000,
    dateString: new Date(Date.now() - 120000).toISOString(),
    trend: 4,
    direction: 'Flat',
    device: 'test',
    type: 'sgv'
  },
  {
    _id: '3',
    sgv: 100,
    date: Date.now() - 180000,
    dateString: new Date(Date.now() - 180000).toISOString(),
    trend: 4,
    direction: 'Flat',
    device: 'test',
    type: 'sgv'
  }
];

const mockStats: GlucoseStats = {
  average: 123.3,
  median: 120,
  standardDeviation: 25.2,
  coefficientOfVariation: 20.4,
  timeInRange: {
    low: 5.0,
    target: 85.0,
    high: 10.0
  },
  episodes: {
    highCount: 2,
    lowCount: 1
  },
  dataCoverage: 85.5
};

const mockDailyStats: GlucoseStats[] = [
  { ...mockStats, average: 110, dataCoverage: 90 },
  { ...mockStats, average: 125, dataCoverage: 88 },
  { ...mockStats, average: 135, dataCoverage: 75 }
];

const mockAppState = {
  glucoseEntries: mockGlucoseEntries,
  currentGlucose: null,
  glucoseStats: null,
  treatments: [],
  settings: {
    units: 'mg/dL' as const,
    nightscoutUrl: 'https://test.herokuapp.com',
    apiSecret: 'test-secret',
    syncInterval: 5,
    developmentMode: false,
    theme: 'light' as const,
    notifications: true,
    autoStart: false
  } as AppSettings,
  connectionStatus: { isConnected: true, lastSync: Date.now() },
  isLoading: false,
  error: null,
  lastSync: Date.now()
};

const mockDispatch = jest.fn();

const { useAppContext } = require('../../contexts/AppContext');

const renderWithContext = (component: React.ReactElement) => {
  (useAppContext as jest.Mock).mockReturnValue({
    state: mockAppState,
    dispatch: mockDispatch
  });
  
  return render(component);
};

describe('Statistics Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockElectronAPI.stats.calculateStats.mockResolvedValue(mockStats);
    mockElectronAPI.stats.calculateDailyStats.mockResolvedValue(mockDailyStats);
  });

  describe('Basic Rendering', () => {
    it('should render statistics header', async () => {
      renderWithContext(<Statistics />);
      
      expect(screen.getByText('Statistics')).toBeInTheDocument();
      
      // Wait for loading to complete
      await waitFor(() => {
        expect(screen.getByText('Glucose insights and analysis')).toBeInTheDocument();
      });
    });

    it('should render period selector buttons', () => {
      renderWithContext(<Statistics />);
      
      expect(screen.getByText('Today')).toBeInTheDocument();
      expect(screen.getByText('Yesterday')).toBeInTheDocument();
      expect(screen.getByText('Last Week')).toBeInTheDocument();
      expect(screen.getByText('Last Month')).toBeInTheDocument();
    });

    it('should have Today selected by default', () => {
      renderWithContext(<Statistics />);
      
      const todayButton = screen.getByText('Today');
      expect(todayButton).toHaveClass('active');
    });
  });

  describe('Statistics Display', () => {
    it('should display overview statistics', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('Overview - Today')).toBeInTheDocument();
      });

      expect(screen.getByText('123 mg/dL')).toBeInTheDocument(); // Average
      expect(screen.getByText('120 mg/dL')).toBeInTheDocument(); // Median
      expect(screen.getByText('25 mg/dL')).toBeInTheDocument(); // Standard Deviation
      expect(screen.getByText('20.4%')).toBeInTheDocument(); // CV
    });

    it('should display time in range statistics', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('Time in Range')).toBeInTheDocument();
      });

      expect(screen.getByText('85.0%')).toBeInTheDocument(); // Target range
      expect(screen.getByText('5.0%')).toBeInTheDocument(); // Low range
      expect(screen.getByText('10.0%')).toBeInTheDocument(); // High range
    });

    it('should display episodes information', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('Episodes')).toBeInTheDocument();
      });

      expect(screen.getByText('2')).toBeInTheDocument(); // High episodes
      expect(screen.getByText('1')).toBeInTheDocument(); // Low episodes
    });

    it('should display data coverage', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('85.5% (Good)')).toBeInTheDocument();
      });
    });
  });

  describe('Units Conversion', () => {
    it('should display values in mmol/L when units are set to mmol/L', async () => {
      const mmolState = {
        ...mockAppState,
        settings: { ...mockAppState.settings, units: 'mmol/L' as const }
      };

      (useAppContext as jest.Mock).mockReturnValue({
        state: mmolState,
        dispatch: mockDispatch
      });

      render(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('123.3 mmol/L')).toBeInTheDocument();
      });
    });

    it('should show correct thresholds for mmol/L', async () => {
      const mmolState = {
        ...mockAppState,
        settings: { ...mockAppState.settings, units: 'mmol/L' as const }
      };

      (useAppContext as jest.Mock).mockReturnValue({
        state: mmolState,
        dispatch: mockDispatch
      });

      render(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText(/3.9-10.0/)).toBeInTheDocument(); // Target range
        expect(screen.getByText(/<3.9/)).toBeInTheDocument(); // Low threshold
        expect(screen.getByText(/>10.0/)).toBeInTheDocument(); // High threshold
      });
    });
  });

  describe('Period Selection', () => {
    it('should change active period when button is clicked', async () => {
      renderWithContext(<Statistics />);
      
      const yesterdayButton = screen.getByText('Yesterday');
      fireEvent.click(yesterdayButton);
      
      expect(yesterdayButton).toHaveClass('active');
      expect(screen.getByText('Today')).not.toHaveClass('active');
    });

    it('should call calculateStats with correct parameters for single day periods', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(mockElectronAPI.stats.calculateStats).toHaveBeenCalledWith(
          mockGlucoseEntries,
          24,
          'mg/dL'
        );
      });
    });

    it('should call calculateDailyStats for multi-day periods', async () => {
      renderWithContext(<Statistics />);
      
      const weekButton = screen.getByText('Last Week');
      fireEvent.click(weekButton);
      
      await waitFor(() => {
        expect(mockElectronAPI.stats.calculateDailyStats).toHaveBeenCalledWith(7, 'mg/dL');
      });
    });

    it('should update header text when period changes', async () => {
      renderWithContext(<Statistics />);
      
      const weekButton = screen.getByText('Last Week');
      fireEvent.click(weekButton);
      
      await waitFor(() => {
        expect(screen.getByText('Overview - Last Week')).toBeInTheDocument();
      });
    });
  });

  describe('Daily Breakdown', () => {
    it('should show daily breakdown for multi-day periods', async () => {
      renderWithContext(<Statistics />);
      
      const weekButton = screen.getByText('Last Week');
      fireEvent.click(weekButton);
      
      await waitFor(() => {
        expect(screen.getByText('Daily Breakdown')).toBeInTheDocument();
      });
    });

    it('should display daily statistics in table format', async () => {
      renderWithContext(<Statistics />);
      
      const weekButton = screen.getByText('Last Week');
      fireEvent.click(weekButton);
      
      await waitFor(() => {
        expect(screen.getByText('110 mg/dL')).toBeInTheDocument();
        expect(screen.getByText('125 mg/dL')).toBeInTheDocument();
        expect(screen.getByText('135 mg/dL')).toBeInTheDocument();
      });
    });
  });

  describe('Data Coverage Warning', () => {
    it('should show warning for low data coverage', async () => {
      const lowCoverageStats = { ...mockStats, dataCoverage: 45 };
      mockElectronAPI.stats.calculateStats.mockResolvedValue(lowCoverageStats);
      
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('Limited Data Coverage')).toBeInTheDocument();
        expect(screen.getByText(/Only 45.0% data coverage/)).toBeInTheDocument();
      });
    });

    it('should not show warning for good data coverage', async () => {
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.queryByText('Limited Data Coverage')).not.toBeInTheDocument();
      });
    });

    it('should show appropriate coverage status colors', async () => {
      const fairCoverageStats = { ...mockStats, dataCoverage: 60 };
      mockElectronAPI.stats.calculateStats.mockResolvedValue(fairCoverageStats);
      
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('60.0% (Fair)')).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('should display error message when statistics calculation fails', async () => {
      mockElectronAPI.stats.calculateStats.mockRejectedValue(new Error('API Error'));
      
      renderWithContext(<Statistics />);
      
      await waitFor(() => {
        expect(screen.getByText('Failed to calculate statistics')).toBeInTheDocument();
      });
    });

    it('should show loading state while calculating statistics', () => {
      mockElectronAPI.stats.calculateStats.mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve(mockStats), 100))
      );
      
      renderWithContext(<Statistics />);
      
      expect(screen.getByText('Loading glucose insights...')).toBeInTheDocument();
    });
  });

  describe('No Data State', () => {
    it('should show no data message when no glucose entries available', () => {
      const noDataState = {
        ...mockAppState,
        glucoseEntries: []
      };

      (useAppContext as jest.Mock).mockReturnValue({
        state: noDataState,
        dispatch: mockDispatch
      });

      render(<Statistics />);
      
      expect(screen.getByText('No glucose data available for statistics')).toBeInTheDocument();
      expect(screen.getByText('Connect to your Nightscout instance to view glucose statistics')).toBeInTheDocument();
    });
  });

  describe('Responsive Design', () => {
    it('should handle mobile viewport', () => {
      // Mock mobile viewport
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: 480,
      });

      renderWithContext(<Statistics />);
      
      // Component should render without errors on mobile
      expect(screen.getByText('Statistics')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading structure', () => {
      renderWithContext(<Statistics />);
      
      const mainHeading = screen.getByRole('heading', { level: 2 });
      expect(mainHeading).toHaveTextContent('Statistics');
    });

    it('should have accessible button labels', () => {
      renderWithContext(<Statistics />);
      
      const todayButton = screen.getByRole('button', { name: 'Today' });
      expect(todayButton).toBeInTheDocument();
    });
  });
});