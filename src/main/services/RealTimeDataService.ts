/**
 * RealTimeDataService for handling automatic data refresh and smart polling
 * Implements configurable intervals and adapts to data freshness
 * Requirements: 1.3, 5.6 - Real-time updates and periodic data fetching
 */

import { EventEmitter } from 'events';
import { SyncManager } from './SyncManager';
import { DataStore } from '../store/DataStore';
import { SettingsManager } from './SettingsManager';
import { GlucoseEntry, Treatment } from '../../shared/types';

/**
 * Data refresh configuration
 */
export interface DataRefreshConfig {
  baseInterval: number; // Base polling interval in milliseconds
  maxInterval: number; // Maximum polling interval in milliseconds
  minInterval: number; // Minimum polling interval in milliseconds
  adaptivePolling: boolean; // Enable adaptive polling based on data freshness
  dataFreshnessThreshold: number; // Minutes - if data is older, increase polling frequency
  backoffMultiplier: number; // Multiplier for backing off when data is fresh
  maxBackoffSteps: number; // Maximum number of backoff steps
}

/**
 * Default configuration
 */
const DEFAULT_CONFIG: DataRefreshConfig = {
  baseInterval: 5 * 60 * 1000, // 5 minutes
  maxInterval: 15 * 60 * 1000, // 15 minutes
  minInterval: 1 * 60 * 1000, // 1 minute
  adaptivePolling: true,
  dataFreshnessThreshold: 10, // 10 minutes
  backoffMultiplier: 1.5,
  maxBackoffSteps: 3
};

/**
 * Data update event interface
 */
export interface DataUpdateEvent {
  type: 'glucose' | 'treatments' | 'sync_status';
  data: GlucoseEntry[] | Treatment[] | any;
  timestamp: number;
  isNewData: boolean;
}

/**
 * RealTimeDataService class
 */
export class RealTimeDataService extends EventEmitter {
  private static instance: RealTimeDataService;
  private config: DataRefreshConfig;
  private syncManager: SyncManager;
  private dataStore: DataStore;
  private settingsManager: SettingsManager;
  
  private refreshTimer: NodeJS.Timeout | null = null;
  private currentInterval: number;
  private backoffSteps: number = 0;
  private isRunning: boolean = false;
  private lastDataTimestamp: number = 0;
  private lastGlucoseCount: number = 0;
  private lastTreatmentCount: number = 0;

  private constructor() {
    super();
    this.config = { ...DEFAULT_CONFIG };
    this.currentInterval = this.config.baseInterval;
    this.syncManager = SyncManager.getInstance();
    this.dataStore = new DataStore();
    this.settingsManager = SettingsManager.getInstance();
  }

  public static getInstance(): RealTimeDataService {
    if (!RealTimeDataService.instance) {
      RealTimeDataService.instance = new RealTimeDataService();
    }
    return RealTimeDataService.instance;
  }

  // For testing purposes
  public static resetInstance(): void {
    if (RealTimeDataService.instance) {
      RealTimeDataService.instance.stop();
      RealTimeDataService.instance = null as any;
    }
  }

  /**
   * Initialize the service
   */
  public async initialize(): Promise<void> {
    await this.dataStore.initialize();
    await this.loadConfigFromSettings();
    console.log('RealTimeDataService initialized');
  }

  /**
   * Load configuration from settings
   */
  private async loadConfigFromSettings(): Promise<void> {
    try {
      const syncInterval = await this.settingsManager.getSyncInterval();
      if (syncInterval > 0) {
        this.config.baseInterval = syncInterval * 60 * 1000;
        this.currentInterval = this.config.baseInterval;
      }
    } catch (error) {
      console.warn('Failed to load sync interval from settings, using default');
    }
  }

  /**
   * Start automatic data refresh
   * Requirements: 1.3 - Real-time UI updates when new data arrives
   */
  public start(): void {
    if (this.isRunning) {
      console.log('RealTimeDataService already running');
      return;
    }

    this.isRunning = true;
    this.scheduleNextRefresh();
    console.log(`RealTimeDataService started with ${this.currentInterval / 1000}s interval`);
  }

  /**
   * Stop automatic data refresh
   */
  public stop(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.isRunning = false;
    console.log('RealTimeDataService stopped');
  }

  /**
   * Schedule the next data refresh
   */
  private scheduleNextRefresh(): void {
    if (!this.isRunning) return;

    this.refreshTimer = setTimeout(async () => {
      try {
        await this.performDataRefresh();
        
        if (this.config.adaptivePolling) {
          this.adjustPollingInterval();
        }
        
        this.scheduleNextRefresh();
      } catch (error) {
        console.error('Data refresh failed:', error);
        // Continue polling even if refresh fails
        this.scheduleNextRefresh();
      }
    }, this.currentInterval);
  }

  /**
   * Perform data refresh and check for updates
   * Requirements: 5.6 - Periodic data fetching with configurable intervals
   */
  private async performDataRefresh(): Promise<void> {
    try {
      // Get current data counts for comparison
      const currentGlucoseEntries = await this.dataStore.getEntries(
        { start: new Date(Date.now() - 24 * 60 * 60 * 1000), end: new Date() }
      );
      const currentTreatments = await this.dataStore.getTreatments();

      // Perform sync to get latest data
      const syncResult = await this.syncManager.syncData();
      
      // Check for new glucose data
      if (syncResult.entriesSynced > 0) {
        const newGlucoseEntries = await this.dataStore.getEntries(
          { start: new Date(Date.now() - 24 * 60 * 60 * 1000), end: new Date() }
        );
        
        const hasNewGlucoseData = newGlucoseEntries.length > currentGlucoseEntries.length;
        
        this.emit('dataUpdate', {
          type: 'glucose',
          data: newGlucoseEntries,
          timestamp: Date.now(),
          isNewData: hasNewGlucoseData
        } as DataUpdateEvent);

        if (hasNewGlucoseData) {
          this.lastDataTimestamp = Date.now();
          this.resetBackoff();
        }
      }

      // Check for new treatment data
      if (syncResult.treatmentsSynced > 0) {
        const newTreatments = await this.dataStore.getTreatments();
        
        const hasNewTreatmentData = newTreatments.length > currentTreatments.length;
        
        this.emit('dataUpdate', {
          type: 'treatments',
          data: newTreatments,
          timestamp: Date.now(),
          isNewData: hasNewTreatmentData
        } as DataUpdateEvent);
      }

      // Emit sync status update
      const syncStatus = this.syncManager.getSyncStatus();
      this.emit('dataUpdate', {
        type: 'sync_status',
        data: syncStatus,
        timestamp: Date.now(),
        isNewData: true
      } as DataUpdateEvent);

    } catch (error) {
      console.error('Failed to refresh data:', error);
      throw error;
    }
  }

  /**
   * Adjust polling interval based on data freshness
   * Requirements: 5.6 - Smart polling that adapts to data freshness
   */
  private adjustPollingInterval(): void {
    if (!this.config.adaptivePolling) return;

    const now = Date.now();
    const timeSinceLastData = now - this.lastDataTimestamp;
    const freshnessThresholdMs = this.config.dataFreshnessThreshold * 60 * 1000;

    if (timeSinceLastData > freshnessThresholdMs) {
      // Data is stale, increase polling frequency (decrease interval)
      this.currentInterval = Math.max(
        this.config.minInterval,
        this.currentInterval / this.config.backoffMultiplier
      );
      console.log(`Data is stale, increasing polling frequency to ${this.currentInterval / 1000}s`);
    } else {
      // Data is fresh, we can back off (increase interval)
      if (this.backoffSteps < this.config.maxBackoffSteps) {
        this.currentInterval = Math.min(
          this.config.maxInterval,
          this.currentInterval * this.config.backoffMultiplier
        );
        this.backoffSteps++;
        console.log(`Data is fresh, backing off to ${this.currentInterval / 1000}s (step ${this.backoffSteps})`);
      }
    }
  }

  /**
   * Reset backoff when new data is received
   */
  private resetBackoff(): void {
    this.backoffSteps = 0;
    this.currentInterval = this.config.baseInterval;
  }

  /**
   * Force immediate data refresh
   */
  public async forceRefresh(): Promise<void> {
    console.log('Force refresh requested');
    await this.performDataRefresh();
    this.resetBackoff();
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<DataRefreshConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Reset interval to new base if it changed
    if (newConfig.baseInterval) {
      this.currentInterval = newConfig.baseInterval;
      this.resetBackoff();
    }

    console.log('RealTimeDataService configuration updated:', this.config);
  }

  /**
   * Get current configuration
   */
  public getConfig(): DataRefreshConfig {
    return { ...this.config };
  }

  /**
   * Get current status
   */
  public getStatus(): {
    isRunning: boolean;
    currentInterval: number;
    backoffSteps: number;
    lastDataTimestamp: number;
    nextRefreshIn: number;
  } {
    const nextRefreshIn = this.refreshTimer ? this.currentInterval : 0;
    
    return {
      isRunning: this.isRunning,
      currentInterval: this.currentInterval,
      backoffSteps: this.backoffSteps,
      lastDataTimestamp: this.lastDataTimestamp,
      nextRefreshIn
    };
  }

  /**
   * Set data freshness threshold for adaptive polling
   */
  public setDataFreshnessThreshold(minutes: number): void {
    this.config.dataFreshnessThreshold = minutes;
  }

  /**
   * Enable or disable adaptive polling
   */
  public setAdaptivePolling(enabled: boolean): void {
    this.config.adaptivePolling = enabled;
    if (!enabled) {
      this.resetBackoff();
    }
  }

  /**
   * Shutdown the service
   */
  public shutdown(): void {
    this.stop();
    this.removeAllListeners();
    console.log('RealTimeDataService shutdown complete');
  }
}