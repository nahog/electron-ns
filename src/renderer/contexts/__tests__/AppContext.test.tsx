import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { AppProvider, useAppContext } from '../AppContext';
import { GlucoseEntry, Treatment, AppSettings } from '../../../shared/types';

// Mock electron API
const mockElectronAPI = {
  getVersion: jest.fn(),
  getPlatform: jest.fn(),
  settings: {
    getSettings: jest.fn(),
  },
  data: {
    getEntries: jest.fn(),
    getTreatments: jest.fn(),
  },
  api: {
    validateConnection: jest.fn(),
  },
};

// @ts-ignore
global.window.electronAPI = mockElectronAPI;

// Test component that uses the context
const TestComponent: React.FC = () => {
  const { state, actions } = useAppContext();
  
  return (
    <div>
      <div data-testid="loading">{state.isLoading.toString()}</div>
      <div data-testid="error">{state.error || 'no-error'}</div>
      <div data-testid="glucose-count">{state.glucoseEntries.length}</div>
      <div data-testid="treatment-count">{state.treatments.length}</div>
      <div data-testid="connected">{state.connectionStatus.isConnected.toString()}</div>
      
      <button onClick={() => actions.setLoading(true)} data-testid="set-loading">
        Set Loading
      </button>
      <button onClick={() => actions.setError('Test error')} data-testid="set-error">
        Set Error
      </button>
      <button onClick={() => actions.setGlucoseEntries([mockGlucoseEntry])} data-testid="set-glucose">
        Set Glucose
      </button>
      <button onClick={() => actions.addTreatment(mockTreatment)} data-testid="add-treatment">
        Add Treatment
      </button>
    </div>
  );
};

const mockGlucoseEntry: GlucoseEntry = {
  _id: 'test-1',
  sgv: 120,
  date: Date.now(),
  dateString: new Date().toISOString(),
  trend: 4,
  direction: 'Flat',
  device: 'test-device',
  type: 'sgv'
};

const mockTreatment: Treatment = {
  _id: 'treatment-1',
  eventType: 'Sensor Change',
  created_at: new Date().toISOString(),
  enteredBy: 'test-user',
  notes: 'Test treatment',
  synced: false
};

const mockSettings: AppSettings = {
  nightscoutUrl: 'https://test.nightscout.com',
  apiSecret: 'test-secret',
  units: 'mg/dL',
  syncInterval: 5,
  developmentMode: false,
  theme: 'light',
  notifications: true,
  autoStart: false
};

describe('AppContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockElectronAPI.settings.getSettings.mockResolvedValue(mockSettings);
    mockElectronAPI.data.getEntries.mockResolvedValue([mockGlucoseEntry]);
    mockElectronAPI.data.getTreatments.mockResolvedValue([mockTreatment]);
    mockElectronAPI.api.validateConnection.mockResolvedValue({
      isConnected: true,
      lastSync: Date.now(),
      error: undefined,
      serverInfo: { version: '1.0.0', apiEnabled: true }
    });
  });

  it('provides initial state correctly', () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    expect(screen.getByTestId('loading')).toHaveTextContent('true'); // Initially loading
    expect(screen.getByTestId('error')).toHaveTextContent('no-error');
    expect(screen.getByTestId('glucose-count')).toHaveTextContent('0'); // Initially empty
    expect(screen.getByTestId('treatment-count')).toHaveTextContent('0');
    expect(screen.getByTestId('connected')).toHaveTextContent('false'); // Initially disconnected
  });

  it('loads initial data on mount', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    // Wait for initial data loading
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockElectronAPI.settings.getSettings).toHaveBeenCalled();
    expect(mockElectronAPI.data.getEntries).toHaveBeenCalled();
    expect(mockElectronAPI.data.getTreatments).toHaveBeenCalled();
    expect(mockElectronAPI.api.validateConnection).toHaveBeenCalled();
  });

  it('updates loading state correctly', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    // Wait for initial loading to complete
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const setLoadingButton = screen.getByTestId('set-loading');
    
    act(() => {
      setLoadingButton.click();
    });

    expect(screen.getByTestId('loading')).toHaveTextContent('true');
  });

  it('updates error state correctly', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    const setErrorButton = screen.getByTestId('set-error');
    
    await act(async () => {
      setErrorButton.click();
    });

    expect(screen.getByTestId('error')).toHaveTextContent('Test error');
    expect(screen.getByTestId('loading')).toHaveTextContent('false'); // Loading should be false when error is set
  });

  it('updates glucose entries correctly', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    const setGlucoseButton = screen.getByTestId('set-glucose');
    
    await act(async () => {
      setGlucoseButton.click();
    });

    expect(screen.getByTestId('glucose-count')).toHaveTextContent('1');
  });

  it('adds treatments correctly', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    const addTreatmentButton = screen.getByTestId('add-treatment');
    
    await act(async () => {
      addTreatmentButton.click();
    });

    expect(screen.getByTestId('treatment-count')).toHaveTextContent('1');
  });

  it('throws error when used outside provider', () => {
    // Suppress console.error for this test
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    
    expect(() => {
      render(<TestComponent />);
    }).toThrow('useAppContext must be used within an AppProvider');
    
    consoleSpy.mockRestore();
  });

  it('handles API errors gracefully', async () => {
    mockElectronAPI.settings.getSettings.mockRejectedValue(new Error('API Error'));
    
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    // Wait for error handling
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(screen.getByTestId('error')).toHaveTextContent('Failed to load initial data');
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });
});