/**
 * Diagnostic Service for connection testing and troubleshooting
 * Requirements: 5.5, 5.6 - Connection diagnostics and troubleshooting
 */

import { EventEmitter } from 'events';
import axios, { AxiosError } from 'axios';
import * as fs from 'fs/promises';
import * as path from 'path';
import { app } from 'electron';
import { ApiService } from './ApiService';
import { SettingsManager } from './SettingsManager';

/**
 * Diagnostic test result interface
 */
export interface DiagnosticResult {
  test: string;
  status: 'pass' | 'fail' | 'warning' | 'info';
  message: string;
  details?: any;
  timestamp: number;
  duration?: number;
}

/**
 * System information interface
 */
export interface SystemInfo {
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

/**
 * Connection test result interface
 */
export interface ConnectionTestResult {
  url: string;
  reachable: boolean;
  responseTime?: number;
  statusCode?: number;
  error?: string;
  headers?: Record<string, string>;
  sslInfo?: {
    valid: boolean;
    issuer?: string;
    validFrom?: string;
    validTo?: string;
  };
}

/**
 * Error report interface
 */
export interface ErrorReport {
  errorId: string;
  message: string;
  stack: string;
  timestamp: number;
  type?: string;
  severity?: string;
  context?: Record<string, any>;
  systemInfo?: SystemInfo;
  componentStack?: string;
  userAgent?: string;
  url?: string;
}

/**
 * Log entry interface
 */
export interface LogEntry {
  timestamp: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context?: Record<string, any>;
  source?: string;
}

/**
 * DiagnosticService class
 */
export class DiagnosticService extends EventEmitter {
  private static instance: DiagnosticService;
  private settingsManager: SettingsManager;
  private logBuffer: LogEntry[] = [];
  private maxLogEntries: number = 1000;
  private logFilePath: string;

  private constructor() {
    super();
    this.settingsManager = SettingsManager.getInstance();
    this.logFilePath = path.join(app.getPath('userData'), 'logs', 'diagnostic.log');
    this.initializeLogging();
  }

  public static getInstance(): DiagnosticService {
    if (!DiagnosticService.instance) {
      DiagnosticService.instance = new DiagnosticService();
    }
    return DiagnosticService.instance;
  }

  // For testing purposes
  public static resetInstance(): void {
    if (DiagnosticService.instance) {
      DiagnosticService.instance.removeAllListeners();
      DiagnosticService.instance = null as any;
    }
  }

  /**
   * Initialize logging system
   */
  private async initializeLogging(): Promise<void> {
    try {
      const logDir = path.dirname(this.logFilePath);
      await fs.mkdir(logDir, { recursive: true });
      this.log('info', 'Diagnostic service initialized');
    } catch (error) {
      console.error('Failed to initialize logging:', error);
    }
  }

  /**
   * Log a message
   */
  public log(level: LogEntry['level'], message: string, context?: Record<string, any>, source?: string): void {
    const entry: LogEntry = {
      timestamp: Date.now(),
      level,
      message,
      context,
      source
    };

    // Add to buffer
    this.logBuffer.push(entry);
    
    // Trim buffer if needed
    if (this.logBuffer.length > this.maxLogEntries) {
      this.logBuffer = this.logBuffer.slice(-this.maxLogEntries);
    }

    // Write to file (async, don't wait)
    this.writeLogToFile(entry).catch(console.error);

    // Emit event
    this.emit('log', entry);

    // Also log to console in development
    if (process.env.NODE_ENV === 'development') {
      const timestamp = new Date(entry.timestamp).toISOString();
      const contextStr = context ? ` ${JSON.stringify(context)}` : '';
      const sourceStr = source ? ` [${source}]` : '';
      console.log(`[${timestamp}] ${level.toUpperCase()}${sourceStr}: ${message}${contextStr}`);
    }
  }

  /**
   * Write log entry to file
   */
  private async writeLogToFile(entry: LogEntry): Promise<void> {
    try {
      const timestamp = new Date(entry.timestamp).toISOString();
      const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : '';
      const sourceStr = entry.source ? ` [${entry.source}]` : '';
      const logLine = `[${timestamp}] ${entry.level.toUpperCase()}${sourceStr}: ${entry.message}${contextStr}\n`;
      
      await fs.appendFile(this.logFilePath, logLine);
    } catch (error) {
      console.error('Failed to write log to file:', error);
    }
  }

  /**
   * Get recent log entries
   */
  public getLogs(limit?: number, level?: LogEntry['level']): LogEntry[] {
    let logs = [...this.logBuffer];
    
    if (level) {
      logs = logs.filter(entry => entry.level === level);
    }
    
    if (limit) {
      logs = logs.slice(-limit);
    }
    
    return logs.reverse(); // Most recent first
  }

  /**
   * Clear log buffer
   */
  public clearLogs(): void {
    this.logBuffer = [];
    this.log('info', 'Log buffer cleared');
  }

  /**
   * Run comprehensive diagnostic tests
   */
  public async runDiagnostics(): Promise<DiagnosticResult[]> {
    this.log('info', 'Starting comprehensive diagnostics');
    const results: DiagnosticResult[] = [];

    try {
      // System information test
      results.push(await this.testSystemInfo());

      // Settings validation test
      results.push(await this.testSettings());

      // Network connectivity test
      results.push(await this.testNetworkConnectivity());

      // Nightscout connection test
      const connectionResult = await this.testNightscoutConnection();
      results.push(...connectionResult);

      // Database test
      results.push(await this.testDatabase());

      // File system permissions test
      results.push(await this.testFileSystemPermissions());

      this.log('info', 'Diagnostics completed', { testsRun: results.length });
    } catch (error) {
      this.log('error', 'Diagnostics failed', { error: (error as Error).message });
      results.push({
        test: 'diagnostic_runner',
        status: 'fail',
        message: 'Failed to run diagnostics',
        details: (error as Error).message,
        timestamp: Date.now()
      });
    }

    return results;
  }

  /**
   * Test system information
   */
  private async testSystemInfo(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      const systemInfo = await this.getSystemInfo();
      
      return {
        test: 'system_info',
        status: 'info',
        message: 'System information collected',
        details: systemInfo,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      return {
        test: 'system_info',
        status: 'warning',
        message: 'Failed to collect system information',
        details: (error as Error).message,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test settings validation
   */
  private async testSettings(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      const settings = await this.settingsManager.getSettings();
      
      if (!settings) {
        return {
          test: 'settings_validation',
          status: 'warning',
          message: 'No settings found',
          timestamp: Date.now(),
          duration: Date.now() - startTime
        };
      }

      const issues: string[] = [];
      
      if (!settings.nightscoutUrl) {
        issues.push('Nightscout URL not configured');
      } else if (!this.isValidUrl(settings.nightscoutUrl)) {
        issues.push('Invalid Nightscout URL format');
      }
      
      if (!settings.apiSecret) {
        issues.push('API secret not configured');
      }
      
      if (issues.length > 0) {
        return {
          test: 'settings_validation',
          status: 'warning',
          message: 'Settings validation issues found',
          details: { issues },
          timestamp: Date.now(),
          duration: Date.now() - startTime
        };
      }

      return {
        test: 'settings_validation',
        status: 'pass',
        message: 'Settings validation passed',
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      return {
        test: 'settings_validation',
        status: 'fail',
        message: 'Settings validation failed',
        details: (error as Error).message,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test network connectivity
   */
  private async testNetworkConnectivity(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      // Test basic internet connectivity
      const testUrls = [
        'https://www.google.com',
        'https://www.cloudflare.com',
        'https://httpbin.org/get'
      ];

      const results = await Promise.allSettled(
        testUrls.map(url => this.testConnection(url, 5000))
      );

      const successful = results.filter(result => result.status === 'fulfilled').length;
      
      if (successful === 0) {
        return {
          test: 'network_connectivity',
          status: 'fail',
          message: 'No internet connectivity detected',
          details: { testUrls, successful, total: testUrls.length },
          timestamp: Date.now(),
          duration: Date.now() - startTime
        };
      } else if (successful < testUrls.length) {
        return {
          test: 'network_connectivity',
          status: 'warning',
          message: 'Limited internet connectivity',
          details: { testUrls, successful, total: testUrls.length },
          timestamp: Date.now(),
          duration: Date.now() - startTime
        };
      }

      return {
        test: 'network_connectivity',
        status: 'pass',
        message: 'Internet connectivity confirmed',
        details: { testUrls, successful, total: testUrls.length },
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      return {
        test: 'network_connectivity',
        status: 'fail',
        message: 'Network connectivity test failed',
        details: (error as Error).message,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test Nightscout connection
   */
  private async testNightscoutConnection(): Promise<DiagnosticResult[]> {
    const results: DiagnosticResult[] = [];
    
    try {
      const settings = await this.settingsManager.getSettings();
      
      if (!settings?.nightscoutUrl) {
        results.push({
          test: 'nightscout_connection',
          status: 'warning',
          message: 'Nightscout URL not configured',
          timestamp: Date.now()
        });
        return results;
      }

      // Test basic connectivity
      const connectionResult = await this.testConnection(settings.nightscoutUrl);
      results.push({
        test: 'nightscout_reachability',
        status: connectionResult.reachable ? 'pass' : 'fail',
        message: connectionResult.reachable 
          ? `Nightscout server reachable (${connectionResult.responseTime}ms)`
          : `Nightscout server unreachable: ${connectionResult.error}`,
        details: connectionResult,
        timestamp: Date.now()
      });

      if (connectionResult.reachable) {
        // Test API endpoints
        try {
          const apiService = new ApiService(settings.nightscoutUrl, settings.apiSecret || '');
          
          // Test status endpoint
          const statusResult = await this.testApiEndpoint(apiService, 'status');
          results.push(statusResult);
          
          // Test entries endpoint
          const entriesResult = await this.testApiEndpoint(apiService, 'entries');
          results.push(entriesResult);
          
          // Test treatments endpoint
          const treatmentsResult = await this.testApiEndpoint(apiService, 'treatments');
          results.push(treatmentsResult);
          
        } catch (error) {
          results.push({
            test: 'nightscout_api',
            status: 'fail',
            message: 'API service initialization failed',
            details: (error as Error).message,
            timestamp: Date.now()
          });
        }
      }
    } catch (error) {
      results.push({
        test: 'nightscout_connection',
        status: 'fail',
        message: 'Nightscout connection test failed',
        details: (error as Error).message,
        timestamp: Date.now()
      });
    }

    return results;
  }

  /**
   * Test API endpoint
   */
  private async testApiEndpoint(apiService: ApiService, endpoint: string): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      let result;
      
      switch (endpoint) {
        case 'status':
          result = await apiService.getServerStatus();
          break;
        case 'entries':
          result = await apiService.getEntries(1);
          break;
        case 'treatments':
          result = await apiService.getTreatments();
          break;
        default:
          throw new Error(`Unknown endpoint: ${endpoint}`);
      }

      return {
        test: `nightscout_api_${endpoint}`,
        status: 'pass',
        message: `${endpoint} endpoint working`,
        details: { responseSize: JSON.stringify(result).length },
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      const axiosError = error as AxiosError;
      return {
        test: `nightscout_api_${endpoint}`,
        status: 'fail',
        message: `${endpoint} endpoint failed`,
        details: {
          error: axiosError.message,
          status: axiosError.response?.status,
          statusText: axiosError.response?.statusText
        },
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test database connectivity
   */
  private async testDatabase(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      // Import DataStore dynamically to avoid circular dependencies
      const { DataStore } = await import('../store/DataStore');
      const dataStore = new DataStore();
      
      // Test basic database operations
      await dataStore.getEntries({ start: new Date(Date.now() - 1000), end: new Date() });
      
      return {
        test: 'database_connectivity',
        status: 'pass',
        message: 'Database connectivity confirmed',
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      return {
        test: 'database_connectivity',
        status: 'fail',
        message: 'Database connectivity failed',
        details: (error as Error).message,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test file system permissions
   */
  private async testFileSystemPermissions(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    
    try {
      const userDataPath = app.getPath('userData');
      const testFile = path.join(userDataPath, 'test-permissions.tmp');
      
      // Test write permission
      await fs.writeFile(testFile, 'test');
      
      // Test read permission
      await fs.readFile(testFile);
      
      // Test delete permission
      await fs.unlink(testFile);
      
      return {
        test: 'filesystem_permissions',
        status: 'pass',
        message: 'File system permissions confirmed',
        details: { userDataPath },
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    } catch (error) {
      return {
        test: 'filesystem_permissions',
        status: 'fail',
        message: 'File system permissions failed',
        details: (error as Error).message,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Test connection to a URL
   */
  public async testConnection(url: string, timeout: number = 10000): Promise<ConnectionTestResult> {
    const startTime = Date.now();
    
    try {
      const response = await axios.get(url, {
        timeout,
        validateStatus: () => true, // Don't throw on HTTP error status
        maxRedirects: 5
      });

      return {
        url,
        reachable: true,
        responseTime: Date.now() - startTime,
        statusCode: response.status,
        headers: response.headers as Record<string, string>
      };
    } catch (error) {
      const axiosError = error as AxiosError;
      return {
        url,
        reachable: false,
        error: axiosError.message,
        responseTime: Date.now() - startTime
      };
    }
  }

  /**
   * Get system information
   */
  public async getSystemInfo(): Promise<SystemInfo> {
    const process = await import('process');
    
    return {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      electronVersion: process.versions.electron || 'unknown',
      appVersion: app.getVersion(),
      userAgent: `Nightscout Desktop Client/${app.getVersion()} (${process.platform})`,
      memory: {
        total: process.memoryUsage().heapTotal,
        used: process.memoryUsage().heapUsed,
        available: process.memoryUsage().heapTotal - process.memoryUsage().heapUsed
      },
      network: {
        online: true // Will be updated by network status monitoring
      }
    };
  }

  /**
   * Report an error
   */
  public async reportError(errorReport: ErrorReport): Promise<void> {
    try {
      // Add system info if not provided
      if (!errorReport.systemInfo) {
        errorReport.systemInfo = await this.getSystemInfo();
      }

      // Log the error
      this.log('error', 'Error reported', {
        errorId: errorReport.errorId,
        message: errorReport.message,
        type: errorReport.type,
        severity: errorReport.severity
      });

      // Write detailed error report to file
      const errorDir = path.join(app.getPath('userData'), 'errors');
      await fs.mkdir(errorDir, { recursive: true });
      
      const errorFile = path.join(errorDir, `error-${errorReport.errorId}.json`);
      await fs.writeFile(errorFile, JSON.stringify(errorReport, null, 2));

      this.log('info', 'Error report saved', { errorId: errorReport.errorId, file: errorFile });
    } catch (error) {
      console.error('Failed to report error:', error);
      this.log('error', 'Failed to report error', { error: (error as Error).message });
    }
  }

  /**
   * Get error reports
   */
  public async getErrorReports(limit?: number): Promise<ErrorReport[]> {
    try {
      const errorDir = path.join(app.getPath('userData'), 'errors');
      const files = await fs.readdir(errorDir);
      
      const errorFiles = files
        .filter(file => file.startsWith('error-') && file.endsWith('.json'))
        .sort()
        .reverse(); // Most recent first

      const limitedFiles = limit ? errorFiles.slice(0, limit) : errorFiles;
      
      const reports: ErrorReport[] = [];
      
      for (const file of limitedFiles) {
        try {
          const filePath = path.join(errorDir, file);
          const content = await fs.readFile(filePath, 'utf-8');
          const report = JSON.parse(content) as ErrorReport;
          reports.push(report);
        } catch (error) {
          console.error(`Failed to read error report ${file}:`, error);
        }
      }
      
      return reports;
    } catch (error) {
      console.error('Failed to get error reports:', error);
      return [];
    }
  }

  /**
   * Clear error reports
   */
  public async clearErrorReports(): Promise<void> {
    try {
      const errorDir = path.join(app.getPath('userData'), 'errors');
      const files = await fs.readdir(errorDir);
      
      const errorFiles = files.filter(file => file.startsWith('error-') && file.endsWith('.json'));
      
      for (const file of errorFiles) {
        await fs.unlink(path.join(errorDir, file));
      }
      
      this.log('info', 'Error reports cleared', { count: errorFiles.length });
    } catch (error) {
      console.error('Failed to clear error reports:', error);
      this.log('error', 'Failed to clear error reports', { error: (error as Error).message });
    }
  }

  /**
   * Validate URL format
   */
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Shutdown the service
   */
  public shutdown(): void {
    this.removeAllListeners();
    this.log('info', 'Diagnostic service shutdown');
  }
}