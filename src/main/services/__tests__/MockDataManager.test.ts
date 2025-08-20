/**
 * Tests for MockDataManager
 * Verifies mock data persistence and management functionality
 */

import { MockDataManager } from '../MockDataManager';
import { GlucoseScenario } from '../MockApiService';
import { GlucoseEntry, Treatment } from '../../../shared/types';
import DatabaseManager from '../../store/database';

// Mock the database manager
jest.mock('../../store/database');

describe('MockDataManager', () => {
  let mockDataManager: MockDataManager;
  let mockDb: any;
  let mockDbManager: jest.Mocked<DatabaseManager>;

  beforeEach(() => {
    // Create mock database instance
    mockDb = {
      prepare: jest.fn(),
      exec: jest.fn(),
      close: jest.fn()
    };

    // Create mock database manager
    mockDbManager = {
      connect: jest.fn().mockResolvedValue({ db: mockDb }),
      close: jest.fn(),
      getDatabasePath: jest.fn(),
      vacuum: jest.fn(),
      getTableInfo: jest.fn()
    } as any;

    // Mock the getInstance method
    (DatabaseManager.getInstance as jest.Mock).mockReturnValue(mockDbManager);

    mockDataManager = new MockDataManager();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Glucose Entry Storage', () => {
    it('should store glucose entries successfully', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries: GlucoseEntry[] = [
        {
          _id: 'test1',
          sgv: 120,
          date: Date.now(),
          dateString: new Date().toISOString(),
          trend: 0,
          direction: 'Flat',
          device: 'TestCGM',
          type: 'sgv'
        },
        {
          _id: 'test2',
          sgv: 125,
          date: Date.now() + 300000, // 5 minutes later
          dateString: new Date(Date.now() + 300000).toISOString(),
          trend: 1,
          direction: 'SingleUp',
          device: 'TestCGM',
          type: 'sgv'
        }
      ];

      const storedCount = await mockDataManager.storeGlucoseEntries(entries);

      expect(storedCount).toBe(2);
      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('INSERT OR REPLACE INTO mock_data')
      );
      expect(mockStmt.run).toHaveBeenCalledTimes(2);
    });

    it('should handle database errors when storing glucose entries', async () => {
      mockDb.prepare.mockImplementation(() => {
        throw new Error('Database error');
      });

      const entries: GlucoseEntry[] = [{
        _id: 'test1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 0,
        direction: 'Flat',
        device: 'TestCGM',
        type: 'sgv'
      }];

      await expect(mockDataManager.storeGlucoseEntries(entries))
        .rejects.toThrow('Failed to store glucose entries: Database error');
    });
  });

  describe('Treatment Storage', () => {
    it('should store treatments successfully', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const treatments: Treatment[] = [
        {
          _id: 'treatment1',
          eventType: 'Sensor Change',
          created_at: new Date().toISOString(),
          enteredBy: 'TestUser',
          notes: 'Routine sensor change',
          synced: true
        }
      ];

      const storedCount = await mockDataManager.storeTreatments(treatments);

      expect(storedCount).toBe(1);
      expect(mockStmt.run).toHaveBeenCalledTimes(1);
    });

    it('should handle database errors when storing treatments', async () => {
      mockDb.prepare.mockImplementation(() => {
        throw new Error('Database error');
      });

      const treatments: Treatment[] = [{
        _id: 'treatment1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'TestUser',
        synced: true
      }];

      await expect(mockDataManager.storeTreatments(treatments))
        .rejects.toThrow('Failed to store treatments: Database error');
    });
  });

  describe('Data Retrieval', () => {
    it('should retrieve glucose entries with default count', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { data: JSON.stringify({ _id: 'test1', sgv: 120, date: Date.now() }) },
          { data: JSON.stringify({ _id: 'test2', sgv: 125, date: Date.now() + 300000 }) }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await mockDataManager.getGlucoseEntries();

      expect(entries).toHaveLength(2);
      expect(entries[0]._id).toBe('test1');
      expect(entries[1]._id).toBe('test2');
      expect(mockStmt.all).toHaveBeenCalledWith(288); // Default count
    });

    it('should retrieve glucose entries with date range filter', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { data: JSON.stringify({ _id: 'test1', sgv: 120, date: Date.now() }) }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const start = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
      const end = new Date();

      const entries = await mockDataManager.getGlucoseEntries(100, { start, end });

      expect(entries).toHaveLength(1);
      expect(mockStmt.all).toHaveBeenCalledWith(start.getTime(), end.getTime(), 100);
    });

    it('should retrieve treatments with date range filter', async () => {
      const mockStmt = {
        all: jest.fn().mockReturnValue([
          { data: JSON.stringify({ _id: 'treatment1', eventType: 'Sensor Change' }) }
        ])
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const start = new Date(Date.now() - 60 * 60 * 1000);
      const end = new Date();

      const treatments = await mockDataManager.getTreatments({ start, end });

      expect(treatments).toHaveLength(1);
      expect(treatments[0]._id).toBe('treatment1');
    });

    it('should handle database errors when retrieving data', async () => {
      mockDb.prepare.mockImplementation(() => {
        throw new Error('Database error');
      });

      await expect(mockDataManager.getGlucoseEntries())
        .rejects.toThrow('Failed to retrieve glucose entries: Database error');
    });
  });

  describe('Configuration Management', () => {
    it('should store glucose configuration', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const config = {
        scenario: GlucoseScenario.VARIABLE,
        baselineGlucose: 100,
        variability: 0.3,
        mealTimes: [7, 12, 18],
        treatmentEffects: true,
        lastGenerated: Date.now()
      };

      await mockDataManager.storeGlucoseConfig(config);

      expect(mockStmt.run).toHaveBeenCalledWith(
        'scenario_config',
        JSON.stringify(config),
        expect.any(Number)
      );
    });

    it('should retrieve glucose configuration', async () => {
      const config = {
        scenario: GlucoseScenario.STABLE,
        baselineGlucose: 110,
        variability: 0.2,
        mealTimes: [8, 13, 19],
        treatmentEffects: false,
        lastGenerated: Date.now()
      };

      const mockStmt = {
        get: jest.fn().mockReturnValue({ data: JSON.stringify(config) })
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const retrievedConfig = await mockDataManager.getGlucoseConfig();

      expect(retrievedConfig).toEqual(config);
    });

    it('should return null when no configuration exists', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue(undefined)
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const config = await mockDataManager.getGlucoseConfig();

      expect(config).toBeNull();
    });
  });

  describe('Glucose Pattern Generation and Persistence', () => {
    it('should generate and persist glucose patterns', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await mockDataManager.generateAndPersistGlucosePattern(
        2, // 2 hours
        GlucoseScenario.STABLE
      );

      expect(entries.length).toBeGreaterThan(0);
      expect(mockStmt.run).toHaveBeenCalled(); // Should store both entries and config

      // Verify entries have correct structure
      entries.forEach(entry => {
        expect(entry).toHaveProperty('_id');
        expect(entry).toHaveProperty('sgv');
        expect(entry).toHaveProperty('device', 'MockCGM-Persisted');
        expect(entry.sgv).toBeGreaterThanOrEqual(40);
        expect(entry.sgv).toBeLessThanOrEqual(400);
      });
    });

    it('should apply custom configuration when generating patterns', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      const customConfig = {
        baselineGlucose: 150,
        variability: 0.5
      };

      const entries = await mockDataManager.generateAndPersistGlucosePattern(
        1,
        GlucoseScenario.VARIABLE,
        customConfig
      );

      expect(entries.length).toBeGreaterThan(0);
      
      // Verify the configuration was applied (entries should be around baseline)
      const avgGlucose = entries.reduce((sum, entry) => sum + entry.sgv, 0) / entries.length;
      expect(avgGlucose).toBeGreaterThan(120); // Should be higher than default baseline
    });
  });

  describe('Treatment Effect Simulation', () => {
    it('should simulate treatment effects on glucose data', async () => {
      // Mock getting existing entries
      const mockGetStmt = {
        all: jest.fn().mockReturnValue([
          { data: JSON.stringify({ _id: 'test1', sgv: 120, date: Date.now() + 60000 }) }
        ])
      };
      
      // Mock storing modified entries
      const mockStoreStmt = {
        run: jest.fn()
      };

      mockDb.prepare
        .mockReturnValueOnce(mockGetStmt) // For getGlucoseEntries
        .mockReturnValueOnce(mockStoreStmt); // For storeGlucoseEntries

      const treatment: Treatment = {
        _id: 'treatment1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'TestUser',
        synced: true
      };

      await mockDataManager.simulateTreatmentEffect(treatment);

      expect(mockGetStmt.all).toHaveBeenCalled();
      expect(mockStoreStmt.run).toHaveBeenCalled();
    });
  });

  describe('Data Management', () => {
    it('should clear all mock data', async () => {
      const mockStmt = {
        run: jest.fn()
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      await mockDataManager.clearAllMockData();

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM mock_data');
      expect(mockStmt.run).toHaveBeenCalled();
    });

    it('should get data statistics', async () => {
      const mockGlucoseCount = { get: jest.fn().mockReturnValue({ count: 100 }) };
      const mockTreatmentCount = { get: jest.fn().mockReturnValue({ count: 5 }) };
      const mockTimestampRange = { 
        get: jest.fn().mockReturnValue({ 
          oldest: Date.now() - 24 * 60 * 60 * 1000, 
          newest: Date.now() 
        }) 
      };
      const mockScenarios = { 
        all: jest.fn().mockReturnValue([
          { data: JSON.stringify({ scenario: GlucoseScenario.VARIABLE }) },
          { data: JSON.stringify({ scenario: GlucoseScenario.STABLE }) }
        ]) 
      };

      mockDb.prepare
        .mockReturnValueOnce(mockGlucoseCount)
        .mockReturnValueOnce(mockTreatmentCount)
        .mockReturnValueOnce(mockTimestampRange)
        .mockReturnValueOnce(mockScenarios);

      const stats = await mockDataManager.getDataStatistics();

      expect(stats.glucoseEntries).toBe(100);
      expect(stats.treatments).toBe(5);
      expect(stats.oldestEntry).toBeInstanceOf(Date);
      expect(stats.newestEntry).toBeInstanceOf(Date);
      expect(stats.scenarios).toContain(GlucoseScenario.VARIABLE);
      expect(stats.scenarios).toContain(GlucoseScenario.STABLE);
    });

    it('should handle null timestamps in statistics', async () => {
      const mockGlucoseCount = { get: jest.fn().mockReturnValue({ count: 0 }) };
      const mockTreatmentCount = { get: jest.fn().mockReturnValue({ count: 0 }) };
      const mockTimestampRange = { 
        get: jest.fn().mockReturnValue({ oldest: null, newest: null }) 
      };
      const mockScenarios = { all: jest.fn().mockReturnValue([]) };

      mockDb.prepare
        .mockReturnValueOnce(mockGlucoseCount)
        .mockReturnValueOnce(mockTreatmentCount)
        .mockReturnValueOnce(mockTimestampRange)
        .mockReturnValueOnce(mockScenarios);

      const stats = await mockDataManager.getDataStatistics();

      expect(stats.glucoseEntries).toBe(0);
      expect(stats.treatments).toBe(0);
      expect(stats.oldestEntry).toBeNull();
      expect(stats.newestEntry).toBeNull();
      expect(stats.scenarios).toEqual([]);
    });
  });

  describe('Glucose Pattern Algorithms', () => {
    it('should generate data with stable pattern characteristics', async () => {
      const mockStmt = { run: jest.fn() };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await mockDataManager.generateAndPersistGlucosePattern(
        4, // 4 hours
        GlucoseScenario.STABLE,
        { variability: 0.1 } // Low variability
      );

      // Calculate standard deviation
      const values = entries.map(e => e.sgv);
      const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
      const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
      const stdDev = Math.sqrt(variance);

      // Stable pattern should have low standard deviation
      expect(stdDev).toBeLessThan(15);
    });

    it('should generate data with variable pattern characteristics', async () => {
      const mockStmt = { run: jest.fn() };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await mockDataManager.generateAndPersistGlucosePattern(
        24, // 24 hours to capture meal effects
        GlucoseScenario.VARIABLE,
        { variability: 0.4 }
      );

      // Variable pattern should show more variation
      const values = entries.map(e => e.sgv);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const range = max - min;

      expect(range).toBeGreaterThan(40); // Should have reasonable variation
    });

    it('should generate data with hypoglycemic pattern characteristics', async () => {
      const mockStmt = { run: jest.fn() };
      mockDb.prepare.mockReturnValue(mockStmt);

      const entries = await mockDataManager.generateAndPersistGlucosePattern(
        24, // 24 hours
        GlucoseScenario.HYPOGLYCEMIC,
        { baselineGlucose: 90, variability: 0.5 } // Lower baseline to increase chance of lows
      );

      // Hypoglycemic pattern should generate valid glucose data
      expect(entries.length).toBeGreaterThan(0);
      
      // Should have some variation and realistic glucose values
      const values = entries.map(e => e.sgv);
      const min = Math.min(...values);
      const max = Math.max(...values);
      
      expect(min).toBeGreaterThanOrEqual(40); // Within realistic bounds
      expect(max).toBeLessThanOrEqual(400); // Within realistic bounds
      expect(max - min).toBeGreaterThan(20); // Should have some variation
    });
  });

  describe('Error Handling', () => {
    it('should handle JSON parsing errors in configuration retrieval', async () => {
      const mockStmt = {
        get: jest.fn().mockReturnValue({ data: 'invalid json' })
      };
      mockDb.prepare.mockReturnValue(mockStmt);

      await expect(mockDataManager.getGlucoseConfig())
        .rejects.toThrow('Failed to retrieve glucose config');
    });

    it('should handle database connection errors', async () => {
      mockDbManager.connect.mockRejectedValue(new Error('Connection failed'));

      await expect(mockDataManager.getGlucoseEntries())
        .rejects.toThrow('Connection failed');
    });

    it('should handle malformed scenario data in statistics', async () => {
      const mockGlucoseCount = { get: jest.fn().mockReturnValue({ count: 0 }) };
      const mockTreatmentCount = { get: jest.fn().mockReturnValue({ count: 0 }) };
      const mockTimestampRange = { 
        get: jest.fn().mockReturnValue({ oldest: null, newest: null }) 
      };
      const mockScenarios = { 
        all: jest.fn().mockReturnValue([
          { data: 'invalid json' },
          { data: JSON.stringify({ scenario: GlucoseScenario.STABLE }) }
        ]) 
      };

      mockDb.prepare
        .mockReturnValueOnce(mockGlucoseCount)
        .mockReturnValueOnce(mockTreatmentCount)
        .mockReturnValueOnce(mockTimestampRange)
        .mockReturnValueOnce(mockScenarios);

      const stats = await mockDataManager.getDataStatistics();

      // Should handle malformed data gracefully
      expect(stats.scenarios).toContain('unknown');
      expect(stats.scenarios).toContain(GlucoseScenario.STABLE);
    });
  });
});