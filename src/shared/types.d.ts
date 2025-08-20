/**
 * Shared data model interfaces for the Nightscout Desktop Client
 * These interfaces define the structure of glucose entries, treatments, and application settings
 * Used by both main and renderer processes
 */
/**
 * Glucose Entry interface representing a single glucose reading from Nightscout
 * Requirements: 1.1 - Display glucose values and trends
 */
export interface GlucoseEntry {
    _id: string;
    sgv: number;
    date: number;
    dateString: string;
    trend: number;
    direction: string;
    device: string;
    type: string;
}
/**
 * Treatment Entry interface for logging diabetes management events
 * Requirements: 2.1 - Log sensor and infusion set changes
 */
export interface Treatment {
    _id?: string;
    eventType: 'Sensor Change' | 'Site Change' | 'Note' | 'Insulin' | 'Carbs';
    created_at: string;
    enteredBy: string;
    notes?: string;
    duration?: number;
    synced?: boolean;
    insulin?: number;
    carbs?: number;
}
/**
 * Application Settings interface for storing user preferences and configuration
 * Requirements: 5.1 - Secure credential storage, 4.2 - Units selection
 */
export interface AppSettings {
    nightscoutUrl: string;
    apiSecret: string;
    units: 'mg/dL' | 'mmol/L';
    syncInterval: number;
    developmentMode: boolean;
    theme: 'light' | 'dark' | 'system';
    notifications: boolean;
    autoStart: boolean;
}
/**
 * Statistics Data interface for glucose analysis
 * Requirements: 3.1 - Display comprehensive statistics
 */
export interface GlucoseStats {
    average: number;
    median: number;
    standardDeviation: number;
    coefficientOfVariation: number;
    timeInRange: {
        low: number;
        target: number;
        high: number;
    };
    episodes: {
        highCount: number;
        lowCount: number;
    };
    dataCoverage: number;
}
/**
 * Connection Status interface for tracking API connectivity
 * Requirements: 1.5 - Display connection status
 */
export interface ConnectionStatus {
    isConnected: boolean;
    lastSync: number;
    error?: string;
    serverInfo?: {
        version: string;
        apiEnabled: boolean;
    };
}
/**
 * Sync Queue Item interface for offline treatment storage
 * Requirements: 6.2 - Offline functionality
 */
export interface SyncQueueItem {
    id: string;
    type: 'treatment' | 'entry';
    data: Treatment | GlucoseEntry;
    timestamp: number;
    retryCount: number;
}
/**
 * Sync Status enumeration
 * Requirements: 6.2 - Sync status tracking
 */
export declare enum SyncStatus {
    IDLE = "IDLE",
    SYNCING = "SYNCING",
    OFFLINE = "OFFLINE",
    ERROR = "ERROR"
}
/**
 * Sync Result interface for tracking synchronization outcomes
 * Requirements: 6.2 - Sync result tracking
 */
export interface SyncResult {
    success: boolean;
    entriesSynced: number;
    treatmentsSynced: number;
    errors: string[];
    timestamp: number;
}
//# sourceMappingURL=types.d.ts.map