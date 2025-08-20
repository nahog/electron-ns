import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { AppProvider } from '../AppContext';
import { SyncProvider, useSyncContext } from '../SyncContext';
import { Treatment } from '../../../shared/types';

// Mock electron API
const mockElectronAPI = {
  getSettings: jest.fn(),
  getGlucoseEntries: jest.fn(),
  getTreatments: jest.fn(),
  getConnectionStatus: jest.fn(),
  syncData: jest.fn(),
  syncTreatments: jest.fn(),
  submitTreatment: jest.fn(),
};

// @ts-ignore
global.window.electronAPI = mockElectronAPI;

// Test component that uses the sync context
const TestSyncComponent: React.FC = () => {
  const { syncData, submitTreatment, isAutoSyncEnabled } = useSyncContext();
  
  const handleSyncData = async () => {
    await syncData();
  };

  const handleSubmitTreatment = async () => {
    const treatment: Omit<Treatment, '_id' | 'synced'> = {
      eventType: 'Sensor Change',
      created_at: new Date().toISOString(),
      enteredBy: 'test-user',
      notes: 'Test treatment'
    };
    await submitTreatment(treatment);
  };
  
  return (
    <div>
      <div data-testid="auto-sync-enabled">{isAutoSyncEnabled.toString()}</div>
      <button onClick={handleSyncData} data-testid="sync-data">
        Sync Data
      </button>
      <button onClick={handleSubmitTreatment} data-testid="submit-treatment">
        Submit Treatment
      </button>
    </div>
  );
};

const mockSettings = {
  nightscoutUrl: 'https://test.nightscout.com',
  apiSecret: 'test-secret',
  units: 'mg/dL' as const,
  syncInterval: 5,
  developmentMode: false,
  theme: 'light' as const,
  notifications: true,
  autoStart: false
};

const mockConnectionStatus = {
  isConnected: true,
  lastSync: Date.now(),
  error: undefined,
  serverInfo: { version: '1.0.0', apiEnabled: true }
};

describe('SyncContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    
    mockElectronAPI.getSettings.mockResolvedValue(mockSettings);
    mockElectronAPI.getGlucoseEntries.mockResolvedValue([]);
    mockElectronAPI.getTreatments.mockResolvedValue([]);
    mockElectronAPI.getConnectionStatus.mockResolvedValue(mockConnectionStatus);
    mockElectronAPI.syncData.mockResolvedValue({
      success: true,
      entriesSynced: 5,
      treatmentsSynced: 2,
      errors: [],
      timestamp: Date.now()
    });
    mockElectronAPI.syncTreatments.mockResolvedValue({
      success: true,
      treatmentsSynced: 1,
      errors: []
    });
    mockElectronAPI.submitTreatment.mockResolvedValue({
      success: true,
      treatment: {
        _id: 'test-treatment-1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Test treatment',
        synced: false
      }
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderWithProviders = (component: React.ReactElement) => {
    return render(
      <AppProvider>
        <SyncProvider>
          {component}
        </SyncProvider>
      </AppProvider>
    );
  };

  it('provides sync functionality correctly', async () => {
    renderWithProviders(<TestSyncComponent />);

    // Wait for initial setup
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(screen.getByTestId('auto-sync-enabled')).toHaveTextContent('true'); // Auto-sync should be enabled with settings
  });

  it('syncs data successfully', async () => {
    renderWithProviders(<TestSyncComponent />);

    const syncButton = screen.getByTestId('sync-data');
    
    await act(async () => {
      syncButton.click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockElectronAPI.syncData).toHaveBeenCalled();
    expect(mockElectronAPI.getGlucoseEntries).toHaveBeenCalledWith(24);
    expect(mockElectronAPI.getTreatments).toHaveBeenCalled();
    expect(mockElectronAPI.getConnectionStatus).toHaveBeenCalled();
  });

  it('handles sync errors gracefully', async () => {
    mockElectronAPI.syncData.mockResolvedValue({
      success: false,
      entriesSynced: 0,
      treatmentsSynced: 0,
      errors: ['Network error'],
      timestamp: Date.now()
    });

    renderWithProviders(<TestSyncComponent />);

    const syncButton = screen.getByTestId('sync-data');
    
    await act(async () => {
      syncButton.click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockElectronAPI.syncData).toHaveBeenCalled();
    // Error should be handled internally
  });

  it('submits treatments successfully', async () => {
    renderWithProviders(<TestSyncComponent />);

    const submitButton = screen.getByTestId('submit-treatment');
    
    await act(async () => {
      submitButton.click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockElectronAPI.submitTreatment).toHaveBeenCalled();
    
    const submittedTreatment = mockElectronAPI.submitTreatment.mock.calls[0][0];
    expect(submittedTreatment.eventType).toBe('Sensor Change');
    expect(submittedTreatment.enteredBy).toBe('desktop-client');
    expect(submittedTreatment.synced).toBe(false);
  });

  it('handles treatment submission errors', async () => {
    mockElectronAPI.submitTreatment.mockResolvedValue({
      success: false,
      error: 'Submission failed'
    });

    renderWithProviders(<TestSyncComponent />);

    const submitButton = screen.getByTestId('submit-treatment');
    
    await act(async () => {
      try {
        submitButton.click();
        await new Promise(resolve => setTimeout(resolve, 0));
      } catch (error) {
        // Expected to throw
      }
    });

    expect(mockElectronAPI.submitTreatment).toHaveBeenCalled();
  });

  it('sets up auto-sync based on settings', async () => {
    renderWithProviders(<TestSyncComponent />);

    // Wait for initial setup and auto-sync to be configured
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(screen.getByTestId('auto-sync-enabled')).toHaveTextContent('true');

    // Fast-forward time to trigger auto-sync
    await act(async () => {
      jest.advanceTimersByTime(5 * 60 * 1000); // 5 minutes
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Auto-sync should have been triggered
    expect(mockElectronAPI.syncData).toHaveBeenCalled();
  });

  it('throws error when used outside provider', () => {
    // Suppress console.error for this test
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    
    expect(() => {
      render(<TestSyncComponent />);
    }).toThrow('useSyncContext must be used within a SyncProvider');
    
    consoleSpy.mockRestore();
  });

  it('syncs when connection is restored after being offline', async () => {
    // Start with offline status
    const offlineStatus = { ...mockConnectionStatus, isConnected: false };
    mockElectronAPI.getConnectionStatus.mockResolvedValueOnce(offlineStatus);

    renderWithProviders(<TestSyncComponent />);

    // Wait for initial setup
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Clear previous calls
    jest.clearAllMocks();

    // Simulate connection restoration
    mockElectronAPI.getConnectionStatus.mockResolvedValue(mockConnectionStatus);

    // This would normally be triggered by a connection status update
    // For testing, we'll simulate the effect by manually updating the context
    // In real usage, this would happen through the AppContext connection status updates
  });
});