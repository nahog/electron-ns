/**
 * Unit tests for NetworkErrorHandler
 * Tests error enhancement, retry logic, and exponential backoff
 */

import { AxiosError } from 'axios';
import { NetworkErrorHandler, ErrorType, EnhancedError } from '../NetworkErrorHandler';

describe('NetworkErrorHandler', () => {
  let errorHandler: NetworkErrorHandler;

  beforeEach(() => {
    errorHandler = new NetworkErrorHandler();
    jest.clearAllMocks();
    
    // Mock console methods to reduce test output noise
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('enhanceError', () => {
    it('should enhance network connection errors', () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'getaddrinfo ENOTFOUND test.com',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(networkError);

      expect(enhanced.type).toBe(ErrorType.NETWORK);
      expect(enhanced.userMessage).toContain('Unable to connect to Nightscout');
      expect(enhanced.retryable).toBe(true);
      expect(enhanced.technicalMessage).toBe(networkError.message);
    });

    it('should enhance timeout errors', () => {
      const timeoutError = {
        code: 'ECONNABORTED',
        message: 'timeout of 30000ms exceeded',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(timeoutError);

      expect(enhanced.type).toBe(ErrorType.TIMEOUT);
      expect(enhanced.userMessage).toContain('timed out');
      expect(enhanced.retryable).toBe(true);
    });

    it('should enhance authentication errors', () => {
      const authError = {
        response: { status: 401 },
        message: 'Request failed with status code 401',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(authError);

      expect(enhanced.type).toBe(ErrorType.AUTHENTICATION);
      expect(enhanced.userMessage).toContain('Authentication failed');
      expect(enhanced.retryable).toBe(false);
      expect(enhanced.statusCode).toBe(401);
    });

    it('should enhance authorization errors', () => {
      const authzError = {
        response: { status: 403 },
        message: 'Request failed with status code 403',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(authzError);

      expect(enhanced.type).toBe(ErrorType.AUTHORIZATION);
      expect(enhanced.userMessage).toContain('Access denied');
      expect(enhanced.retryable).toBe(false);
    });

    it('should enhance not found errors', () => {
      const notFoundError = {
        response: { status: 404 },
        message: 'Request failed with status code 404',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(notFoundError);

      expect(enhanced.type).toBe(ErrorType.NOT_FOUND);
      expect(enhanced.userMessage).toContain('not found');
      expect(enhanced.retryable).toBe(false);
    });

    it('should enhance rate limit errors', () => {
      const rateLimitError = {
        response: { status: 429 },
        message: 'Request failed with status code 429',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(rateLimitError);

      expect(enhanced.type).toBe(ErrorType.RATE_LIMIT);
      expect(enhanced.userMessage).toContain('Too many requests');
      expect(enhanced.retryable).toBe(true);
    });

    it('should enhance server errors', () => {
      const serverError = {
        response: { status: 500 },
        message: 'Request failed with status code 500',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(serverError);

      expect(enhanced.type).toBe(ErrorType.SERVER_ERROR);
      expect(enhanced.userMessage).toContain('server is experiencing issues');
      expect(enhanced.retryable).toBe(true);
    });

    it('should enhance validation errors', () => {
      const validationError = {
        response: { status: 400 },
        message: 'Request failed with status code 400',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(validationError);

      expect(enhanced.type).toBe(ErrorType.VALIDATION);
      expect(enhanced.userMessage).toContain('request was invalid');
      expect(enhanced.retryable).toBe(false);
    });

    it('should enhance unknown errors', () => {
      const unknownError = new Error('Something went wrong');

      const enhanced = errorHandler.enhanceError(unknownError);

      expect(enhanced.type).toBe(ErrorType.UNKNOWN);
      expect(enhanced.userMessage).toContain('unexpected error');
      expect(enhanced.retryable).toBe(true);
      expect(enhanced.technicalMessage).toBe('Something went wrong');
    });

    it('should include timestamp in enhanced error', () => {
      const error = new Error('Test error');
      const beforeTime = Date.now();
      
      const enhanced = errorHandler.enhanceError(error);
      
      const afterTime = Date.now();
      expect(enhanced.timestamp).toBeGreaterThanOrEqual(beforeTime);
      expect(enhanced.timestamp).toBeLessThanOrEqual(afterTime);
    });
  });

  describe('executeWithRetry', () => {
    it('should succeed on first attempt', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');

      const result = await errorHandler.executeWithRetry(mockFn, 'test operation');

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should retry on retryable errors', async () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as AxiosError;

      const mockFn = jest.fn()
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockResolvedValue('success');

      // Mock the delay function to make tests faster
      jest.spyOn(errorHandler as any, 'delay').mockResolvedValue(undefined);

      const result = await errorHandler.executeWithRetry(mockFn, 'test operation');

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(3);
    });

    it('should not retry on non-retryable errors', async () => {
      const authError = {
        response: { status: 401 },
        message: 'Authentication failed',
        isAxiosError: true
      } as AxiosError;

      const mockFn = jest.fn().mockRejectedValue(authError);

      await expect(errorHandler.executeWithRetry(mockFn, 'test operation')).rejects.toMatchObject({
        type: ErrorType.AUTHENTICATION
      });

      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should stop retrying after max attempts', async () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as AxiosError;

      const mockFn = jest.fn().mockRejectedValue(networkError);
      
      // Mock the delay function to make tests faster
      jest.spyOn(errorHandler as any, 'delay').mockResolvedValue(undefined);

      await expect(errorHandler.executeWithRetry(mockFn, 'test operation')).rejects.toMatchObject({
        type: ErrorType.NETWORK
      });

      // Default max retries is 3, so should be called 4 times total (initial + 3 retries)
      expect(mockFn).toHaveBeenCalledTimes(4);
    });

    it('should implement exponential backoff', async () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as AxiosError;

      const mockFn = jest.fn().mockRejectedValue(networkError);
      const delaySpy = jest.spyOn(errorHandler as any, 'delay').mockResolvedValue(undefined);

      try {
        await errorHandler.executeWithRetry(mockFn, 'test operation');
      } catch (error) {
        // Expected to fail
      }

      // Should have called delay for retries between attempts
      expect(delaySpy).toHaveBeenCalledTimes(3); // 3 retries
    });

    it('should use custom retry options', async () => {
      const customHandler = new NetworkErrorHandler({
        maxRetries: 1,
        baseDelay: 100
      });

      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as AxiosError;

      const mockFn = jest.fn().mockRejectedValue(networkError);
      
      // Mock the delay function to make tests faster
      jest.spyOn(customHandler as any, 'delay').mockResolvedValue(undefined);

      await expect(customHandler.executeWithRetry(mockFn, 'test operation')).rejects.toMatchObject({
        type: ErrorType.NETWORK
      });

      // Should be called 2 times total (initial + 1 retry)
      expect(mockFn).toHaveBeenCalledTimes(2);
    });
  });

  describe('getConnectionStatus', () => {
    it('should return connected status when no error', () => {
      const status = errorHandler.getConnectionStatus();

      expect(status.isConnected).toBe(true);
      expect(status.status).toBe('Connected');
      expect(status.canRetry).toBe(false);
    });

    it('should return appropriate status for network errors', () => {
      const networkError = {
        code: 'ENOTFOUND',
        message: 'Network error',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(networkError);
      const status = errorHandler.getConnectionStatus(enhanced);

      expect(status.isConnected).toBe(false);
      expect(status.status).toBe('No internet connection');
      expect(status.canRetry).toBe(true);
    });

    it('should return appropriate status for authentication errors', () => {
      const authError = {
        response: { status: 401 },
        message: 'Authentication failed',
        isAxiosError: true
      } as AxiosError;

      const enhanced = errorHandler.enhanceError(authError);
      const status = errorHandler.getConnectionStatus(enhanced);

      expect(status.isConnected).toBe(false);
      expect(status.status).toBe('Authentication failed');
      expect(status.canRetry).toBe(false);
    });
  });

  describe('getUserMessage and getTechnicalMessage', () => {
    it('should return user message for enhanced errors', () => {
      const error = new Error('Test error');
      const enhanced = errorHandler.enhanceError(error);

      const userMessage = errorHandler.getUserMessage(enhanced);
      const technicalMessage = errorHandler.getTechnicalMessage(enhanced);

      expect(userMessage).toBe(enhanced.userMessage);
      expect(technicalMessage).toBe(enhanced.technicalMessage);
    });

    it('should return fallback messages for regular errors', () => {
      const error = new Error('Test error');

      const userMessage = errorHandler.getUserMessage(error);
      const technicalMessage = errorHandler.getTechnicalMessage(error);

      expect(userMessage).toBe('An unexpected error occurred. Please try again.');
      expect(technicalMessage).toBe('Test error');
    });
  });

  describe('updateRetryOptions', () => {
    it('should update retry options', () => {
      const newOptions = {
        maxRetries: 5,
        baseDelay: 2000
      };

      errorHandler.updateRetryOptions(newOptions);
      const currentOptions = errorHandler.getRetryOptions();

      expect(currentOptions.maxRetries).toBe(5);
      expect(currentOptions.baseDelay).toBe(2000);
      // Should preserve other default options
      expect(currentOptions.backoffFactor).toBe(2);
    });
  });

  describe('delay calculation', () => {
    it('should calculate exponential backoff correctly', () => {
      // Access private method for testing
      const calculateDelay = (errorHandler as any).calculateDelay.bind(errorHandler);

      const delay0 = calculateDelay(0);
      const delay1 = calculateDelay(1);
      const delay2 = calculateDelay(2);

      // Base delay is 1000ms, backoff factor is 2
      expect(delay0).toBeGreaterThanOrEqual(1000); // 1000 + jitter
      expect(delay0).toBeLessThan(1100); // Should be close to base delay
      
      expect(delay1).toBeGreaterThanOrEqual(2000); // 2000 + jitter
      expect(delay1).toBeLessThan(2200);
      
      expect(delay2).toBeGreaterThanOrEqual(4000); // 4000 + jitter
      expect(delay2).toBeLessThan(4400);
    });

    it('should cap delay at maximum', () => {
      const customHandler = new NetworkErrorHandler({
        baseDelay: 1000,
        maxDelay: 5000,
        backoffFactor: 2
      });

      const calculateDelay = (customHandler as any).calculateDelay.bind(customHandler);

      // Attempt 10 should exceed maxDelay
      const delay10 = calculateDelay(10);
      expect(delay10).toBeLessThanOrEqual(5000);
    });
  });
});