/**
 * Unit tests for ApiService
 * Tests all API communication functionality including error handling and authentication
 */

import axios, { AxiosError } from 'axios';
import { ApiService } from '../ApiService';
import { GlucoseEntry, Treatment } from '../../../shared/types';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ApiService', () => {
  let apiService: ApiService;
  const mockBaseUrl = 'https://test.nightscout.com';
  const mockApiSecret = 'test-api-secret-12345';

  // Mock data
  const mockGlucoseEntry: GlucoseEntry = {
    _id: '507f1f77bcf86cd799439011',
    sgv: 120,
    date: Date.now(),
    dateString: new Date().toISOString(),
    trend: 4,
    direction: 'Flat',
    device: 'dexcom',
    type: 'sgv'
  };

  const mockTreatment: Treatment = {
    _id: '507f1f77bcf86cd799439012',
    eventType: 'Sensor Change',
    created_at: new Date().toISOString(),
    enteredBy: 'test-user',
    notes: 'Test sensor change',
    synced: true
  };

  const mockServerStatus = {
    status: 'ok',
    name: 'Test Nightscout',
    version: '15.0.0',
    serverTime: new Date().toISOString(),
    apiEnabled: true,
    careportalEnabled: true,
    boluscalcEnabled: true,
    head: 'abc123',
    settings: {
      units: 'mg/dl',
      timeFormat: 12,
      nightMode: false,
      editMode: true,
      showRawbg: 'never',
      customTitle: 'Test',
      theme: 'default'
    },
    extendedSettings: {}
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock console methods to reduce test output noise
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    
    // Mock axios.create to return a mock instance
    const mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      defaults: {
        baseURL: mockBaseUrl,
        headers: {}
      },
      interceptors: {
        request: {
          use: jest.fn()
        },
        response: {
          use: jest.fn()
        }
      }
    };

    mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
    
    apiService = new ApiService(mockBaseUrl, mockApiSecret);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should normalize URL by removing trailing slash', () => {
      const serviceWithTrailingSlash = new ApiService('https://test.nightscout.com/', mockApiSecret);
      expect(serviceWithTrailingSlash.getBaseUrl()).toBe('https://test.nightscout.com');
    });

    it('should add https protocol if missing', () => {
      const serviceWithoutProtocol = new ApiService('test.nightscout.com', mockApiSecret);
      expect(serviceWithoutProtocol.getBaseUrl()).toBe('https://test.nightscout.com');
    });

    it('should preserve http protocol in development', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      
      const serviceWithHttp = new ApiService('http://localhost:1337', mockApiSecret);
      expect(serviceWithHttp.getBaseUrl()).toBe('http://localhost:1337');
      
      process.env.NODE_ENV = originalEnv;
    });

    it('should set up axios instance with correct configuration', () => {
      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: mockBaseUrl,
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
          'api-secret': mockApiSecret,
          'User-Agent': 'Nightscout-Desktop-Client/1.0.0'
        }
      });
    });
  });

  describe('getEntries', () => {
    it('should retrieve glucose entries successfully', async () => {
      const mockResponse = { data: [mockGlucoseEntry] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const entries = await apiService.getEntries(1);

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/api/v1/entries.json?count=1');
      expect(entries).toEqual([mockGlucoseEntry]);
    });

    it('should handle date range filtering', async () => {
      const mockResponse = { data: [mockGlucoseEntry] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-02');

      await apiService.getEntries(10, { start: startDate, end: endDate });

      const expectedUrl = `/api/v1/entries.json?count=10&find%5Bdate%5D%5B%24gte%5D=${startDate.getTime()}&find%5Bdate%5D%5B%24lte%5D=${endDate.getTime()}`;
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(expectedUrl);
    });

    it('should sort entries by date (newest first)', async () => {
      const entry1 = { ...mockGlucoseEntry, date: 1000 };
      const entry2 = { ...mockGlucoseEntry, date: 2000 };
      const mockResponse = { data: [entry1, entry2] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const entries = await apiService.getEntries();

      expect(entries[0].date).toBe(2000);
      expect(entries[1].date).toBe(1000);
    });

    it('should throw error for invalid response format', async () => {
      const mockResponse = { data: 'invalid' };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      await expect(apiService.getEntries()).rejects.toMatchObject({
        message: expect.stringContaining('unexpected error')
      });
    });
  });

  describe('getTreatments', () => {
    it('should retrieve treatments successfully', async () => {
      const mockResponse = { data: [mockTreatment] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const treatments = await apiService.getTreatments();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/api/v1/treatments.json?');
      expect(treatments).toEqual([mockTreatment]);
    });

    it('should handle date range filtering for treatments', async () => {
      const mockResponse = { data: [mockTreatment] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-02');

      await apiService.getTreatments({ start: startDate, end: endDate });

      const expectedUrl = `/api/v1/treatments.json?find%5Bdate%5D%5B%24gte%5D=${startDate.getTime()}&find%5Bdate%5D%5B%24lte%5D=${endDate.getTime()}`;
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(expectedUrl);
    });

    it('should sort treatments by created_at (newest first)', async () => {
      const treatment1 = { ...mockTreatment, created_at: '2023-01-01T00:00:00Z' };
      const treatment2 = { ...mockTreatment, created_at: '2023-01-02T00:00:00Z' };
      const mockResponse = { data: [treatment1, treatment2] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const treatments = await apiService.getTreatments();

      expect(new Date(treatments[0].created_at).getTime()).toBeGreaterThan(
        new Date(treatments[1].created_at).getTime()
      );
    });
  });

  describe('postTreatment', () => {
    it('should post treatment successfully', async () => {
      const newTreatment = {
        eventType: 'Sensor Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user',
        notes: 'Test treatment'
      };

      const mockResponse = { data: { ...newTreatment, _id: '507f1f77bcf86cd799439013' } };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.post = jest.fn().mockResolvedValue(mockResponse);

      const result = await apiService.postTreatment(newTreatment);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/api/v1/treatments', newTreatment);
      expect(result.synced).toBe(true);
      expect(result._id).toBe('507f1f77bcf86cd799439013');
    });

    it('should validate required fields', async () => {
      const invalidTreatment = {
        eventType: 'Sensor Change' as const,
        enteredBy: 'test-user'
        // missing created_at
      } as any;

      await expect(apiService.postTreatment(invalidTreatment)).rejects.toMatchObject({
        message: expect.stringContaining('unexpected error')
      });
    });

    it('should handle invalid response', async () => {
      const newTreatment = {
        eventType: 'Sensor Change' as const,
        created_at: new Date().toISOString(),
        enteredBy: 'test-user'
      };

      const mockResponse = { data: {} }; // Missing _id
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.post = jest.fn().mockResolvedValue(mockResponse);

      await expect(apiService.postTreatment(newTreatment)).rejects.toMatchObject({
        message: expect.stringContaining('unexpected error')
      });
    });
  });

  describe('validateConnection', () => {
    it('should return successful connection status', async () => {
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue({ data: mockServerStatus });

      const status = await apiService.validateConnection();

      expect(status.isConnected).toBe(true);
      expect(status.serverInfo?.version).toBe('15.0.0');
      expect(status.serverInfo?.apiEnabled).toBe(true);
      expect(status.lastSync).toBeGreaterThan(0);
    });

    it('should return failed connection status on error', async () => {
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockRejectedValue(new Error('Connection failed'));

      const status = await apiService.validateConnection();

      expect(status.isConnected).toBe(false);
      expect(status.error).toBe('Connection validation failed');
      expect(status.lastSync).toBe(0);
    });
  });

  describe('getServerStatus', () => {
    it('should retrieve server status successfully', async () => {
      const mockResponse = { data: mockServerStatus };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const status = await apiService.getServerStatus();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/api/v1/status.json');
      expect(status).toEqual(mockServerStatus);
    });

    it('should throw error if API is not enabled', async () => {
      const disabledServerStatus = { ...mockServerStatus, apiEnabled: false };
      const mockResponse = { data: disabledServerStatus };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      await expect(apiService.getServerStatus()).rejects.toMatchObject({
        message: expect.stringContaining('unexpected error')
      });
    });

    it('should throw error for invalid response', async () => {
      const mockResponse = { data: {} }; // Missing version
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      await expect(apiService.getServerStatus()).rejects.toMatchObject({
        message: expect.stringContaining('unexpected error')
      });
    });
  });

  describe('testAuthentication', () => {
    it('should return true for successful authentication', async () => {
      const mockResponse = { data: [mockGlucoseEntry] };
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockResolvedValue(mockResponse);

      const result = await apiService.testAuthentication();

      expect(result).toBe(true);
    });

    it('should return false for authentication failure', async () => {
      const authError = {
        response: { status: 401 },
        message: 'Authentication failed',
        isAxiosError: true
      } as any;
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockRejectedValue(authError);

      const result = await apiService.testAuthentication();

      expect(result).toBe(false);
    });

    it('should re-throw non-authentication errors', async () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as any;
      const mockAxiosInstance = mockedAxios.create();
      mockAxiosInstance.get = jest.fn().mockRejectedValue(networkError);

      // Create a new service with faster retry settings for testing
      const fastApiService = new ApiService(mockBaseUrl, mockApiSecret);
      fastApiService.updateRetryOptions({ maxRetries: 0 }); // No retries for faster test

      await expect(fastApiService.testAuthentication()).rejects.toMatchObject({
        type: 'NETWORK'
      });
    });
  });

  describe('updateCredentials', () => {
    it('should update credentials and axios instance', () => {
      const newUrl = 'https://new.nightscout.com';
      const newSecret = 'new-secret';

      apiService.updateCredentials(newUrl, newSecret);

      expect(apiService.getBaseUrl()).toBe(newUrl);
      expect(apiService.hasApiSecret()).toBe(true);
    });
  });

  describe('hasApiSecret', () => {
    it('should return true when API secret is set', () => {
      expect(apiService.hasApiSecret()).toBe(true);
    });

    it('should return false when API secret is empty', () => {
      const serviceWithoutSecret = new ApiService(mockBaseUrl, '');
      expect(serviceWithoutSecret.hasApiSecret()).toBe(false);
    });
  });

  describe('error handling integration', () => {
    it('should provide user-friendly error messages', () => {
      const error = new Error('Test error');
      const userMessage = apiService.getUserErrorMessage(error);
      
      expect(typeof userMessage).toBe('string');
      expect(userMessage.length).toBeGreaterThan(0);
    });

    it('should provide technical error messages', () => {
      const error = new Error('Technical error details');
      const technicalMessage = apiService.getTechnicalErrorMessage(error);
      
      expect(technicalMessage).toBe('Technical error details');
    });

    it('should provide connection status', () => {
      const status = apiService.getConnectionStatus();
      
      expect(status).toHaveProperty('isConnected');
      expect(status).toHaveProperty('status');
      expect(status).toHaveProperty('canRetry');
    });

    it('should allow updating retry options', () => {
      expect(() => {
        apiService.updateRetryOptions({
          maxRetries: 5,
          baseDelay: 2000
        });
      }).not.toThrow();
    });
  });
});