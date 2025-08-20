/**
 * MockDataManager for development and testing
 * Handles persistence and management of mock glucose data and treatments
 * Requirements: Development support - Enable offline development with realistic data patterns
 */

import DatabaseManager from '../store/database';
import { GlucoseEntry, Treatment } from '../../shared/types';
import { GlucoseScenario } from './MockApiService';

/**
 * Mock data storage interface for database operations
 */
interface MockDataRecord {
  id?: number;
  type: 'glucose' | 'treatment' | 'scenario_config';
  data: string; // JSON serialized data
  timestamp: number;
  created_at?: string;
}

/**
 * Glucose pattern configuration for persistence
 */
interface PersistedGlucoseConfig {
  scenario: GlucoseScenario;
  baselineGlucose: number;
  variability: number;
  mealTimes: number[];
  treatmentEffects: boolean;
  lastGenerated: number;
}

/**
 * MockDataManager class for handling mock data persistence and management
 * Provides methods to store, retrieve, and manage realistic glucose patterns
 */
export class MockDataManager {
  private dbManager: DatabaseManager;

  constructor() {
    this.dbManager = DatabaseManager.getInstance();
  }

  /**
   * Store glucose entries in the mock_data table
   * @param entries - Array of glucose entries to store
   * @returns Promise resolving to number of stored entries
   */
  async storeGlucoseEntries(entries: GlucoseEntry[]): Promise<number> {
    const { db } = await this.dbManager.connect();
    
    try {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO mock_data (type, data, timestamp)
        VALUES (?, ?, ?)
      `);
      
      let storedCount = 0;
      
      for (const entry of entries) {
        const record: Omit<MockDataRecord, 'id' | 'created_at'> = {
          type: 'glucose',
          data: JSON.stringify(entry),
          timestamp: entry.date
        };
        
        stmt.run(record.type, record.data, record.timestamp);
        storedCount++;
      }
      
      return storedCount;
    } catch (error) {
      throw new Error(`Failed to store glucose entries: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Store treatments in the mock_data table
   * @param treatments - Array of treatments to store
   * @returns Promise resolving to number of stored treatments
   */
  async storeTreatments(treatments: Treatment[]): Promise<number> {
    const { db } = await this.dbManager.connect();
    
    try {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO mock_data (type, data, timestamp)
        VALUES (?, ?, ?)
      `);
      
      let storedCount = 0;
      
      for (const treatment of treatments) {
        const timestamp = new Date(treatment.created_at).getTime();
        const record: Omit<MockDataRecord, 'id' | 'created_at'> = {
          type: 'treatment',
          data: JSON.stringify(treatment),
          timestamp
        };
        
        stmt.run(record.type, record.data, record.timestamp);
        storedCount++;
      }
      
      return storedCount;
    } catch (error) {
      throw new Error(`Failed to store treatments: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve glucose entries from storage
   * @param count - Maximum number of entries to retrieve
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of glucose entries
   */
  async getGlucoseEntries(count: number = 288, dateRange?: { start: Date; end: Date }): Promise<GlucoseEntry[]> {
    const { db } = await this.dbManager.connect();
    
    try {
      let query = `
        SELECT data FROM mock_data 
        WHERE type = 'glucose'
      `;
      const params: any[] = [];
      
      if (dateRange) {
        query += ` AND timestamp >= ? AND timestamp <= ?`;
        params.push(dateRange.start.getTime(), dateRange.end.getTime());
      }
      
      query += ` ORDER BY timestamp DESC LIMIT ?`;
      params.push(count);
      
      const stmt = db.prepare(query);
      const rows = stmt.all(...params) as { data: string }[];
      
      return rows.map(row => JSON.parse(row.data) as GlucoseEntry);
    } catch (error) {
      throw new Error(`Failed to retrieve glucose entries: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve treatments from storage
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of treatments
   */
  async getTreatments(dateRange?: { start: Date; end: Date }): Promise<Treatment[]> {
    const { db } = await this.dbManager.connect();
    
    try {
      let query = `
        SELECT data FROM mock_data 
        WHERE type = 'treatment'
      `;
      const params: any[] = [];
      
      if (dateRange) {
        query += ` AND timestamp >= ? AND timestamp <= ?`;
        params.push(dateRange.start.getTime(), dateRange.end.getTime());
      }
      
      query += ` ORDER BY timestamp DESC`;
      
      const stmt = db.prepare(query);
      const rows = stmt.all(...params) as { data: string }[];
      
      return rows.map(row => JSON.parse(row.data) as Treatment);
    } catch (error) {
      throw new Error(`Failed to retrieve treatments: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Store glucose generation configuration
   * @param config - Configuration to persist
   * @returns Promise resolving when configuration is stored
   */
  async storeGlucoseConfig(config: PersistedGlucoseConfig): Promise<void> {
    const { db } = await this.dbManager.connect();
    
    try {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO mock_data (type, data, timestamp)
        VALUES (?, ?, ?)
      `);
      
      const record: Omit<MockDataRecord, 'id' | 'created_at'> = {
        type: 'scenario_config',
        data: JSON.stringify(config),
        timestamp: Date.now()
      };
      
      stmt.run(record.type, record.data, record.timestamp);
    } catch (error) {
      throw new Error(`Failed to store glucose config: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve stored glucose generation configuration
   * @returns Promise resolving to stored configuration or null if not found
   */
  async getGlucoseConfig(): Promise<PersistedGlucoseConfig | null> {
    const { db } = await this.dbManager.connect();
    
    try {
      const stmt = db.prepare(`
        SELECT data FROM mock_data 
        WHERE type = 'scenario_config'
        ORDER BY timestamp DESC
        LIMIT 1
      `);
      
      const row = stmt.get() as { data: string } | undefined;
      
      if (!row) {
        return null;
      }
      
      return JSON.parse(row.data) as PersistedGlucoseConfig;
    } catch (error) {
      throw new Error(`Failed to retrieve glucose config: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Generate and persist realistic glucose patterns
   * @param hours - Number of hours of data to generate
   * @param scenario - Glucose pattern scenario
   * @param config - Optional configuration overrides
   * @returns Promise resolving to generated glucose entries
   */
  async generateAndPersistGlucosePattern(
    hours: number,
    scenario: GlucoseScenario,
    config?: Partial<PersistedGlucoseConfig>
  ): Promise<GlucoseEntry[]> {
    // Create configuration
    const glucoseConfig: PersistedGlucoseConfig = {
      scenario,
      baselineGlucose: 100,
      variability: 0.3,
      mealTimes: [7, 12, 18],
      treatmentEffects: true,
      lastGenerated: Date.now(),
      ...config
    };
    
    // Generate glucose data using the same logic as MockApiService
    const entries = this.generateGlucoseData(hours, 5, glucoseConfig);
    
    // Store the generated data and configuration
    await Promise.all([
      this.storeGlucoseEntries(entries),
      this.storeGlucoseConfig(glucoseConfig)
    ]);
    
    return entries;
  }

  /**
   * Generate realistic glucose data with configurable patterns
   * @param hours - Number of hours of data to generate
   * @param intervalMinutes - Minutes between readings
   * @param config - Glucose generation configuration
   * @returns Array of glucose entries
   */
  private generateGlucoseData(
    hours: number,
    intervalMinutes: number,
    config: PersistedGlucoseConfig
  ): GlucoseEntry[] {
    const entries: GlucoseEntry[] = [];
    const now = Date.now();
    const totalReadings = Math.floor((hours * 60) / intervalMinutes);
    
    let currentGlucose = config.baselineGlucose;
    let entryId = 1000;
    
    for (let i = totalReadings - 1; i >= 0; i--) {
      const timestamp = now - (i * intervalMinutes * 60 * 1000);
      const date = new Date(timestamp);
      
      // Apply scenario-specific patterns
      currentGlucose = this.applyScenarioPattern(currentGlucose, date, config);
      
      // Add natural variability
      currentGlucose += this.generateNoise(config.variability);
      
      // Ensure glucose stays within realistic bounds
      currentGlucose = Math.max(40, Math.min(400, currentGlucose));
      
      // Calculate trend based on recent changes
      const previousGlucose = entries.length > 0 ? entries[entries.length - 1].sgv : currentGlucose;
      const trend = this.calculateTrend(currentGlucose, previousGlucose);
      
      const entry: GlucoseEntry = {
        _id: `mock_persisted_${entryId++}`,
        sgv: Math.round(currentGlucose),
        date: timestamp,
        dateString: date.toISOString(),
        trend: trend,
        direction: this.getTrendDirection(trend),
        device: 'MockCGM-Persisted',
        type: 'sgv'
      };
      
      entries.push(entry);
    }
    
    return entries.reverse(); // Return newest first
  }

  /**
   * Apply scenario-specific glucose patterns
   */
  private applyScenarioPattern(
    currentGlucose: number,
    date: Date,
    config: PersistedGlucoseConfig
  ): number {
    const hour = date.getHours();
    const minute = date.getMinutes();
    
    switch (config.scenario) {
      case GlucoseScenario.STABLE:
        return this.applyStablePattern(currentGlucose, config);
        
      case GlucoseScenario.VARIABLE:
        return this.applyVariablePattern(currentGlucose, hour, minute, config);
        
      case GlucoseScenario.HYPOGLYCEMIC:
        return this.applyHypoglycemicPattern(currentGlucose, hour, config);
        
      case GlucoseScenario.DAWN_PHENOMENON:
        return this.applyDawnPhenomenonPattern(currentGlucose, hour, config);
        
      case GlucoseScenario.POST_MEAL_SPIKES:
        return this.applyPostMealSpikesPattern(currentGlucose, hour, minute, config);
        
      default:
        return currentGlucose;
    }
  }

  private applyStablePattern(currentGlucose: number, config: PersistedGlucoseConfig): number {
    const target = config.baselineGlucose;
    const drift = (target - currentGlucose) * 0.1;
    return currentGlucose + drift;
  }

  private applyVariablePattern(
    currentGlucose: number,
    hour: number,
    minute: number,
    config: PersistedGlucoseConfig
  ): number {
    let adjustment = 0;
    
    // Check for meal times and create post-meal spikes
    for (const mealTime of config.mealTimes) {
      const timeSinceMeal = (hour - mealTime) + (minute / 60);
      
      if (timeSinceMeal >= 0 && timeSinceMeal <= 3) {
        const spikeIntensity = 60 * config.variability;
        const curve = Math.exp(-Math.pow(timeSinceMeal - 1.2, 2) / 0.8);
        adjustment += spikeIntensity * curve;
      }
    }
    
    // Add circadian rhythm effects
    const circadianEffect = 10 * Math.sin((hour - 6) * Math.PI / 12);
    adjustment += circadianEffect;
    
    return currentGlucose + adjustment * 0.1;
  }

  private applyHypoglycemicPattern(
    currentGlucose: number,
    hour: number,
    config: PersistedGlucoseConfig
  ): number {
    // Create low episodes occasionally
    const lowEpisodeChance = 0.02;
    
    if (Math.random() < lowEpisodeChance && currentGlucose > 80) {
      return currentGlucose - 15;
    }
    
    if (currentGlucose < 70) {
      return currentGlucose + 5 + Math.random() * 10;
    }
    
    return this.applyVariablePattern(currentGlucose, hour, 0, config);
  }

  private applyDawnPhenomenonPattern(
    currentGlucose: number,
    hour: number,
    config: PersistedGlucoseConfig
  ): number {
    let adjustment = 0;
    
    if (hour >= 4 && hour <= 8) {
      const dawnIntensity = 40 * config.variability;
      const curve = Math.sin((hour - 4) * Math.PI / 4);
      adjustment = dawnIntensity * curve;
    }
    
    return currentGlucose + adjustment * 0.1;
  }

  private applyPostMealSpikesPattern(
    currentGlucose: number,
    hour: number,
    minute: number,
    config: PersistedGlucoseConfig
  ): number {
    let adjustment = 0;
    
    for (const mealTime of config.mealTimes) {
      const timeSinceMeal = (hour - mealTime) + (minute / 60);
      
      if (timeSinceMeal >= 0 && timeSinceMeal <= 4) {
        const spikeIntensity = 100 * config.variability;
        const curve = Math.exp(-Math.pow(timeSinceMeal - 1.5, 2) / 1.2);
        adjustment += spikeIntensity * curve;
      }
    }
    
    return currentGlucose + adjustment * 0.15;
  }

  private generateNoise(variability: number): number {
    const stdDev = 5 * variability;
    return this.gaussianRandom() * stdDev;
  }

  private gaussianRandom(): number {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  private calculateTrend(current: number, previous: number): number {
    const change = current - previous;
    
    if (change > 6) return 2;      // DoubleUp
    if (change > 3) return 1;      // SingleUp
    if (change < -6) return -2;    // DoubleDown
    if (change < -3) return -1;    // SingleDown
    return 0;                      // Flat
  }

  private getTrendDirection(trend: number): string {
    switch (trend) {
      case 2: return 'DoubleUp';
      case 1: return 'SingleUp';
      case 0: return 'Flat';
      case -1: return 'SingleDown';
      case -2: return 'DoubleDown';
      default: return 'Flat';
    }
  }

  /**
   * Simulate treatment effects on stored glucose data
   * @param treatment - Treatment that affects glucose
   * @returns Promise resolving when effects are applied
   */
  async simulateTreatmentEffect(treatment: Treatment): Promise<void> {
    const treatmentTime = new Date(treatment.created_at).getTime();
    
    // Get recent glucose entries that might be affected
    const recentEntries = await this.getGlucoseEntries(100, {
      start: new Date(treatmentTime),
      end: new Date(treatmentTime + 6 * 60 * 60 * 1000) // 6 hours after treatment
    });
    
    // Apply treatment effects
    const modifiedEntries = recentEntries.map(entry => {
      const timeSinceTreatment = (entry.date - treatmentTime) / (60 * 60 * 1000); // hours
      
      if (timeSinceTreatment > 0) {
        let adjustment = 0;
        
        switch (treatment.eventType) {
          case 'Sensor Change':
            if (timeSinceTreatment < 2) {
              adjustment = Math.random() * 20 - 10; // ±10 mg/dL variation
            }
            break;
            
          case 'Site Change':
            if (timeSinceTreatment < 4) {
              adjustment = Math.random() * 15 - 5; // Slight increase tendency
            }
            break;
        }
        
        if (adjustment !== 0) {
          const newSgv = Math.max(40, Math.min(400, Math.round(entry.sgv + adjustment)));
          return { ...entry, sgv: newSgv };
        }
      }
      
      return entry;
    });
    
    // Store the modified entries
    if (modifiedEntries.length > 0) {
      await this.storeGlucoseEntries(modifiedEntries);
    }
  }

  /**
   * Clear all mock data from storage
   * @returns Promise resolving when data is cleared
   */
  async clearAllMockData(): Promise<void> {
    const { db } = await this.dbManager.connect();
    
    try {
      const stmt = db.prepare('DELETE FROM mock_data');
      stmt.run();
    } catch (error) {
      throw new Error(`Failed to clear mock data: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get statistics about stored mock data
   * @returns Promise resolving to data statistics
   */
  async getDataStatistics(): Promise<{
    glucoseEntries: number;
    treatments: number;
    oldestEntry: Date | null;
    newestEntry: Date | null;
    scenarios: string[];
  }> {
    const { db } = await this.dbManager.connect();
    
    try {
      // Count glucose entries
      const glucoseCount = db.prepare(`
        SELECT COUNT(*) as count FROM mock_data WHERE type = 'glucose'
      `).get() as { count: number };
      
      // Count treatments
      const treatmentCount = db.prepare(`
        SELECT COUNT(*) as count FROM mock_data WHERE type = 'treatment'
      `).get() as { count: number };
      
      // Get timestamp range
      const timestampRange = db.prepare(`
        SELECT MIN(timestamp) as oldest, MAX(timestamp) as newest 
        FROM mock_data 
        WHERE type IN ('glucose', 'treatment')
      `).get() as { oldest: number | null; newest: number | null };
      
      // Get unique scenarios
      const scenarioRows = db.prepare(`
        SELECT DISTINCT data FROM mock_data WHERE type = 'scenario_config'
      `).all() as { data: string }[];
      
      const scenarios = scenarioRows.map(row => {
        try {
          const config = JSON.parse(row.data) as PersistedGlucoseConfig;
          return config.scenario;
        } catch {
          return 'unknown';
        }
      });
      
      return {
        glucoseEntries: glucoseCount.count,
        treatments: treatmentCount.count,
        oldestEntry: timestampRange.oldest ? new Date(timestampRange.oldest) : null,
        newestEntry: timestampRange.newest ? new Date(timestampRange.newest) : null,
        scenarios: [...new Set(scenarios)]
      };
    } catch (error) {
      throw new Error(`Failed to get data statistics: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}