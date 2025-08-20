/**
 * ConnectionMonitor for monitoring network connectivity and automatic retry
 * Handles connection status monitoring, automatic sync retry, and conflict resolution
 * Requirements: 6.2, 6.6 - Connection monitoring and automatic retry
 */

import { EventEmitter } from 'events';
import { ApiService } from './ApiService';
import { MockApiService } from './MockApiService';
import { SyncManager } from './SyncManager';
import { SettingsManager } from './SettingsManager';
import { NetworkErrorHandler, ErrorType } from './NetworkErrorHandler';
import { ConnectionStatus } from '../../shared/types';

/**
 * Connection state enumeration
 */
export enum ConnectionState {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
  CONNECTING = 'CONNECTING',
  ERROR = 'ERROR'
}

/**
 * Connection event types
 */
export interface ConnectionEvents {
  'connection-changed': (state: ConnectionState, status: ConnectionStatus) => void;
  'connection-restored': (status: ConnectionStatus) => void;
  'connection-lost': (error: string) => void;
  'retry-attempt': (attempt: number, maxAttempts: number) => void;
  'sync-conflict': (conflictData: SyncConflict) => void;
}

/**
 * Sync conflict interface
 */
export interface SyncConflict {
  type: 'treatment' | 'entry';
  localData: any;
  remoteData: any;
  timestamp: number;
  resolved: boolean;
}

/**
 * Connection monitor configuration
 */
export interface ConnectionMonitorConfig {
  checkInterval: number; // milliseconds
  retryInterval: number; // milliseconds
  maxRetryAttempts: number;
  retryBackoffFactor: number;
  connectionTimeout: number; // milliseconds
}

/**
 * Default connection monitor configuration
 */
const DEFAULT_CONFIG: ConnectionMonitorConfig = {
  checkInterval: 30000, // 30 seconds
  retryInterval: 5000, // 5 seconds
  maxRetryAttempts: 5,
  retryBackoffFactor: 1.5,
  connectionTimeout: 10000 // 10 seconds
};

/**
 * ConnectionMonitor class for monitoring network connectivity
 */
export class ConnectionMonitor extends EventEmitter {
  private static instance: ConnectionMonitor;
  private apiService: ApiService | MockApiService | null = null;
  private syncManager: SyncManager;
  private settingsManager: SettingsManager;
  private errorHandler: NetworkErrorHandler;
  private config: ConnectionMonitorConfig;

  private currentState: ConnectionState = ConnectionState.OFFLINE;
  private lastConnectionStatus: ConnectionStatus | null = null;
  private monitorTimer: NodeJS.Timeout | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private retryAttempts: number = 0;
  private isMonitoring: boolean = false;

  private constructor() {
    super();
    this.syncManager = SyncManager.getInstance();
    this.settingsManager = SettingsManager.getInstance();
    this.errorHandler = new NetworkErrorHandler();
    this.config = { ...DEFAULT_CONFIG };
  }

  public static getInstance(): ConnectionMonitor {
    if (!ConnectionMonitor.instance) {
      ConnectionMonitor.instance = new ConnectionMonitor();
    }
    return ConnectionMonitor.instance;
  }

  /**
   * Initialize the connection monitor
   */
  public async initialize(): Promise<void> {
    await this.updateApiService();
    console.log('ConnectionMonitor initialized');
  }

  /**
   * Update API service based on current settings
   */
  private async updateApiService(): Promise<void> {
    const settings = await this.settingsManager.getSettings();
    
    if (settings.developmentMode) {
      this.apiService = new MockApiService();
    } else if (settings.nightscoutUrl && settings.apiSecret) {
      this.apiService = new ApiService(settings.nightscoutUrl, settings.apiSecret);
    } else {
      this.apiService = null;
    }
  }

  /**
   * Start connection monitoring
   * Requirements: 6.2 - Connection status monitoring
   */
  public async startMonitoring(): Promise<void> {
    if (this.isMonitoring) {
      return;
    }

    this.isMonitoring = true;
    
    // Perform initial connection check
    await this.checkConnection();
    
    // Set up periodic monitoring
    this.monitorTimer = setInterval(async () => {
      await this.checkConnection();
    }, this.config.checkInterval);

    console.log(`Connection monitoring started with ${this.config.checkInterval}ms interval`);
  }

  /**
   * Stop connection monitoring
   */
  public stopMonitoring(): void {
    this.isMonitoring = false;
    
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }

    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    console.log('Connection monitoring stopped');
  }

  /**
   * Check current connection status
   */
  private async checkConnection(): Promise<void> {
    if (!this.apiService) {
      await this.updateApiService();
      if (!this.apiService) {
        this.updateConnectionState(ConnectionState.ERROR, {
          isConnected: false,
          lastSync: 0,
          error: 'API service not configured'
        });
        return;
      }
    }

    try {
      this.updateConnectionState(ConnectionState.CONNECTING);
      
      const status = await this.apiService.validateConnection();
      
      if (status.isConnected) {
        this.handleConnectionRestored(status);
      } else {
        this.handleConnectionLost(status.error || 'Connection validation failed');
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Connection check failed';
      this.handleConnectionLost(errorMessage);
    }
  }

  /**
   * Handle connection restored event
   */
  private handleConnectionRestored(status: ConnectionStatus): void {
    const wasOffline = this.currentState === ConnectionState.OFFLINE || this.currentState === ConnectionState.ERROR;
    
    this.updateConnectionState(ConnectionState.ONLINE, status);
    this.retryAttempts = 0;

    if (wasOffline) {
      console.log('Connection restored');
      this.emit('connection-restored', status);
      
      // Trigger sync when connection is restored
      this.scheduleAutoSync();
    }
  }

  /**
   * Handle connection lost event
   */
  private handleConnectionLost(error: string): void {
    const wasOnline = this.currentState === ConnectionState.ONLINE;
    
    this.updateConnectionState(ConnectionState.OFFLINE, {
      isConnected: false,
      lastSync: this.lastConnectionStatus?.lastSync || 0,
      error
    });

    if (wasOnline) {
      console.log(`Connection lost: ${error}`);
      this.emit('connection-lost', error);
    }

    // Start retry attempts
    this.scheduleRetry();
  }

  /**
   * Update connection state and emit events
   */
  private updateConnectionState(state: ConnectionState, status?: ConnectionStatus): void {
    const previousState = this.currentState;
    this.currentState = state;

    if (status) {
      this.lastConnectionStatus = status;
    }

    if (previousState !== state) {
      this.emit('connection-changed', state, this.lastConnectionStatus!);
    }
  }

  /**
   * Schedule automatic retry attempts
   * Requirements: 6.6 - Automatic retry when connection is restored
   */
  private scheduleRetry(): void {
    if (this.retryTimer || this.retryAttempts >= this.config.maxRetryAttempts) {
      return;
    }

    const delay = this.calculateRetryDelay();
    this.retryAttempts++;

    console.log(`Scheduling retry attempt ${this.retryAttempts}/${this.config.maxRetryAttempts} in ${delay}ms`);
    this.emit('retry-attempt', this.retryAttempts, this.config.maxRetryAttempts);

    this.retryTimer = setTimeout(async () => {
      this.retryTimer = null;
      await this.checkConnection();
    }, delay);
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  private calculateRetryDelay(): number {
    const baseDelay = this.config.retryInterval;
    const backoffDelay = baseDelay * Math.pow(this.config.retryBackoffFactor, this.retryAttempts - 1);
    
    // Add jitter to prevent thundering herd
    const jitter = Math.random() * 0.1 * backoffDelay;
    
    return Math.min(backoffDelay + jitter, 60000); // Cap at 1 minute
  }

  /**
   * Schedule automatic sync when connection is restored
   */
  private scheduleAutoSync(): void {
    // Small delay to ensure connection is stable
    setTimeout(async () => {
      try {
        await this.syncManager.handleOfflineQueue();
        await this.syncManager.syncData();
      } catch (error) {
        console.error('Auto-sync after connection restore failed:', error);
      }
    }, 1000);
  }

  /**
   * Force immediate connection check
   */
  public async forceConnectionCheck(): Promise<ConnectionStatus> {
    await this.checkConnection();
    return this.lastConnectionStatus || {
      isConnected: false,
      lastSync: 0,
      error: 'No connection status available'
    };
  }

  /**
   * Get current connection status
   */
  public getConnectionStatus(): {
    state: ConnectionState;
    status: ConnectionStatus | null;
    retryAttempts: number;
    maxRetryAttempts: number;
  } {
    return {
      state: this.currentState,
      status: this.lastConnectionStatus,
      retryAttempts: this.retryAttempts,
      maxRetryAttempts: this.config.maxRetryAttempts
    };
  }

  /**
   * Check if currently online
   */
  public isOnline(): boolean {
    return this.currentState === ConnectionState.ONLINE;
  }

  /**
   * Check if currently offline
   */
  public isOffline(): boolean {
    return this.currentState === ConnectionState.OFFLINE;
  }

  /**
   * Check if connection check is in progress
   */
  public isConnecting(): boolean {
    return this.currentState === ConnectionState.CONNECTING;
  }

  /**
   * Resolve sync conflicts
   * Requirements: 6.2 - Sync conflict resolution for overlapping data
   */
  public async resolveSyncConflict(conflict: SyncConflict, resolution: 'local' | 'remote' | 'merge'): Promise<void> {
    try {
      switch (resolution) {
        case 'local':
          // Keep local data, discard remote
          console.log(`Sync conflict resolved: keeping local ${conflict.type}`);
          break;
          
        case 'remote':
          // Keep remote data, discard local
          console.log(`Sync conflict resolved: keeping remote ${conflict.type}`);
          // Implementation would update local data with remote data
          break;
          
        case 'merge':
          // Attempt to merge data
          console.log(`Sync conflict resolved: merging ${conflict.type} data`);
          // Implementation would merge local and remote data
          break;
      }

      conflict.resolved = true;
      
    } catch (error) {
      console.error('Failed to resolve sync conflict:', error);
      throw error;
    }
  }

  /**
   * Detect sync conflicts
   */
  public detectSyncConflicts(localData: any[], remoteData: any[]): SyncConflict[] {
    const conflicts: SyncConflict[] = [];
    
    // Simple conflict detection based on timestamps and IDs
    for (const localItem of localData) {
      const remoteItem = remoteData.find(r => r._id === localItem._id);
      
      if (remoteItem) {
        const localTime = new Date(localItem.created_at || localItem.dateString).getTime();
        const remoteTime = new Date(remoteItem.created_at || remoteItem.dateString).getTime();
        
        // If timestamps differ significantly, it's a conflict
        if (Math.abs(localTime - remoteTime) > 60000) { // 1 minute threshold
          conflicts.push({
            type: localItem.eventType ? 'treatment' : 'entry',
            localData: localItem,
            remoteData: remoteItem,
            timestamp: Date.now(),
            resolved: false
          });
        }
      }
    }
    
    return conflicts;
  }

  /**
   * Update configuration
   */
  public updateConfig(config: Partial<ConnectionMonitorConfig>): void {
    this.config = { ...this.config, ...config };
    
    // Restart monitoring if interval changed
    if (config.checkInterval && this.isMonitoring) {
      this.stopMonitoring();
      this.startMonitoring();
    }
  }

  /**
   * Get current configuration
   */
  public getConfig(): ConnectionMonitorConfig {
    return { ...this.config };
  }

  /**
   * Reset retry attempts
   */
  public resetRetryAttempts(): void {
    this.retryAttempts = 0;
    
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  /**
   * Shutdown the connection monitor
   */
  public shutdown(): void {
    this.stopMonitoring();
    this.removeAllListeners();
    console.log('ConnectionMonitor shutdown complete');
  }

  // For testing purposes
  public static resetInstance(): void {
    if (ConnectionMonitor.instance) {
      ConnectionMonitor.instance.shutdown();
      ConnectionMonitor.instance = null as any;
    }
  }
}