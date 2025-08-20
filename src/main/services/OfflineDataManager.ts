/**
 * OfflineDataManager for managing offline data retention and cleanup
 * Requirements: 6.1, 6.5 - Local data retention policies and storage management
 */

import { EventEmitter } from 'events';
import { DataStore } from '../store/DataStore';
import { SettingsManager } from './SettingsManager';
import { Treatment, GlucoseEntry } from '../../shared/types';

/**
 * Data retention policy configuration
 */
export interface DataRetentionPolicy {
  glucoseDataHours: number; // Hours to keep glucose data (24-48 hours)
  treatmentDataDays: number; // Days to keep synced treatment data
  maxGlucoseEntries: number; // Maximum number of glucose entries to keep
  maxTreatments: number; // Maximum number of treatments to keep
  cleanupIntervalHours: number; // How often to run cleanup
}

/**
 * Offline queue statistics
 */
export interface OfflineQueueStats {
  pendingTreatments: number;
  queueSize: number; // Total items in queue
  oldestPendingItem: Date | null;
  estimatedSyncTime: number; // Estimated time to sync all items (seconds)
}

/**
 * Storage usage information
 */
export interface StorageUsage {
  totalSize: number; // Total database size in bytes
  glucoseDataSize: number; // Estimated glucose data size
  treatmentDataSize: number; // Estimated treatment data size
  availableSpace: number; // Available disk space
  usagePercentage: number; // Percentage of allocated space used
}

/**
 * Default retention policy (Requirements: 6.1 - 24-48 hours retention)
 */
const DEFAULT_RETENTION_POLICY: DataRetentionPolicy = {
  glucoseDataHours: 48, // Keep 48 hours of glucose data
  treatmentDataDays: 30, // Keep 30 days of synced treatments
  maxGlucoseEntries: 5000, // Maximum glucose entries
  maxTreatments: 1000, // Maximum treatments
  cleanupIntervalHours: 6 // Run cleanup every 6 hours
};

/**
 * OfflineDataManager class for managing offline data
 */
export class OfflineDataManager extends EventEmitter {
  private static instance: OfflineDataManager;
  private dataStore: DataStore;
  private settingsManager: SettingsManager;
  private retentionPolicy: DataRetentionPolicy;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private isInitialized: boolean = false;

  private constructor() {
    super();
    this.dataStore = new DataStore();
    this.settingsManager = SettingsManager.getInstance();
    this.retentionPolicy = { ...DEFAULT_RETENTION_POLICY };
  }

  public static getInstance(): OfflineDataManager {
    if (!OfflineDataManager.instance) {
      OfflineDataManager.instance = new OfflineDataManager();
    }
    return OfflineDataManager.instance;
  }

  /**
   * Initialize the offline data manager
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      await this.dataStore.initialize();
      await this.loadRetentionPolicy();
      this.startPeriodicCleanup();
      this.isInitialized = true;
      
      console.log('OfflineDataManager initialized with policy:', this.retentionPolicy);
      this.emit('initialized');
    } catch (error) {
      console.error('Failed to initialize OfflineDataManager:', error);
      throw error;
    }
  }

  /**
   * Load retention policy from settings
   */
  private async loadRetentionPolicy(): Promise<void> {
    try {
      const settings = await this.settingsManager.getSettings();
      
      // Load custom retention policy if available (stored as a custom setting)
      try {
        const customPolicyStr = await this.settingsManager.getSetting('nightscoutUrl'); // Use existing setting as placeholder
        // In a real implementation, we'd add a generic settings storage method
        // For now, use default policy
      } catch (error) {
        console.warn('Could not load custom retention policy:', error);
      }
      
      // Adjust policy based on development mode
      if (settings.developmentMode) {
        // In development mode, keep less data to avoid clutter
        this.retentionPolicy.glucoseDataHours = 24;
        this.retentionPolicy.maxGlucoseEntries = 2000;
      }
    } catch (error) {
      console.warn('Failed to load retention policy, using defaults:', error);
    }
  }

  /**
   * Update retention policy
   * Requirements: 6.5 - Configurable data retention
   */
  public async updateRetentionPolicy(policy: Partial<DataRetentionPolicy>): Promise<void> {
    this.retentionPolicy = { ...this.retentionPolicy, ...policy };
    
    try {
      // In a real implementation, we'd save the retention policy to settings
      // For now, just log the update
      console.log('Updated retention policy:', this.retentionPolicy);
      
      // Restart cleanup with new policy
      this.stopPeriodicCleanup();
      this.startPeriodicCleanup();
      
      this.emit('policy-updated', this.retentionPolicy);
    } catch (error) {
      console.error('Failed to save retention policy:', error);
      throw error;
    }
  }

  /**
   * Get current retention policy
   */
  public getRetentionPolicy(): DataRetentionPolicy {
    return { ...this.retentionPolicy };
  }

  /**
   * Start periodic data cleanup
   * Requirements: 6.5 - Automatic data cleanup
   */
  private startPeriodicCleanup(): void {
    if (this.cleanupTimer) {
      return;
    }

    const intervalMs = this.retentionPolicy.cleanupIntervalHours * 60 * 60 * 1000;
    
    this.cleanupTimer = setInterval(async () => {
      try {
        await this.performDataCleanup();
      } catch (error) {
        console.error('Periodic cleanup failed:', error);
        this.emit('cleanup-error', error);
      }
    }, intervalMs);

    console.log(`Started periodic cleanup every ${this.retentionPolicy.cleanupIntervalHours} hours`);
  }

  /**
   * Stop periodic data cleanup
   */
  private stopPeriodicCleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
      console.log('Stopped periodic cleanup');
    }
  }

  /**
   * Perform data cleanup based on retention policy
   * Requirements: 6.5 - Data cleanup routines for storage management
   */
  public async performDataCleanup(): Promise<{
    glucoseEntriesRemoved: number;
    treatmentsRemoved: number;
    spaceSaved: number;
  }> {
    if (!this.isInitialized) {
      throw new Error('OfflineDataManager not initialized');
    }

    try {
      console.log('Starting data cleanup...');
      const beforeStats = await this.dataStore.getDatabaseStats();

      // Clean up old glucose data
      await this.dataStore.cleanupOldData({
        retentionHours: this.retentionPolicy.glucoseDataHours,
        maxEntries: this.retentionPolicy.maxGlucoseEntries
      });

      // Clean up old synced treatments
      await this.cleanupOldTreatments();

      const afterStats = await this.dataStore.getDatabaseStats();
      
      const result = {
        glucoseEntriesRemoved: beforeStats.entriesCount - afterStats.entriesCount,
        treatmentsRemoved: beforeStats.treatmentsCount - afterStats.treatmentsCount,
        spaceSaved: beforeStats.databaseSize - afterStats.databaseSize
      };

      console.log('Data cleanup completed:', result);
      this.emit('cleanup-completed', result);
      
      return result;
    } catch (error) {
      console.error('Data cleanup failed:', error);
      this.emit('cleanup-error', error);
      throw error;
    }
  }

  /**
   * Clean up old synced treatments
   */
  private async cleanupOldTreatments(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.retentionPolicy.treatmentDataDays);

    // Get treatments older than cutoff that are synced
    const oldTreatments = await this.dataStore.getTreatments({
      start: new Date(0), // From beginning of time
      end: cutoffDate
    });

    const syncedOldTreatments = oldTreatments.filter(t => t.synced);
    
    if (syncedOldTreatments.length > 0) {
      // Note: We would need to add a delete method to DataStore
      console.log(`Would remove ${syncedOldTreatments.length} old synced treatments`);
    }
  }

  /**
   * Get offline queue statistics
   * Requirements: 6.1 - Offline queue display for pending treatments
   */
  public async getOfflineQueueStats(): Promise<OfflineQueueStats> {
    if (!this.isInitialized) {
      throw new Error('OfflineDataManager not initialized');
    }

    try {
      const unsyncedTreatments = await this.dataStore.getUnsyncedTreatments();
      
      let oldestPendingItem: Date | null = null;
      if (unsyncedTreatments.length > 0) {
        const oldestTreatment = unsyncedTreatments[unsyncedTreatments.length - 1];
        oldestPendingItem = new Date(oldestTreatment.created_at);
      }

      // Estimate sync time (assuming 1 second per treatment)
      const estimatedSyncTime = unsyncedTreatments.length * 1;

      return {
        pendingTreatments: unsyncedTreatments.length,
        queueSize: unsyncedTreatments.length, // Currently only treatments in queue
        oldestPendingItem,
        estimatedSyncTime
      };
    } catch (error) {
      console.error('Failed to get offline queue stats:', error);
      throw error;
    }
  }

  /**
   * Get storage usage information
   * Requirements: 6.5 - Storage management monitoring
   */
  public async getStorageUsage(): Promise<StorageUsage> {
    if (!this.isInitialized) {
      throw new Error('OfflineDataManager not initialized');
    }

    try {
      const dbStats = await this.dataStore.getDatabaseStats();
      
      // Estimate data sizes (rough calculation)
      const avgEntrySize = 200; // bytes per glucose entry
      const avgTreatmentSize = 300; // bytes per treatment
      
      const glucoseDataSize = dbStats.entriesCount * avgEntrySize;
      const treatmentDataSize = dbStats.treatmentsCount * avgTreatmentSize;
      
      // Get available disk space (this would need OS-specific implementation)
      const availableSpace = await this.getAvailableDiskSpace();
      
      // Calculate usage percentage based on our retention limits
      const maxExpectedSize = (this.retentionPolicy.maxGlucoseEntries * avgEntrySize) + 
                             (this.retentionPolicy.maxTreatments * avgTreatmentSize);
      const usagePercentage = (dbStats.databaseSize / maxExpectedSize) * 100;

      return {
        totalSize: dbStats.databaseSize,
        glucoseDataSize,
        treatmentDataSize,
        availableSpace,
        usagePercentage: Math.min(usagePercentage, 100)
      };
    } catch (error) {
      console.error('Failed to get storage usage:', error);
      throw error;
    }
  }

  /**
   * Get available disk space (simplified implementation)
   */
  private async getAvailableDiskSpace(): Promise<number> {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const userDataPath = app.getPath('userData');
      const stats = fs.statSync(userDataPath);
      
      // This is a simplified implementation
      // In a real app, you'd use a library like 'check-disk-space'
      return 1024 * 1024 * 1024; // Return 1GB as placeholder
    } catch (error) {
      console.warn('Could not determine available disk space:', error);
      return 0;
    }
  }

  /**
   * Get pending treatments for offline queue display
   * Requirements: 6.1 - Offline queue display
   */
  public async getPendingTreatments(): Promise<Treatment[]> {
    if (!this.isInitialized) {
      throw new Error('OfflineDataManager not initialized');
    }

    return await this.dataStore.getUnsyncedTreatments();
  }

  /**
   * Force immediate cleanup
   */
  public async forceCleanup(): Promise<void> {
    await this.performDataCleanup();
  }

  /**
   * Check if storage is approaching limits
   */
  public async checkStorageLimits(): Promise<{
    isNearLimit: boolean;
    percentageUsed: number;
    recommendCleanup: boolean;
  }> {
    const usage = await this.getStorageUsage();
    const isNearLimit = usage.usagePercentage > 80;
    const recommendCleanup = usage.usagePercentage > 90;

    return {
      isNearLimit,
      percentageUsed: usage.usagePercentage,
      recommendCleanup
    };
  }

  /**
   * Get data retention summary
   */
  public async getDataRetentionSummary(): Promise<{
    policy: DataRetentionPolicy;
    currentData: {
      glucoseEntries: number;
      treatments: number;
      unsyncedTreatments: number;
    };
    nextCleanup: Date;
    storageUsage: StorageUsage;
  }> {
    const dbStats = await this.dataStore.getDatabaseStats();
    const storageUsage = await this.getStorageUsage();
    
    const nextCleanup = new Date();
    nextCleanup.setHours(nextCleanup.getHours() + this.retentionPolicy.cleanupIntervalHours);

    return {
      policy: this.getRetentionPolicy(),
      currentData: {
        glucoseEntries: dbStats.entriesCount,
        treatments: dbStats.treatmentsCount,
        unsyncedTreatments: dbStats.unsyncedTreatmentsCount
      },
      nextCleanup,
      storageUsage
    };
  }

  /**
   * Shutdown the offline data manager
   */
  public shutdown(): void {
    this.stopPeriodicCleanup();
    this.dataStore.close();
    this.removeAllListeners();
    this.isInitialized = false;
    console.log('OfflineDataManager shutdown complete');
  }

  // For testing purposes
  public static resetInstance(): void {
    if (OfflineDataManager.instance) {
      OfflineDataManager.instance.shutdown();
      OfflineDataManager.instance = null as any;
    }
  }
}