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
  sgv: number; // glucose value in mg/dL
  date: number; // timestamp in milliseconds
  dateString: string; // ISO date string
  trend: number; // trend arrow value
  direction: string; // trend direction (Flat, SingleUp, DoubleUp, etc.)
  device: string; // device that recorded the reading
  type: string; // entry type (sgv, cal, etc.)
}

/**
 * Treatment Entry interface for logging diabetes management events
 * Requirements: 2.1 - Log sensor and infusion set changes
 */
export interface Treatment {
  _id?: string; // Optional for new treatments
  eventType: 'Sensor Change' | 'Site Change' | 'Note' | 'Insulin' | 'Carbs';
  created_at: string; // ISO date string
  enteredBy: string; // user identifier
  notes?: string; // optional notes
  duration?: number; // duration in minutes (for temporary events)
  synced?: boolean; // local field for offline handling
  insulin?: number; // insulin amount for insulin treatments
  carbs?: number; // carb amount for carb treatments
}

/**
 * Application Settings interface for storing user preferences and configuration
 * Requirements: 5.1 - Secure credential storage, 4.2 - Units selection
 */
export interface AppSettings {
  nightscoutUrl: string; // Nightscout instance URL
  apiSecret: string; // API secret (encrypted when stored)
  units: 'mg/dL' | 'mmol/L'; // glucose units preference
  syncInterval: number; // sync interval in minutes
  developmentMode: boolean; // enables mock API for development
  theme: 'light' | 'dark' | 'system'; // UI theme preference
  notifications: boolean; // enable/disable notifications
  autoStart: boolean; // start app on system startup
}

/**
 * Statistics Data interface for glucose analysis
 * Requirements: 3.1 - Display comprehensive statistics
 */
export interface GlucoseStats {
  average: number; // average glucose value
  median: number; // median glucose value
  standardDeviation: number; // standard deviation
  coefficientOfVariation: number; // CV percentage
  timeInRange: {
    low: number; // percentage <70 mg/dL (or <3.9 mmol/L)
    target: number; // percentage 70-180 mg/dL (3.9-10.0 mmol/L)
    high: number; // percentage >180 mg/dL (>10.0 mmol/L)
  };
  episodes: {
    highCount: number; // number of high glucose episodes
    lowCount: number; // number of low glucose episodes
  };
  dataCoverage: number; // percentage of expected readings available
}

/**
 * Connection Status interface for tracking API connectivity
 * Requirements: 1.5 - Display connection status
 */
export interface ConnectionStatus {
  isConnected: boolean;
  lastSync: number; // timestamp of last successful sync
  error?: string; // error message if connection failed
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
  timestamp: number; // when item was queued
  retryCount: number; // number of sync attempts
}

/**
 * Sync Status enumeration
 * Requirements: 6.2 - Sync status tracking
 */
export enum SyncStatus {
  IDLE = 'IDLE',
  SYNCING = 'SYNCING',
  OFFLINE = 'OFFLINE',
  ERROR = 'ERROR'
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