import { DataStore } from '../DataStore';
import DatabaseManager from '../database';
import { GlucoseEntry, Treatment } from '../../../shared/types';

// Mock the database manager
jest.mock('../database');

describe('DataStore', () => {
  let dataStore: DataStore;
  let mockDb: any;

  beforeEach(() => {
    // Create mock database instance
    mockDb = {
      prepare: jest.fn(),
      transaction: jest.fn(),
      exec: jest.fn(),
      close: jest.fn()
    };

    // Mock the database manager
    const mockDbManager = {
      getInstance: jest.fn().mockReturnValue({
        connect: jest.fn().mockResolvedValue({ db: mockDb }),
        close: jest.fn(),
        getDatabasePath: jest.fn().mockReturnValue('/mock/path/nightscout.db')
      })
    };

    (DatabaseManager.getInstance as jest.Mock).mockReturnValue(mockDbManager.getInstance());

    dataStore = new DataStore();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize database connection', async () => {
      await dataStore.initialize();
      expect(DatabaseManager.getInstance).toHaveBeenCalled();
    });

    it('should throw error if database connection fails', async () => {
      const mockDbManager = DatabaseManager.getInstance();
      (mockDbManager.connect as jest.Mock).mockRejectedValue(new Error('Connection failed'));

      await expect(dataStore.initialize()).rejects.toThrow('Connection failed');
    });
  });

  describe('glucose entries', () => {
    beforeEach(async () => {
      await dataStore.initialize();
    });

    it('should save glucose entries', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback) => {
        // Execute the callback immediately with the entries
        return (entries: GlucoseEntry[]) => callback(entries);
      });

      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      const entries: GlucoseEntry[] = [
        {
          _id: 'entry1',
          sgv: 120,
          date: Date.now(),
          dateString: new Date().toISOString(),
          trend: 4,
          direction: 'Flat',
          device: 'test-device',
          type: 'sgv'
        }
      ];

      await dataStore.saveEntries(entries);

      expect(mockDb.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT OR REPLACE INTO entries'));
      expect(mockTransaction).toHaveBeenCalled();
    });

    it('should retrieve glucose entries', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          {
            id: 'entry1',
            sgv: 120,
            date: Date.now(),
            dateString: new Date().toISOString(),
            trend: 4,
            direction: 'Flat',
            device: 'test-device',
            type: 'sgv'
          }
        ])
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await dataStore.getEntries();

      expect(entries).toHaveLength(1);
      expect(entries[0]._id).toBe('entry1');
      expect(entries[0].sgv).toBe(120);
    });

    it('should retrieve entries with date range', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([])
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const dateRange = {
        start: new Date('2023-01-01'),
        end: new Date('2023-01-02')
      };

      await dataStore.getEntries(dateRange);

      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('WHERE date >= ? AND date <= ?')
      );
      expect(mockStmt.all).toHaveBeenCalledWith(
        dateRange.start.getTime(),
        dateRange.end.getTime()
      );
    });

    it('should get latest entry', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue({
          id: 'latest',
          sgv: 150,
          date: Date.now(),
          dateString: new Date().toISOString(),
          trend: 1,
          direction: 'SingleUp',
          device: 'test-device',
          type: 'sgv'
        })
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const entry = await dataStore.getLatestEntry();

      expect(entry).not.toBeNull();
      expect(entry!._id).toBe('latest');
      expect(entry!.sgv).toBe(150);
    });

    it('should return null when no entries exist', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue(undefined)
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const entry = await dataStore.getLatestEntry();

      expect(entry).toBeNull();
    });
  });

  describe('treatments', () => {
    beforeEach(async () => {
      await dataStore.initialize();
    });

    it('should save treatments', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback) => {
        // Execute the callback immediately with the treatments
        return (treatments: Treatment[]) => callback(treatments);
      });

      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      const treatments: Treatment[] = [
        {
          _id: 'treatment1',
          eventType: 'Sensor Change',
          created_at: new Date().toISOString(),
          enteredBy: 'test-user',
          notes: 'Test sensor change',
          synced: false
        }
      ];

      await dataStore.saveTreatments(treatments);

      expect(mockDb.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT OR REPLACE INTO treatments'));
      expect(mockTransaction).toHaveBeenCalled();
    });

    it('should retrieve treatments', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          {
            id: 'treatment1',
            eventType: 'Sensor Change',
            created_at: new Date().toISOString(),
            enteredBy: 'test-user',
            notes: 'Test sensor change',
            duration: null,
            synced: 0
          }
        ])
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const treatments = await dataStore.getTreatments();

      expect(treatments).toHaveLength(1);
      expect(treatments[0]._id).toBe('treatment1');
      expect(treatments[0].eventType).toBe('Sensor Change');
      expect(treatments[0].synced).toBe(false);
    });

    it('should get unsynced treatments', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          {
            id: 'unsynced1',
            eventType: 'Site Change',
            created_at: new Date().toISOString(),
            enteredBy: 'test-user',
            notes: null,
            duration: null,
            synced: 0
          }
        ])
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const treatments = await dataStore.getUnsyncedTreatments();

      expect(treatments).toHaveLength(1);
      expect(treatments[0].synced).toBe(false);
      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('WHERE synced = FALSE')
      );
    });

    it('should mark treatments as synced', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      const mockTransaction = jest.fn((callback) => {
        // Execute the callback immediately with the treatment IDs
        return (ids: string[]) => callback(ids);
      });

      mockDb.prepare.mockReturnValue(mockStmt);
      mockDb.transaction.mockReturnValue(mockTransaction);

      const treatmentIds = ['treatment1', 'treatment2'];

      await dataStore.markTreatmentsSynced(treatmentIds);

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE treatments SET synced = TRUE WHERE id = ?');
      expect(mockTransaction).toHaveBeenCalled();
    });
  });

  describe('sync management', () => {
    beforeEach(async () => {
      await dataStore.initialize();
    });

    it('should get last sync timestamp', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue({
          value: Date.now().toString()
        })
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const lastSync = await dataStore.getLastSync();

      expect(lastSync).toBeInstanceOf(Date);
    });

    it('should return null when no last sync exists', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue(undefined)
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const lastSync = await dataStore.getLastSync();

      expect(lastSync).toBeNull();
    });

    it('should update last sync timestamp', async () => {
      const mockStmt = {
        run: jest.fn()
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const timestamp = new Date();
      await dataStore.updateLastSync(timestamp);

      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('INSERT OR REPLACE INTO settings')
      );
      expect(mockStmt.run).toHaveBeenCalledWith(timestamp.getTime().toString());
    });
  });

  describe('data cleanup', () => {
    beforeEach(async () => {
      await dataStore.initialize();
    });

    it('should cleanup old data', async () => {
      const mockStmt = {
        run: jest.fn().mockReturnValue({ changes: 5 })
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      const options = {
        retentionHours: 48,
        maxEntries: 1000
      };

      await dataStore.cleanupOldData(options);

      expect(mockDb.prepare).toHaveBeenCalledTimes(3); // entries, treatments, mock_data
      expect(mockStmt.run).toHaveBeenCalledTimes(3);
    });
  });

  describe('database statistics', () => {
    beforeEach(async () => {
      await dataStore.initialize();
    });

    it('should get database statistics', async () => {
      const mockStmt = {
        get: jest.fn()
          .mockReturnValueOnce({ count: 100 }) // entries count
          .mockReturnValueOnce({ count: 20 })  // treatments count
          .mockReturnValueOnce({ count: 5 })   // unsynced treatments count
          .mockReturnValueOnce({ oldest: Date.now() - 86400000 }) // oldest entry
          .mockReturnValueOnce({ newest: Date.now() }) // newest entry
      };

      mockDb.prepare.mockReturnValue(mockStmt);

      // Mock fs.existsSync and fs.statSync
      const fs = require('fs');
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      jest.spyOn(fs, 'statSync').mockReturnValue({ size: 1024000 });

      const stats = await dataStore.getDatabaseStats();

      expect(stats.entriesCount).toBe(100);
      expect(stats.treatmentsCount).toBe(20);
      expect(stats.unsyncedTreatmentsCount).toBe(5);
      expect(stats.oldestEntry).toBeInstanceOf(Date);
      expect(stats.newestEntry).toBeInstanceOf(Date);
      expect(stats.databaseSize).toBe(1024000);
    });
  });

  describe('error handling', () => {
    it('should throw error when database not initialized', async () => {
      await expect(dataStore.saveEntries([])).rejects.toThrow('Database not initialized');
    });

    it('should handle database errors gracefully', async () => {
      await dataStore.initialize();
      
      mockDb.prepare.mockImplementation(() => {
        throw new Error('Database error');
      });

      await expect(dataStore.getEntries()).rejects.toThrow('Database operation \'getEntries\' failed');
    });
  });
});