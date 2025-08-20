import React, { useState, useEffect } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { AppSettings } from '../../shared/types';
// Electron types are available globally via preload script
import '../styles/Settings.css';

interface FormErrors {
  nightscoutUrl?: string;
  apiSecret?: string;
  syncInterval?: string;
}

interface ConnectionTestResult {
  success: boolean;
  message: string;
  serverInfo?: {
    version: string;
    apiEnabled: boolean;
  };
}

const Settings: React.FC = () => {
  const { state, actions } = useAppContext();
  const [formData, setFormData] = useState<Partial<AppSettings>>({
    nightscoutUrl: '',
    apiSecret: '',
    units: 'mg/dL',
    syncInterval: 5,
    developmentMode: false,
    theme: 'system',
    notifications: true,
    autoStart: false
  });
  
  const [errors, setErrors] = useState<FormErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [connectionTest, setConnectionTest] = useState<ConnectionTestResult | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [previewValue, setPreviewValue] = useState<string>('120');

  // Load settings on component mount
  useEffect(() => {
    const loadSettings = async () => {
      setIsLoading(true);
      try {
        if (window.electronAPI?.settings?.getSettings) {
          const settings = await window.electronAPI.settings.getSettings();
          if (settings) {
            setFormData(settings);
          }
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
        actions.setError('Failed to load settings');
      } finally {
        setIsLoading(false);
      }
    };

    loadSettings();
  }, [actions]);

  // Update form data when settings change in the context
  useEffect(() => {
    if (state.settings) {
      setFormData(state.settings);
    }
  }, [state.settings]);

  // Update preview value when units change
  useEffect(() => {
    if (formData.units === 'mmol/L') {
      setPreviewValue('6.7'); // 120 mg/dL = 6.7 mmol/L
    } else {
      setPreviewValue('120');
    }
  }, [formData.units]);

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    // Validate Nightscout URL
    if (formData.nightscoutUrl) {
      try {
        const url = new URL(formData.nightscoutUrl);
        if (!url.protocol.startsWith('http')) {
          newErrors.nightscoutUrl = 'URL must use HTTP or HTTPS protocol';
        }
      } catch {
        newErrors.nightscoutUrl = 'Please enter a valid URL';
      }
    }

    // Validate API secret
    if (formData.apiSecret && formData.apiSecret.length < 12) {
      newErrors.apiSecret = 'API secret must be at least 12 characters';
    }

    // Validate sync interval
    if (formData.syncInterval && (formData.syncInterval < 1 || formData.syncInterval > 60)) {
      newErrors.syncInterval = 'Sync interval must be between 1 and 60 minutes';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof AppSettings, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Clear error for this field when user starts typing
    if (errors[field as keyof FormErrors]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSaveSettings = async () => {
    if (!validateForm()) {
      return;
    }

    setIsSaving(true);
    try {
      if (window.electronAPI?.settings?.saveSettings) {
        const saveResult = await window.electronAPI.settings.saveSettings(formData);
        
        // Reload settings from the database to ensure consistency
        await actions.reloadSettings();
        
        actions.setError(null);
        
        // Force a connection validation to reinitialize the API service
        // This ensures the development mode change takes effect immediately
        if (window.electronAPI?.api?.validateConnection) {
          const status = await window.electronAPI.api.validateConnection();
          actions.setConnectionStatus(status);
        }
        
        // Show success message briefly
        setConnectionTest({
          success: true,
          message: 'Settings saved successfully!'
        });
        setTimeout(() => setConnectionTest(null), 3000);
      }
    } catch (error) {
      console.error('Failed to save settings:', error);
      actions.setError('Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!formData.nightscoutUrl || !formData.apiSecret) {
      setConnectionTest({
        success: false,
        message: 'Please enter both Nightscout URL and API secret before testing'
      });
      return;
    }

    setIsTestingConnection(true);
    setConnectionTest(null);

    try {
      // Save current settings temporarily for testing
      if (window.electronAPI?.settings?.saveSettings) {
        await window.electronAPI.settings.saveSettings(formData);
      }

      // Test the connection
      if (window.electronAPI?.api?.validateConnection) {
        const result = await window.electronAPI.api.validateConnection();
        
        if (result.isConnected) {
          setConnectionTest({
            success: true,
            message: 'Connection successful!',
            serverInfo: result.serverInfo
          });
        } else {
          setConnectionTest({
            success: false,
            message: result.error || 'Connection failed'
          });
        }
      }
    } catch (error) {
      console.error('Connection test failed:', error);
      setConnectionTest({
        success: false,
        message: 'Connection test failed. Please check your settings.'
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleResetToDefaults = async () => {
    if (window.confirm('Are you sure you want to reset all settings to defaults? This cannot be undone.')) {
      try {
        if (window.electronAPI?.settings?.resetToDefaults) {
          await window.electronAPI.settings.resetToDefaults();
          const defaultSettings = await window.electronAPI.settings.getSettings();
          setFormData(defaultSettings || {
            nightscoutUrl: '',
            apiSecret: '',
            units: 'mg/dL',
            syncInterval: 5,
            developmentMode: false,
            theme: 'system',
            notifications: true,
            autoStart: false
          });
          setErrors({});
          setConnectionTest({
            success: true,
            message: 'Settings reset to defaults'
          });
          setTimeout(() => setConnectionTest(null), 3000);
        }
      } catch (error) {
        console.error('Failed to reset settings:', error);
        actions.setError('Failed to reset settings');
      }
    }
  };

  if (isLoading) {
    return (
      <div className="settings">
        <div className="settings-loading">
          <div className="loading-spinner"></div>
          <p>Loading settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="settings">
      <div className="settings-header">
        <h2>Settings</h2>
        <p>Configure your Nightscout connection and preferences</p>
      </div>
      
      <div className="settings-content">
        {/* Nightscout Configuration */}
        <div className="settings-section">
          <h3>Nightscout Configuration</h3>
          <div className="form-group">
            <label htmlFor="nightscout-url">Nightscout URL</label>
            <input
              id="nightscout-url"
              type="url"
              value={formData.nightscoutUrl || ''}
              onChange={(e) => handleInputChange('nightscoutUrl', e.target.value)}
              placeholder="https://your-nightscout-site.herokuapp.com"
              className={errors.nightscoutUrl ? 'error' : ''}
            />
            {errors.nightscoutUrl && (
              <span className="error-message">{errors.nightscoutUrl}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="api-secret">API Secret</label>
            <div className="password-input">
              <input
                id="api-secret"
                type={showApiSecret ? 'text' : 'password'}
                value={formData.apiSecret || ''}
                onChange={(e) => handleInputChange('apiSecret', e.target.value)}
                placeholder="Enter your API secret"
                className={errors.apiSecret ? 'error' : ''}
              />
              <button
                type="button"
                className="toggle-password"
                onClick={() => setShowApiSecret(!showApiSecret)}
                aria-label={showApiSecret ? 'Hide API secret' : 'Show API secret'}
              >
                {showApiSecret ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
            {errors.apiSecret && (
              <span className="error-message">{errors.apiSecret}</span>
            )}
          </div>

          <div className="connection-test">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTestingConnection || !formData.nightscoutUrl || !formData.apiSecret}
              className="test-connection-btn"
            >
              {isTestingConnection ? 'Testing...' : 'Test Connection'}
            </button>
            
            {connectionTest && (
              <div className={`connection-result ${connectionTest.success ? 'success' : 'error'}`}>
                <span className="result-icon">
                  {connectionTest.success ? '✅' : '❌'}
                </span>
                <span className="result-message">{connectionTest.message}</span>
                {connectionTest.serverInfo && (
                  <div className="server-info">
                    <small>
                      Server version: {connectionTest.serverInfo.version} | 
                      API enabled: {connectionTest.serverInfo.apiEnabled ? 'Yes' : 'No'}
                    </small>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Display Preferences */}
        <div className="settings-section">
          <h3>Display Preferences</h3>
          
          <div className="form-group">
            <label htmlFor="units">Glucose Units</label>
            <div className="units-selector">
              <select
                id="units"
                value={formData.units || 'mg/dL'}
                onChange={(e) => handleInputChange('units', e.target.value as 'mg/dL' | 'mmol/L')}
              >
                <option value="mg/dL">mg/dL</option>
                <option value="mmol/L">mmol/L</option>
              </select>
              <div className="units-preview">
                <span>Preview: {previewValue} {formData.units}</span>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="theme">Theme</label>
            <select
              id="theme"
              value={formData.theme || 'system'}
              onChange={(e) => handleInputChange('theme', e.target.value)}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="sync-interval">Sync Interval (minutes)</label>
            <input
              id="sync-interval"
              type="number"
              min="1"
              max="60"
              value={formData.syncInterval || 5}
              onChange={(e) => handleInputChange('syncInterval', parseInt(e.target.value))}
              className={errors.syncInterval ? 'error' : ''}
            />
            {errors.syncInterval && (
              <span className="error-message">{errors.syncInterval}</span>
            )}
          </div>

          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={formData.notifications || false}
                onChange={(e) => handleInputChange('notifications', e.target.checked)}
              />
              <span>Enable notifications</span>
            </label>
          </div>

          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={formData.autoStart || false}
                onChange={(e) => handleInputChange('autoStart', e.target.checked)}
              />
              <span>Start app on system startup</span>
            </label>
          </div>
        </div>

        {/* Development Mode */}
        <div className="settings-section">
          <h3>Development Mode</h3>
          <p className="section-description">
            Development mode enables mock API functionality for testing without a real Nightscout instance.
          </p>
          
          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={formData.developmentMode || false}
                onChange={(e) => handleInputChange('developmentMode', e.target.checked)}
              />
              <span>Enable development mode (Mock API)</span>
            </label>
          </div>

          {formData.developmentMode && (
            <div className="dev-mode-info">
              <div className="info-box">
                <h4>🧪 Development Mode Active</h4>
                <p>
                  The app will use simulated glucose data instead of connecting to a real Nightscout instance. 
                  This is useful for testing and development purposes.
                </p>
                <ul>
                  <li>Realistic glucose patterns and trends</li>
                  <li>Simulated treatments and sensor changes</li>
                  <li>No internet connection required</li>
                  <li>Safe for testing without affecting real data</li>
                </ul>
                {state.settings?.developmentMode && (
                  <div className="dev-mode-status">
                    ✅ Development mode is currently active in the app
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="settings-actions">
          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="save-btn primary"
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
          
          <button
            type="button"
            onClick={handleResetToDefaults}
            className="reset-btn secondary"
          >
            Reset to Defaults
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;