import { jest } from '@jest/globals';
import SettingsMigrationManager, { SettingsMigration } from '../SettingsMigration';
import DatabaseManager from '../../store/database';

// Mock DatabaseManager
jest.mock('../../store/database');
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => '/tmp/test')
  }
}));

type MockedFunction<T extends (...args: any[]) => any> = jest.MockedFunction<T>;

describe('SettingsMigrationManager', () => {
  let migrationManager: SettingsMigrationManager;
  let mockDb: any;
  let mockConnection: any;

  beforeEach(() => {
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

    migrationManager = SettingsMigrationManager.getInstance();
  });

  describe('getInstance', () => {
    it('should return singleton instance', () => {
      const instance1 = SettingsMigrationManager.getInstance();
      const instance2 = SettingsMigrationManager.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('migrateIfNeeded', () => {
    it('should return null when no migration is needed', async () => {
      // Mock schema version as current
      const mockStmt = {
        get: jest.fn().mockReturnValue({ value: '1' })
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const result = await migrationManager.migrateIfNeeded();
      
      expect(result).toBeNull();
    });

    it('should perform migration when schema version is older', async () => {
      // Add a test migration
      const testMigration: SettingsMigration = {
        version: 2,
        description: 'Test migration',
        migrate: (settings) => {
          settings.newSetting = 'migrated';
          return settings;
        }
      };
      migrationManager.addMigration(testMigration);

      // Mock old schema version
      const mockGetStmt = {
        get: jest.fn().mockReturnValue({ value: '1' })
      };
      
      // Mock existing settings
      const mockAllStmt = {
        all: jest.fn().mockReturnValue([
          { key: 'oldSetting', value: 'oldValue', encrypted: false }
        ])
      };

      // Mock save operations
      const mockSaveStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback: any) => callback());

      mockDb.prepare
        .mockReturnValueOnce(mockGetStmt) // getSchemaVersion
        .mockReturnValueOnce(mockAllStmt) // get existing settings
        .mockReturnValueOnce(mockSaveStmt) // save migrated settings
        .mockReturnValueOnce(mockSaveStmt); // set schema version

      mockDb.transaction.mockReturnValue(mockTransaction);

      const result = await migrationManager.migrateIfNeeded();
      
      expect(result).not.toBeNull();
      expect(result!.success).toBe(true);
      expect(result!.fromVersion).toBe(1);
      expect(result!.toVersion).toBe(2);
      expect(result!.migratedSettings).toContain('newSetting');
    });

    it('should handle migration errors gracefully', async () => {
      // Add a failing migration
      const failingMigration: SettingsMigration = {
        version: 2,
        description: 'Failing migration',
        migrate: () => {
          throw new Error('Migration failed');
        }
      };
      migrationManager.addMigration(failingMigration);

      // Mock old schema version
      const mockGetStmt = {
        get: jest.fn().mockReturnValue({ value: '1' })
      };
      
      const mockAllStmt = {
        all: jest.fn().mockReturnValue([])
      };

      mockDb.prepare
        .mockReturnValueOnce(mockGetStmt)
        .mockReturnValueOnce(mockAllStmt);

      const result = await migrationManager.migrateIfNeeded();
      
      expect(result).not.toBeNull();
      expect(result!.success).toBe(false);
      expect(result!.errors).toContain('Migration v2 failed: Migration failed');
    });

    it('should set initial schema version on first run', async () => {
      // Mock no existing schema version
      const mockGetStmt = {
        get: jest.fn().mockReturnValue(undefined)
      };
      
      const mockSetStmt = {
        run: jest.fn()
      };

      mockDb.prepare
        .mockReturnValueOnce(mockGetStmt) // getSchemaVersion returns undefined
        .mockReturnValueOnce(mockSetStmt); // setSchemaVersion

      const result = await migrationManager.migrateIfNeeded();
      
      expect(result).toBeNull(); // No migration needed for initial setup
      expect(mockSetStmt.run).toHaveBeenCalledWith('schema_version', '1', false);
    });
  });

  describe('addMigration', () => {
    it('should add migration in correct order', () => {
      const migration1: SettingsMigration = {
        version: 3,
        description: 'Migration 3',
        migrate: (settings) => settings
      };
      
      const migration2: SettingsMigration = {
        version: 2,
        description: 'Migration 2',
        migrate: (settings) => settings
      };

      migrationManager.addMigration(migration1);
      migrationManager.addMigration(migration2);

      const migrations = migrationManager.getMigrations();
      expect(migrations[0].version).toBe(2);
      expect(migrations[1].version).toBe(3);
    });

    it('should reject duplicate migration versions', () => {
      const migration1: SettingsMigration = {
        version: 2,
        description: 'Migration 2',
        migrate: (settings) => settings
      };
      
      const migration2: SettingsMigration = {
        version: 2,
        description: 'Another Migration 2',
        migrate: (settings) => settings
      };

      migrationManager.addMigration(migration1);
      
      expect(() => {
        migrationManager.addMigration(migration2);
      }).toThrow('Migration version 2 already exists');
    });

    it('should update current version when adding newer migration', () => {
      const initialVersion = migrationManager.getCurrentVersion();
      
      const migration: SettingsMigration = {
        version: initialVersion + 1,
        description: 'Newer migration',
        migrate: (settings) => settings
      };

      migrationManager.addMigration(migration);
      
      expect(migrationManager.getCurrentVersion()).toBe(initialVersion + 1);
    });
  });

  describe('forceMigration', () => {
    it('should perform forced migration', async () => {
      const testMigration: SettingsMigration = {
        version: 2,
        description: 'Forced migration',
        migrate: (settings) => {
          settings.forced = 'true';
          return settings;
        }
      };
      migrationManager.addMigration(testMigration);

      // Mock current schema version
      const mockGetStmt = {
        get: jest.fn().mockReturnValue({ value: '1' })
      };
      
      const mockAllStmt = {
        all: jest.fn().mockReturnValue([])
      };

      const mockSaveStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback: any) => callback());

      mockDb.prepare
        .mockReturnValueOnce(mockGetStmt)
        .mockReturnValueOnce(mockAllStmt)
        .mockReturnValueOnce(mockSaveStmt)
        .mockReturnValueOnce(mockSaveStmt);

      mockDb.transaction.mockReturnValue(mockTransaction);

      const result = await migrationManager.forceMigration(2);
      
      expect(result.success).toBe(true);
      expect(result.fromVersion).toBe(1);
      expect(result.toVersion).toBe(2);
    });
  });

  describe('resetSchemaVersion', () => {
    it('should delete schema version setting', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      await migrationManager.resetSchemaVersion();
      
      expect(mockStmt.run).toHaveBeenCalledWith('schema_version');
    });
  });

  describe('utility methods', () => {
    it('should return current version', () => {
      const version = migrationManager.getCurrentVersion();
      expect(typeof version).toBe('number');
      expect(version).toBeGreaterThan(0);
    });

    it('should return migrations list', () => {
      const migrations = migrationManager.getMigrations();
      expect(Array.isArray(migrations)).toBe(true);
    });
  });
});