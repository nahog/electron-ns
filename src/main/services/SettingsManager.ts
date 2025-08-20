import { safeStorage } from 'electron';
import DatabaseManager, { DatabaseConnection } from '../store/database';
import { handleDatabaseError } from '../store/database-errors';
import SettingsValidator, { ValidationResult, SettingsValidationOptions } from './SettingsValidator';
import SettingsMigrationManager, { MigrationResult } from './SettingsMigration';

export interface AppSettings {
  nightscoutUrl: string;
  apiSecret: string; // This will be encrypted when stored
  units: 'mg/dL' | 'mmol/L';
  syncInterval: number; // minutes
  developmentMode: boolean; // enables mock API
  theme: 'light' | 'dark' | 'system';
  notifications: boolean;
  autoStart: boolean;
}

export interface SettingsRow {
  key: string;
  value: string;
  encrypted: boolean;
  updated_at: string;
}

export class SettingsManager {
  private static instance: SettingsManager;
  private dbManager: DatabaseManager;
  private migrationManager: SettingsMigrationManager;
  private defaultSettings: AppSettings = {
    nightscoutUrl: '',
    apiSecret: '',
    units: 'mg/dL',
    syncInterval: 5, // 5 minutes
    developmentMode: false,
    theme: 'system',
    notifications: true,
    autoStart: false
  };

  private constructor() {
    this.dbManager = DatabaseManager.getInstance();
    this.migrationManager = SettingsMigrationManager.getInstance();
  }

  public static getInstance(): SettingsManager {
    if (!SettingsManager.instance) {
      SettingsManager.instance = new SettingsManager();
    }
    return SettingsManager.instance;
  }

  /**
   * Initialize settings manager and perform migrations if needed
   */
  public async initialize(): Promise<MigrationResult | null> {
    return await this.migrationManager.migrateIfNeeded();
  }

  /**
   * Get all application settings
   */
  public async getSettings(): Promise<AppSettings> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('SELECT key, value, encrypted FROM settings WHERE key != ?');
      const rows = stmt.all('schema_version') as SettingsRow[];
      
      const settings = { ...this.defaultSettings };
      
      for (const row of rows) {
        let value = row.value;
        
        // Decrypt encrypted values
        if (row.encrypted && safeStorage.isEncryptionAvailable()) {
          try {
            const encryptedBuffer = Buffer.from(row.value, 'base64');
            value = safeStorage.decryptString(encryptedBuffer);
          } catch (error) {
            console.error(`Failed to decrypt setting ${row.key}:`, error);
            // Use default value if decryption fails
            continue;
          }
        }
        
        // Parse the value based on the setting type
        (settings as any)[row.key] = this.parseSettingValue(row.key, value);
      }
      
      return settings;
    } catch (error) {
      throw handleDatabaseError(error, 'getSettings');
    }
  }

  /**
   * Save all application settings with validation
   */
  public async saveSettings(settings: Partial<AppSettings>, options: SettingsValidationOptions = {}): Promise<ValidationResult> {
    // Validate settings before saving
    const validation = SettingsValidator.validateSettings(settings, options);
    
    if (!validation.isValid && !options.allowEmpty) {
      return validation;
    }

    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare(`
        INSERT OR REPLACE INTO settings (key, value, encrypted, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `);
      
      const transaction = connection.db.transaction(() => {
        for (const [key, value] of Object.entries(settings)) {
          if (value !== undefined) {
            const { processedValue, isEncrypted } = this.processSettingValue(key, value);
            stmt.run(key, processedValue, isEncrypted ? 1 : 0);
          }
        }
      });
      
      transaction();
      return validation;
    } catch (error) {
      throw handleDatabaseError(error, 'saveSettings');
    }
  }

  /**
   * Get a specific setting value
   */
  public async getSetting<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('SELECT value, encrypted FROM settings WHERE key = ?');
      const row = stmt.get(key) as { value: string; encrypted: boolean } | undefined;
      
      if (!row) {
        return this.defaultSettings[key];
      }
      
      let value = row.value;
      
      // Decrypt if encrypted
      if (row.encrypted && safeStorage.isEncryptionAvailable()) {
        try {
          const encryptedBuffer = Buffer.from(row.value, 'base64');
          value = safeStorage.decryptString(encryptedBuffer);
        } catch (error) {
          console.error(`Failed to decrypt setting ${key}:`, error);
          return this.defaultSettings[key];
        }
      }
      
      return this.parseSettingValue(key, value) as AppSettings[K];
    } catch (error) {
      throw handleDatabaseError(error, `getSetting: ${key}`);
    }
  }

  /**
   * Set a specific setting value with validation
   */
  public async setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K], options: SettingsValidationOptions = {}): Promise<ValidationResult> {
    // Validate the setting
    const validation = SettingsValidator.validateField(key, value, options);
    
    if (!validation.isValid && !options.allowEmpty) {
      return validation;
    }

    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare(`
        INSERT OR REPLACE INTO settings (key, value, encrypted, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `);
      
      const { processedValue, isEncrypted } = this.processSettingValue(key, value);
      stmt.run(key, processedValue, isEncrypted ? 1 : 0);
      return validation;
    } catch (error) {
      throw handleDatabaseError(error, `setSetting: ${key}`);
    }
  }

  /**
   * Encrypt and store API credentials securely
   */
  public async encryptCredentials(credentials: { nightscoutUrl: string; apiSecret: string }): Promise<void> {
    await this.saveSettings({
      nightscoutUrl: credentials.nightscoutUrl,
      apiSecret: credentials.apiSecret
    });
  }

  /**
   * Decrypt and retrieve API credentials
   */
  public async decryptCredentials(): Promise<{ nightscoutUrl: string; apiSecret: string }> {
    const settings = await this.getSettings();
    return {
      nightscoutUrl: settings.nightscoutUrl,
      apiSecret: settings.apiSecret
    };
  }

  /**
   * Get the current units setting
   */
  public async getUnits(): Promise<'mg/dL' | 'mmol/L'> {
    return await this.getSetting('units');
  }

  /**
   * Set the units setting
   */
  public async setUnits(units: 'mg/dL' | 'mmol/L'): Promise<void> {
    await this.setSetting('units', units);
  }

  /**
   * Get the Nightscout API endpoint
   */
  public async getApiEndpoint(): Promise<string> {
    return await this.getSetting('nightscoutUrl');
  }

  /**
   * Set the Nightscout API endpoint
   */
  public async setApiEndpoint(url: string): Promise<void> {
    await this.setSetting('nightscoutUrl', url);
  }

  /**
   * Get the sync interval in minutes
   */
  public async getSyncInterval(): Promise<number> {
    return await this.getSetting('syncInterval');
  }

  /**
   * Set the sync interval in minutes
   */
  public async setSyncInterval(minutes: number): Promise<void> {
    await this.setSetting('syncInterval', minutes);
  }

  /**
   * Check if development mode is enabled
   */
  public async isDevelopmentMode(): Promise<boolean> {
    return await this.getSetting('developmentMode');
  }

  /**
   * Set development mode
   */
  public async setDevelopmentMode(enabled: boolean): Promise<void> {
    await this.setSetting('developmentMode', enabled);
  }

  /**
   * Reset all settings to defaults
   */
  public async resetToDefaults(): Promise<void> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('DELETE FROM settings');
      stmt.run();
    } catch (error) {
      throw handleDatabaseError(error, 'resetToDefaults');
    }
  }

  /**
   * Check if encryption is available
   */
  public isEncryptionAvailable(): boolean {
    return safeStorage.isEncryptionAvailable();
  }

  /**
   * Validate settings without saving
   */
  public validateSettings(settings: Partial<AppSettings>, options: SettingsValidationOptions = {}): ValidationResult {
    return SettingsValidator.validateSettings(settings, options);
  }

  /**
   * Validate a specific setting without saving
   */
  public validateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K], options: SettingsValidationOptions = {}): ValidationResult {
    return SettingsValidator.validateField(key, value, options);
  }

  /**
   * Get default settings
   */
  public getDefaultSettings(): AppSettings {
    return { ...this.defaultSettings };
  }

  /**
   * Check if settings are configured (has required fields)
   */
  public async isConfigured(): Promise<boolean> {
    const settings = await this.getSettings();
    return !!(settings.nightscoutUrl && settings.apiSecret);
  }

  /**
   * Export settings for backup (excludes sensitive data)
   */
  public async exportSettings(includeSensitive: boolean = false): Promise<Partial<AppSettings>> {
    const settings = await this.getSettings();
    
    if (!includeSensitive) {
      const { apiSecret, ...safeSettings } = settings;
      return safeSettings;
    }
    
    return settings;
  }

  /**
   * Import settings from backup with validation
   */
  public async importSettings(settings: Partial<AppSettings>, options: SettingsValidationOptions = {}): Promise<ValidationResult> {
    const validation = this.validateSettings(settings, options);
    
    if (validation.isValid || options.allowEmpty) {
      const sanitizedSettings = SettingsValidator.sanitizeSettings(settings);
      return await this.saveSettings(sanitizedSettings, options);
    }
    
    return validation;
  }

  /**
   * Process setting value for storage (encrypt if needed)
   */
  private processSettingValue(key: string, value: any): { processedValue: string; isEncrypted: boolean } {
    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
    
    // Encrypt sensitive settings if encryption is available
    const shouldEncrypt = this.shouldEncryptSetting(key);
    
    if (shouldEncrypt && safeStorage.isEncryptionAvailable()) {
      try {
        const encryptedBuffer = safeStorage.encryptString(stringValue);
        return {
          processedValue: encryptedBuffer.toString('base64'),
          isEncrypted: true
        };
      } catch (error) {
        console.error(`Failed to encrypt setting ${key}:`, error);
        // Fall back to unencrypted storage
        return {
          processedValue: stringValue,
          isEncrypted: false
        };
      }
    }
    
    return {
      processedValue: stringValue,
      isEncrypted: false
    };
  }

  /**
   * Parse setting value from storage
   */
  private parseSettingValue(key: string, value: string): any {
    switch (key) {
      case 'syncInterval':
        return parseInt(value, 10);
      case 'developmentMode':
      case 'notifications':
      case 'autoStart':
        return value === 'true';
      case 'units':
        return value === 'mmol/L' ? 'mmol/L' : 'mg/dL';
      case 'theme':
        return ['light', 'dark', 'system'].includes(value) ? value : 'system';
      case 'nightscoutUrl':
      case 'apiSecret':
      default:
        return value;
    }
  }

  /**
   * Determine if a setting should be encrypted
   */
  private shouldEncryptSetting(key: string): boolean {
    const encryptedSettings = ['apiSecret'];
    return encryptedSettings.includes(key);
  }
}

export default SettingsManager;