/**
 * DiagnosticService tests
 * Requirements: 5.5, 5.6 - Connection diagnostics and troubleshooting
 */

import { DiagnosticService } from '../DiagnosticService';
import { SettingsManager } from '../SettingsManager';
import axios from 'axios';
import * as fs from 'fs/promises';
import { app } from 'electron';

// Mock dependencies
jest.mock('axios');
jest.mock('fs/promises');
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn().mockReturnValue('/mock/user/data'),
    getVersion: jest.fn().mockReturnValue('1.0.0')
  }
}));
jest.mock('../SettingsManager');
jest.mock('../ApiService');

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedFs = fs as jest.Mocked<typeof fs>;
const mockedApp = app as jest.Mocked<typeof app>;

describe('DiagnosticService', () => {
  let diagnosticService: DiagnosticService;
  let mockSettingsManager: jest.Mocked<SettingsManager>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset singleton
    DiagnosticService.resetInstance();
    
    // Mock SettingsManager
    mockSettingsManager = {
      getSettings: jest.fn(),
      getInstance: jest.fn()
    } as any;
    
    (SettingsManager.getInstance as jest.Mock).mockReturnValue(mockSettingsManager);
    
    diagnosticService = DiagnosticService.getInstance();
    
    // Mock fs operations
    mockedFs.mkdir.mockResolvedValue(undefined);
    mockedFs.appendFile.mockResolvedValue(undefined);
    mockedFs.writeFile.mockResolvedValue(undefined);
    mockedFs.readFile.mockResolvedValue('test content');
    mockedFs.unlink.mockResolvedValue(undefined);
    mockedFs.readdir.mockResolvedValue([]);
  });

  afterEach(() => {
    diagnosticService.shutdown();
  });

  describe('getInstance', () => {
    it('returns singleton instance', () => {
      const instance1 = DiagnosticService.getInstance();
      const instance2 = DiagnosticService.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('logging', () => {
    it('logs messages with correct format', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      process.env.NODE_ENV = 'development';

      diagnosticService.log('info', 'Test message', { key: 'value' }, 'test-source');

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringMatching(/\[.*\] INFO \[test-source\]: Test message {"key":"value"}/)
      );

      consoleSpy.mockRestore();
      delete process.env.NODE_ENV;
    });

    it('writes logs to file', async () => {
      diagnosticService.log('error', 'Test error');

      // Wait for async file write
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockedFs.appendFile).toHaveBeenCalledWith(
        expect.stringContaining('diagnostic.log'),
        expect.stringMatching(/\[.*\] ERROR: Test error\n/)
      );
    });

    it('maintains log buffer with size limit', () => {
      // Add logs beyond buffer size
      for (let i = 0; i < 1100; i++) {
        diagnosticService.log('info', `Message ${i}`);
      }

      const logs = diagnosticService.getLogs();
      expect(logs.length).toBeLessThanOrEqual(1000);
    });

    it('filters logs by level', () => {
      diagnosticService.log('info', 'Info message');
      diagnosticService.log('error', 'Error message');
      diagnosticService.log('warn', 'Warning message');

      const errorLogs = diagnosticService.getLogs(undefined, 'error');
      expect(errorLogs).toHaveLength(1);
      expect(errorLogs[0].message).toBe('Error message');
    });

    it('limits log results', () => {
      for (let i = 0; i < 10; i++) {
        diagnosticService.log('info', `Message ${i}`);
      }

      const logs = diagnosticService.getLogs(5);
      expect(logs).toHaveLength(5);
    });

    it('clears log buffer', () => {
      diagnosticService.log('info', 'Test message');
      expect(diagnosticService.getLogs()).toHaveLength(1);

      diagnosticService.clearLogs();
      expect(diagnosticService.getLogs()).toHaveLength(0);
    });
  });

  describe('connection testing', () => {
    it('tests successful connection', async () => {
      mockedAxios.get.mockResolvedValue({
        status: 200,
        headers: { 'content-type': 'application/json' }
      });

      const result = await diagnosticService.testConnection('https://example.com');

      expect(result.reachable).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.responseTime).toBeGreaterThan(0);
    });

    it('tests failed connection', async () => {
      mockedAxios.get.mockRejectedValue(new Error('Network error'));

      const result = await diagnosticService.testConnection('https://example.com');

      expect(result.reachable).toBe(false);
      expect(result.error).toBe('Network error');
    });

    it('respects timeout parameter', async () => {
      await diagnosticService.testConnection('https://example.com', 5000);

      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://example.com',
        expect.objectContaining({ timeout: 5000 })
      );
    });
  });

  describe('system information', () => {
    it('collects system information', async () => {
      const systemInfo = await diagnosticService.getSystemInfo();

      expect(systemInfo).toMatchObject({
        platform: expect.any(String),
        arch: expect.any(String),
        nodeVersion: expect.any(String),
        appVersion: '1.0.0',
        userAgent: expect.stringContaining('Nightscout Desktop Client'),
        memory: {
          total: expect.any(Number),
          used: expect.any(Number),
          available: expect.any(Number)
        },
        network: {
          online: true
        }
      });
    });
  });

  describe('comprehensive diagnostics', () => {
    beforeEach(() => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: 'https://test.nightscout.com',
        apiSecret: 'test-secret',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'light',
        notifications: true,
        autoStart: false
      });

      // Mock successful network tests
      mockedAxios.get.mockResolvedValue({
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    });

    it('runs all diagnostic tests', async () => {
      const results = await diagnosticService.runDiagnostics();

      expect(results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ test: 'system_info' }),
          expect.objectContaining({ test: 'settings_validation' }),
          expect.objectContaining({ test: 'network_connectivity' }),
          expect.objectContaining({ test: 'nightscout_reachability' }),
          expect.objectContaining({ test: 'database_connectivity' }),
          expect.objectContaining({ test: 'filesystem_permissions' })
        ])
      );
    });

    it('validates settings correctly', async () => {
      const results = await diagnosticService.runDiagnostics();
      const settingsResult = results.find(r => r.test === 'settings_validation');

      expect(settingsResult?.status).toBe('pass');
    });

    it('detects missing settings', async () => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: '',
        apiSecret: '',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'light',
        notifications: true,
        autoStart: false
      });

      const results = await diagnosticService.runDiagnostics();
      const settingsResult = results.find(r => r.test === 'settings_validation');

      expect(settingsResult?.status).toBe('warning');
      expect(settingsResult?.details?.issues).toContain('Nightscout URL not configured');
      expect(settingsResult?.details?.issues).toContain('API secret not configured');
    });

    it('tests network connectivity', async () => {
      const results = await diagnosticService.runDiagnostics();
      const networkResult = results.find(r => r.test === 'network_connectivity');

      expect(networkResult?.status).toBe('pass');
    });

    it('tests file system permissions', async () => {
      const results = await diagnosticService.runDiagnostics();
      const fsResult = results.find(r => r.test === 'filesystem_permissions');

      expect(fsResult?.status).toBe('pass');
      expect(mockedFs.writeFile).toHaveBeenCalled();
      expect(mockedFs.readFile).toHaveBeenCalled();
      expect(mockedFs.unlink).toHaveBeenCalled();
    });

    it('handles diagnostic failures gracefully', async () => {
      mockSettingsManager.getSettings.mockRejectedValue(new Error('Settings error'));

      const results = await diagnosticService.runDiagnostics();
      const settingsResult = results.find(r => r.test === 'settings_validation');

      expect(settingsResult?.status).toBe('fail');
      expect(settingsResult?.details).toBe('Settings error');
    });
  });

  describe('error reporting', () => {
    it('reports errors with system info', async () => {
      const errorReport = {
        errorId: 'test-error-123',
        message: 'Test error',
        stack: 'Error stack trace',
        timestamp: Date.now()
      };

      await diagnosticService.reportError(errorReport);

      expect(mockedFs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('errors'),
        { recursive: true }
      );
      expect(mockedFs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('error-test-error-123.json'),
        expect.stringContaining('"message":"Test error"')
      );
    });

    it('gets error reports', async () => {
      mockedFs.readdir.mockResolvedValue(['error-123.json', 'error-456.json', 'other-file.txt']);
      mockedFs.readFile.mockResolvedValue(JSON.stringify({
        errorId: '123',
        message: 'Test error',
        timestamp: Date.now()
      }));

      const reports = await diagnosticService.getErrorReports(1);

      expect(reports).toHaveLength(1);
      expect(reports[0].errorId).toBe('123');
    });

    it('clears error reports', async () => {
      mockedFs.readdir.mockResolvedValue(['error-123.json', 'error-456.json']);

      await diagnosticService.clearErrorReports();

      expect(mockedFs.unlink).toHaveBeenCalledTimes(2);
    });

    it('handles error report failures gracefully', async () => {
      mockedFs.writeFile.mockRejectedValue(new Error('Write failed'));

      await expect(diagnosticService.reportError({
        errorId: 'test',
        message: 'Test',
        stack: '',
        timestamp: Date.now()
      })).resolves.not.toThrow();
    });
  });

  describe('URL validation', () => {
    it('validates correct URLs', async () => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: 'https://valid-url.com',
        apiSecret: 'secret',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'light',
        notifications: true,
        autoStart: false
      });

      const results = await diagnosticService.runDiagnostics();
      const settingsResult = results.find(r => r.test === 'settings_validation');

      expect(settingsResult?.status).toBe('pass');
    });

    it('detects invalid URLs', async () => {
      mockSettingsManager.getSettings.mockResolvedValue({
        nightscoutUrl: 'invalid-url',
        apiSecret: 'secret',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'light',
        notifications: true,
        autoStart: false
      });

      const results = await diagnosticService.runDiagnostics();
      const settingsResult = results.find(r => r.test === 'settings_validation');

      expect(settingsResult?.status).toBe('warning');
      expect(settingsResult?.details?.issues).toContain('Invalid Nightscout URL format');
    });
  });
});