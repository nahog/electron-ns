/**
 * Performance tests for the Nightscout Desktop Client
 * Tests memory usage, startup time, and data processing performance
 */

import { DataStore } from '../../main/store/DataStore';
import { SyncManager } from '../../main/services/SyncManager';
import { SettingsManager } from '../../main/services/SettingsManager';
import { MockApiService } from '../../main/services/MockApiService';
import { GlucoseEntry, Treatment } from '../../shared/types';

// Mock Electron APIs
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => ':memory:'),
  },
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((str) => Buffer.from(str)),
    decryptString: jest.fn((buffer) => buffer.toString()),
  },
  ipcMain: {
    handle: jest.fn(),
    on: jest.fn(),
  },
}));

interface PerformanceMetrics {
  executionTime: number;
  memoryUsage: {
    heapUsed: number;
    heapTotal: number;
    external: number;
  };
  operationsPerSecond?: number;
}

class PerformanceMonitor {
  private startTime: number = 0;
  private startMemory: NodeJS.MemoryUsage;

  constructor() {
    this.startMemory = process.memoryUsage();
  }

  start(): void {
    this.startTime = performance.now();
    this.startMemory = process.memoryUsage();
  }

  end(): PerformanceMetrics {
    const endTime = performance.now();
    const endMemory = process.memoryUsage();
    
    return {
      executionTime: endTime - this.startTime,
      memoryUsage: {
        heapUsed: endMemory.heapUsed - this.startMemory.heapUsed,
        heapTotal: endMemory.heapTotal - this.startMemory.heapTotal,
        external: endMemory.external - this.startMemory.external,
      }
    };
  }

  static async measureAsync<T>(operation: () => Promise<T>): Promise<{ result: T; metrics: PerformanceMetrics }> {
    const monitor = new PerformanceMonitor();
    monitor.start();
    
    const result = await operation();
    const metrics = monitor.end();
    
    return { result, metrics };
  }

  static measure<T>(operation: () => T): { result: T; metrics: PerformanceMetrics } {
    const monitor = new PerformanceMonitor();
    monitor.start();
    
    const result = operation();
    const metrics = monitor.end();
    
    return { result, metrics };
  }
}

describe('Performance Tests', () => {
  let dataStore: DataStore;
  let syncManager: SyncManager;
  let settingsManager: SettingsManager;
  let apiService: MockApiService;

  beforeEach(async () => {
    // Reset singleton instances for clean test isolation
    SyncManager.resetInstance();
    
    dataStore = new DataStore();
    await dataStore.initialize();

    settingsManager = SettingsManager.getInstance();
    apiService = new MockApiService();
    syncManager = SyncManager.getInstance();
    await syncManager.initialize();
  });

  afterEach(() => {
    if (syncManager) {
      syncManager.shutdown();
    }
    SyncManager.resetInstance();
    dataStore.close();
  });

  describe('Database Performance', () => {
    it('should handle large glucose entry insertions efficiently', async () => {
      // Arrange: Generate large dataset
      const entryCount = 10000;
      const entries: GlucoseEntry[] = [];
      
      for (let i = 0; i < entryCount; i++) {
        entries.push({
          _id: `perf_entry_${i}`,
          sgv: 80 + Math.random() * 100,
          date: Date.now() - (i * 5 * 60 * 1000), // 5 minutes apart
          dateString: new Date(Date.now() - (i * 5 * 60 * 1000)).toISOString(),
          trend: Math.floor(Math.random() * 7) + 1,
          direction: 'Flat',
          device: 'performance-test',
          type: 'sgv'
        });
      }

      // Act: Measure insertion performance
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        await dataStore.saveEntries(entries);
        return entryCount;
      });

      // Assert: Performance benchmarks
      expect(result).toBe(entryCount);
      expect(metrics.executionTime).toBeLessThan(10000); // Less than 10 seconds
      expect(metrics.memoryUsage.heapUsed).toBeLessThan(100 * 1024 * 1024); // Less than 100MB

      console.log(`Inserted ${entryCount} entries in ${metrics.executionTime.toFixed(2)}ms`);
      console.log(`Memory usage: ${(metrics.memoryUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`);
    });

    it('should retrieve large datasets efficiently', async () => {
      // Arrange: Insert test data first
      const entryCount = 5000;
      const entries: GlucoseEntry[] = [];
      
      for (let i = 0; i < entryCount; i++) {
        entries.push({
          _id: `retrieve_entry_${i}`,
          sgv: 80 + Math.random() * 100,
          date: Date.now() - (i * 5 * 60 * 1000),
          dateString: new Date(Date.now() - (i * 5 * 60 * 1000)).toISOString(),
          trend: Math.floor(Math.random() * 7) + 1,
          direction: 'Flat',
          device: 'performance-test',
          type: 'sgv'
        });
      }

      await dataStore.saveEntries(entries);

      // Act: Measure retrieval performance
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        return await dataStore.getEntries({
          start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          end: new Date()
        });
      });

      // Assert: Performance benchmarks
      expect(result.length).toBeGreaterThanOrEqual(entryCount);
      expect(metrics.executionTime).toBeLessThan(2000); // Less than 2 seconds
      expect(metrics.memoryUsage.heapUsed).toBeLessThan(50 * 1024 * 1024); // Less than 50MB

      console.log(`Retrieved ${result.length} entries in ${metrics.executionTime.toFixed(2)}ms`);
      console.log(`Memory usage: ${(metrics.memoryUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`);
    });

    it('should handle concurrent database operations efficiently', async () => {
      // Arrange: Prepare multiple operations
      const operations: Array<() => Promise<void>> = [];
      const batchSize = 100;
      
      for (let i = 0; i < 10; i++) {
        const entries: GlucoseEntry[] = [];
        for (let j = 0; j < batchSize; j++) {
          entries.push({
            _id: `concurrent_${i}_${j}`,
            sgv: 80 + Math.random() * 100,
            date: Date.now() - (j * 5 * 60 * 1000),
            dateString: new Date(Date.now() - (j * 5 * 60 * 1000)).toISOString(),
            trend: Math.floor(Math.random() * 7) + 1,
            direction: 'Flat',
            device: 'concurrent-test',
            type: 'sgv'
          });
        }
        operations.push(() => dataStore.saveEntries(entries));
      }

      // Act: Measure concurrent operations
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        await Promise.all(operations.map(op => op()));
        return operations.length * batchSize;
      });

      // Assert: Performance benchmarks
      expect(result).toBe(1000);
      expect(metrics.executionTime).toBeLessThan(5000); // Less than 5 seconds
      
      console.log(`Completed ${operations.length} concurrent operations in ${metrics.executionTime.toFixed(2)}ms`);
    });
  });

  describe('Sync Performance', () => {
    it('should handle large sync operations efficiently', async () => {
      // Arrange: Create many unsynced treatments
      const treatmentCount = 1000;
      const treatments: Treatment[] = [];
      
      for (let i = 0; i < treatmentCount; i++) {
        treatments.push({
          eventType: i % 2 === 0 ? 'Sensor Change' : 'Site Change',
          created_at: new Date(Date.now() - (i * 60 * 1000)).toISOString(),
          enteredBy: 'performance-test',
          notes: `Performance test treatment ${i}`,
          synced: false
        });
      }

      await dataStore.saveTreatments(treatments);

      // Mock API to simulate successful sync
      jest.spyOn(apiService, 'postTreatment')
        .mockResolvedValue({ _id: 'synced-id' } as any);

      // Act: Measure sync performance
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        return await syncManager.syncPendingTreatments();
      });

      // Assert: Performance benchmarks
      expect(result).toHaveProperty('count');
      expect(result).toHaveProperty('errors');
      expect(metrics.executionTime).toBeLessThan(30000); // Less than 30 seconds for 1000 items
      
      console.log(`Synced treatments in ${metrics.executionTime.toFixed(2)}ms`);
      console.log(`Sync rate: ${(treatmentCount / (metrics.executionTime / 1000)).toFixed(2)} treatments/second`);
    });

    it('should optimize API rate limiting', async () => {
      // Arrange: Create multiple treatments
      const treatmentCount = 10;
      const treatments: Treatment[] = [];
      
      for (let i = 0; i < treatmentCount; i++) {
        treatments.push({
          eventType: 'Note',
          created_at: new Date(Date.now() - (i * 60 * 1000)).toISOString(),
          enteredBy: 'rate-limit-test',
          notes: `Rate limit test ${i}`,
          synced: false
        });
      }

      await dataStore.saveTreatments(treatments);

      // Mock API with delay to simulate rate limiting
      jest.spyOn(apiService, 'postTreatment')
        .mockImplementation(() => {
          return new Promise(resolve => {
            setTimeout(() => resolve({ _id: 'rate-limited-id' } as any), 100);
          });
        });

      // Act: Measure rate-limited sync
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        return await syncManager.syncPendingTreatments();
      });

      // Assert: Should respect rate limiting but still complete efficiently
      expect(result).toHaveProperty('count');
      expect(metrics.executionTime).toBeGreaterThan(1000); // Should take at least 1 second due to rate limiting
      expect(metrics.executionTime).toBeLessThan(5000); // But not too long
      
      console.log(`Rate-limited sync completed in ${metrics.executionTime.toFixed(2)}ms`);
    });
  });

  describe('Memory Usage Optimization', () => {
    it('should manage memory efficiently during large operations', async () => {
      // Arrange: Monitor memory throughout the test
      const initialMemory = process.memoryUsage();
      const memorySnapshots: NodeJS.MemoryUsage[] = [initialMemory];
      
      // Create large dataset in chunks to monitor memory usage
      const totalEntries = 20000;
      const chunkSize = 1000;
      
      for (let chunk = 0; chunk < totalEntries / chunkSize; chunk++) {
        const entries: GlucoseEntry[] = [];
        
        for (let i = 0; i < chunkSize; i++) {
          entries.push({
            _id: `memory_test_${chunk}_${i}`,
            sgv: 80 + Math.random() * 100,
            date: Date.now() - ((chunk * chunkSize + i) * 5 * 60 * 1000),
            dateString: new Date(Date.now() - ((chunk * chunkSize + i) * 5 * 60 * 1000)).toISOString(),
            trend: Math.floor(Math.random() * 7) + 1,
            direction: 'Flat',
            device: 'memory-test',
            type: 'sgv'
          });
        }
        
        await dataStore.saveEntries(entries);
        memorySnapshots.push(process.memoryUsage());
        
        // Force garbage collection if available
        if (global.gc) {
          global.gc();
        }
      }

      const finalMemory = process.memoryUsage();
      const memoryGrowth = finalMemory.heapUsed - initialMemory.heapUsed;
      
      // Assert: Memory growth should be reasonable
      expect(memoryGrowth).toBeLessThan(200 * 1024 * 1024); // Less than 200MB growth
      
      console.log(`Memory growth: ${(memoryGrowth / 1024 / 1024).toFixed(2)}MB for ${totalEntries} entries`);
      console.log(`Memory per entry: ${(memoryGrowth / totalEntries).toFixed(2)} bytes`);
    });

    it('should clean up resources properly', async () => {
      // Arrange: Create and process data
      const entries: GlucoseEntry[] = [];
      for (let i = 0; i < 5000; i++) {
        entries.push({
          _id: `cleanup_test_${i}`,
          sgv: 80 + Math.random() * 100,
          date: Date.now() - (i * 5 * 60 * 1000),
          dateString: new Date(Date.now() - (i * 5 * 60 * 1000)).toISOString(),
          trend: Math.floor(Math.random() * 7) + 1,
          direction: 'Flat',
          device: 'cleanup-test',
          type: 'sgv'
        });
      }

      const beforeMemory = process.memoryUsage();
      
      // Act: Process data and clean up
      await dataStore.saveEntries(entries);
      await dataStore.cleanupOldData({
        retentionHours: 24,
        maxEntries: 1000
      });
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const afterMemory = process.memoryUsage();
      const memoryDifference = afterMemory.heapUsed - beforeMemory.heapUsed;
      
      // Assert: Memory should not grow excessively
      expect(memoryDifference).toBeLessThan(50 * 1024 * 1024); // Less than 50MB
      
      console.log(`Memory difference after cleanup: ${(memoryDifference / 1024 / 1024).toFixed(2)}MB`);
    });
  });

  describe('Startup Performance', () => {
    it('should initialize services quickly', async () => {
      // Act: Measure initialization time
      const { result, metrics } = await PerformanceMonitor.measureAsync(async () => {
        // Reset and reinitialize to measure startup
        SyncManager.resetInstance();
        
        const newDataStore = new DataStore();
        await newDataStore.initialize();
        
        const newSyncManager = SyncManager.getInstance();
        await newSyncManager.initialize();
        
        newSyncManager.shutdown();
        newDataStore.close();
        
        return true;
      });

      // Assert: Startup should be fast
      expect(result).toBe(true);
      expect(metrics.executionTime).toBeLessThan(2000); // Less than 2 seconds
      
      console.log(`Service initialization completed in ${metrics.executionTime.toFixed(2)}ms`);
    });
  });
});