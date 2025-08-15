import Database from 'better-sqlite3';
import DatabaseManager from './database';
import { handleDatabaseError, DatabaseQueryError } from './database-errors';
import { GlucoseEntry, Treatment, AppSettings, SyncQueueItem } from '../../renderer/types/data-models';

export interface DateRange {
  start: Date;
  end: Date;
}

export interface DataCleanupOptions {
  retentionHours: number;
  maxEntries?: number;
}

export class DataStore {
  private dbManager: DatabaseManager;
  private db: Database.Database | null = null;

  constructor() {
    this.dbManager = DatabaseManager.getInstance();
  }

  /**
   * Initialize the database connection
   */
  public async initialize(): Promise<void> {
    try {
      const connection = await this.dbManager.connect();
      this.db = connection.db;
    } catch (error) {
      throw handleDatabaseError(error, 'initialize DataStore');
    }
  }

  /**
   * Save glucose entries to the database
   * Requirements: 6.1 - Local data storage
   */
  public async saveEntries(entries: GlucoseEntry[]): Promise<void> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO entries 
        (id, sgv, date, dateString, trend, direction, device, type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `);

      const transaction = this.db.transaction((entries: GlucoseEntry[]) => {
        for (const entry of entries) {
          stmt.run(
            entry._id,
            entry.sgv,
            entry.date,
            entry.dateString,
            entry.trend,
            entry.direction,
            entry.device,
            entry.type
          );
        }
      });

      transaction(entries);
      console.log(`Saved ${entries.length} glucose entries`);
    } catch (error) {
      throw handleDatabaseError(error, 'saveEntries');
    }
  }

  /**
   * Retrieve glucose entries from the database
   * Requirements: 6.1 - Local data retrieval
   */
  public async getEntries(dateRange?: DateRange, limit?: number): Promise<GlucoseEntry[]> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      let query = 'SELECT id, sgv, date, dateString, trend, direction, device, type FROM entries';
      const params: any[] = [];

      if (dateRange) {
        query += ' WHERE date >= ? AND date <= ?';
        params.push(dateRange.start.getTime(), dateRange.end.getTime());
      }

      query += ' ORDER BY date DESC';

      if (limit) {
        query += ' LIMIT ?';
        params.push(limit);
      }

      const stmt = this.db.prepare(query);
      const rows = stmt.all(...params);

      return rows.map((row: any) => ({
        _id: row.id,
        sgv: row.sgv,
        date: row.date,
        dateString: row.dateString,
        trend: row.trend,
        direction: row.direction,
        device: row.device,
        type: row.type
      }));
    } catch (error) {
      throw handleDatabaseError(error, 'getEntries');
    }
  }

  /**
   * Get the most recent glucose entry
   * Requirements: 1.1 - Display current glucose value
   */
  public async getLatestEntry(): Promise<GlucoseEntry | null> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        SELECT id, sgv, date, dateString, trend, direction, device, type 
        FROM entries 
        ORDER BY date DESC 
        LIMIT 1
      `);
      
      const row = stmt.get() as any;
      
      if (!row) {
        return null;
      }

      return {
        _id: row.id,
        sgv: row.sgv,
        date: row.date,
        dateString: row.dateString,
        trend: row.trend,
        direction: row.direction,
        device: row.device,
        type: row.type
      };
    } catch (error) {
      throw handleDatabaseError(error, 'getLatestEntry');
    }
  }

  /**
   * Save treatments to the database
   * Requirements: 2.1 - Log treatments locally
   */
  public async saveTreatments(treatments: Treatment[]): Promise<void> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO treatments 
        (id, eventType, created_at, enteredBy, notes, duration, synced, local_created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `);

      const transaction = this.db.transaction((treatments: Treatment[]) => {
        for (const treatment of treatments) {
          stmt.run(
            treatment._id || this.generateId(),
            treatment.eventType,
            treatment.created_at,
            treatment.enteredBy,
            treatment.notes || null,
            treatment.duration || null,
            treatment.synced || false
          );
        }
      });

      transaction(treatments);
      console.log(`Saved ${treatments.length} treatments`);
    } catch (error) {
      throw handleDatabaseError(error, 'saveTreatments');
    }
  }

  /**
   * Retrieve treatments from the database
   * Requirements: 2.1 - Retrieve treatment history
   */
  public async getTreatments(dateRange?: DateRange, eventType?: string): Promise<Treatment[]> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      let query = 'SELECT id, eventType, created_at, enteredBy, notes, duration, synced FROM treatments';
      const params: any[] = [];
      const conditions: string[] = [];

      if (dateRange) {
        conditions.push('datetime(created_at) >= datetime(?) AND datetime(created_at) <= datetime(?)');
        params.push(dateRange.start.toISOString(), dateRange.end.toISOString());
      }

      if (eventType) {
        conditions.push('eventType = ?');
        params.push(eventType);
      }

      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }

      query += ' ORDER BY created_at DESC';

      const stmt = this.db.prepare(query);
      const rows = stmt.all(...params);

      return rows.map((row: any) => ({
        _id: row.id,
        eventType: row.eventType,
        created_at: row.created_at,
        enteredBy: row.enteredBy,
        notes: row.notes,
        duration: row.duration,
        synced: Boolean(row.synced)
      }));
    } catch (error) {
      throw handleDatabaseError(error, 'getTreatments');
    }
  }

  /**
   * Get unsynced treatments for offline queue
   * Requirements: 6.2 - Offline functionality
   */
  public async getUnsyncedTreatments(): Promise<Treatment[]> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        SELECT id, eventType, created_at, enteredBy, notes, duration, synced 
        FROM treatments 
        WHERE synced = FALSE 
        ORDER BY local_created_at ASC
      `);
      
      const rows = stmt.all();

      return rows.map((row: any) => ({
        _id: row.id,
        eventType: row.eventType,
        created_at: row.created_at,
        enteredBy: row.enteredBy,
        notes: row.notes,
        duration: row.duration,
        synced: Boolean(row.synced)
      }));
    } catch (error) {
      throw handleDatabaseError(error, 'getUnsyncedTreatments');
    }
  }

  /**
   * Mark treatments as synced
   * Requirements: 6.2 - Sync status management
   */
  public async markTreatmentsSynced(treatmentIds: string[]): Promise<void> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare('UPDATE treatments SET synced = TRUE WHERE id = ?');
      
      const transaction = this.db.transaction((ids: string[]) => {
        for (const id of ids) {
          stmt.run(id);
        }
      });

      transaction(treatmentIds);
      console.log(`Marked ${treatmentIds.length} treatments as synced`);
    } catch (error) {
      throw handleDatabaseError(error, 'markTreatmentsSynced');
    }
  }

  /**
   * Get the timestamp of the last sync
   * Requirements: 6.2 - Sync tracking
   */
  public async getLastSync(): Promise<Date | null> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        SELECT value FROM settings 
        WHERE key = 'lastSync'
      `);
      
      const row = stmt.get() as any;
      
      if (!row) {
        return null;
      }

      return new Date(parseInt(row.value));
    } catch (error) {
      throw handleDatabaseError(error, 'getLastSync');
    }
  }

  /**
   * Update the last sync timestamp
   * Requirements: 6.2 - Sync tracking
   */
  public async updateLastSync(timestamp: Date): Promise<void> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO settings (key, value, updated_at)
        VALUES ('lastSync', ?, CURRENT_TIMESTAMP)
      `);
      
      stmt.run(timestamp.getTime().toString());
      console.log(`Updated last sync timestamp: ${timestamp.toISOString()}`);
    } catch (error) {
      throw handleDatabaseError(error, 'updateLastSync');
    }
  }

  /**
   * Clean up old data to maintain storage limits
   * Requirements: 6.5 - Data cleanup for storage management
   */
  public async cleanupOldData(options: DataCleanupOptions): Promise<void> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const cutoffTime = new Date();
      cutoffTime.setHours(cutoffTime.getHours() - options.retentionHours);
      const cutoffTimestamp = cutoffTime.getTime();

      // Clean up old entries
      const deleteEntriesStmt = this.db.prepare(`
        DELETE FROM entries 
        WHERE date < ? 
        AND id NOT IN (
          SELECT id FROM entries 
          ORDER BY date DESC 
          LIMIT ?
        )
      `);

      const maxEntries = options.maxEntries || 10000;
      const entriesDeleted = deleteEntriesStmt.run(cutoffTimestamp, maxEntries).changes;

      // Clean up old synced treatments
      const deleteTreatmentsStmt = this.db.prepare(`
        DELETE FROM treatments 
        WHERE datetime(created_at) < datetime(?) 
        AND synced = TRUE
      `);

      const treatmentsDeleted = deleteTreatmentsStmt.run(cutoffTime.toISOString()).changes;

      // Clean up old mock data
      const deleteMockDataStmt = this.db.prepare(`
        DELETE FROM mock_data 
        WHERE timestamp < ?
      `);

      const mockDataDeleted = deleteMockDataStmt.run(cutoffTimestamp).changes;

      console.log(`Cleanup completed: ${entriesDeleted} entries, ${treatmentsDeleted} treatments, ${mockDataDeleted} mock data items deleted`);
    } catch (error) {
      throw handleDatabaseError(error, 'cleanupOldData');
    }
  }

  /**
   * Get database statistics
   * Requirements: Performance monitoring
   */
  public async getDatabaseStats(): Promise<{
    entriesCount: number;
    treatmentsCount: number;
    unsyncedTreatmentsCount: number;
    oldestEntry: Date | null;
    newestEntry: Date | null;
    databaseSize: number;
  }> {
    if (!this.db) {
      throw new DatabaseQueryError('Database not initialized');
    }

    try {
      const entriesCount = (this.db.prepare('SELECT COUNT(*) as count FROM entries').get() as any).count;
      const treatmentsCount = (this.db.prepare('SELECT COUNT(*) as count FROM treatments').get() as any).count;
      const unsyncedTreatmentsCount = (this.db.prepare('SELECT COUNT(*) as count FROM treatments WHERE synced = FALSE').get() as any).count;
      
      const oldestEntryRow = this.db.prepare('SELECT MIN(date) as oldest FROM entries').get() as any;
      const newestEntryRow = this.db.prepare('SELECT MAX(date) as newest FROM entries').get() as any;
      
      const oldestEntry = oldestEntryRow.oldest ? new Date(oldestEntryRow.oldest) : null;
      const newestEntry = newestEntryRow.newest ? new Date(newestEntryRow.newest) : null;

      // Get database file size
      const dbPath = this.dbManager.getDatabasePath();
      const fs = require('fs');
      const databaseSize = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;

      return {
        entriesCount,
        treatmentsCount,
        unsyncedTreatmentsCount,
        oldestEntry,
        newestEntry,
        databaseSize
      };
    } catch (error) {
      throw handleDatabaseError(error, 'getDatabaseStats');
    }
  }

  /**
   * Generate a unique ID for new records
   */
  private generateId(): string {
    return `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Close the database connection
   */
  public close(): void {
    this.dbManager.close();
    this.db = null;
  }
}