/**
 * SyncManager for handling online/offline data synchronization
 * Manages periodic sync, offline queue, and smart sync logic to avoid API rate limiting
 * Requirements: 6.2, 6.4, 5.6 - Data synchronization and offline functionality
 */

import { ApiService } from './ApiService';
import { MockApiService } from './MockApiService';
import { DataStore } from '../store/DataStore';
import { SettingsManager } from './SettingsManager';
import { NetworkErrorHandler, ErrorType } from './NetworkErrorHandler';
import { NotificationService } from './NotificationService';
import { SyncConflictResolver, ConflictResolutionResult } from './SyncConflictResolver';
import { GlucoseEntry, Treatment, ConnectionStatus } from '../../shared/types';

/**
 * Sync status enumeration
 */
export enum SyncStatus {
  IDLE = 'IDLE',
  SYNCING = 'SYNCING',
  OFFLINE = 'OFFLINE',
  ERROR = 'ERROR'
}

/**
 * Sync result interface
 */
export interface SyncResult {
  success: boolean;
  entriesSynced: number;
  treatmentsSynced: number;
  errors: string[];
  timestamp: number;
}

/**
 * Sync configuration interface
 */
export interface SyncConfig {
  syncInterval: number; // minutes
  maxRetries: number;
  batchSize: number;
  rateLimitDelay: number; // milliseconds between API calls
  offlineRetentionHours: number;
}

/**
 * Default sync configuration
 */
const DEFAULT_SYNC_CONFIG: SyncConfig = {
  syncInterval: 5, // 5 minutes
  maxRetries: 3,
  batchSize: 100,
  rateLimitDelay: 1000, // 1 second between calls
  offlineRetentionHours: 48
};

/**
 * SyncManager class for handling data synchronization
 */
export class SyncManager {
  private static instance: SyncManager;
  private apiService: ApiService | MockApiService | null = null;
  private dataStore: DataStore;
  private settingsManager: SettingsManager;
  private errorHandler: NetworkErrorHandler;
  private notificationService: NotificationService;
  private conflictResolver: SyncConflictResolver;
  private syncConfig: SyncConfig;
  
  private syncTimer: NodeJS.Timeout | null = null;
  private currentStatus: SyncStatus = SyncStatus.IDLE;
  private lastSyncResult: SyncResult | null = null;
  private isOnline: boolean = true;
  private syncInProgress: boolean = false;

  private constructor() {
    this.dataStore = new DataStore();
    this.settingsManager = SettingsManager.getInstance();
    this.errorHandler = new NetworkErrorHandler();
    this.notificationService = NotificationService.getInstance();
    this.conflictResolver = SyncConflictResolver.getInstance();
    this.syncConfig = { ...DEFAULT_SYNC_CONFIG };
  }

  public static getInstance(): SyncManager {
    if (!SyncManager.instance) {
      SyncManager.instance = new SyncManager();
    }
    return SyncManager.instance;
  }

  // For testing purposes
  public static resetInstance(): void {
    if (SyncManager.instance) {
      SyncManager.instance.shutdown();
      SyncManager.instance = null as any;
    }
  }

  /**
   * Initialize the SyncManager
   */
  public async initialize(): Promise<void> {
    await this.dataStore.initialize();
    await this.updateApiService();
    
    // Initialize notification service
    this.notificationService.initialize();
    
    // Load sync interval from settings
    const syncInterval = await this.settingsManager.getSyncInterval();
    this.syncConfig.syncInterval = syncInterval;
    
    console.log('SyncManager initialized');
  }

  /**
   * Update API service based on current settings
   */
  private async updateApiService(): Promise<void> {
    const settings = await this.settingsManager.getSettings();
    
    if (settings.developmentMode) {
      console.log('SyncManager: Switching to MockApiService for development mode');
      this.apiService = new MockApiService();
    } else if (settings.nightscoutUrl && settings.apiSecret) {
      console.log('SyncManager: Switching to ApiService for production mode');
      this.apiService = new ApiService(settings.nightscoutUrl, settings.apiSecret);
    } else {
      console.log('SyncManager: No API service configured');
      this.apiService = null;
    }
  }

  /**
   * Refresh API service configuration (public method for external calls)
   */
  public async refreshApiService(): Promise<void> {
    await this.updateApiService();
  }

  /**
   * Start periodic synchronization
   * Requirements: 5.6 - Periodic data fetching
   */
  public async startPeriodicSync(): Promise<void> {
    if (this.syncTimer) {
      this.stopPeriodicSync();
    }

    const intervalMs = this.syncConfig.syncInterval * 60 * 1000;
    
    // Perform initial sync
    await this.syncData();
    
    // Set up periodic sync
    this.syncTimer = setInterval(async () => {
      try {
        await this.syncData();
      } catch (error) {
        console.error('Periodic sync failed:', error);
      }
    }, intervalMs);

    console.log(`Periodic sync started with ${this.syncConfig.syncInterval} minute interval`);
  }

  /**
   * Stop periodic synchronization
   */
  public stopPeriodicSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
      console.log('Periodic sync stopped');
    }
  }

  /**
   * Perform a complete data synchronization
   * Requirements: 6.2 - Online/offline data handling
   */
  public async syncData(): Promise<SyncResult> {
    if (this.syncInProgress) {
      console.log('Sync already in progress, skipping');
      return this.lastSyncResult || this.createEmptyResult();
    }

    this.syncInProgress = true;
    this.currentStatus = SyncStatus.SYNCING;
    
    const result: SyncResult = {
      success: false,
      entriesSynced: 0,
      treatmentsSynced: 0,
      errors: [],
      timestamp: Date.now()
    };

    try {
      if (!this.apiService) {
        await this.updateApiService();
        if (!this.apiService) {
          throw new Error('API service not configured');
        }
      }

      // Test connection first
      const connectionStatus = await this.testConnection();
      if (!connectionStatus.isConnected) {
        this.setOfflineMode();
        result.errors.push(connectionStatus.error || 'Connection failed');
        return result;
      }

      this.setOnlineMode();

      // Sync glucose entries
      const entriesResult = await this.syncGlucoseEntries();
      result.entriesSynced = entriesResult.count;
      result.errors.push(...entriesResult.errors);

      // Apply rate limiting delay
      await this.delay(this.syncConfig.rateLimitDelay);

      // Sync pending treatments
      const treatmentsResult = await this.syncPendingTreatments();
      result.treatmentsSynced = treatmentsResult.count;
      result.errors.push(...treatmentsResult.errors);

      // Update last sync timestamp
      await this.dataStore.updateLastSync(new Date(result.timestamp));

      result.success = result.errors.length === 0;
      this.currentStatus = result.success ? SyncStatus.IDLE : SyncStatus.ERROR;

      // Send notification about sync result
      await this.notificationService.handleSyncResult(result);

    } catch (error) {
      console.error('Sync failed:', error);
      result.errors.push(error instanceof Error ? error.message : 'Unknown sync error');
      this.currentStatus = SyncStatus.ERROR;
      
      // Check if we should go offline
      if (this.isNetworkError(error)) {
        this.setOfflineMode();
      }
    } finally {
      this.syncInProgress = false;
      this.lastSyncResult = result;
    }

    return result;
  }

  /**
   * Sync glucose entries from Nightscout API
   */
  private async syncGlucoseEntries(): Promise<{ count: number; errors: string[] }> {
    const result = { count: 0, errors: [] as string[] };

    try {
      // Get last sync time to fetch only new entries
      const lastSync = await this.dataStore.getLastSync();
      const dateRange = lastSync ? {
        start: lastSync,
        end: new Date()
      } : undefined;

      // Fetch entries from API with smart batching
      const serverEntries = await this.apiService!.getEntries(this.syncConfig.batchSize, dateRange);
      
      if (serverEntries.length > 0) {
        // Get local entries for conflict detection
        const localEntries = await this.dataStore.getEntries(dateRange);
        
        // Detect and resolve conflicts
        const conflicts = this.conflictResolver.detectConflicts(localEntries, serverEntries);
        if (conflicts.length > 0) {
          console.log(`Detected ${conflicts.length} glucose entry conflicts`);
          const resolutionResult = this.conflictResolver.resolveConflicts(conflicts);
          
          if (resolutionResult.unresolved.length > 0) {
            await this.notificationService.handleSyncConflict({
              type: 'glucose_entries',
              conflicts: resolutionResult.unresolved
            });
          }
        }
        
        await this.dataStore.saveEntries(serverEntries);
        result.count = serverEntries.length;
        console.log(`Synced ${serverEntries.length} glucose entries`);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sync glucose entries';
      result.errors.push(errorMessage);
      console.error('Failed to sync glucose entries:', error);
    }

    return result;
  }

  /**
   * Sync pending treatments to Nightscout API
   * Requirements: 6.2 - Offline queue management
   */
  public async syncPendingTreatments(): Promise<{ count: number; errors: string[] }> {
    const result = { count: 0, errors: [] as string[] };

    try {
      const unsyncedTreatments = await this.dataStore.getUnsyncedTreatments();
      
      if (unsyncedTreatments.length === 0) {
        return result;
      }

      console.log(`Syncing ${unsyncedTreatments.length} pending treatments`);
      const syncedIds: string[] = [];

      for (const treatment of unsyncedTreatments) {
        try {
          // Remove local fields before sending to API
          const { _id, synced, ...treatmentData } = treatment;
          
          const syncedTreatment = await this.apiService!.postTreatment(treatmentData);
          
          if (syncedTreatment._id) {
            syncedIds.push(treatment._id!);
            result.count++;
          }

          // Apply rate limiting delay between requests
          await this.delay(this.syncConfig.rateLimitDelay);

        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to sync treatment';
          result.errors.push(`Treatment ${treatment._id}: ${errorMessage}`);
          console.error(`Failed to sync treatment ${treatment._id}:`, error);
        }
      }

      // Mark successfully synced treatments
      if (syncedIds.length > 0) {
        await this.dataStore.markTreatmentsSynced(syncedIds);
        console.log(`Marked ${syncedIds.length} treatments as synced`);
        
        // Notify about offline queue processing
        await this.notificationService.handleOfflineQueueProcessed(syncedIds.length);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sync pending treatments';
      result.errors.push(errorMessage);
      console.error('Failed to sync pending treatments:', error);
    }

    return result;
  }

  /**
   * Test API connection
   */
  private async testConnection(): Promise<ConnectionStatus> {
    if (!this.apiService) {
      return {
        isConnected: false,
        lastSync: 0,
        error: 'API service not configured'
      };
    }

    try {
      return await this.apiService.validateConnection();
    } catch (error) {
      return {
        isConnected: false,
        lastSync: 0,
        error: error instanceof Error ? error.message : 'Connection test failed'
      };
    }
  }

  /**
   * Handle offline queue management
   * Requirements: 6.4 - Offline functionality
   */
  public async handleOfflineQueue(): Promise<void> {
    if (!this.isOnline) {
      console.log('Currently offline, skipping queue processing');
      return;
    }

    try {
      const result = await this.syncPendingTreatments();
      if (result.count > 0) {
        console.log(`Processed offline queue: ${result.count} treatments synced`);
      }
    } catch (error) {
      console.error('Failed to process offline queue:', error);
    }
  }

  /**
   * Add treatment to offline queue
   */
  public async queueTreatment(treatment: Omit<Treatment, '_id' | 'synced'>): Promise<string> {
    const treatmentWithId: Treatment = {
      ...treatment,
      _id: this.generateLocalId(),
      synced: false
    };

    await this.dataStore.saveTreatments([treatmentWithId]);
    console.log(`Treatment queued for sync: ${treatmentWithId._id}`);

    // Try to sync immediately if online
    if (this.isOnline && this.apiService) {
      setTimeout(() => this.handleOfflineQueue(), 100);
    }

    return treatmentWithId._id!;
  }

  /**
   * Set online mode
   */
  private setOnlineMode(): void {
    const wasOffline = !this.isOnline;
    if (wasOffline) {
      this.isOnline = true;
      this.currentStatus = SyncStatus.IDLE;
      console.log('SyncManager: Online mode activated');
      
      // Notify about connection restoration
      this.notificationService.handleConnectionChange(true, false);
      
      // Process offline queue when coming back online
      setTimeout(() => this.handleOfflineQueue(), 1000);
    }
  }

  /**
   * Set offline mode
   */
  private setOfflineMode(): void {
    const wasOnline = this.isOnline;
    if (wasOnline) {
      this.isOnline = false;
      this.currentStatus = SyncStatus.OFFLINE;
      console.log('SyncManager: Offline mode activated');
      
      // Notify about connection loss
      this.notificationService.handleConnectionChange(false, true);
    }
  }

  /**
   * Check if error is network-related
   */
  private isNetworkError(error: any): boolean {
    if (error?.type === ErrorType.NETWORK || error?.type === ErrorType.TIMEOUT) {
      return true;
    }
    
    // Check for common network error codes
    const networkCodes = ['ENOTFOUND', 'ECONNREFUSED', 'ENETUNREACH', 'ECONNABORTED'];
    return networkCodes.some(code => error?.code === code || error?.message?.includes(code));
  }

  /**
   * Update sync configuration
   */
  public updateSyncConfig(config: Partial<SyncConfig>): void {
    this.syncConfig = { ...this.syncConfig, ...config };
    
    // Restart periodic sync if interval changed
    if (config.syncInterval && this.syncTimer) {
      this.stopPeriodicSync();
      this.startPeriodicSync();
    }
  }

  /**
   * Get current sync status
   */
  public getSyncStatus(): {
    status: SyncStatus;
    isOnline: boolean;
    lastSync: Date | null;
    lastResult: SyncResult | null;
  } {
    return {
      status: this.currentStatus,
      isOnline: this.isOnline,
      lastSync: this.lastSyncResult ? new Date(this.lastSyncResult.timestamp) : null,
      lastResult: this.lastSyncResult
    };
  }

  /**
   * Get offline queue status
   */
  public async getOfflineQueueStatus(): Promise<{
    pendingTreatments: number;
    oldestPending: Date | null;
  }> {
    const unsyncedTreatments = await this.dataStore.getUnsyncedTreatments();
    
    let oldestPending: Date | null = null;
    if (unsyncedTreatments.length > 0) {
      const oldestTimestamp = Math.min(
        ...unsyncedTreatments.map(t => new Date(t.created_at).getTime())
      );
      oldestPending = new Date(oldestTimestamp);
    }

    return {
      pendingTreatments: unsyncedTreatments.length,
      oldestPending
    };
  }

  /**
   * Force immediate sync
   */
  public async forcSync(): Promise<SyncResult> {
    console.log('Force sync requested');
    return await this.syncData();
  }

  /**
   * Clean up old data based on retention policy
   */
  public async cleanupOldData(): Promise<void> {
    await this.dataStore.cleanupOldData({
      retentionHours: this.syncConfig.offlineRetentionHours
    });
  }

  /**
   * Generate local ID for offline items
   */
  private generateLocalId(): string {
    return `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Create empty sync result
   */
  private createEmptyResult(): SyncResult {
    return {
      success: false,
      entriesSynced: 0,
      treatmentsSynced: 0,
      errors: [],
      timestamp: Date.now()
    };
  }

  /**
   * Delay utility for rate limiting
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Shutdown the SyncManager
   */
  public shutdown(): void {
    this.stopPeriodicSync();
    this.dataStore.close();
    console.log('SyncManager shutdown complete');
  }
}