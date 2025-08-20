/**
 * SyncConflictResolver for handling data conflicts during synchronization
 * Requirements: 2.3, 6.2 - Sync conflict resolution
 */

import { GlucoseEntry, Treatment } from '../../shared/types';

/**
 * Conflict types
 */
export enum ConflictType {
  DUPLICATE_ENTRY = 'DUPLICATE_ENTRY',
  TIMESTAMP_MISMATCH = 'TIMESTAMP_MISMATCH',
  DATA_MISMATCH = 'DATA_MISMATCH',
  TREATMENT_CONFLICT = 'TREATMENT_CONFLICT'
}

/**
 * Conflict resolution strategies
 */
export enum ResolutionStrategy {
  SERVER_WINS = 'SERVER_WINS',
  CLIENT_WINS = 'CLIENT_WINS',
  MERGE = 'MERGE',
  MANUAL = 'MANUAL'
}

/**
 * Conflict data interface
 */
export interface ConflictData {
  id: string;
  type: ConflictType;
  localData: GlucoseEntry | Treatment;
  serverData: GlucoseEntry | Treatment;
  timestamp: number;
  resolved: boolean;
  resolution?: ResolutionStrategy;
  resolvedData?: GlucoseEntry | Treatment;
}

/**
 * Conflict resolution result
 */
export interface ConflictResolutionResult {
  conflicts: ConflictData[];
  resolved: ConflictData[];
  unresolved: ConflictData[];
  strategy: ResolutionStrategy;
}

/**
 * SyncConflictResolver class
 */
export class SyncConflictResolver {
  private static instance: SyncConflictResolver;
  private pendingConflicts: Map<string, ConflictData> = new Map();
  private defaultStrategy: ResolutionStrategy = ResolutionStrategy.SERVER_WINS;

  private constructor() {}

  public static getInstance(): SyncConflictResolver {
    if (!SyncConflictResolver.instance) {
      SyncConflictResolver.instance = new SyncConflictResolver();
    }
    return SyncConflictResolver.instance;
  }

  // For testing purposes
  public static resetInstance(): void {
    if (SyncConflictResolver.instance) {
      SyncConflictResolver.instance = null as any;
    }
  }

  /**
   * Detect conflicts between local and server data
   */
  public detectConflicts(
    localEntries: (GlucoseEntry | Treatment)[],
    serverEntries: (GlucoseEntry | Treatment)[]
  ): ConflictData[] {
    const conflicts: ConflictData[] = [];
    const serverMap = new Map<string, GlucoseEntry | Treatment>();

    // Create a map of server entries by ID
    serverEntries.forEach(entry => {
      if (entry._id) {
        serverMap.set(entry._id, entry);
      }
    });

    // Check for conflicts
    localEntries.forEach(localEntry => {
      if (!localEntry._id) return;

      const serverEntry = serverMap.get(localEntry._id);
      if (serverEntry) {
        const conflict = this.compareEntries(localEntry, serverEntry);
        if (conflict) {
          conflicts.push(conflict);
          this.pendingConflicts.set(conflict.id, conflict);
        }
      }
    });

    return conflicts;
  }

  /**
   * Resolve conflicts using the specified strategy
   */
  public resolveConflicts(
    conflicts: ConflictData[],
    strategy: ResolutionStrategy = this.defaultStrategy
  ): ConflictResolutionResult {
    const resolved: ConflictData[] = [];
    const unresolved: ConflictData[] = [];

    conflicts.forEach(conflict => {
      try {
        const resolvedConflict = this.resolveConflict(conflict, strategy);
        if (resolvedConflict.resolved) {
          resolved.push(resolvedConflict);
          this.pendingConflicts.delete(conflict.id);
        } else {
          unresolved.push(resolvedConflict);
        }
      } catch (error) {
        console.error(`Failed to resolve conflict ${conflict.id}:`, error);
        unresolved.push(conflict);
      }
    });

    return {
      conflicts,
      resolved,
      unresolved,
      strategy
    };
  }

  /**
   * Resolve a single conflict
   */
  private resolveConflict(conflict: ConflictData, strategy: ResolutionStrategy): ConflictData {
    const resolvedConflict = { ...conflict };

    switch (strategy) {
      case ResolutionStrategy.SERVER_WINS:
        resolvedConflict.resolvedData = conflict.serverData;
        resolvedConflict.resolved = true;
        break;

      case ResolutionStrategy.CLIENT_WINS:
        resolvedConflict.resolvedData = conflict.localData;
        resolvedConflict.resolved = true;
        break;

      case ResolutionStrategy.MERGE:
        resolvedConflict.resolvedData = this.mergeData(conflict.localData, conflict.serverData);
        resolvedConflict.resolved = true;
        break;

      case ResolutionStrategy.MANUAL:
        // Manual resolution requires user intervention
        resolvedConflict.resolved = false;
        break;

      default:
        throw new Error(`Unknown resolution strategy: ${strategy}`);
    }

    resolvedConflict.resolution = strategy;
    return resolvedConflict;
  }

  /**
   * Compare two entries to detect conflicts
   */
  private compareEntries(
    localEntry: GlucoseEntry | Treatment,
    serverEntry: GlucoseEntry | Treatment
  ): ConflictData | null {
    // Check if entries are the same type
    if (this.isGlucoseEntry(localEntry) !== this.isGlucoseEntry(serverEntry)) {
      return null; // Different types, not a conflict
    }

    const conflictId = `${localEntry._id}_${Date.now()}`;

    // Check for timestamp conflicts
    if (this.isGlucoseEntry(localEntry) && this.isGlucoseEntry(serverEntry)) {
      const localGlucose = localEntry as GlucoseEntry;
      const serverGlucose = serverEntry as GlucoseEntry;

      if (Math.abs(localGlucose.date - serverGlucose.date) > 60000) { // 1 minute tolerance
        return {
          id: conflictId,
          type: ConflictType.TIMESTAMP_MISMATCH,
          localData: localEntry,
          serverData: serverEntry,
          timestamp: Date.now(),
          resolved: false
        };
      }

      // Check for data value conflicts
      if (localGlucose.sgv !== serverGlucose.sgv) {
        return {
          id: conflictId,
          type: ConflictType.DATA_MISMATCH,
          localData: localEntry,
          serverData: serverEntry,
          timestamp: Date.now(),
          resolved: false
        };
      }
    }

    // Check treatment conflicts
    if (this.isTreatment(localEntry) && this.isTreatment(serverEntry)) {
      const localTreatment = localEntry as Treatment;
      const serverTreatment = serverEntry as Treatment;

      if (localTreatment.eventType !== serverTreatment.eventType ||
          localTreatment.created_at !== serverTreatment.created_at) {
        return {
          id: conflictId,
          type: ConflictType.TREATMENT_CONFLICT,
          localData: localEntry,
          serverData: serverEntry,
          timestamp: Date.now(),
          resolved: false
        };
      }
    }

    return null; // No conflict detected
  }

  /**
   * Merge local and server data intelligently
   */
  private mergeData(
    localData: GlucoseEntry | Treatment,
    serverData: GlucoseEntry | Treatment
  ): GlucoseEntry | Treatment {
    if (this.isGlucoseEntry(localData) && this.isGlucoseEntry(serverData)) {
      const localGlucose = localData as GlucoseEntry;
      const serverGlucose = serverData as GlucoseEntry;

      // For glucose entries, prefer server data but keep local metadata if newer
      return {
        ...serverGlucose,
        // Keep local data if it's more recent or has additional fields
        ...(localGlucose.date > serverGlucose.date ? { date: localGlucose.date } : {}),
      };
    }

    if (this.isTreatment(localData) && this.isTreatment(serverData)) {
      const localTreatment = localData as Treatment;
      const serverTreatment = serverData as Treatment;

      // For treatments, prefer server data but merge notes if both exist
      return {
        ...serverTreatment,
        notes: this.mergeNotes(localTreatment.notes, serverTreatment.notes)
      };
    }

    // Default to server data if merge is not possible
    return serverData;
  }

  /**
   * Merge notes from local and server treatments
   */
  private mergeNotes(localNotes?: string, serverNotes?: string): string | undefined {
    if (!localNotes && !serverNotes) return undefined;
    if (!localNotes) return serverNotes;
    if (!serverNotes) return localNotes;
    
    // If both exist and are different, combine them
    if (localNotes !== serverNotes) {
      return `${serverNotes} | Local: ${localNotes}`;
    }
    
    return serverNotes;
  }

  /**
   * Get pending conflicts
   */
  public getPendingConflicts(): ConflictData[] {
    return Array.from(this.pendingConflicts.values());
  }

  /**
   * Get conflict by ID
   */
  public getConflict(id: string): ConflictData | undefined {
    return this.pendingConflicts.get(id);
  }

  /**
   * Manually resolve a conflict
   */
  public manuallyResolveConflict(
    conflictId: string,
    resolvedData: GlucoseEntry | Treatment
  ): boolean {
    const conflict = this.pendingConflicts.get(conflictId);
    if (!conflict) {
      return false;
    }

    conflict.resolvedData = resolvedData;
    conflict.resolved = true;
    conflict.resolution = ResolutionStrategy.MANUAL;
    
    this.pendingConflicts.delete(conflictId);
    return true;
  }

  /**
   * Set default resolution strategy
   */
  public setDefaultStrategy(strategy: ResolutionStrategy): void {
    this.defaultStrategy = strategy;
  }

  /**
   * Get default resolution strategy
   */
  public getDefaultStrategy(): ResolutionStrategy {
    return this.defaultStrategy;
  }

  /**
   * Clear all pending conflicts
   */
  public clearPendingConflicts(): void {
    this.pendingConflicts.clear();
  }

  /**
   * Type guard for GlucoseEntry
   */
  private isGlucoseEntry(entry: GlucoseEntry | Treatment): entry is GlucoseEntry {
    return 'sgv' in entry;
  }

  /**
   * Type guard for Treatment
   */
  private isTreatment(entry: GlucoseEntry | Treatment): entry is Treatment {
    return 'eventType' in entry;
  }
}