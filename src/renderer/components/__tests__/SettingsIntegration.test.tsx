/**
 * Settings Integration Tests - Simplified
 * Tests the complete flow of settings management
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Settings from '../Settings';
import { AppProvider } from '../../contexts/AppContext';
import { AppSettings } from '../../../shared/types';

// Mock API with realistic behavior
const createMockElectronAPI = () => {
  let storedSettings: Partial<AppSettings> = {
    nightscoutUrl: '',
    apiSecret: '',
    units: 'mg/dL',
    syncInterval: 5,
    developmentMode: false,
    theme: 'system',
    notifications: true,
    autoStart: false
  };

  return {
    settings: {
      getSettings: jest.fn().mockImplementation(() => Promise.resolve(storedSettings)),
      saveSettings: jest.fn().mockImplementation((settings: Partial<AppSettings>) => {
        storedSettings = { ...storedSettings, ...settings };
        return Promise.resolve(true);
      }),
      resetToDefaults: jest.fn().mockImplementation(() => {
        storedSettings = {
          nightscoutUrl: '',
          apiSecret: '',
          units: 'mg/dL',
          syncInterval: 5,
          developmentMode: false,
          theme: 'system',
          notifications: true,
          autoStart: false
        };
        return Promise.resolve(true);
      }),
      validateSettings: jest.fn().mockResolvedValue({ valid: true })
    },
    api: {
      validateConnection: jest.fn().mockImplementation(() => {
        if (storedSettings.developmentMode) {
          return Promise.resolve({
            isConnected: true,
            serverInfo: { version: 'mock-1.0.0', apiEnabled: true }
          });
        }
        
        return Promise.resolve({
          isConnected: true,
          serverInfo: { version: '14.2.6', apiEnabled: true }
        });
      })
    }
  };
};

const renderSettingsWithProvider = (mockAPI = createMockElectronAPI()) => {
  Object.defineProperty(window, 'electronAPI', {
    value: mockAPI,
    writable: true
  });

  return {
    ...render(
      <AppProvider>
        <Settings />
      </AppProvider>
    ),
    mockAPI
  };
};

describe('Settings Integration Tests - Simplified', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads, modifies, and saves settings end-to-end', async () => {
    const { mockAPI } = renderSettingsWithProvider();

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByDisplayValue('mg/dL')).toBeDefined();
    });

    // Verify initial load was called
    expect(mockAPI.settings.getSettings).toHaveBeenCalledTimes(1);

    // Modify settings
    const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
    const secretInput = screen.getByLabelText('API Secret') as HTMLInputElement;
    const unitsSelect = screen.getByLabelText('Glucose Units') as HTMLSelectElement;

    fireEvent.change(urlInput, { target: { value: 'https://mynightscout.herokuapp.com' } });
    fireEvent.change(secretInput, { target: { value: 'my-super-secret-api-key' } });
    fireEvent.change(unitsSelect, { target: { value: 'mmol/L' } });

    // Save settings
    const saveButton = screen.getByText('Save Settings');
    fireEvent.click(saveButton);

    // Verify save was called
    await waitFor(() => {
      expect(mockAPI.settings.saveSettings).toHaveBeenCalled();
    });

    // Verify success message
    await waitFor(() => {
      expect(screen.getByText('Settings saved successfully!')).toBeDefined();
    });
  });

  it('enables development mode and tests connection', async () => {
    const { mockAPI } = renderSettingsWithProvider();

    await waitFor(() => {
      const devModeCheckbox = screen.getByLabelText('Enable development mode (Mock API)') as HTMLInputElement;
      expect(devModeCheckbox).toBeDefined();
    });

    // Enable development mode
    const devModeCheckbox = screen.getByLabelText('Enable development mode (Mock API)') as HTMLInputElement;
    fireEvent.click(devModeCheckbox);

    // Save settings
    const saveButton = screen.getByText('Save Settings');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText('Development Mode Active')).toBeDefined();
    });

    // Test connection in development mode
    const testButton = screen.getByText('Test Connection');
    fireEvent.click(testButton);

    await waitFor(() => {
      expect(screen.getByText('Connection successful!')).toBeDefined();
    });

    expect(mockAPI.api.validateConnection).toHaveBeenCalled();
  });

  it('handles form validation errors', async () => {
    renderSettingsWithProvider();

    await waitFor(() => {
      const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      expect(urlInput).toBeDefined();
    });

    // Enter invalid data
    const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
    const secretInput = screen.getByLabelText('API Secret') as HTMLInputElement;

    fireEvent.change(urlInput, { target: { value: 'invalid-url' } });
    fireEvent.change(secretInput, { target: { value: 'short' } });

    const saveButton = screen.getByText('Save Settings');
    fireEvent.click(saveButton);

    // Should show validation errors
    await waitFor(() => {
      expect(screen.getByText('Please enter a valid URL')).toBeDefined();
      expect(screen.getByText('API secret must be at least 12 characters')).toBeDefined();
    });
  });

  it('resets settings to defaults', async () => {
    const { mockAPI } = renderSettingsWithProvider();

    // Mock window.confirm
    const originalConfirm = window.confirm;
    window.confirm = jest.fn(() => true);

    await waitFor(() => {
      const resetButton = screen.getByText('Reset to Defaults');
      expect(resetButton).toBeDefined();
    });

    const resetButton = screen.getByText('Reset to Defaults');
    fireEvent.click(resetButton);

    expect(window.confirm).toHaveBeenCalled();
    
    await waitFor(() => {
      expect(screen.getByText('Settings reset to defaults')).toBeDefined();
    });

    expect(mockAPI.settings.resetToDefaults).toHaveBeenCalled();

    // Restore original confirm
    window.confirm = originalConfirm;
  });

  it('handles settings persistence across remounts', async () => {
    const mockAPI = createMockElectronAPI();
    
    // First render - set some settings
    const { unmount } = renderSettingsWithProvider(mockAPI);

    await waitFor(() => {
      const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      expect(urlInput).toBeDefined();
    });

    const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'https://persistent.herokuapp.com' } });

    const saveButton = screen.getByText('Save Settings');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText('Settings saved successfully!')).toBeDefined();
    });

    // Unmount and remount
    unmount();
    renderSettingsWithProvider(mockAPI);

    // Verify settings were persisted
    await waitFor(() => {
      const persistedUrlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      expect(persistedUrlInput.value).toBe('https://persistent.herokuapp.com');
    });
  });

  it('handles loading errors gracefully', async () => {
    const mockAPI = createMockElectronAPI();
    mockAPI.settings.getSettings.mockRejectedValue(new Error('Storage unavailable'));

    renderSettingsWithProvider(mockAPI);

    // Should still render with default values
    await waitFor(() => {
      expect(screen.getByText('Nightscout Configuration')).toBeDefined();
    });

    // Form should be functional with defaults
    const unitsSelect = screen.getByLabelText('Glucose Units') as HTMLSelectElement;
    const syncInput = screen.getByLabelText('Sync Interval (minutes)') as HTMLInputElement;
    
    expect(unitsSelect.value).toBe('mg/dL');
    expect(syncInput.value).toBe('5');
  });
});