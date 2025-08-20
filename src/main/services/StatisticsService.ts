/**
 * Statistics Service for calculating glucose statistics and metrics
 * Requirements: 3.1, 3.3, 3.4 - Comprehensive statistics calculation
 */

import { GlucoseEntry, GlucoseStats } from '../../shared/types';

export interface StatisticsConfig {
  lowThreshold: number; // mg/dL threshold for low glucose
  highThreshold: number; // mg/dL threshold for high glucose
  targetRange: {
    min: number; // mg/dL minimum target
    max: number; // mg/dL maximum target
  };
  minDataCoverage: number; // minimum percentage of expected readings (default 70%)
  expectedReadingsPerDay: number; // expected number of readings per day (default 288 for 5-min intervals)
}

export class StatisticsService {
  private config: StatisticsConfig;

  constructor(config?: Partial<StatisticsConfig>) {
    this.config = {
      lowThreshold: 70, // mg/dL
      highThreshold: 180, // mg/dL
      targetRange: {
        min: 70, // mg/dL
        max: 180 // mg/dL
      },
      minDataCoverage: 70, // 70% minimum coverage
      expectedReadingsPerDay: 288, // 5-minute intervals = 288 readings/day
      ...config
    };
  }

  /**
   * Calculate comprehensive glucose statistics for a given period
   * Requirements: 3.1 - Display today's glucose statistics
   */
  calculateStats(entries: GlucoseEntry[], periodHours: number = 24): GlucoseStats {
    if (!entries || entries.length === 0) {
      return this.getEmptyStats();
    }

    // Filter entries to the specified period
    const now = Date.now();
    const periodStart = now - (periodHours * 60 * 60 * 1000);
    const filteredEntries = entries.filter(entry => entry.date >= periodStart);

    if (filteredEntries.length === 0) {
      return this.getEmptyStats();
    }

    // Calculate data coverage
    const expectedReadings = Math.floor((periodHours / 24) * this.config.expectedReadingsPerDay);
    const dataCoverage = (filteredEntries.length / expectedReadings) * 100;

    const glucoseValues = filteredEntries.map(entry => entry.sgv);

    const stats = {
      average: this.calculateAverage(glucoseValues),
      median: this.calculateMedian(glucoseValues),
      standardDeviation: this.calculateStandardDeviation(glucoseValues),
      coefficientOfVariation: this.calculateCoefficientOfVariation(glucoseValues),
      timeInRange: this.calculateTimeInRange(glucoseValues),
      episodes: this.calculateEpisodes(filteredEntries),
      dataCoverage: Math.min(100, Math.round(dataCoverage * 10) / 10)
    };

    // If insufficient data coverage, still return stats but mark low coverage
    if (dataCoverage < this.config.minDataCoverage) {
      // For testing and development, we still return the calculated stats
      // In production, you might want to show a warning about low data coverage
    }

    return stats;
  }

  /**
   * Calculate daily statistics for multiple days
   * Requirements: 3.3 - Daily breakdowns
   */
  calculateDailyStats(entries: GlucoseEntry[], days: number = 7): GlucoseStats[] {
    const dailyStats: GlucoseStats[] = [];
    const now = Date.now();

    for (let i = 0; i < days; i++) {
      const dayStart = now - ((i + 1) * 24 * 60 * 60 * 1000);
      const dayEnd = now - (i * 24 * 60 * 60 * 1000);
      
      const dayEntries = entries.filter(entry => 
        entry.date >= dayStart && entry.date < dayEnd
      );

      const stats = this.calculateStats(dayEntries, 24);
      dailyStats.unshift(stats); // Add to beginning to maintain chronological order
    }

    return dailyStats;
  }

  /**
   * Calculate weekly aggregated statistics
   * Requirements: 3.4 - Weekly statistics with trends
   */
  calculateWeeklyStats(entries: GlucoseEntry[]): GlucoseStats {
    return this.calculateStats(entries, 24 * 7); // 7 days
  }

  /**
   * Update configuration thresholds
   * Requirements: 3.3 - Configurable thresholds
   */
  updateConfig(newConfig: Partial<StatisticsConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Convert mg/dL thresholds to mmol/L
   */
  getConfigForUnits(units: 'mg/dL' | 'mmol/L'): StatisticsConfig {
    if (units === 'mmol/L') {
      return {
        ...this.config,
        lowThreshold: this.mgdlToMmol(this.config.lowThreshold),
        highThreshold: this.mgdlToMmol(this.config.highThreshold),
        targetRange: {
          min: this.mgdlToMmol(this.config.targetRange.min),
          max: this.mgdlToMmol(this.config.targetRange.max)
        }
      };
    }
    return this.config;
  }

  // Private calculation methods

  private calculateAverage(values: number[]): number {
    if (values.length === 0) return 0;
    const sum = values.reduce((acc, val) => acc + val, 0);
    return Math.round((sum / values.length) * 10) / 10;
  }

  private calculateMedian(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    
    if (sorted.length % 2 === 0) {
      return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
    }
    return sorted[mid];
  }

  private calculateStandardDeviation(values: number[]): number {
    if (values.length === 0) return 0;
    const avg = this.calculateAverage(values);
    const squaredDiffs = values.map(val => Math.pow(val - avg, 2));
    const avgSquaredDiff = squaredDiffs.reduce((acc, val) => acc + val, 0) / values.length;
    return Math.round(Math.sqrt(avgSquaredDiff) * 10) / 10;
  }

  private calculateCoefficientOfVariation(values: number[]): number {
    if (values.length === 0) return 0;
    const avg = this.calculateAverage(values);
    const sd = this.calculateStandardDeviation(values);
    if (avg === 0) return 0;
    return Math.round((sd / avg) * 100 * 10) / 10;
  }

  private calculateTimeInRange(values: number[]): { low: number; target: number; high: number } {
    if (values.length === 0) {
      return { low: 0, target: 0, high: 0 };
    }

    const lowCount = values.filter(val => val < this.config.lowThreshold).length;
    const highCount = values.filter(val => val > this.config.highThreshold).length;
    const targetCount = values.filter(val => val >= this.config.lowThreshold && val <= this.config.highThreshold).length;

    const total = values.length;
    return {
      low: Math.round((lowCount / total) * 100 * 10) / 10,
      target: Math.round((targetCount / total) * 100 * 10) / 10,
      high: Math.round((highCount / total) * 100 * 10) / 10
    };
  }

  private calculateEpisodes(entries: GlucoseEntry[]): { highCount: number; lowCount: number } {
    if (entries.length === 0) {
      return { highCount: 0, lowCount: 0 };
    }

    let highCount = 0;
    let lowCount = 0;
    let inHighEpisode = false;
    let inLowEpisode = false;

    // Sort entries by date to ensure chronological order
    const sortedEntries = [...entries].sort((a, b) => a.date - b.date);

    for (const entry of sortedEntries) {
      const isHigh = entry.sgv > this.config.highThreshold;
      const isLow = entry.sgv < this.config.lowThreshold;

      // Track high episodes
      if (isHigh && !inHighEpisode) {
        highCount++;
        inHighEpisode = true;
      } else if (!isHigh && inHighEpisode) {
        inHighEpisode = false;
      }

      // Track low episodes
      if (isLow && !inLowEpisode) {
        lowCount++;
        inLowEpisode = true;
      } else if (!isLow && inLowEpisode) {
        inLowEpisode = false;
      }
    }

    return { highCount, lowCount };
  }

  private getEmptyStats(): GlucoseStats {
    return {
      average: 0,
      median: 0,
      standardDeviation: 0,
      coefficientOfVariation: 0,
      timeInRange: { low: 0, target: 0, high: 0 },
      episodes: { highCount: 0, lowCount: 0 },
      dataCoverage: 0
    };
  }

  private mgdlToMmol(mgdl: number): number {
    return Math.round((mgdl / 18.0) * 10) / 10;
  }
}