/**
 * Unit tests for validation utilities
 * Tests validation functions for data models
 */

import {
  validateGlucoseEntry,
  validateTreatment,
  validateAppSettings,
  validateGlucoseStats,
  createDefaultAppSettings,
  sanitizeGlucoseEntry,
  sanitizeTreatment
} from '../validation';

describe('Validation utilities', () => {
  describe('validateGlucoseEntry', () => {
    const validEntry = {
      _id: 'test-id-123',
      sgv: 120,
      date: 1640995200000,
      dateString: '2022-01-01T00:00:00.000Z',
      trend: 4,
      direction: 'Flat',
      device: 'test-device',
      type: 'sgv'
    };

    it('should validate correct glucose entry', () => {
      const result = validateGlucoseEntry(validEntry);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject missing required fields', () => {
      const invalidEntry = { ...validEntry };
      delete (invalidEntry as any)._id;
      
      const result = validateGlucoseEntry(invalidEntry);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('_id is required and must be a string');
    });

    it('should reject invalid sgv values', () => {
      const result1 = validateGlucoseEntry({ ...validEntry, sgv: -1 });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('sgv must be a number between 0 and 1000');

      const result2 = validateGlucoseEntry({ ...validEntry, sgv: 1001 });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('sgv must be a number between 0 and 1000');
    });

    it('should reject invalid direction values', () => {
      const result = validateGlucoseEntry({ ...validEntry, direction: 'InvalidDirection' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('direction must be one of: Flat, SingleUp, DoubleUp, SingleDown, DoubleDown, FortyFiveUp, FortyFiveDown');
    });

    it('should validate all valid directions', () => {
      const validDirections = ['Flat', 'SingleUp', 'DoubleUp', 'SingleDown', 'DoubleDown', 'FortyFiveUp', 'FortyFiveDown'];
      
      validDirections.forEach(direction => {
        const result = validateGlucoseEntry({ ...validEntry, direction });
        expect(result.isValid).toBe(true);
      });
    });
  });

  describe('validateTreatment', () => {
    const validTreatment = {
      eventType: 'Sensor Change',
      created_at: '2022-01-01T00:00:00.000Z',
      enteredBy: 'test-user',
      notes: 'Test note',
      synced: false
    };

    it('should validate correct treatment', () => {
      const result = validateTreatment(validTreatment);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid eventType', () => {
      const result = validateTreatment({ ...validTreatment, eventType: 'Invalid Event' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('eventType must be one of: Sensor Change, Site Change, Note, Insulin, Carbs');
    });

    it('should validate all valid event types', () => {
      const validEventTypes = ['Sensor Change', 'Site Change', 'Note', 'Insulin', 'Carbs'];
      
      validEventTypes.forEach(eventType => {
        const result = validateTreatment({ ...validTreatment, eventType });
        expect(result.isValid).toBe(true);
      });
    });

    it('should reject invalid date format', () => {
      const result = validateTreatment({ ...validTreatment, created_at: 'invalid-date' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('created_at must be a valid ISO date string');
    });

    it('should validate optional numeric fields', () => {
      const treatmentWithNumbers = {
        ...validTreatment,
        duration: 30,
        insulin: 5.5,
        carbs: 45
      };
      
      const result = validateTreatment(treatmentWithNumbers);
      expect(result.isValid).toBe(true);
    });

    it('should reject negative numeric values', () => {
      const result1 = validateTreatment({ ...validTreatment, duration: -1 });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('duration must be a positive number if provided');

      const result2 = validateTreatment({ ...validTreatment, insulin: -1 });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('insulin must be a positive number if provided');
    });
  });

  describe('validateAppSettings', () => {
    const validSettings = {
      nightscoutUrl: 'https://test.herokuapp.com',
      apiSecret: 'test-secret-123456',
      units: 'mg/dL' as const,
      syncInterval: 5,
      developmentMode: false,
      theme: 'system' as const,
      notifications: true,
      autoStart: false,
      glucoseThresholds: {
        low: 70,
        high: 180
      }
    };

    it('should validate correct settings', () => {
      const result = validateAppSettings(validSettings);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid URL', () => {
      const result1 = validateAppSettings({ ...validSettings, nightscoutUrl: 'invalid-url' });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('nightscoutUrl must be a valid URL');

      const result2 = validateAppSettings({ ...validSettings, nightscoutUrl: 'ftp://test.com' });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('nightscoutUrl must use http or https protocol');
    });

    it('should reject short API secret', () => {
      const result = validateAppSettings({ ...validSettings, apiSecret: 'short' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('apiSecret must be at least 12 characters long');
    });

    it('should reject invalid units', () => {
      const result = validateAppSettings({ ...validSettings, units: 'invalid' as any });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('units must be either "mg/dL" or "mmol/L"');
    });

    it('should reject invalid sync interval', () => {
      const result1 = validateAppSettings({ ...validSettings, syncInterval: 0 });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('syncInterval must be a number between 1 and 60 minutes');

      const result2 = validateAppSettings({ ...validSettings, syncInterval: 61 });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('syncInterval must be a number between 1 and 60 minutes');
    });

    it('should validate glucose thresholds', () => {
      const result1 = validateAppSettings({ 
        ...validSettings, 
        glucoseThresholds: { low: 30, high: 180 } 
      });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('glucoseThresholds.low must be a number between 40 and 100');

      const result2 = validateAppSettings({ 
        ...validSettings, 
        glucoseThresholds: { low: 80, high: 70 } 
      });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('glucoseThresholds.low must be less than glucoseThresholds.high');
    });
  });

  describe('validateGlucoseStats', () => {
    const validStats = {
      average: 120,
      median: 115,
      standardDeviation: 25,
      coefficientOfVariation: 20.8,
      timeInRange: {
        low: 5,
        target: 85,
        high: 10
      },
      episodes: {
        highCount: 2,
        lowCount: 1
      },
      dataCoverage: 95
    };

    it('should validate correct stats', () => {
      const result = validateGlucoseStats(validStats);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject negative numeric values', () => {
      const result = validateGlucoseStats({ ...validStats, average: -1 });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('average must be a positive number');
    });

    it('should validate time in range percentages', () => {
      const result1 = validateGlucoseStats({ 
        ...validStats, 
        timeInRange: { low: -1, target: 85, high: 10 } 
      });
      expect(result1.isValid).toBe(false);
      expect(result1.errors).toContain('timeInRange.low must be a number between 0 and 100');

      const result2 = validateGlucoseStats({ 
        ...validStats, 
        timeInRange: { low: 10, target: 80, high: 20 } 
      });
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('timeInRange percentages must add up to 100');
    });

    it('should validate data coverage', () => {
      const result = validateGlucoseStats({ ...validStats, dataCoverage: 101 });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('dataCoverage must be a number between 0 and 100');
    });
  });

  describe('createDefaultAppSettings', () => {
    it('should create valid default settings', () => {
      const defaults = createDefaultAppSettings();
      const result = validateAppSettings({
        ...defaults,
        nightscoutUrl: 'https://test.com',
        apiSecret: 'test-secret-123456'
      });
      
      expect(result.isValid).toBe(true);
      expect(defaults.units).toBe('mg/dL');
      expect(defaults.syncInterval).toBe(5);
      expect(defaults.developmentMode).toBe(false);
    });
  });

  describe('sanitizeGlucoseEntry', () => {
    it('should return sanitized entry for valid input', () => {
      const validEntry = {
        _id: 'test-id',
        sgv: 120,
        date: 1640995200000,
        dateString: '2022-01-01T00:00:00.000Z',
        trend: 4,
        direction: 'Flat'
      };

      const result = sanitizeGlucoseEntry(validEntry);
      expect(result).not.toBeNull();
      expect(result?._id).toBe('test-id');
      expect(result?.device).toBe('unknown'); // Default value
      expect(result?.type).toBe('sgv'); // Default value
    });

    it('should return null for invalid input', () => {
      const invalidEntry = { sgv: 'invalid' };
      const result = sanitizeGlucoseEntry(invalidEntry);
      expect(result).toBeNull();
    });
  });

  describe('sanitizeTreatment', () => {
    it('should return sanitized treatment for valid input', () => {
      const validTreatment = {
        eventType: 'Sensor Change',
        created_at: '2022-01-01T00:00:00.000Z',
        enteredBy: 'test-user'
      };

      const result = sanitizeTreatment(validTreatment);
      expect(result).not.toBeNull();
      expect(result?.eventType).toBe('Sensor Change');
      expect(result?.synced).toBe(false); // Default value
    });

    it('should return null for invalid input', () => {
      const invalidTreatment = { eventType: 'Invalid' };
      const result = sanitizeTreatment(invalidTreatment);
      expect(result).toBeNull();
    });
  });
});