/**
 * Tests for SyncConflictResolver
 * Requirements: 2.3, 6.2 - Sync conflict resolution
 */

import { SyncConflictResolver, ConflictType, ResolutionStrategy } from '../SyncConflictResolver';
import { GlucoseEntry, Treatment } from '../../../shared/types';

describe('SyncConflictResolver', () => {
  let conflictResolver: SyncConflictResolver;

  beforeEach(() => {
    // Reset singleton instance
    SyncConflictResolver.resetInstance();
    conflictResolver = SyncConflictResolver.getInstance();
  });

  describe('initialization', () => {
    it('should initialize successfully', () => {
      expect(conflictResolver).toBeDefined();
      expect(conflictResolver.getDefaultStrategy()).toBe(ResolutionStrategy.SERVER_WINS);
    });

    it('should return the same instance (singleton)', () => {
      const instance1 = SyncConflictResolver.getInstance();
      const instance2 = SyncConflictResolver.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('conflict detection', () => {
    it('should detect glucose value conflicts', () => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125 // Different glucose value
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe(ConflictType.DATA_MISMATCH);
    });

    it('should detect timestamp conflicts', () => {
      const baseTime = Date.now();
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: baseTime,
        dateString: new Date(baseTime).toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        date: baseTime + 120000, // 2 minutes difference
        dateString: new Date(baseTime + 120000).toISOString()
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe(ConflictType.TIMESTAMP_MISMATCH);
    });

    it('should detect treatment conflicts', () => {
      const localTreatment: Treatment = {
        _id: 'test-1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'user1'
      };

      const serverTreatment: Treatment = {
        ...localTreatment,
        eventType: 'Site Change' // Different event type
      };

      const conflicts = conflictResolver.detectConflicts([localTreatment], [serverTreatment]);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe(ConflictType.TREATMENT_CONFLICT);
    });

    it('should not detect conflicts for identical entries', () => {
      const entry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const conflicts = conflictResolver.detectConflicts([entry], [entry]);

      expect(conflicts).toHaveLength(0);
    });

    it('should handle entries without IDs', () => {
      const localEntry: GlucoseEntry = {
        _id: undefined as any,
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);

      expect(conflicts).toHaveLength(0);
    });
  });

  describe('conflict resolution', () => {
    let testConflict: any;

    beforeEach(() => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);
      testConflict = conflicts[0];
    });

    it('should resolve conflicts with SERVER_WINS strategy', () => {
      const result = conflictResolver.resolveConflicts([testConflict], ResolutionStrategy.SERVER_WINS);

      expect(result.resolved).toHaveLength(1);
      expect(result.unresolved).toHaveLength(0);
      expect((result.resolved[0].resolvedData as GlucoseEntry).sgv).toBe(125); // Server value
    });

    it('should resolve conflicts with CLIENT_WINS strategy', () => {
      const result = conflictResolver.resolveConflicts([testConflict], ResolutionStrategy.CLIENT_WINS);

      expect(result.resolved).toHaveLength(1);
      expect(result.unresolved).toHaveLength(0);
      expect((result.resolved[0].resolvedData as GlucoseEntry).sgv).toBe(120); // Local value
    });

    it('should resolve conflicts with MERGE strategy', () => {
      const result = conflictResolver.resolveConflicts([testConflict], ResolutionStrategy.MERGE);

      expect(result.resolved).toHaveLength(1);
      expect(result.unresolved).toHaveLength(0);
      expect(result.resolved[0].resolvedData).toBeDefined();
    });

    it('should handle MANUAL strategy', () => {
      const result = conflictResolver.resolveConflicts([testConflict], ResolutionStrategy.MANUAL);

      expect(result.resolved).toHaveLength(0);
      expect(result.unresolved).toHaveLength(1);
      expect(result.unresolved[0].resolved).toBe(false);
    });
  });

  describe('data merging', () => {
    it('should merge glucose entries intelligently', () => {
      const baseTime = Date.now();
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: baseTime + 60000, // 1 minute newer
        dateString: new Date(baseTime + 60000).toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'local',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 125,
        date: baseTime,
        dateString: new Date(baseTime).toISOString(),
        trend: 3,
        direction: 'FortyFiveUp',
        device: 'server',
        type: 'sgv'
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);
      const result = conflictResolver.resolveConflicts(conflicts, ResolutionStrategy.MERGE);

      expect(result.resolved).toHaveLength(1);
      const mergedData = result.resolved[0].resolvedData as GlucoseEntry;
      expect(mergedData.date).toBe(localEntry.date); // Newer timestamp from local
      expect(mergedData.sgv).toBe(serverEntry.sgv); // Server data preferred
    });

    it('should merge treatment notes', () => {
      const localTreatment: Treatment = {
        _id: 'test-1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'user1',
        notes: 'Local note'
      };

      const serverTreatment: Treatment = {
        _id: 'test-1',
        eventType: 'Sensor Change',
        created_at: new Date().toISOString(),
        enteredBy: 'user1',
        notes: 'Server note'
      };

      // Manually test merge logic
      const mergedData = (conflictResolver as any).mergeData(localTreatment, serverTreatment);
      
      expect(mergedData.notes).toContain('Server note');
      expect(mergedData.notes).toContain('Local note');
    });
  });

  describe('manual resolution', () => {
    it('should manually resolve conflicts', () => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);
      const conflictId = conflicts[0].id;

      const customResolution: GlucoseEntry = {
        ...localEntry,
        sgv: 122 // Custom value
      };

      const success = conflictResolver.manuallyResolveConflict(conflictId, customResolution);

      expect(success).toBe(true);
      expect(conflictResolver.getPendingConflicts()).toHaveLength(0);
    });

    it('should handle invalid conflict ID', () => {
      const dummyEntry: GlucoseEntry = {
        _id: 'dummy',
        sgv: 100,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };
      
      const success = conflictResolver.manuallyResolveConflict('invalid-id', dummyEntry);

      expect(success).toBe(false);
    });
  });

  describe('pending conflicts management', () => {
    it('should track pending conflicts', () => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      conflictResolver.detectConflicts([localEntry], [serverEntry]);

      const pendingConflicts = conflictResolver.getPendingConflicts();
      expect(pendingConflicts).toHaveLength(1);
    });

    it('should get specific conflict by ID', () => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);
      const conflictId = conflicts[0].id;

      const conflict = conflictResolver.getConflict(conflictId);
      expect(conflict).toBeDefined();
      expect(conflict?.id).toBe(conflictId);
    });

    it('should clear pending conflicts', () => {
      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      conflictResolver.detectConflicts([localEntry], [serverEntry]);
      conflictResolver.clearPendingConflicts();

      const pendingConflicts = conflictResolver.getPendingConflicts();
      expect(pendingConflicts).toHaveLength(0);
    });
  });

  describe('strategy management', () => {
    it('should set and get default strategy', () => {
      conflictResolver.setDefaultStrategy(ResolutionStrategy.CLIENT_WINS);

      expect(conflictResolver.getDefaultStrategy()).toBe(ResolutionStrategy.CLIENT_WINS);
    });

    it('should use default strategy when none specified', () => {
      conflictResolver.setDefaultStrategy(ResolutionStrategy.CLIENT_WINS);

      const localEntry: GlucoseEntry = {
        _id: 'test-1',
        sgv: 120,
        date: Date.now(),
        dateString: new Date().toISOString(),
        trend: 4,
        direction: 'Flat',
        device: 'test',
        type: 'sgv'
      };

      const serverEntry: GlucoseEntry = {
        ...localEntry,
        sgv: 125
      };

      const conflicts = conflictResolver.detectConflicts([localEntry], [serverEntry]);
      const result = conflictResolver.resolveConflicts(conflicts); // No strategy specified

      expect(result.strategy).toBe(ResolutionStrategy.CLIENT_WINS);
      expect((result.resolved[0].resolvedData as GlucoseEntry).sgv).toBe(120); // Local value
    });
  });
});