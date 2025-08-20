/**
 * Unit tests for StatisticsService
 * Tests glucose statistics calculations and edge cases
 */

import { StatisticsService } from '../StatisticsService';
import { GlucoseEntry } from '../../../shared/types';

describe('StatisticsService', () => {
  let service: StatisticsService;
  let mockEntries: GlucoseEntry[];

  beforeEach(() => {
    service = new StatisticsService();
    
    // Create mock glucose entries for testing
    const now = Date.now();
    mockEntries = [
      { _id: '1', sgv: 120, date: now - 60000, dateString: new Date(now - 60000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
      { _id: '2', sgv: 150, date: now - 120000, dateString: new Date(now - 120000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
      { _id: '3', sgv: 100, date: now - 180000, dateString: new Date(now - 180000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
      { _id: '4', sgv: 80, date: now - 240000, dateString: new Date(now - 240000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
      { _id: '5', sgv: 200, date: now - 300000, dateString: new Date(now - 300000).toISOString(), trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }
    ];
  });

  describe('calculateStats', () => {
    it('should calculate basic statistics correctly', () => {
      const stats = service.calculateStats(mockEntries, 24);
      
      expect(stats.average).toBe(130); // (120 + 150 + 100 + 80 + 200) / 5
      expect(stats.median).toBe(120); // middle value when sorted: [80, 100, 120, 150, 200]
      expect(stats.dataCoverage).toBeGreaterThan(0);
    });

    it('should calculate time in range correctly', () => {
      const stats = service.calculateStats(mockEntries, 24);
      
      // Expected: 0 low (80 is >= 70), 4 target (120, 150, 100, 80), 1 high (200)
      expect(stats.timeInRange.low).toBe(0); // 0/5 = 0%
      expect(stats.timeInRange.target).toBe(80); // 4/5 = 80%
      expect(stats.timeInRange.high).toBe(20); // 1/5 = 20%
    });

    it('should calculate episodes correctly', () => {
      const stats = service.calculateStats(mockEntries, 24);
      
      expect(stats.episodes.lowCount).toBe(0); // No low episodes (80 >= 70)
      expect(stats.episodes.highCount).toBe(1); // One high episode (200)
    });

    it('should calculate standard deviation correctly', () => {
      const stats = service.calculateStats(mockEntries, 24);
      
      // Manual calculation: mean = 130, variance = ((120-130)² + (150-130)² + (100-130)² + (80-130)² + (200-130)²) / 5
      // = (100 + 400 + 900 + 2500 + 4900) / 5 = 1760, SD = √1760 ≈ 41.95
      expect(stats.standardDeviation).toBeCloseTo(42, 0);
    });

    it('should calculate coefficient of variation correctly', () => {
      const stats = service.calculateStats(mockEntries, 24);
      
      // CV = (SD / mean) * 100 = (42 / 130) * 100 ≈ 32.3%
      expect(stats.coefficientOfVariation).toBeCloseTo(32.3, 0);
    });

    it('should return empty stats for empty array', () => {
      const stats = service.calculateStats([], 24);
      
      expect(stats.average).toBe(0);
      expect(stats.median).toBe(0);
      expect(stats.standardDeviation).toBe(0);
      expect(stats.coefficientOfVariation).toBe(0);
      expect(stats.timeInRange.low).toBe(0);
      expect(stats.timeInRange.target).toBe(0);
      expect(stats.timeInRange.high).toBe(0);
      expect(stats.episodes.lowCount).toBe(0);
      expect(stats.episodes.highCount).toBe(0);
      expect(stats.dataCoverage).toBe(0);
    });

    it('should filter entries by time period', () => {
      const now = Date.now();
      const oldEntries = [
        { _id: '1', sgv: 120, date: now - (25 * 60 * 60 * 1000), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }, // 25 hours ago
        { _id: '2', sgv: 150, date: now - (1 * 60 * 60 * 1000), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' } // 1 hour ago
      ];
      
      const stats = service.calculateStats(oldEntries, 24); // 24 hour period
      
      // Should only include the entry from 1 hour ago
      expect(stats.average).toBe(150);
    });

    it('should handle insufficient data coverage', () => {
      // Create very few entries for a 24-hour period
      const sparseEntries = [
        { _id: '1', sgv: 120, date: Date.now(), dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }
      ];
      
      const stats = service.calculateStats(sparseEntries, 24);
      
      // Should still return stats but with low coverage
      expect(stats.dataCoverage).toBeLessThan(70);
      expect(stats.average).toBe(120); // Still calculates stats despite low coverage
    });
  });

  describe('calculateDailyStats', () => {
    it('should calculate stats for multiple days', () => {
      const now = Date.now();
      const multiDayEntries: GlucoseEntry[] = [];
      
      // Create entries for 3 days, going backwards in time
      for (let day = 0; day < 3; day++) {
        for (let hour = 0; hour < 24; hour += 4) { // Every 4 hours
          multiDayEntries.push({
            _id: `${day}-${hour}`,
            sgv: 100 + (day * 10) + (hour / 4), // Varying glucose values
            date: now - (day * 24 * 60 * 60 * 1000) - (hour * 60 * 60 * 1000),
            dateString: '',
            trend: 4,
            direction: 'Flat',
            device: 'test',
            type: 'sgv'
          });
        }
      }
      
      const dailyStats = service.calculateDailyStats(multiDayEntries, 3);
      
      expect(dailyStats).toHaveLength(3);
      // Since we're creating entries with glucose values, all days should have stats
      expect(dailyStats.some(stat => stat.average > 0)).toBe(true);
    });
  });

  describe('calculateWeeklyStats', () => {
    it('should calculate weekly aggregated statistics', () => {
      const stats = service.calculateWeeklyStats(mockEntries);
      
      expect(stats.average).toBe(130);
      expect(stats.timeInRange.target).toBe(80);
    });
  });

  describe('updateConfig', () => {
    it('should update configuration thresholds', () => {
      service.updateConfig({
        lowThreshold: 60,
        highThreshold: 200
      });
      
      const stats = service.calculateStats(mockEntries, 24);
      
      // With new thresholds: 60-200, only 80 should be low, none should be high
      expect(stats.timeInRange.low).toBe(0); // 80 is above new low threshold of 60
      expect(stats.timeInRange.high).toBe(0); // 200 is at the high threshold
    });
  });

  describe('getConfigForUnits', () => {
    it('should return mg/dL config unchanged', () => {
      const config = service.getConfigForUnits('mg/dL');
      
      expect(config.lowThreshold).toBe(70);
      expect(config.highThreshold).toBe(180);
    });

    it('should convert thresholds to mmol/L', () => {
      const config = service.getConfigForUnits('mmol/L');
      
      expect(config.lowThreshold).toBeCloseTo(3.9, 1); // 70 mg/dL ≈ 3.9 mmol/L
      expect(config.highThreshold).toBe(10); // 180 mg/dL = 10 mmol/L
    });
  });

  describe('edge cases', () => {
    it('should handle single entry', () => {
      const singleEntry = [mockEntries[0]];
      const stats = service.calculateStats(singleEntry, 24);
      
      expect(stats.average).toBe(120);
      expect(stats.median).toBe(120);
      expect(stats.standardDeviation).toBe(0);
    });

    it('should handle all same values', () => {
      const sameValues = Array(5).fill(null).map((_, i) => ({
        _id: `${i}`,
        sgv: 120,
        date: Date.now() - (i * 60000),
        dateString: '',
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      }));
      
      const stats = service.calculateStats(sameValues, 24);
      
      expect(stats.average).toBe(120);
      expect(stats.standardDeviation).toBe(0);
      expect(stats.coefficientOfVariation).toBe(0);
    });

    it('should handle multiple consecutive episodes', () => {
      const now = Date.now();
      const episodeEntries: GlucoseEntry[] = [
        // High episode
        { _id: '1', sgv: 250, date: now - 60000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '2', sgv: 240, date: now - 120000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        // Normal
        { _id: '3', sgv: 120, date: now - 180000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        // Low episode
        { _id: '4', sgv: 60, date: now - 240000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        { _id: '5', sgv: 50, date: now - 300000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' },
        // Normal
        { _id: '6', sgv: 100, date: now - 360000, dateString: '', trend: 4, direction: 'Flat', device: 'test', type: 'sgv' }
      ];
      
      const stats = service.calculateStats(episodeEntries, 24);
      
      expect(stats.episodes.highCount).toBe(1); // One high episode
      expect(stats.episodes.lowCount).toBe(1); // One low episode
    });
  });
});