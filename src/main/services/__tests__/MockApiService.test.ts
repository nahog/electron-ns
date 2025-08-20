/**
 * Tests for MockApiService
 * Verifies realistic glucose data generation and API interface compliance
 */

import { MockApiService, GlucoseScenario } from '../MockApiService';
import { GlucoseEntry, Treatment } from '../../../shared/types';

describe('MockApiService', () => {
  let mockApiService: MockApiService;

  beforeEach(() => {
    mockApiService = new MockApiService();
  });

  describe('Constructor and Initialization', () => {
    it('should initialize with default configuration', () => {
      const config = mockApiService.getConfig();
      
      expect(config.scenario).toBe(GlucoseScenario.VARIABLE);
      expect(config.baselineGlucose).toBe(100);
      expect(config.variability).toBe(0.3);
      expect(config.mealTimes).toEqual([7, 12, 18]);
      expect(config.treatmentEffects).toBe(true);
    });

    it('should ignore constructor parameters (baseUrl and apiSecret)', () => {
      const service = new MockApiService('https://test.com', 'secret');
      expect(service.getBaseUrl()).toBe('https://mock.nightscout.local');
      expect(service.hasApiSecret()).toBe(true);
    });
  });

  describe('Glucose Data Generation', () => {
    it('should generate realistic glucose data with correct structure', async () => {
      const entries = await mockApiService.getEntries(10);
      
      expect(entries).toHaveLength(10);
      
      entries.forEach(entry => {
        expect(entry).toHaveProperty('_id');
        expect(entry).toHaveProperty('sgv');
        expect(entry).toHaveProperty('date');
        expect(entry).toHaveProperty('dateString');
        expect(entry).toHaveProperty('trend');
        expect(entry).toHaveProperty('direction');
        expect(entry).toHaveProperty('device', 'MockCGM');
        expect(entry).toHaveProperty('type', 'sgv');
        
        // Validate glucose values are within realistic range
        expect(entry.sgv).toBeGreaterThanOrEqual(40);
        expect(entry.sgv).toBeLessThanOrEqual(400);
        
        // Validate trend values
        expect(entry.trend).toBeGreaterThanOrEqual(-2);
        expect(entry.trend).toBeLessThanOrEqual(2);
        
        // Validate direction strings
        expect(['DoubleUp', 'SingleUp', 'Flat', 'SingleDown', 'DoubleDown']).toContain(entry.direction);
      });
    });

    it('should generate data in chronological order (newest first)', async () => {
      const entries = await mockApiService.getEntries(5);
      
      for (let i = 0; i < entries.length - 1; i++) {
        expect(entries[i].date).toBeGreaterThanOrEqual(entries[i + 1].date);
      }
    });

    it('should respect date range filters', async () => {
      const now = new Date();
      const start = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2 hours ago
      const end = new Date(now.getTime() - 1 * 60 * 60 * 1000); // 1 hour ago
      
      const entries = await mockApiService.getEntries(100, { start, end });
      
      entries.forEach(entry => {
        const entryDate = new Date(entry.date);
        expect(entryDate.getTime()).toBeGreaterThanOrEqual(start.getTime());
        expect(entryDate.getTime()).toBeLessThanOrEqual(end.getTime());
      });
    });

    it('should generate additional data when requested count exceeds available', async () => {
      const entries = await mockApiService.getEntries(1000); // Request more than initially generated
      
      expect(entries.length).toBe(1000);
      
      // Verify all entries are valid
      entries.forEach(entry => {
        expect(entry.sgv).toBeGreaterThanOrEqual(40);
        expect(entry.sgv).toBeLessThanOrEqual(400);
      });
    });
  });

  describe('Glucose Scenarios', () => {
    it('should apply stable glucose pattern', () => {
      mockApiService.setScenario(GlucoseScenario.STABLE);
      const entries = mockApiService.generateRealisticGlucoseData(2, 5); // 2 hours, 5-minute intervals
      
      // Stable pattern should have less variability
      const values = entries.map(e => e.sgv);
      const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
      const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
      const stdDev = Math.sqrt(variance);
      
      // Standard deviation should be relatively low for stable pattern
      expect(stdDev).toBeLessThan(20);
    });

    it('should apply variable glucose pattern with meal effects', () => {
      mockApiService.setScenario(GlucoseScenario.VARIABLE);
      const entries = mockApiService.generateRealisticGlucoseData(24, 5); // 24 hours
      
      // Variable pattern should show more variation
      const values = entries.map(e => e.sgv);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const range = max - min;
      
      // Should have reasonable variation
      expect(range).toBeGreaterThan(30);
      expect(range).toBeLessThan(250); // Increased to accommodate meal spikes
    });

    it('should apply hypoglycemic pattern with low episodes', () => {
      mockApiService.setScenario(GlucoseScenario.HYPOGLYCEMIC);
      const entries = mockApiService.generateRealisticGlucoseData(24, 5);
      
      // Should have some low glucose values
      const lowValues = entries.filter(e => e.sgv < 80);
      expect(lowValues.length).toBeGreaterThan(0);
    });

    it('should apply dawn phenomenon pattern', () => {
      mockApiService.setScenario(GlucoseScenario.DAWN_PHENOMENON);
      const entries = mockApiService.generateRealisticGlucoseData(24, 5);
      
      // Should have entries spanning early morning hours
      const morningEntries = entries.filter(entry => {
        const hour = new Date(entry.date).getHours();
        return hour >= 4 && hour <= 8;
      });
      
      expect(morningEntries.length).toBeGreaterThan(0);
    });

    it('should apply post-meal spikes pattern', () => {
      mockApiService.setScenario(GlucoseScenario.POST_MEAL_SPIKES);
      const entries = mockApiService.generateRealisticGlucoseData(24, 5);
      
      // Should show higher glucose values after typical meal times
      const values = entries.map(e => e.sgv);
      const max = Math.max(...values);
      
      // Post-meal spikes should create higher peaks
      expect(max).toBeGreaterThan(150);
    });
  });

  describe('Configuration Management', () => {
    it('should update configuration correctly', () => {
      const newConfig = {
        baselineGlucose: 120,
        variability: 0.5,
        mealTimes: [8, 13, 19]
      };
      
      mockApiService.updateConfig(newConfig);
      const config = mockApiService.getConfig();
      
      expect(config.baselineGlucose).toBe(120);
      expect(config.variability).toBe(0.5);
      expect(config.mealTimes).toEqual([8, 13, 19]);
      expect(config.scenario).toBe(GlucoseScenario.VARIABLE); // Should preserve other values
    });

    it('should reset data when configuration changes', () => {
      const entriesBefore = mockApiService.generateRealisticGlucoseData(1, 5);
      
      mockApiService.updateConfig({ baselineGlucose: 150 });
      
      const entriesAfter = mockApiService.generateRealisticGlucoseData(1, 5);
      
      // Data should be different after config change
      expect(entriesBefore[0]._id).not.toBe(entriesAfter[0]._id);
    });
  });

  describe('Treatment Management', () => {
    it('should retrieve sample treatments', async () => {
      const treatments = await mockApiService.getTreatments();
      
      expect(Array.isArray(treatments)).toBe(true);
      
      treatments.forEach(treatment => {
        expect(treatment).toHaveProperty('_id');
        expect(treatment).toHaveProperty('eventType');
        expect(treatment).toHaveProperty('created_at');
        expect(treatment).toHaveProperty('enteredBy');
        expect(treatment).toHaveProperty('synced', true);
        
        // Validate event types
        expect(['Sensor Change', 'Site Change']).toContain(treatment.eventType);
      });
    });

    it('should post new treatments', async () => {
      const newTreatment = {
        eventType: 'Note' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'TestUser',
        notes: 'Test glucose check'
      };
      
      const createdTreatment = await mockApiService.postTreatment(newTreatment);
      
      expect(createdTreatment).toHaveProperty('_id');
      expect(createdTreatment.eventType).toBe('Note');
      expect(createdTreatment.synced).toBe(true);
      
      // Verify it appears in treatments list
      const treatments = await mockApiService.getTreatments();
      const foundTreatment = treatments.find(t => t._id === createdTreatment._id);
      expect(foundTreatment).toBeDefined();
    });

    it('should validate treatment data before posting', async () => {
      const invalidTreatment = {
        enteredBy: 'TestUser',
        notes: 'Missing required fields'
      } as any;
      
      await expect(mockApiService.postTreatment(invalidTreatment))
        .rejects.toThrow('Treatment must have eventType and created_at fields');
    });

    it('should filter treatments by date range', async () => {
      const now = new Date();
      const start = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago
      const end = new Date(now.getTime() - 12 * 60 * 60 * 1000); // 12 hours ago
      
      const treatments = await mockApiService.getTreatments({ start, end });
      
      treatments.forEach(treatment => {
        const treatmentDate = new Date(treatment.created_at);
        expect(treatmentDate.getTime()).toBeGreaterThanOrEqual(start.getTime());
        expect(treatmentDate.getTime()).toBeLessThanOrEqual(end.getTime());
      });
    });
  });

  describe('API Interface Compliance', () => {
    it('should validate connection successfully', async () => {
      const status = await mockApiService.validateConnection();
      
      expect(status.isConnected).toBe(true);
      expect(status.lastSync).toBeGreaterThan(0);
      expect(status.serverInfo).toBeDefined();
      expect(status.serverInfo).toBeDefined();
      expect(status.serverInfo!.version).toBe('15.0.0-mock');
      expect(status.serverInfo!.apiEnabled).toBe(true);
    });

    it('should return server status', async () => {
      const status = await mockApiService.getServerStatus();
      
      expect(status.status).toBe('ok');
      expect(status.name).toBe('Mock Nightscout Server');
      expect(status.version).toBe('15.0.0-mock');
      expect(status.apiEnabled).toBe(true);
      expect(status.settings.units).toBe('mg/dl');
      expect(status.extendedSettings.mockMode).toBe(true);
    });

    it('should test authentication successfully', async () => {
      const isAuthenticated = await mockApiService.testAuthentication();
      expect(isAuthenticated).toBe(true);
    });

    it('should handle credential updates gracefully', () => {
      expect(() => {
        mockApiService.updateCredentials('https://new.url', 'new-secret');
      }).not.toThrow();
    });

    it('should return mock base URL', () => {
      expect(mockApiService.getBaseUrl()).toBe('https://mock.nightscout.local');
    });

    it('should indicate API secret is configured', () => {
      expect(mockApiService.hasApiSecret()).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should provide user-friendly error messages', () => {
      const error = new Error('Test error');
      const userMessage = mockApiService.getUserErrorMessage(error);
      
      expect(userMessage).toBe('Mock API Error: Test error');
    });

    it('should provide technical error messages', () => {
      const error = new Error('Test error');
      error.stack = 'Test stack trace';
      
      const techMessage = mockApiService.getTechnicalErrorMessage(error);
      
      expect(techMessage).toContain('Mock API Technical Error: Test error');
      expect(techMessage).toContain('Stack: Test stack trace');
    });

    it('should return connection status with error', () => {
      const error = new Error('Connection failed');
      const status = mockApiService.getConnectionStatus(error);
      
      expect(status.isConnected).toBe(false);
      expect(status.status).toContain('Mock API Error: Connection failed');
      expect(status.canRetry).toBe(true);
      expect(status.nextRetryIn).toBe(5000);
    });

    it('should return connection status without error', () => {
      const status = mockApiService.getConnectionStatus();
      
      expect(status.isConnected).toBe(true);
      expect(status.status).toBe('Connected to Mock API');
      expect(status.canRetry).toBe(false);
    });
  });

  describe('Network Simulation', () => {
    it('should simulate network delays', async () => {
      const startTime = Date.now();
      await mockApiService.getEntries(1);
      const endTime = Date.now();
      
      const duration = endTime - startTime;
      
      // Should have some delay (100-400ms range)
      expect(duration).toBeGreaterThan(50);
      expect(duration).toBeLessThan(1000);
    });
  });

  describe('Data Quality and Patterns', () => {
    it('should generate consistent trend directions', async () => {
      const entries = await mockApiService.getEntries(10);
      
      entries.forEach(entry => {
        // Trend and direction should be consistent
        switch (entry.trend) {
          case 2:
            expect(entry.direction).toBe('DoubleUp');
            break;
          case 1:
            expect(entry.direction).toBe('SingleUp');
            break;
          case 0:
            expect(entry.direction).toBe('Flat');
            break;
          case -1:
            expect(entry.direction).toBe('SingleDown');
            break;
          case -2:
            expect(entry.direction).toBe('DoubleDown');
            break;
        }
      });
    });

    it('should maintain realistic glucose progression', async () => {
      const entries = await mockApiService.getEntries(20);
      
      // Check that consecutive readings don't have unrealistic jumps
      for (let i = 0; i < entries.length - 1; i++) {
        const current = entries[i].sgv;
        const next = entries[i + 1].sgv;
        const change = Math.abs(current - next);
        
        // 5-minute readings shouldn't change more than 30 mg/dL typically
        expect(change).toBeLessThan(50);
      }
    });

    it('should add custom glucose entries correctly', () => {
      const customEntry = {
        sgv: 150,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 1,
        direction: 'SingleUp' as const,
        device: 'TestDevice',
        type: 'sgv' as const
      };
      
      const addedEntry = mockApiService.addGlucoseEntry(customEntry);
      
      expect(addedEntry._id).toBeDefined();
      expect(addedEntry.sgv).toBe(150);
      expect(addedEntry.device).toBe('TestDevice');
    });
  });
});