/**
 * MockApiService for development and testing
 * Provides realistic glucose data generation without requiring a real Nightscout instance
 * Requirements: Development support - Enable offline development with realistic data patterns
 */

import { GlucoseEntry, Treatment, ConnectionStatus } from '../../shared/types';

/**
 * Mock Nightscout server status response
 */
interface MockNightscoutStatus {
  status: string;
  name: string;
  version: string;
  serverTime: string;
  apiEnabled: boolean;
  careportalEnabled: boolean;
  boluscalcEnabled: boolean;
  head: string;
  settings: {
    units: string;
    timeFormat: number;
    nightMode: boolean;
    editMode: boolean;
    showRawbg: string;
    customTitle: string;
    theme: string;
  };
  extendedSettings: Record<string, any>;
}

/**
 * Glucose pattern scenarios for testing different conditions
 */
export enum GlucoseScenario {
  STABLE = 'stable',           // Minimal variation, steady levels
  VARIABLE = 'variable',       // Normal daily variations with meals
  HYPOGLYCEMIC = 'hypoglycemic', // Includes low glucose episodes
  DAWN_PHENOMENON = 'dawn',    // Early morning glucose rise
  POST_MEAL_SPIKES = 'spikes'  // Pronounced post-meal glucose spikes
}

/**
 * Configuration for glucose data generation
 */
interface GlucoseGenerationConfig {
  scenario: GlucoseScenario;
  baselineGlucose: number;     // mg/dL
  variability: number;         // 0-1 scale
  mealTimes: number[];         // Hours of day for meals
  treatmentEffects: boolean;   // Whether treatments affect glucose
}

/**
 * MockApiService class that mirrors the real ApiService interface
 * Generates realistic glucose data patterns for development and testing
 */
export class MockApiService {
  private generatedEntries: GlucoseEntry[] = [];
  private generatedTreatments: Treatment[] = [];
  private config: GlucoseGenerationConfig;
  private lastEntryId = 1000;
  private lastTreatmentId = 2000;

  /**
   * Initialize MockApiService with default configuration
   * @param baseUrl - Ignored in mock service
   * @param apiSecret - Ignored in mock service
   */
  constructor(_baseUrl?: string, _apiSecret?: string) {
    // Default configuration for realistic glucose patterns
    this.config = {
      scenario: GlucoseScenario.VARIABLE,
      baselineGlucose: 100, // mg/dL
      variability: 0.3,
      mealTimes: [7, 12, 18], // 7 AM, 12 PM, 6 PM
      treatmentEffects: true
    };

    // Generate initial data set (last 48 hours)
    this.generateInitialData();
  }

  /**
   * Generate initial glucose and treatment data for the last 48 hours
   */
  private generateInitialData(): void {
    const now = Date.now();
    const hoursBack = 48;
    const intervalMinutes = 5; // CGM readings every 5 minutes
    
    // Generate glucose entries
    this.generatedEntries = this.generateGlucoseData(hoursBack, intervalMinutes);
    
    // Generate some sample treatments
    this.generatedTreatments = this.generateSampleTreatments(hoursBack);
  }

  /**
   * Generate realistic glucose data with configurable patterns
   * @param hours - Number of hours of data to generate
   * @param intervalMinutes - Minutes between readings
   * @returns Array of glucose entries
   */
  generateRealisticGlucoseData(hours: number, intervalMinutes: number = 5): GlucoseEntry[] {
    return this.generateGlucoseData(hours, intervalMinutes);
  }

  /**
   * Internal method to generate glucose data based on current configuration
   */
  private generateGlucoseData(hours: number, intervalMinutes: number): GlucoseEntry[] {
    const entries: GlucoseEntry[] = [];
    const now = Date.now();
    const totalReadings = Math.floor((hours * 60) / intervalMinutes);
    
    let currentGlucose = this.config.baselineGlucose;
    let trend = 0; // Start with flat trend
    
    for (let i = totalReadings - 1; i >= 0; i--) {
      const timestamp = now - (i * intervalMinutes * 60 * 1000);
      const date = new Date(timestamp);
      
      // Apply scenario-specific patterns
      currentGlucose = this.applyScenarioPattern(currentGlucose, date, i, totalReadings);
      
      // Add natural variability
      currentGlucose += this.generateNoise();
      
      // Ensure glucose stays within realistic bounds
      currentGlucose = Math.max(40, Math.min(400, currentGlucose));
      
      // Calculate trend based on recent changes
      const previousGlucose = entries.length > 0 ? entries[entries.length - 1].sgv : currentGlucose;
      trend = this.calculateTrend(currentGlucose, previousGlucose);
      
      const entry: GlucoseEntry = {
        _id: `mock_${this.lastEntryId++}`,
        sgv: Math.round(currentGlucose),
        date: timestamp,
        dateString: date.toISOString(),
        trend: trend,
        direction: this.getTrendDirection(trend),
        device: 'MockCGM',
        type: 'sgv'
      };
      
      entries.push(entry);
    }
    
    return entries.reverse(); // Return newest first
  }

  /**
   * Apply scenario-specific glucose patterns
   */
  private applyScenarioPattern(currentGlucose: number, date: Date, index: number, total: number): number {
    const hour = date.getHours();
    const minute = date.getMinutes();
    
    switch (this.config.scenario) {
      case GlucoseScenario.STABLE:
        return this.applyStablePattern(currentGlucose);
        
      case GlucoseScenario.VARIABLE:
        return this.applyVariablePattern(currentGlucose, hour, minute);
        
      case GlucoseScenario.HYPOGLYCEMIC:
        return this.applyHypoglycemicPattern(currentGlucose, hour, index, total);
        
      case GlucoseScenario.DAWN_PHENOMENON:
        return this.applyDawnPhenomenonPattern(currentGlucose, hour);
        
      case GlucoseScenario.POST_MEAL_SPIKES:
        return this.applyPostMealSpikesPattern(currentGlucose, hour, minute);
        
      default:
        return currentGlucose;
    }
  }

  /**
   * Stable glucose pattern with minimal variation
   */
  private applyStablePattern(currentGlucose: number): number {
    const target = this.config.baselineGlucose;
    const drift = (target - currentGlucose) * 0.1;
    return currentGlucose + drift;
  }

  /**
   * Variable glucose pattern with meal effects
   */
  private applyVariablePattern(currentGlucose: number, hour: number, minute: number): number {
    let adjustment = 0;
    
    // Check for meal times and create post-meal spikes
    for (const mealTime of this.config.mealTimes) {
      const timeSinceMeal = (hour - mealTime) + (minute / 60);
      
      if (timeSinceMeal >= 0 && timeSinceMeal <= 3) {
        // Post-meal spike curve (peaks at 1-1.5 hours, returns to baseline by 3 hours)
        const spikeIntensity = 60 * this.config.variability;
        const curve = Math.exp(-Math.pow(timeSinceMeal - 1.2, 2) / 0.8);
        adjustment += spikeIntensity * curve;
      }
    }
    
    // Add circadian rhythm effects
    const circadianEffect = 10 * Math.sin((hour - 6) * Math.PI / 12);
    adjustment += circadianEffect;
    
    return currentGlucose + adjustment * 0.1;
  }

  /**
   * Hypoglycemic pattern with occasional low episodes
   */
  private applyHypoglycemicPattern(currentGlucose: number, hour: number, _index: number, _total: number): number {
    // Create low episodes occasionally
    const lowEpisodeChance = 0.02; // 2% chance per reading
    
    if (Math.random() < lowEpisodeChance && currentGlucose > 80) {
      // Start a gradual decline toward hypoglycemia
      return currentGlucose - 15;
    }
    
    // If already low, gradually recover
    if (currentGlucose < 70) {
      return currentGlucose + 5 + Math.random() * 10;
    }
    
    // Otherwise apply normal variable pattern
    return this.applyVariablePattern(currentGlucose, hour, 0);
  }

  /**
   * Dawn phenomenon pattern with early morning glucose rise
   */
  private applyDawnPhenomenonPattern(currentGlucose: number, hour: number): number {
    let adjustment = 0;
    
    // Dawn phenomenon typically occurs between 4-8 AM
    if (hour >= 4 && hour <= 8) {
      const dawnIntensity = 40 * this.config.variability;
      const curve = Math.sin((hour - 4) * Math.PI / 4);
      adjustment = dawnIntensity * curve;
    }
    
    return currentGlucose + adjustment * 0.1;
  }

  /**
   * Post-meal spikes pattern with pronounced glucose rises
   */
  private applyPostMealSpikesPattern(currentGlucose: number, hour: number, minute: number): number {
    let adjustment = 0;
    
    for (const mealTime of this.config.mealTimes) {
      const timeSinceMeal = (hour - mealTime) + (minute / 60);
      
      if (timeSinceMeal >= 0 && timeSinceMeal <= 4) {
        // More pronounced spikes than variable pattern
        const spikeIntensity = 100 * this.config.variability;
        const curve = Math.exp(-Math.pow(timeSinceMeal - 1.5, 2) / 1.2);
        adjustment += spikeIntensity * curve;
      }
    }
    
    return currentGlucose + adjustment * 0.15;
  }

  /**
   * Generate random noise for natural glucose variation
   */
  private generateNoise(): number {
    // Gaussian noise with mean 0 and configurable standard deviation
    const stdDev = 5 * this.config.variability;
    return this.gaussianRandom() * stdDev;
  }

  /**
   * Generate Gaussian random number using Box-Muller transform
   */
  private gaussianRandom(): number {
    let u = 0, v = 0;
    while (u === 0) u = Math.random(); // Converting [0,1) to (0,1)
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  /**
   * Calculate trend value based on glucose change
   */
  private calculateTrend(current: number, previous: number): number {
    const change = current - previous;
    
    if (change > 3) return 1;      // SingleUp
    if (change > 6) return 2;      // DoubleUp
    if (change < -3) return -1;    // SingleDown
    if (change < -6) return -2;    // DoubleDown
    return 0;                      // Flat
  }

  /**
   * Get trend direction string from trend value
   */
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
   * Generate sample treatments for testing
   */
  private generateSampleTreatments(hours: number): Treatment[] {
    const treatments: Treatment[] = [];
    const now = Date.now();
    
    // Generate some sensor changes (every 10-14 days)
    const sensorChangeInterval = 12 * 24 * 60 * 60 * 1000; // 12 days in ms
    if (hours * 60 * 60 * 1000 > sensorChangeInterval) {
      const sensorChangeTime = now - (10 * 24 * 60 * 60 * 1000); // 10 days ago
      treatments.push({
        _id: `mock_treatment_${this.lastTreatmentId++}`,
        eventType: 'Sensor Change',
        created_at: new Date(sensorChangeTime).toISOString(),
        enteredBy: 'MockUser',
        notes: 'Routine sensor change',
        synced: true
      });
    }
    
    // Generate some infusion set changes (every 3-4 days)
    const infusionChangeInterval = 3.5 * 24 * 60 * 60 * 1000; // 3.5 days in ms
    let lastInfusionChange = now - (2 * 24 * 60 * 60 * 1000); // 2 days ago
    
    while (now - lastInfusionChange < hours * 60 * 60 * 1000) {
      treatments.push({
        _id: `mock_treatment_${this.lastTreatmentId++}`,
        eventType: 'Site Change',
        created_at: new Date(lastInfusionChange).toISOString(),
        enteredBy: 'MockUser',
        notes: 'Infusion set change',
        synced: true
      });
      
      lastInfusionChange -= infusionChangeInterval;
    }
    
    return treatments.sort((a, b) => 
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }  /*
*
   * Retrieve glucose entries (mirrors ApiService.getEntries)
   * @param count - Number of entries to retrieve (default: 288 for 24 hours)
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of glucose entries
   */
  async getEntries(count: number = 288, dateRange?: { start: Date; end: Date }): Promise<GlucoseEntry[]> {
    // Simulate network delay
    await this.simulateNetworkDelay();
    
    let entries = [...this.generatedEntries];
    
    // Apply date range filter if provided
    if (dateRange) {
      entries = entries.filter(entry => {
        const entryDate = new Date(entry.date);
        return entryDate >= dateRange.start && entryDate <= dateRange.end;
      });
    }
    
    // Limit to requested count
    entries = entries.slice(0, count);
    
    // Ensure we have enough data - generate more if needed
    if (entries.length < count && !dateRange) {
      const additionalHours = Math.ceil((count - entries.length) * 5 / 60); // 5 min intervals
      const additionalEntries = this.generateGlucoseData(additionalHours, 5);
      
      // Merge and sort
      entries = [...additionalEntries, ...entries]
        .sort((a, b) => b.date - a.date)
        .slice(0, count);
      
      // Update our stored entries
      this.generatedEntries = entries;
    }
    
    return entries;
  }

  /**
   * Retrieve treatments (mirrors ApiService.getTreatments)
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of treatments
   */
  async getTreatments(dateRange?: { start: Date; end: Date }): Promise<Treatment[]> {
    // Simulate network delay
    await this.simulateNetworkDelay();
    
    let treatments = [...this.generatedTreatments];
    
    // Apply date range filter if provided
    if (dateRange) {
      treatments = treatments.filter(treatment => {
        const treatmentDate = new Date(treatment.created_at);
        return treatmentDate >= dateRange.start && treatmentDate <= dateRange.end;
      });
    }
    
    return treatments;
  }

  /**
   * Post a new treatment (mirrors ApiService.postTreatment)
   * @param treatment - Treatment data to post
   * @returns Promise resolving to created treatment with server-assigned ID
   */
  async postTreatment(treatment: Omit<Treatment, '_id' | 'synced'>): Promise<Treatment> {
    // Simulate network delay
    await this.simulateNetworkDelay();
    
    // Validate required fields
    if (!treatment.eventType || !treatment.created_at) {
      throw new Error('Treatment must have eventType and created_at fields');
    }
    
    // Create treatment with mock ID
    const createdTreatment: Treatment = {
      ...treatment,
      _id: `mock_treatment_${this.lastTreatmentId++}`,
      synced: true
    };
    
    // Add to our stored treatments
    this.generatedTreatments.unshift(createdTreatment);
    
    // If treatment affects glucose and we have that enabled, simulate the effect
    if (this.config.treatmentEffects) {
      this.simulateTreatmentEffect(createdTreatment);
    }
    
    return createdTreatment;
  }

  /**
   * Validate connection (mirrors ApiService.validateConnection)
   * Always returns successful connection for mock service
   * @returns Promise resolving to connection status
   */
  async validateConnection(): Promise<ConnectionStatus> {
    // Simulate network delay
    await this.simulateNetworkDelay();
    
    return {
      isConnected: true,
      lastSync: Date.now(),
      serverInfo: {
        version: '15.0.0-mock',
        apiEnabled: true
      }
    };
  }

  /**
   * Get server status (mirrors ApiService.getServerStatus)
   * @returns Promise resolving to mock server status
   */
  async getServerStatus(): Promise<MockNightscoutStatus> {
    // Simulate network delay
    await this.simulateNetworkDelay();
    
    return {
      status: 'ok',
      name: 'Mock Nightscout Server',
      version: '15.0.0-mock',
      serverTime: new Date().toISOString(),
      apiEnabled: true,
      careportalEnabled: true,
      boluscalcEnabled: true,
      head: 'mock-head-hash',
      settings: {
        units: 'mg/dl',
        timeFormat: 12,
        nightMode: false,
        editMode: true,
        showRawbg: 'never',
        customTitle: 'Mock Nightscout',
        theme: 'default'
      },
      extendedSettings: {
        mockMode: true,
        scenario: this.config.scenario
      }
    };
  }

  /**
   * Test authentication (mirrors ApiService.testAuthentication)
   * Always returns true for mock service
   * @returns Promise resolving to true
   */
  async testAuthentication(): Promise<boolean> {
    await this.simulateNetworkDelay();
    return true;
  }

  /**
   * Update credentials (mirrors ApiService.updateCredentials)
   * No-op for mock service
   * @param baseUrl - Ignored
   * @param apiSecret - Ignored
   */
  updateCredentials(_baseUrl: string, _apiSecret: string): void {
    // No-op for mock service
  }

  /**
   * Get base URL (mirrors ApiService.getBaseUrl)
   * @returns Mock base URL
   */
  getBaseUrl(): string {
    return 'https://mock.nightscout.local';
  }

  /**
   * Check if API secret is configured (mirrors ApiService.hasApiSecret)
   * Always returns true for mock service
   * @returns True
   */
  hasApiSecret(): boolean {
    return true;
  }

  /**
   * Get user-friendly error message (mirrors ApiService.getUserErrorMessage)
   * @param error - Error to get message for
   * @returns User-friendly error message
   */
  getUserErrorMessage(error: Error): string {
    return `Mock API Error: ${error.message}`;
  }

  /**
   * Get technical error message (mirrors ApiService.getTechnicalErrorMessage)
   * @param error - Error to get message for
   * @returns Technical error message
   */
  getTechnicalErrorMessage(error: Error): string {
    return `Mock API Technical Error: ${error.message}\nStack: ${error.stack}`;
  }

  /**
   * Get connection status (mirrors ApiService.getConnectionStatus)
   * @param error - Optional error to analyze
   * @returns Connection status information
   */
  getConnectionStatus(error?: Error): {
    isConnected: boolean;
    status: string;
    canRetry: boolean;
    nextRetryIn?: number;
  } {
    if (error) {
      return {
        isConnected: false,
        status: `Mock API Error: ${error.message}`,
        canRetry: true,
        nextRetryIn: 5000 // 5 seconds
      };
    }
    
    return {
      isConnected: true,
      status: 'Connected to Mock API',
      canRetry: false
    };
  }

  /**
   * Update retry options (mirrors ApiService.updateRetryOptions)
   * No-op for mock service
   * @param options - Ignored
   */
  updateRetryOptions(_options: {
    maxRetries?: number;
    baseDelay?: number;
    maxDelay?: number;
    backoffFactor?: number;
  }): void {
    // No-op for mock service
  }

  // Mock-specific methods for configuration and testing

  /**
   * Configure glucose generation scenario
   * @param scenario - Glucose pattern scenario
   */
  setScenario(scenario: GlucoseScenario): void {
    this.config.scenario = scenario;
    // Regenerate data with new scenario
    this.generateInitialData();
  }

  /**
   * Update glucose generation configuration
   * @param config - Partial configuration to update
   */
  updateConfig(config: Partial<GlucoseGenerationConfig>): void {
    this.config = { ...this.config, ...config };
    // Regenerate data with new configuration
    this.generateInitialData();
  }

  /**
   * Get current configuration
   * @returns Current glucose generation configuration
   */
  getConfig(): GlucoseGenerationConfig {
    return { ...this.config };
  }

  /**
   * Clear all generated data and regenerate
   */
  resetData(): void {
    this.generatedEntries = [];
    this.generatedTreatments = [];
    this.generateInitialData();
  }

  /**
   * Add a specific glucose entry for testing
   * @param entry - Glucose entry to add
   */
  addGlucoseEntry(entry: Omit<GlucoseEntry, '_id'>): GlucoseEntry {
    const newEntry: GlucoseEntry = {
      ...entry,
      _id: `mock_${this.lastEntryId++}`
    };
    
    this.generatedEntries.unshift(newEntry);
    this.generatedEntries.sort((a, b) => b.date - a.date);
    
    return newEntry;
  }

  /**
   * Simulate network delay for realistic API behavior
   */
  private async simulateNetworkDelay(): Promise<void> {
    const delay = 100 + Math.random() * 300; // 100-400ms delay
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  /**
   * Simulate treatment effects on glucose levels
   * @param treatment - Treatment that was added
   */
  private simulateTreatmentEffect(treatment: Treatment): void {
    // This is a simplified simulation - in reality, treatment effects are complex
    const treatmentTime = new Date(treatment.created_at).getTime();
    
    // Find entries after the treatment time and apply effects
    this.generatedEntries.forEach(entry => {
      if (entry.date > treatmentTime) {
        const timeSinceTreatment = (entry.date - treatmentTime) / (60 * 60 * 1000); // hours
        
        // Apply different effects based on treatment type
        switch (treatment.eventType) {
          case 'Sensor Change':
            // Sensor changes might cause temporary reading variations
            if (timeSinceTreatment < 2) {
              entry.sgv += Math.random() * 20 - 10; // ±10 mg/dL variation
            }
            break;
            
          case 'Site Change':
            // Site changes might affect insulin absorption temporarily
            if (timeSinceTreatment < 4) {
              entry.sgv += Math.random() * 15 - 5; // Slight increase tendency
            }
            break;
        }
        
        // Ensure glucose stays within bounds
        entry.sgv = Math.max(40, Math.min(400, Math.round(entry.sgv)));
      }
    });
  }
}