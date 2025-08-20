/**
 * Diagnostic Panel component for connection testing and troubleshooting
 * Requirements: 5.5, 5.6 - Connection diagnostics and troubleshooting
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useErrorContext } from '../contexts/ErrorContext';
import LoadingIndicator from './LoadingIndicator';
import '../styles/DiagnosticPanel.css';

interface DiagnosticResult {
  test: string;
  status: 'pass' | 'fail' | 'warning' | 'info';
  message: string;
  details?: any;
  timestamp: number;
  duration?: number;
}

interface SystemInfo {
  platform: string;
  arch: string;
  nodeVersion: string;
  electronVersion: string;
  appVersion: string;
  userAgent: string;
  memory: {
    total: number;
    used: number;
    available: number;
  };
  network: {
    online: boolean;
    connectionType?: string;
  };
}

interface ConnectionTestResult {
  url: string;
  reachable: boolean;
  responseTime?: number;
  statusCode?: number;
  error?: string;
  headers?: Record<string, string>;
}

interface LogEntry {
  timestamp: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context?: Record<string, any>;
  source?: string;
}

interface DiagnosticPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const DiagnosticPanel: React.FC<DiagnosticPanelProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'diagnostics' | 'connection' | 'logs' | 'system'>('diagnostics');
  const [isRunningDiagnostics, setIsRunningDiagnostics] = useState(false);
  const [diagnosticResults, setDiagnosticResults] = useState<DiagnosticResult[]>([]);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [connectionTest, setConnectionTest] = useState<{
    url: string;
    result: ConnectionTestResult | null;
    isLoading: boolean;
  }>({
    url: '',
    result: null,
    isLoading: false
  });

  const { showNetworkError, showApiError } = useErrorContext();

  // Load initial data
  useEffect(() => {
    if (isOpen) {
      loadSystemInfo();
      loadLogs();
    }
  }, [isOpen]);

  const loadSystemInfo = async () => {
    try {
      if (window.electronAPI?.diagnostics?.getSystemInfo) {
        const info = await window.electronAPI.diagnostics.getSystemInfo();
        setSystemInfo(info);
      }
    } catch (error) {
      console.error('Failed to load system info:', error);
    }
  };

  const loadLogs = async () => {
    try {
      if (window.electronAPI?.diagnostics?.getLogs) {
        const logEntries = await window.electronAPI.diagnostics.getLogs(100);
        setLogs(logEntries);
      }
    } catch (error) {
      console.error('Failed to load logs:', error);
    }
  };

  const runDiagnostics = async () => {
    setIsRunningDiagnostics(true);
    setDiagnosticResults([]);

    try {
      if (window.electronAPI?.diagnostics?.runDiagnostics) {
        const results = await window.electronAPI.diagnostics.runDiagnostics();
        setDiagnosticResults(results);
      }
    } catch (error) {
      console.error('Diagnostics failed:', error);
      showApiError('Failed to run diagnostics', undefined, (error as Error).message);
    } finally {
      setIsRunningDiagnostics(false);
    }
  };

  const testConnection = async () => {
    if (!connectionTest.url.trim()) return;

    setConnectionTest(prev => ({ ...prev, isLoading: true, result: null }));

    try {
      if (window.electronAPI?.diagnostics?.testConnection) {
        const result = await window.electronAPI.diagnostics.testConnection(connectionTest.url);
        setConnectionTest(prev => ({ ...prev, result, isLoading: false }));
      }
    } catch (error) {
      console.error('Connection test failed:', error);
      showNetworkError('Connection test failed', (error as Error).message);
      setConnectionTest(prev => ({ ...prev, isLoading: false }));
    }
  };

  const clearLogs = async () => {
    try {
      if (window.electronAPI?.diagnostics?.clearLogs) {
        await window.electronAPI.diagnostics.clearLogs();
        setLogs([]);
      }
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  };

  const exportDiagnostics = async () => {
    try {
      const diagnosticData = {
        timestamp: new Date().toISOString(),
        systemInfo,
        diagnosticResults,
        logs: logs.slice(0, 50), // Last 50 log entries
        connectionTest: connectionTest.result
      };

      const dataStr = JSON.stringify(diagnosticData, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `nightscout-diagnostics-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export diagnostics:', error);
    }
  };

  const getStatusIcon = (status: DiagnosticResult['status']): string => {
    switch (status) {
      case 'pass': return '✅';
      case 'fail': return '❌';
      case 'warning': return '⚠️';
      case 'info': return 'ℹ️';
      default: return '❓';
    }
  };

  const getStatusClass = (status: DiagnosticResult['status']): string => {
    switch (status) {
      case 'pass': return 'status-pass';
      case 'fail': return 'status-fail';
      case 'warning': return 'status-warning';
      case 'info': return 'status-info';
      default: return 'status-unknown';
    }
  };

  const formatTimestamp = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString();
  };

  const formatBytes = (bytes: number): string => {
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  };

  if (!isOpen) return null;

  return (
    <div className="diagnostic-panel-overlay" onClick={onClose}>
      <div className="diagnostic-panel" onClick={(e) => e.stopPropagation()}>
        <div className="diagnostic-header">
          <h2>Diagnostics & Troubleshooting</h2>
          <div className="diagnostic-actions">
            <button className="export-button" onClick={exportDiagnostics}>
              Export Report
            </button>
            <button className="close-button" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="diagnostic-tabs">
          <button
            className={`tab ${activeTab === 'diagnostics' ? 'active' : ''}`}
            onClick={() => setActiveTab('diagnostics')}
          >
            Diagnostics
          </button>
          <button
            className={`tab ${activeTab === 'connection' ? 'active' : ''}`}
            onClick={() => setActiveTab('connection')}
          >
            Connection Test
          </button>
          <button
            className={`tab ${activeTab === 'logs' ? 'active' : ''}`}
            onClick={() => setActiveTab('logs')}
          >
            Logs
          </button>
          <button
            className={`tab ${activeTab === 'system' ? 'active' : ''}`}
            onClick={() => setActiveTab('system')}
          >
            System Info
          </button>
        </div>

        <div className="diagnostic-content">
          {activeTab === 'diagnostics' && (
            <div className="diagnostics-tab">
              <div className="tab-header">
                <h3>System Diagnostics</h3>
                <button
                  className="run-diagnostics-button"
                  onClick={runDiagnostics}
                  disabled={isRunningDiagnostics}
                >
                  {isRunningDiagnostics ? 'Running...' : 'Run Diagnostics'}
                </button>
              </div>

              {isRunningDiagnostics && (
                <div className="diagnostics-loading">
                  <LoadingIndicator message="Running diagnostic tests..." />
                </div>
              )}

              {diagnosticResults.length > 0 && (
                <div className="diagnostic-results">
                  {diagnosticResults.map((result, index) => (
                    <div key={index} className={`diagnostic-result ${getStatusClass(result.status)}`}>
                      <div className="result-header">
                        <span className="result-icon">{getStatusIcon(result.status)}</span>
                        <span className="result-test">{result.test.replace(/_/g, ' ')}</span>
                        <span className="result-status">{result.status}</span>
                        {result.duration && (
                          <span className="result-duration">{result.duration}ms</span>
                        )}
                      </div>
                      <div className="result-message">{result.message}</div>
                      {result.details && (
                        <details className="result-details">
                          <summary>Details</summary>
                          <pre>{JSON.stringify(result.details, null, 2)}</pre>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'connection' && (
            <div className="connection-tab">
              <div className="tab-header">
                <h3>Connection Test</h3>
              </div>

              <div className="connection-test">
                <div className="connection-input">
                  <input
                    type="url"
                    placeholder="Enter URL to test (e.g., https://your-nightscout.herokuapp.com)"
                    value={connectionTest.url}
                    onChange={(e) => setConnectionTest(prev => ({ ...prev, url: e.target.value }))}
                    onKeyPress={(e) => e.key === 'Enter' && testConnection()}
                  />
                  <button
                    onClick={testConnection}
                    disabled={connectionTest.isLoading || !connectionTest.url.trim()}
                  >
                    {connectionTest.isLoading ? 'Testing...' : 'Test'}
                  </button>
                </div>

                {connectionTest.isLoading && (
                  <LoadingIndicator message="Testing connection..." />
                )}

                {connectionTest.result && (
                  <div className={`connection-result ${connectionTest.result.reachable ? 'success' : 'error'}`}>
                    <div className="result-header">
                      <span className="result-icon">
                        {connectionTest.result.reachable ? '✅' : '❌'}
                      </span>
                      <span className="result-url">{connectionTest.result.url}</span>
                    </div>
                    
                    {connectionTest.result.reachable ? (
                      <div className="result-success">
                        <p>Connection successful!</p>
                        <div className="connection-details">
                          <div>Response Time: {connectionTest.result.responseTime}ms</div>
                          <div>Status Code: {connectionTest.result.statusCode}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="result-error">
                        <p>Connection failed: {connectionTest.result.error}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="logs-tab">
              <div className="tab-header">
                <h3>Application Logs</h3>
                <div className="log-actions">
                  <button onClick={loadLogs}>Refresh</button>
                  <button onClick={clearLogs}>Clear</button>
                </div>
              </div>

              <div className="logs-container">
                {logs.length === 0 ? (
                  <div className="no-logs">No logs available</div>
                ) : (
                  logs.map((log, index) => (
                    <div key={index} className={`log-entry log-${log.level}`}>
                      <span className="log-timestamp">
                        {formatTimestamp(log.timestamp)}
                      </span>
                      <span className="log-level">{log.level.toUpperCase()}</span>
                      {log.source && <span className="log-source">[{log.source}]</span>}
                      <span className="log-message">{log.message}</span>
                      {log.context && (
                        <details className="log-context">
                          <summary>Context</summary>
                          <pre>{JSON.stringify(log.context, null, 2)}</pre>
                        </details>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'system' && (
            <div className="system-tab">
              <div className="tab-header">
                <h3>System Information</h3>
                <button onClick={loadSystemInfo}>Refresh</button>
              </div>

              {systemInfo ? (
                <div className="system-info">
                  <div className="info-section">
                    <h4>Application</h4>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">Version:</span>
                        <span className="info-value">{systemInfo.appVersion}</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">Electron:</span>
                        <span className="info-value">{systemInfo.electronVersion}</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">Node.js:</span>
                        <span className="info-value">{systemInfo.nodeVersion}</span>
                      </div>
                    </div>
                  </div>

                  <div className="info-section">
                    <h4>System</h4>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">Platform:</span>
                        <span className="info-value">{systemInfo.platform}</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">Architecture:</span>
                        <span className="info-value">{systemInfo.arch}</span>
                      </div>
                    </div>
                  </div>

                  <div className="info-section">
                    <h4>Memory</h4>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">Total:</span>
                        <span className="info-value">{formatBytes(systemInfo.memory.total)}</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">Used:</span>
                        <span className="info-value">{formatBytes(systemInfo.memory.used)}</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">Available:</span>
                        <span className="info-value">{formatBytes(systemInfo.memory.available)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="info-section">
                    <h4>Network</h4>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">Status:</span>
                        <span className="info-value">
                          {systemInfo.network.online ? '🟢 Online' : '🔴 Offline'}
                        </span>
                      </div>
                      {systemInfo.network.connectionType && (
                        <div className="info-item">
                          <span className="info-label">Type:</span>
                          <span className="info-value">{systemInfo.network.connectionType}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <LoadingIndicator message="Loading system information..." />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DiagnosticPanel;