import Database from 'better-sqlite3';
import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { DatabaseConnectionError, DatabaseSchemaError, handleDatabaseError } from './database-errors';

export interface DatabaseConnection {
  db: Database.Database;
  close(): void;
}

class DatabaseManager {
  private static instance: DatabaseManager;
  private db: Database.Database | null = null;
  private dbPath: string;

  private constructor() {
    // Store database in user data directory
    const userDataPath = app.getPath('userData');
    this.dbPath = path.join(userDataPath, 'nightscout.db');
    
    // Ensure the directory exists
    const dbDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
  }

  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  public async connect(): Promise<DatabaseConnection> {
    try {
      if (!this.db) {
        this.db = new Database(this.dbPath);
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('foreign_keys = ON');
        await this.initializeSchema();
      }

      return {
        db: this.db,
        close: () => this.close()
      };
    } catch (error) {
      throw handleDatabaseError(error, 'connect');
    }
  }

  private async initializeSchema(): Promise<void> {
    if (!this.db) {
      throw new DatabaseConnectionError('Database not initialized');
    }

    try {
      // Create entries table
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY,
          sgv INTEGER NOT NULL,
          date INTEGER NOT NULL,
          dateString TEXT NOT NULL,
          trend INTEGER,
          direction TEXT,
          device TEXT,
          type TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create treatments table
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS treatments (
          id TEXT PRIMARY KEY,
          eventType TEXT NOT NULL,
          created_at TEXT NOT NULL,
          enteredBy TEXT,
          notes TEXT,
          duration INTEGER,
          synced BOOLEAN DEFAULT FALSE,
          local_created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create settings table
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          encrypted BOOLEAN DEFAULT FALSE,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create mock_data table for development mode
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS mock_data (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          data TEXT NOT NULL,
          timestamp INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for optimal query performance
      this.createIndexes();

      console.log('Database schema initialized successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DatabaseSchemaError(`Failed to initialize database schema: ${errorMessage}`, error instanceof Error ? error : undefined);
    }
  }

  private createIndexes(): void {
    if (!this.db) return;

    try {
      // Indexes for entries table
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_entries_dateString ON entries(dateString)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_entries_created_at ON entries(created_at)');

      // Indexes for treatments table
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_treatments_created_at ON treatments(created_at)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_treatments_eventType ON treatments(eventType)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_treatments_synced ON treatments(synced)');

      // Indexes for settings table
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_settings_updated_at ON settings(updated_at)');

      // Indexes for mock_data table
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_mock_data_type ON mock_data(type)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_mock_data_timestamp ON mock_data(timestamp)');

      console.log('Database indexes created successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('Failed to create database indexes:', errorMessage);
    }
  }

  public close(): void {
    if (this.db) {
      try {
        this.db.close();
        this.db = null;
        console.log('Database connection closed');
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('Error closing database:', errorMessage);
      }
    }
  }

  public getDatabasePath(): string {
    return this.dbPath;
  }

  public async vacuum(): Promise<void> {
    if (!this.db) {
      throw new DatabaseConnectionError('Database not initialized');
    }

    try {
      this.db.exec('VACUUM');
      console.log('Database vacuum completed');
    } catch (error) {
      throw handleDatabaseError(error, 'vacuum');
    }
  }

  public async getTableInfo(tableName: string): Promise<any[]> {
    if (!this.db) {
      throw new DatabaseConnectionError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`PRAGMA table_info(${tableName})`);
      return stmt.all();
    } catch (error) {
      throw handleDatabaseError(error, `getTableInfo for ${tableName}`);
    }
  }
}

export default DatabaseManager;