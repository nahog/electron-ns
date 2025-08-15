/**
 * Unit tests for UnitsConverter class
 * Tests conversion accuracy and edge cases for glucose unit conversions
 */

import { UnitsConverter } from '../units-converter';

describe('UnitsConverter', () => {
  describe('mgdlToMmol', () => {
    it('should convert mg/dL to mmol/L correctly', () => {
      expect(UnitsConverter.mgdlToMmol(90)).toBe(5.0);
      expect(UnitsConverter.mgdlToMmol(180)).toBe(10.0);
      expect(UnitsConverter.mgdlToMmol(72)).toBe(4.0);
      expect(UnitsConverter.mgdlToMmol(126)).toBe(7.0);
    });

    it('should round to 1 decimal place', () => {
      expect(UnitsConverter.mgdlToMmol(100)).toBe(5.6);
      expect(UnitsConverter.mgdlToMmol(85)).toBe(4.7);
      expect(UnitsConverter.mgdlToMmol(95)).toBe(5.3);
    });

    it('should handle edge cases', () => {
      expect(UnitsConverter.mgdlToMmol(0)).toBe(0.0);
      expect(UnitsConverter.mgdlToMmol(18)).toBe(1.0);
      expect(UnitsConverter.mgdlToMmol(36)).toBe(2.0);
    });

    it('should throw error for invalid input', () => {
      expect(() => UnitsConverter.mgdlToMmol(-1)).toThrow('Invalid glucose value: must be a positive number');
      expect(() => UnitsConverter.mgdlToMmol(NaN)).toThrow('Invalid glucose value: must be a positive number');
      expect(() => UnitsConverter.mgdlToMmol('100' as any)).toThrow('Invalid glucose value: must be a positive number');
    });
  });

  describe('mmolToMgdl', () => {
    it('should convert mmol/L to mg/dL correctly', () => {
      expect(UnitsConverter.mmolToMgdl(5.0)).toBe(90);
      expect(UnitsConverter.mmolToMgdl(10.0)).toBe(180);
      expect(UnitsConverter.mmolToMgdl(4.0)).toBe(72);
      expect(UnitsConverter.mmolToMgdl(7.0)).toBe(126);
    });

    it('should round to nearest integer', () => {
      expect(UnitsConverter.mmolToMgdl(5.6)).toBe(101);
      expect(UnitsConverter.mmolToMgdl(4.7)).toBe(85);
      expect(UnitsConverter.mmolToMgdl(5.3)).toBe(95);
    });

    it('should handle edge cases', () => {
      expect(UnitsConverter.mmolToMgdl(0)).toBe(0);
      expect(UnitsConverter.mmolToMgdl(1.0)).toBe(18);
      expect(UnitsConverter.mmolToMgdl(2.0)).toBe(36);
    });

    it('should throw error for invalid input', () => {
      expect(() => UnitsConverter.mmolToMgdl(-1)).toThrow('Invalid glucose value: must be a positive number');
      expect(() => UnitsConverter.mmolToMgdl(NaN)).toThrow('Invalid glucose value: must be a positive number');
      expect(() => UnitsConverter.mmolToMgdl('5.0' as any)).toThrow('Invalid glucose value: must be a positive number');
    });
  });

  describe('formatGlucose', () => {
    it('should format mg/dL values correctly', () => {
      expect(UnitsConverter.formatGlucose(100, 'mg/dL')).toBe('100 mg/dL');
      expect(UnitsConverter.formatGlucose(85.7, 'mg/dL')).toBe('86 mg/dL');
      expect(UnitsConverter.formatGlucose(180, 'mg/dL')).toBe('180 mg/dL');
    });

    it('should format mmol/L values correctly', () => {
      expect(UnitsConverter.formatGlucose(90, 'mmol/L')).toBe('5.0 mmol/L');
      expect(UnitsConverter.formatGlucose(100, 'mmol/L')).toBe('5.6 mmol/L');
      expect(UnitsConverter.formatGlucose(180, 'mmol/L')).toBe('10.0 mmol/L');
    });

    it('should handle invalid values', () => {
      expect(UnitsConverter.formatGlucose(-1, 'mg/dL')).toBe('Invalid');
      expect(UnitsConverter.formatGlucose(NaN, 'mmol/L')).toBe('Invalid');
    });
  });

  describe('formatGlucoseValue', () => {
    it('should format values without units', () => {
      expect(UnitsConverter.formatGlucoseValue(100, 'mg/dL')).toBe('100');
      expect(UnitsConverter.formatGlucoseValue(90, 'mmol/L')).toBe('5.0');
      expect(UnitsConverter.formatGlucoseValue(85.7, 'mg/dL')).toBe('86');
    });

    it('should handle invalid values', () => {
      expect(UnitsConverter.formatGlucoseValue(-1, 'mg/dL')).toBe('--');
      expect(UnitsConverter.formatGlucoseValue(NaN, 'mmol/L')).toBe('--');
    });
  });

  describe('convertThresholds', () => {
    const thresholds = { low: 70, high: 180 };

    it('should convert thresholds to mmol/L', () => {
      const converted = UnitsConverter.convertThresholds(thresholds, 'mmol/L');
      expect(converted.low).toBe(3.9);
      expect(converted.high).toBe(10.0);
    });

    it('should return original thresholds for mg/dL', () => {
      const converted = UnitsConverter.convertThresholds(thresholds, 'mg/dL');
      expect(converted).toEqual(thresholds);
      expect(converted).not.toBe(thresholds); // Should be a copy
    });
  });

  describe('getDecimalPlaces', () => {
    it('should return correct decimal places', () => {
      expect(UnitsConverter.getDecimalPlaces('mg/dL')).toBe(0);
      expect(UnitsConverter.getDecimalPlaces('mmol/L')).toBe(1);
    });
  });

  describe('getStepSize', () => {
    it('should return correct step sizes', () => {
      expect(UnitsConverter.getStepSize('mg/dL')).toBe(1);
      expect(UnitsConverter.getStepSize('mmol/L')).toBe(0.1);
    });
  });

  describe('isValidGlucoseValue', () => {
    it('should validate glucose values correctly', () => {
      expect(UnitsConverter.isValidGlucoseValue(100)).toBe(true);
      expect(UnitsConverter.isValidGlucoseValue(70)).toBe(true);
      expect(UnitsConverter.isValidGlucoseValue(300)).toBe(true);
      expect(UnitsConverter.isValidGlucoseValue(20)).toBe(true);
      expect(UnitsConverter.isValidGlucoseValue(600)).toBe(true);
    });

    it('should reject invalid values', () => {
      expect(UnitsConverter.isValidGlucoseValue(19)).toBe(false);
      expect(UnitsConverter.isValidGlucoseValue(601)).toBe(false);
      expect(UnitsConverter.isValidGlucoseValue(-1)).toBe(false);
      expect(UnitsConverter.isValidGlucoseValue(NaN)).toBe(false);
      expect(UnitsConverter.isValidGlucoseValue('100' as any)).toBe(false);
    });
  });

  describe('getGlucoseColor', () => {
    const thresholds = { low: 70, high: 180 };

    it('should return correct color categories', () => {
      expect(UnitsConverter.getGlucoseColor(50, thresholds)).toBe('low');
      expect(UnitsConverter.getGlucoseColor(69, thresholds)).toBe('low');
      expect(UnitsConverter.getGlucoseColor(70, thresholds)).toBe('normal');
      expect(UnitsConverter.getGlucoseColor(120, thresholds)).toBe('normal');
      expect(UnitsConverter.getGlucoseColor(180, thresholds)).toBe('normal');
      expect(UnitsConverter.getGlucoseColor(181, thresholds)).toBe('high');
      expect(UnitsConverter.getGlucoseColor(300, thresholds)).toBe('high');
    });
  });

  describe('formatGlucoseRange', () => {
    it('should format ranges correctly', () => {
      expect(UnitsConverter.formatGlucoseRange(70, 180, 'mg/dL')).toBe('70-180 mg/dL');
      expect(UnitsConverter.formatGlucoseRange(70, 180, 'mmol/L')).toBe('3.9-10.0 mmol/L');
    });
  });

  describe('parseGlucoseInput', () => {
    it('should parse mg/dL input correctly', () => {
      expect(UnitsConverter.parseGlucoseInput('100', 'mg/dL')).toBe(100);
      expect(UnitsConverter.parseGlucoseInput('85.7', 'mg/dL')).toBe(86);
      expect(UnitsConverter.parseGlucoseInput('100 mg/dL', 'mg/dL')).toBe(100);
    });

    it('should parse mmol/L input correctly', () => {
      expect(UnitsConverter.parseGlucoseInput('5.0', 'mmol/L')).toBe(90);
      expect(UnitsConverter.parseGlucoseInput('5.6', 'mmol/L')).toBe(101);
      expect(UnitsConverter.parseGlucoseInput('5.0 mmol/L', 'mmol/L')).toBe(90);
    });

    it('should handle invalid input', () => {
      expect(() => UnitsConverter.parseGlucoseInput('abc', 'mg/dL')).toThrow('Invalid glucose value');
      expect(() => UnitsConverter.parseGlucoseInput('', 'mg/dL')).toThrow('Invalid glucose value');
      expect(() => UnitsConverter.parseGlucoseInput('-50', 'mg/dL')).toThrow('Invalid glucose value');
    });
  });

  describe('getChartAxisConfig', () => {
    it('should return correct config for mg/dL', () => {
      const config = UnitsConverter.getChartAxisConfig('mg/dL');
      expect(config).toEqual({
        min: 40,
        max: 400,
        stepSize: 50,
        unit: 'mg/dL'
      });
    });

    it('should return correct config for mmol/L', () => {
      const config = UnitsConverter.getChartAxisConfig('mmol/L');
      expect(config).toEqual({
        min: 2,
        max: 22,
        stepSize: 2,
        unit: 'mmol/L'
      });
    });
  });

  describe('conversion accuracy', () => {
    it('should maintain accuracy in round-trip conversions', () => {
      const testValues = [70, 90, 100, 120, 180, 200, 300];
      
      testValues.forEach(mgdl => {
        const mmol = UnitsConverter.mgdlToMmol(mgdl);
        const backToMgdl = UnitsConverter.mmolToMgdl(mmol);
        
        // Allow for small rounding differences (within 1 mg/dL)
        expect(Math.abs(backToMgdl - mgdl)).toBeLessThanOrEqual(1);
      });
    });

    it('should handle precision correctly', () => {
      // Test specific known conversions
      expect(UnitsConverter.mgdlToMmol(72)).toBe(4.0); // Exactly 4.0
      expect(UnitsConverter.mgdlToMmol(90)).toBe(5.0); // Exactly 5.0
      expect(UnitsConverter.mgdlToMmol(108)).toBe(6.0); // Exactly 6.0
      expect(UnitsConverter.mgdlToMmol(126)).toBe(7.0); // Exactly 7.0
      expect(UnitsConverter.mgdlToMmol(144)).toBe(8.0); // Exactly 8.0
      expect(UnitsConverter.mgdlToMmol(162)).toBe(9.0); // Exactly 9.0
      expect(UnitsConverter.mgdlToMmol(180)).toBe(10.0); // Exactly 10.0
    });
  });
});