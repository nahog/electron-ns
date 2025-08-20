import DatabaseManager from '../store/database';
import { handleDatabaseError } from '../store/database-errors';
import { AppSettings } from './SettingsManager';
import SettingsValidator from './SettingsValidator';

export interface MigrationResult {
  success: boolean;
  fromVersion: number;
  toVersion: number;
  migratedSettings: string[];
  errors: string[];
}

export interface SettingsMigration {
  version: number;
  description: string;
  migrate: (settings: Record<string, any>) => Record<string, any>;
}

export class SettingsMigrationManager {
  private static instance: SettingsMigrationManager;
  private dbManager: DatabaseManager;
  private currentVersion = 1;
  
  // Define all migrations here
  private migrations: SettingsMigration[] = [
    // Example migration for future use
    // {
    //   version: 2,
    //   description: 'Add new theme options',
    //   migrate: (settings) => {
    //     // Migration logic here
    //     return settings;
    //   }
    // }
  ];

  private constructor() {
    this.dbManager = DatabaseManager.getInstance();
  }

  public static getInstance(): SettingsMigrationManager {
    if (!SettingsMigrationManager.instance) {
      SettingsMigrationManager.instance = new SettingsMigrationManager();
    }
    return SettingsMigrationManager.instance;
  }

  /**
   * Check if settings need migration and perform if necessary
   */
  public async migrateIfNeeded(): Promise<MigrationResult | null> {
    try {
      const currentSchemaVersion = await this.getSchemaVersion();
      
      if (currentSchemaVersion >= this.currentVersion) {
        return null; // No migration needed
      }

      return await this.performMigration(currentSchemaVersion, this.currentVersion);
    } catch (error) {
      throw handleDatabaseError(error, 'migrateIfNeeded');
    }
  }

  /**
   * Perform migration from one version to another
   */
  private async performMigration(fromVersion: number, toVersion: number): Promise<MigrationResult> {
    const result: MigrationResult = {
      success: false,
      fromVersion,
      toVersion,
      migratedSettings: [],
      errors: []
    };

    try {
      // Get current settings
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('SELECT key, value, encrypted FROM settings WHERE key != ?');
      const rows = stmt.all('schema_version') as Array<{ key: string; value: string; encrypted: boolean }>;
      
      let settings: Record<string, any> = {};
      for (const row of rows) {
        settings[row.key] = row.value;
      }

      // Apply migrations in sequence
      const applicableMigrations = this.migrations.filter(
        m => m.version > fromVersion && m.version <= toVersion
      ).sort((a, b) => a.version - b.version);

      for (const migration of applicableMigrations) {
        try {
          console.log(`Applying settings migration v${migration.version}: ${migration.description}`);
          const oldSettings = { ...settings };
          settings = migration.migrate(settings);
          
          // Track what changed
          for (const key of Object.keys(settings)) {
            if (oldSettings[key] !== settings[key]) {
              result.migratedSettings.push(key);
            }
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(`Migration v${migration.version} failed: ${errorMessage}`);
          console.error(`Migration v${migration.version} failed:`, error);
        }
      }

      // Validate migrated settings
      const validation = SettingsValidator.validateSettings(settings, { allowEmpty: true });
      if (!validation.isValid) {
        result.errors.push(...validation.errors);
        // Sanitize invalid settings
        settings = SettingsValidator.sanitizeSettings(settings);
      }

      // Save migrated settings
      if (result.errors.length === 0) {
        await this.saveSettings(settings);
        await this.setSchemaVersion(toVersion);
        result.success = true;
        console.log(`Settings migration completed successfully from v${fromVersion} to v${toVersion}`);
      } else {
        console.error('Settings migration failed:', result.errors);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      result.errors.push(`Migration process failed: ${errorMessage}`);
      console.error('Settings migration process failed:', error);
    }

    return result;
  }

  /**
   * Get the current schema version
   */
  private async getSchemaVersion(): Promise<number> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('SELECT value FROM settings WHERE key = ?');
      const row = stmt.get('schema_version') as { value: string } | undefined;
      
      if (!row) {
        // First time setup - set initial version
        await this.setSchemaVersion(1);
        return 1;
      }
      
      return parseInt(row.value, 10) || 1;
    } catch (error) {
      throw handleDatabaseError(error, 'getSchemaVersion');
    }
  }

  /**
   * Set the schema version
   */
  private async setSchemaVersion(version: number): Promise<void> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare(`
        INSERT OR REPLACE INTO settings (key, value, encrypted, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `);
      stmt.run('schema_version', version.toString(), 0);
    } catch (error) {
      throw handleDatabaseError(error, 'setSchemaVersion');
    }
  }

  /**
   * Save settings to database
   */
  private async saveSettings(settings: Record<string, any>): Promise<void> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare(`
        INSERT OR REPLACE INTO settings (key, value, encrypted, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `);
      
      const transaction = connection.db.transaction(() => {
        for (const [key, value] of Object.entries(settings)) {
          if (value !== undefined) {
            stmt.run(key, value, 0); // Migrations work with unencrypted data
          }
        }
      });
      
      transaction();
    } catch (error) {
      throw handleDatabaseError(error, 'saveSettings in migration');
    }
  }

  /**
   * Add a new migration (for future use)
   */
  public addMigration(migration: SettingsMigration): void {
    // Ensure migrations are added in order
    const existingMigration = this.migrations.find(m => m.version === migration.version);
    if (existingMigration) {
      throw new Error(`Migration version ${migration.version} already exists`);
    }
    
    this.migrations.push(migration);
    this.migrations.sort((a, b) => a.version - b.version);
    
    // Update current version if this migration is newer
    if (migration.version > this.currentVersion) {
      this.currentVersion = migration.version;
    }
  }

  /**
   * Get all available migrations
   */
  public getMigrations(): SettingsMigration[] {
    return [...this.migrations];
  }

  /**
   * Get current version
   */
  public getCurrentVersion(): number {
    return this.currentVersion;
  }

  /**
   * Force migration to a specific version (for testing)
   */
  public async forceMigration(toVersion: number): Promise<MigrationResult> {
    const currentVersion = await this.getSchemaVersion();
    return await this.performMigration(currentVersion, toVersion);
  }

  /**
   * Reset schema version (for testing)
   */
  public async resetSchemaVersion(): Promise<void> {
    try {
      const connection = await this.dbManager.connect();
      const stmt = connection.db.prepare('DELETE FROM settings WHERE key = ?');
      stmt.run('schema_version');
    } catch (error) {
      throw handleDatabaseError(error, 'resetSchemaVersion');
    }
  }
}

export default SettingsMigrationManager;