/**
 * ConflictResolution component for handling sync conflicts
 * Requirements: 2.3, 6.2 - Sync conflict resolution UI
 */

import React, { useState, useEffect, useCallback } from 'react';
import '../styles/ConflictResolution.css';

interface ConflictData {
  id: string;
  type: string;
  localData: any;
  serverData: any;
  timestamp: number;
  resolved: boolean;
  resolution?: string;
  resolvedData?: any;
}

interface ConflictResolutionProps {
  isOpen: boolean;
  onClose: () => void;
}

const ConflictResolution: React.FC<ConflictResolutionProps> = ({ isOpen, onClose }) => {
  const [conflicts, setConflicts] = useState<ConflictData[]>([]);
  const [selectedConflict, setSelectedConflict] = useState<ConflictData | null>(null);
  const [defaultStrategy, setDefaultStrategy] = useState<string>('SERVER_WINS');
  const [isLoading, setIsLoading] = useState(false);

  // Load conflicts and default strategy
  const loadData = useCallback(async () => {
    if (!window.electronAPI?.conflicts) return;

    try {
      setIsLoading(true);
      const [pendingConflicts, strategy] = await Promise.all([
        window.electronAPI.conflicts.getPendingConflicts(),
        window.electronAPI.conflicts.getDefaultStrategy()
      ]);

      setConflicts(pendingConflicts);
      setDefaultStrategy(strategy);
    } catch (error) {
      console.error('Failed to load conflict data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Resolve conflict with specific data
  const resolveConflict = async (conflictId: string, resolvedData: any) => {
    if (!window.electronAPI?.conflicts) return;

    try {
      const success = await window.electronAPI.conflicts.resolveConflict(conflictId, resolvedData);
      if (success) {
        // Remove resolved conflict from list
        setConflicts(prev => prev.filter(c => c.id !== conflictId));
        setSelectedConflict(null);
      }
    } catch (error) {
      console.error('Failed to resolve conflict:', error);
    }
  };

  // Update default strategy
  const updateDefaultStrategy = async (strategy: string) => {
    if (!window.electronAPI?.conflicts) return;

    try {
      await window.electronAPI.conflicts.setDefaultStrategy(strategy);
      setDefaultStrategy(strategy);
    } catch (error) {
      console.error('Failed to update default strategy:', error);
    }
  };

  // Clear all pending conflicts
  const clearAllConflicts = async () => {
    if (!window.electronAPI?.conflicts) return;

    try {
      await window.electronAPI.conflicts.clearPendingConflicts();
      setConflicts([]);
      setSelectedConflict(null);
    } catch (error) {
      console.error('Failed to clear conflicts:', error);
    }
  };

  // Format conflict type
  const formatConflictType = (type: string): string => {
    switch (type) {
      case 'DUPLICATE_ENTRY': return 'Duplicate Entry';
      case 'TIMESTAMP_MISMATCH': return 'Timestamp Mismatch';
      case 'DATA_MISMATCH': return 'Data Mismatch';
      case 'TREATMENT_CONFLICT': return 'Treatment Conflict';
      default: return type;
    }
  };

  // Format timestamp
  const formatTimestamp = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString();
  };

  // Render data comparison
  const renderDataComparison = (conflict: ConflictData) => {
    const { localData, serverData } = conflict;

    return (
      <div className="data-comparison">
        <div className="data-column">
          <h4>Local Data</h4>
          <div className="data-content">
            <pre>{JSON.stringify(localData, null, 2)}</pre>
          </div>
          <button 
            className="resolve-button local"
            onClick={() => resolveConflict(conflict.id, localData)}
          >
            Use Local Data
          </button>
        </div>
        
        <div className="data-column">
          <h4>Server Data</h4>
          <div className="data-content">
            <pre>{JSON.stringify(serverData, null, 2)}</pre>
          </div>
          <button 
            className="resolve-button server"
            onClick={() => resolveConflict(conflict.id, serverData)}
          >
            Use Server Data
          </button>
        </div>
      </div>
    );
  };

  // Setup data loading
  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  return (
    <div className="conflict-resolution-overlay" onClick={onClose}>
      <div className="conflict-resolution" onClick={(e) => e.stopPropagation()}>
        <div className="conflict-header">
          <h3>Sync Conflicts</h3>
          <div className="conflict-actions">
            <button 
              className="clear-button"
              onClick={clearAllConflicts}
              disabled={conflicts.length === 0}
            >
              Clear All
            </button>
            <button className="close-button" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="conflict-settings">
          <h4>Default Resolution Strategy</h4>
          <select 
            value={defaultStrategy} 
            onChange={(e) => updateDefaultStrategy(e.target.value)}
            className="strategy-select"
          >
            <option value="SERVER_WINS">Server Wins</option>
            <option value="CLIENT_WINS">Client Wins</option>
            <option value="MERGE">Merge Data</option>
            <option value="MANUAL">Manual Resolution</option>
          </select>
        </div>

        <div className="conflict-content">
          <div className="conflict-list">
            <h4>Pending Conflicts ({conflicts.length})</h4>
            {isLoading ? (
              <div className="conflict-loading">Loading conflicts...</div>
            ) : conflicts.length === 0 ? (
              <div className="conflict-empty">No pending conflicts</div>
            ) : (
              conflicts.map((conflict) => (
                <div 
                  key={conflict.id}
                  className={`conflict-item ${selectedConflict?.id === conflict.id ? 'selected' : ''}`}
                  onClick={() => setSelectedConflict(conflict)}
                >
                  <div className="conflict-info">
                    <div className="conflict-type">
                      {formatConflictType(conflict.type)}
                    </div>
                    <div className="conflict-time">
                      {formatTimestamp(conflict.timestamp)}
                    </div>
                  </div>
                  <div className="conflict-arrow">→</div>
                </div>
              ))
            )}
          </div>

          <div className="conflict-details">
            {selectedConflict ? (
              <div>
                <h4>Conflict Details</h4>
                <div className="conflict-meta">
                  <p><strong>Type:</strong> {formatConflictType(selectedConflict.type)}</p>
                  <p><strong>ID:</strong> {selectedConflict.id}</p>
                  <p><strong>Detected:</strong> {formatTimestamp(selectedConflict.timestamp)}</p>
                </div>
                {renderDataComparison(selectedConflict)}
              </div>
            ) : (
              <div className="no-selection">
                Select a conflict to view details
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConflictResolution;