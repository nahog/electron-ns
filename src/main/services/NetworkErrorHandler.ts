/**
 * NetworkErrorHandler for API error handling and retry logic
 * Implements exponential backoff, specific error handling, and user-friendly error messages
 * Requirements: 5.5, 6.6 - Error handling and network resilience
 */

import { AxiosError } from 'axios';

/**
 * Error types for categorizing different kinds of failures
 */
export enum ErrorType {
  NETWORK = 'NETWORK',
  AUTHENTICATION = 'AUTHENTICATION',
  AUTHORIZATION = 'AUTHORIZATION',
  NOT_FOUND = 'NOT_FOUND',
  RATE_LIMIT = 'RATE_LIMIT',
  SERVER_ERROR = 'SERVER_ERROR',
  TIMEOUT = 'TIMEOUT',
  VALIDATION = 'VALIDATION',
  UNKNOWN = 'UNKNOWN'
}

/**
 * Enhanced error interface with additional context
 */
export interface EnhancedError extends Error {
  type: ErrorType;
  originalError?: Error;
  statusCode?: number;
  retryable: boolean;
  userMessage: string;
  technicalMessage: string;
  timestamp: number;
}

/**
 * Retry configuration options
 */
export interface RetryOptions {
  maxRetries: number;
  baseDelay: number; // Base delay in milliseconds
  maxDelay: number; // Maximum delay in milliseconds
  backoffFactor: number; // Exponential backoff multiplier
  retryableErrors: ErrorType[];
}

/**
 * Default retry configuration
 */
const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
  backoffFactor: 2,
  retryableErrors: [
    ErrorType.NETWORK,
    ErrorType.TIMEOUT,
    ErrorType.SERVER_ERROR,
    ErrorType.RATE_LIMIT
  ]
};

/**
 * NetworkErrorHandler class for comprehensive error handling and retry logic
 */
export class NetworkErrorHandler {
  private retryOptions: RetryOptions;

  constructor(retryOptions: Partial<RetryOptions> = {}) {
    this.retryOptions = { ...DEFAULT_RETRY_OPTIONS, ...retryOptions };
  }

  /**
   * Enhance an error with additional context and user-friendly messages
   * @param error - Original error to enhance
   * @returns Enhanced error with additional context
   */
  enhanceError(error: Error | AxiosError): EnhancedError {
    const timestamp = Date.now();
    let type: ErrorType;
    let statusCode: number | undefined;
    let userMessage: string;
    let technicalMessage: string;
    let retryable: boolean;

    // Handle Axios errors
    if (this.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      statusCode = axiosError.response?.status;
      technicalMessage = axiosError.message;

      // Categorize error based on status code and error code
      if (axiosError.code === 'ENOTFOUND' || axiosError.code === 'ECONNREFUSED' || axiosError.code === 'ENETUNREACH') {
        type = ErrorType.NETWORK;
        userMessage = 'Unable to connect to Nightscout. Please check your internet connection and server URL.';
        retryable = true;
      } else if (axiosError.code === 'ECONNABORTED') {
        type = ErrorType.TIMEOUT;
        userMessage = 'The request timed out. The server may be slow or overloaded.';
        retryable = true;
      } else if (statusCode === 401) {
        type = ErrorType.AUTHENTICATION;
        userMessage = 'Authentication failed. Please check your API secret and try again.';
        retryable = false;
      } else if (statusCode === 403) {
        type = ErrorType.AUTHORIZATION;
        userMessage = 'Access denied. Your API secret may not have sufficient permissions.';
        retryable = false;
      } else if (statusCode === 404) {
        type = ErrorType.NOT_FOUND;
        userMessage = 'The requested resource was not found. Please verify your Nightscout URL.';
        retryable = false;
      } else if (statusCode === 429) {
        type = ErrorType.RATE_LIMIT;
        userMessage = 'Too many requests. Please wait a moment before trying again.';
        retryable = true;
      } else if (statusCode && statusCode >= 500) {
        type = ErrorType.SERVER_ERROR;
        userMessage = 'The Nightscout server is experiencing issues. Please try again later.';
        retryable = true;
      } else if (statusCode && statusCode >= 400) {
        type = ErrorType.VALIDATION;
        userMessage = 'The request was invalid. Please check your data and try again.';
        retryable = false;
      } else {
        type = ErrorType.UNKNOWN;
        userMessage = 'An unexpected error occurred. Please try again.';
        retryable = true;
      }
    } else {
      // Handle non-Axios errors
      type = ErrorType.UNKNOWN;
      technicalMessage = error.message;
      userMessage = 'An unexpected error occurred. Please try again.';
      retryable = true;
    }

    const enhancedError: EnhancedError = {
      name: 'EnhancedError',
      message: userMessage,
      type,
      originalError: error,
      statusCode,
      retryable,
      userMessage,
      technicalMessage,
      timestamp,
      stack: error.stack
    };

    return enhancedError;
  }

  /**
   * Execute a function with retry logic and exponential backoff
   * @param fn - Function to execute
   * @param context - Context string for logging
   * @returns Promise resolving to function result
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    context: string = 'API call'
  ): Promise<T> {
    let lastError: EnhancedError;
    let attempt = 0;

    while (attempt <= this.retryOptions.maxRetries) {
      try {
        const result = await fn();
        
        // Log successful retry if this wasn't the first attempt
        if (attempt > 0) {
          console.log(`${context} succeeded after ${attempt} retries`);
        }
        
        return result;
      } catch (error) {
        const enhancedError = this.enhanceError(error as Error);
        lastError = enhancedError;

        // Don't retry if this is the last attempt or error is not retryable
        if (attempt >= this.retryOptions.maxRetries || !this.shouldRetry(enhancedError)) {
          console.error(`${context} failed after ${attempt} attempts:`, enhancedError.technicalMessage);
          throw enhancedError;
        }

        // Calculate delay with exponential backoff
        const delay = this.calculateDelay(attempt);
        
        console.warn(
          `${context} failed (attempt ${attempt + 1}/${this.retryOptions.maxRetries + 1}): ${enhancedError.userMessage}. Retrying in ${delay}ms...`
        );

        // Wait before retrying
        await this.delay(delay);
        attempt++;
      }
    }

    // This should never be reached, but TypeScript requires it
    throw lastError!;
  }

  /**
   * Determine if an error should be retried
   * @param error - Enhanced error to check
   * @returns True if error should be retried
   */
  private shouldRetry(error: EnhancedError): boolean {
    return error.retryable && this.retryOptions.retryableErrors.includes(error.type);
  }

  /**
   * Calculate delay for exponential backoff
   * @param attempt - Current attempt number (0-based)
   * @returns Delay in milliseconds
   */
  private calculateDelay(attempt: number): number {
    const exponentialDelay = this.retryOptions.baseDelay * Math.pow(this.retryOptions.backoffFactor, attempt);
    
    // Add jitter to prevent thundering herd
    const jitter = Math.random() * 0.1 * exponentialDelay;
    const delayWithJitter = exponentialDelay + jitter;
    
    // Cap at maximum delay
    return Math.min(delayWithJitter, this.retryOptions.maxDelay);
  }

  /**
   * Create a delay promise
   * @param ms - Milliseconds to delay
   * @returns Promise that resolves after delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check if error is an Axios error
   * @param error - Error to check
   * @returns True if error is an Axios error
   */
  private isAxiosError(error: any): error is AxiosError {
    return error.isAxiosError === true || (error.response && error.config);
  }

  /**
   * Get user-friendly error message for display
   * @param error - Error to get message for
   * @returns User-friendly error message
   */
  getUserMessage(error: Error): string {
    if (this.isEnhancedError(error)) {
      return error.userMessage;
    }
    return 'An unexpected error occurred. Please try again.';
  }

  /**
   * Get technical error message for logging
   * @param error - Error to get message for
   * @returns Technical error message
   */
  getTechnicalMessage(error: Error): string {
    if (this.isEnhancedError(error)) {
      return error.technicalMessage;
    }
    return error.message;
  }

  /**
   * Check if error is an enhanced error
   * @param error - Error to check
   * @returns True if error is enhanced
   */
  private isEnhancedError(error: any): error is EnhancedError {
    return error.type && error.userMessage && error.technicalMessage;
  }

  /**
   * Create a connection status indicator based on error
   * @param error - Error to analyze
   * @returns Connection status information
   */
  getConnectionStatus(error?: Error): {
    isConnected: boolean;
    status: string;
    canRetry: boolean;
    nextRetryIn?: number;
  } {
    if (!error) {
      return {
        isConnected: true,
        status: 'Connected',
        canRetry: false
      };
    }

    const enhancedError = this.isEnhancedError(error) ? error : this.enhanceError(error);

    let status: string;
    switch (enhancedError.type) {
      case ErrorType.NETWORK:
        status = 'No internet connection';
        break;
      case ErrorType.AUTHENTICATION:
        status = 'Authentication failed';
        break;
      case ErrorType.AUTHORIZATION:
        status = 'Access denied';
        break;
      case ErrorType.NOT_FOUND:
        status = 'Server not found';
        break;
      case ErrorType.RATE_LIMIT:
        status = 'Rate limited';
        break;
      case ErrorType.SERVER_ERROR:
        status = 'Server error';
        break;
      case ErrorType.TIMEOUT:
        status = 'Connection timeout';
        break;
      default:
        status = 'Connection error';
    }

    return {
      isConnected: false,
      status,
      canRetry: enhancedError.retryable
    };
  }

  /**
   * Update retry options
   * @param options - New retry options
   */
  updateRetryOptions(options: Partial<RetryOptions>): void {
    this.retryOptions = { ...this.retryOptions, ...options };
  }

  /**
   * Get current retry options
   * @returns Current retry configuration
   */
  getRetryOptions(): RetryOptions {
    return { ...this.retryOptions };
  }
}