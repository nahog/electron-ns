/**
 * Basic Settings Component Tests
 * Tests core functionality without complex DOM matchers
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Settings from '../Settings';
import { AppProvider } from '../../contexts/AppContext';
import { AppSettings } from '../../../shared/types';

// Mock settings data
const mockSettings: AppSettings = {
  nightscoutUrl: 'https://test.herokuapp.com',
  apiSecret: 'test-api-secret-123',
  units: 'mg/dL',
  syncInterval: 5,
  developmentMode: false,
  theme: 'system',
  notifications: true,
  autoStart: false
};

const renderSettings = () => {
  return render(
    <AppProvider>
      <Settings />
    </AppProvider>
  );
};

describe('Settings Component - Basic Tests', () => {
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup default mock responses
    if (window.electronAPI?.settings) {
      (window.electronAPI.settings.getSettings as jest.Mock).mockResolvedValue(mockSettings);
      (window.electronAPI.settings.saveSettings as jest.Mock).mockResolvedValue(true);
      (window.electronAPI.settings.validateSettings as jest.Mock).mockResolvedValue({ valid: true });
    }
    
    if (window.electronAPI?.api) {
      (window.electronAPI.api.validateConnection as jest.Mock).mockResolvedValue({
        isConnected: true,
        serverInfo: { version: '14.2.6', apiEnabled: true }
      });
    }
  });

  it('renders settings form sections', async () => {
    renderSettings();

    await waitFor(() => {
      expect(screen.getByText('Nightscout Configuration')).toBeDefined();
      expect(screen.getByText('Display Preferences')).toBeDefined();
      expect(screen.getByText('Development Mode')).toBeDefined();
    });
  });

  it('loads and displays form inputs', async () => {
    renderSettings();

    await waitFor(() => {
      const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      const secretInput = screen.getByLabelText('API Secret') as HTMLInputElement;
      const unitsSelect = screen.getByLabelText('Glucose Units') as HTMLSelectElement;
      
      expect(urlInput.value).toBe('https://test.herokuapp.com');
      expect(secretInput.value).toBe('test-api-secret-123');
      expect(unitsSelect.value).toBe('mg/dL');
    });
  });

  it('handles form input changes', async () => {
    renderSettings();

    await waitFor(() => {
      const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      expect(urlInput).toBeDefined();
    });

    const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'https://new-url.herokuapp.com' } });

    expect(urlInput.value).toBe('https://new-url.herokuapp.com');
  });

  it('validates form inputs', async () => {
    renderSettings();

    await waitFor(() => {
      const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
      expect(urlInput).toBeDefined();
    });

    const urlInput = screen.getByLabelText('Nightscout URL') as HTMLInputElement;
    const saveButton = screen.getByText('Save Settings');

    // Enter invalid URL
    fireEvent.change(urlInput, { target: { value: 'invalid-url' } });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText('Please enter a valid URL')).toBeDefined();
    });
  });

  it('handles development mode toggle', async () => {
    renderSettings();

    await waitFor(() => {
      const devModeCheckbox = screen.getByLabelText('Enable development mode (Mock API)') as HTMLInputElement;
      expect(devModeCheckbox).toBeDefined();
    });

    const devModeCheckbox = screen.getByLabelText('Enable development mode (Mock API)') as HTMLInputElement;
    
    // Initially unchecked
    expect(devModeCheckbox.checked).toBe(false);

    // Toggle on
    fireEvent.click(devModeCheckbox);
    expect(devModeCheckbox.checked).toBe(true);

    // Should show development mode info
    await waitFor(() => {
      expect(screen.getByText('Development Mode Active')).toBeDefined();
    });
  });

  it('tests connection functionality', async () => {
    renderSettings();

    await waitFor(() => {
      const testButton = screen.getByText('Test Connection');
      expect(testButton).toBeDefined();
    });

    const testButton = screen.getByText('Test Connection');
    fireEvent.click(testButton);

    await waitFor(() => {
      expect(screen.getByText('Connection successful!')).toBeDefined();
    });

    expect(window.electronAPI?.api?.validateConnection).toHaveBeenCalled();
  });

  it('saves settings', async () => {
    renderSettings();

    await waitFor(() => {
      const saveButton = screen.getByText('Save Settings');
      expect(saveButton).toBeDefined();
    });

    const saveButton = screen.getByText('Save Settings');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText('Settings saved successfully!')).toBeDefined();
    });

    expect(window.electronAPI?.settings?.saveSettings).toHaveBeenCalled();
  });

  it('handles units selection with preview', async () => {
    renderSettings();

    await waitFor(() => {
      const unitsSelect = screen.getByLabelText('Glucose Units') as HTMLSelectElement;
      expect(unitsSelect).toBeDefined();
    });

    const unitsSelect = screen.getByLabelText('Glucose Units') as HTMLSelectElement;
    
    // Initially mg/dL with preview
    expect(screen.getByText('Preview: 120 mg/dL')).toBeDefined();

    // Change to mmol/L
    fireEvent.change(unitsSelect, { target: { value: 'mmol/L' } });
    
    await waitFor(() => {
      expect(screen.getByText('Preview: 6.7 mmol/L')).toBeDefined();
    });
  });

  it('shows loading state', () => {
    // Mock delayed response
    if (window.electronAPI?.settings) {
      (window.electronAPI.settings.getSettings as jest.Mock).mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve(mockSettings), 100))
      );
    }

    renderSettings();

    expect(screen.getByText('Loading settings...')).toBeDefined();
  });

  it('resets settings to defaults', async () => {
    // Mock window.confirm
    const originalConfirm = window.confirm;
    window.confirm = jest.fn(() => true);

    renderSettings();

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

    expect(window.electronAPI?.settings?.resetToDefaults).toHaveBeenCalled();

    // Restore original confirm
    window.confirm = originalConfirm;
  });
});