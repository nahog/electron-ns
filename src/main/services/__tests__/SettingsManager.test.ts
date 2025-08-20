import { jest } from '@jest/globals';
import { safeStorage } from 'electron';
import SettingsManager, { AppSettings } from '../SettingsManager';
import SettingsValidator from '../SettingsValidator';
import SettingsMigrationManager from '../SettingsMigration';
import DatabaseManager from '../../store/database';

// Mock Electron modules
jest.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((str: string) => Buffer.from(`encrypted_${str}`, 'utf8')),
    decryptString: jest.fn((buffer: Buffer) => buffer.toString('utf8').replace('encrypted_', ''))
  },
  app: {
    getPath: jest.fn(() => '/tmp/test')
  }
}));

// Mock DatabaseManager
jest.mock('../../store/database');
jest.mock('../SettingsMigration');

type MockedFunction<T extends (...args: any[]) => any> = jest.MockedFunction<T>;

describe('SettingsManager', () => {
  let settingsManager: SettingsManager;
  let mockDb: any;
  let mockConnection: any;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Mock database connection
    mockDb = {
      prepare: jest.fn(),
      transaction: jest.fn(),
      exec: jest.fn()
    };
    
    mockConnection = {
      db: mockDb,
      close: jest.fn()
    };

    // Mock DatabaseManager
    const mockDbManager = {
      connect: jest.fn()
    };
    mockDbManager.connect.mockResolvedValue(mockConnection);
    (DatabaseManager.getInstance as jest.Mock).mockReturnValue(mockDbManager);

    // Mock MigrationManager
    const mockMigrationManager = {
      migrateIfNeeded: jest.fn()
    };
    mockMigrationManager.migrateIfNeeded.mockResolvedValue(null);
    (SettingsMigrationManager.getInstance as jest.Mock).mockReturnValue(mockMigrationManager);

    settingsManager = SettingsManager.getInstance();
  });

  describe('getInstance', () => {
    it('should return singleton instance', () => {
      const instance1 = SettingsManager.getInstance();
      const instance2 = SettingsManager.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('getSettings', () => {
    it('should return default settings when no settings exist', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const settings = await settingsManager.getSettings();
      
      expect(settings).toEqual({
        nightscoutUrl: '',
        apiSecret: '',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'system',
        notifications: true,
        autoStart: false
      });
    });

    it('should return stored settings with decryption', async () => {
      const mockRows = [
        { key: 'nightscoutUrl', value: 'https://test.herokuapp.com', encrypted: false },
        { key: 'apiSecret', value: 'ZW5jcnlwdGVkX3NlY3JldA==', encrypted: true },
        { key: 'units', value: 'mmol/L', encrypted: false },
        { key: 'syncInterval', value: '10', encrypted: false }
      ];

      const mockStmt = {
        all: jest.fn().mockReturnValue(mockRows)
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const settings = await settingsManager.getSettings();
      
      expect(settings.nightscoutUrl).toBe('https://test.herokuapp.com');
      expect(settings.units).toBe('mmol/L');
      expect(settings.syncInterval).toBe(10);
      expect(safeStorage.decryptString).toHaveBeenCalled();
    });

    it('should handle decryption errors gracefully', async () => {
      const mockRows = [
        { key: 'apiSecret', value: 'invalid_encrypted_data', encrypted: true }
      ];

      const mockStmt = {
        all: jest.fn().mockReturnValue(mockRows)
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      // Mock decryption failure
      (safeStorage.decryptString as jest.Mock).mockImplementation(() => {
        throw new Error('Decryption failed');
      });

      const settings = await settingsManager.getSettings();
      
      // Should use default value when decryption fails
      expect(settings.apiSecret).toBe('');
    });
  });

  describe('saveSettings', () => {
    it('should save settings with validation', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback: any) => callback());
      
      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      const settingsToSave = {
        nightscoutUrl: 'https://test.herokuapp.com',
        apiSecret: 'test-secret-123',
        units: 'mg/dL' as const
      };

      const result = await settingsManager.saveSettings(settingsToSave);
      
      expect(result.isValid).toBe(true);
      expect(mockStmt.run).toHaveBeenCalledTimes(3);
      expect(safeStorage.encryptString).toHaveBeenCalledWith('test-secret-123');
    });

    it('should return validation errors for invalid settings', async () => {
      const settingsToSave = {
        nightscoutUrl: 'invalid-url',
        syncInterval: -1,
        units: 'invalid-unit' as any
      };

      const result = await settingsManager.saveSettings(settingsToSave);
      
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should handle encryption unavailable gracefully', async () => {
      (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(false);
      
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback: any) => callback());
      
      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      const settingsToSave = {
        apiSecret: 'test-secret'
      };

      const result = await settingsManager.saveSettings(settingsToSave);
      
      expect(result.isValid).toBe(true);
      expect(safeStorage.encryptString).not.toHaveBeenCalled();
      expect(mockStmt.run).toHaveBeenCalledWith('apiSecret', 'test-secret', false);
    });
  });

  describe('getSetting', () => {
    it('should return specific setting value', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue({ value: 'mmol/L', encrypted: false })
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const units = await settingsManager.getSetting('units');
      
      expect(units).toBe('mmol/L');
      expect(mockStmt.get).toHaveBeenCalledWith('units');
    });

    it('should return default value when setting not found', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue(undefined)
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const units = await settingsManager.getSetting('units');
      
      expect(units).toBe('mg/dL'); // default value
    });
  });

  describe('setSetting', () => {
    it('should set individual setting with validation', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const result = await settingsManager.setSetting('syncInterval', 10);
      
      expect(result.isValid).toBe(true);
      expect(mockStmt.run).toHaveBeenCalledWith('syncInterval', '10', false);
    });

    it('should return validation error for invalid setting', async () => {
      const result = await settingsManager.setSetting('syncInterval', -1);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Sync interval must be at least 1 minute');
    });
  });

  describe('credential methods', () => {
    it('should encrypt and store credentials', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback: any) => callback());
      
      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      await settingsManager.encryptCredentials({
        nightscoutUrl: 'https://test.herokuapp.com',
        apiSecret: 'secret123'
      });

      expect(mockStmt.run).toHaveBeenCalledTimes(2);
      expect(safeStorage.encryptString).toHaveBeenCalledWith('secret123');
    });

    it('should decrypt and retrieve credentials', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { key: 'nightscoutUrl', value: 'https://test.herokuapp.com', encrypted: false },
          { key: 'apiSecret', value: 'ZW5jcnlwdGVkX3NlY3JldA==', encrypted: true }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const credentials = await settingsManager.decryptCredentials();
      
      expect(credentials.nightscoutUrl).toBe('https://test.herokuapp.com');
      expect(safeStorage.decryptString).toHaveBeenCalled();
    });
  });

  describe('utility methods', () => {
    it('should check if encryption is available', () => {
      const available = settingsManager.isEncryptionAvailable();
      expect(available).toBe(true);
      expect(safeStorage.isEncryptionAvailable).toHaveBeenCalled();
    });

    it('should validate settings without saving', () => {
      const settings = {
        nightscoutUrl: 'https://test.herokuapp.com',
        syncInterval: 5
      };

      const result = settingsManager.validateSettings(settings);
      expect(result.isValid).toBe(true);
    });

    it('should return default settings', () => {
      const defaults = settingsManager.getDefaultSettings();
      expect(defaults.units).toBe('mg/dL');
      expect(defaults.syncInterval).toBe(5);
    });

    it('should check if settings are configured', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { key: 'nightscoutUrl', value: 'https://test.herokuapp.com', encrypted: false },
          { key: 'apiSecret', value: 'secret', encrypted: false }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const configured = await settingsManager.isConfigured();
      expect(configured).toBe(true);
    });

    it('should export settings excluding sensitive data', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { key: 'nightscoutUrl', value: 'https://test.herokuapp.com', encrypted: false },
          { key: 'apiSecret', value: 'secret', encrypted: false },
          { key: 'units', value: 'mg/dL', encrypted: false }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const exported = await settingsManager.exportSettings(false);
      
      expect(exported.nightscoutUrl).toBe('https://test.herokuapp.com');
      expect(exported.units).toBe('mg/dL');
      expect(exported).not.toHaveProperty('apiSecret');
    });
  });

  describe('resetToDefaults', () => {
    it('should clear all settings', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      await settingsManager.resetToDefaults();
      
      expect(mockStmt.run).toHaveBeenCalled();
    });
  });
});