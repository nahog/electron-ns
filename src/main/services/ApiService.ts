/**
 * ApiService for Nightscout API communication
 * Handles all HTTP requests to Nightscout API with proper authentication and error handling
 * Requirements: 5.2, 5.4, 5.5 - Secure API communication with validation and error handling
 */

import axios, { AxiosInstance, AxiosResponse, AxiosError } from 'axios';
import { GlucoseEntry, Treatment, ConnectionStatus } from '../../shared/types';
import { NetworkErrorHandler, ErrorType } from './NetworkErrorHandler';

/**
 * Nightscout server status response interface
 */
interface NightscoutStatus {
  status: string;
  name: string;
  version: string;
  serverTime: string;
  apiEnabled: boolean;
  careportalEnabled: boolean;
  boluscalcEnabled: boolean;
  head: string;
  settings: {
    units: string;
    timeFormat: number;
    nightMode: boolean;
    editMode: boolean;
    showRawbg: string;
    customTitle: string;
    theme: string;
  };
  extendedSettings: Record<string, any>;
}

/**
 * API request options interface
 */
interface ApiRequestOptions {
  count?: number;
  find?: Record<string, any>;
  dateRange?: {
    start: Date;
    end: Date;
  };
}

/**
 * ApiService class for Nightscout API communication
 * Provides methods for all required Nightscout API endpoints with proper authentication
 */
export class ApiService {
  private axiosInstance: AxiosInstance;
  private baseUrl: string;
  private apiSecret: string;
  private errorHandler: NetworkErrorHandler;

  /**
   * Initialize ApiService with Nightscout URL and API secret
   * @param baseUrl - Nightscout instance URL
   * @param apiSecret - API secret for authentication
   */
  constructor(baseUrl: string, apiSecret: string) {
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.apiSecret = apiSecret;
    this.errorHandler = new NetworkErrorHandler();

    // Create axios instance with default configuration
    this.axiosInstance = axios.create({
      baseURL: this.baseUrl,
      timeout: 30000, // 30 second timeout
      headers: {
        'Content-Type': 'application/json',
        'api-secret': this.apiSecret,
        'User-Agent': 'Nightscout-Desktop-Client/1.0.0'
      }
    });

    // Add request interceptor for HTTPS enforcement
    this.axiosInstance.interceptors.request.use(
      (config) => {
        // Enforce HTTPS in production
        if (process.env.NODE_ENV === 'production' && config.baseURL && !config.baseURL.startsWith('https://')) {
          throw new Error('HTTPS is required for API connections in production mode');
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Add response interceptor for error handling
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        return Promise.reject(this.errorHandler.enhanceError(error));
      }
    );
  }

  /**
   * Normalize URL to ensure proper format
   * @param url - Raw URL input
   * @returns Normalized URL
   */
  private normalizeUrl(url: string): string {
    // Remove trailing slash
    let normalized = url.replace(/\/$/, '');
    
    // Add protocol if missing
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      normalized = `https://${normalized}`;
    }
    
    return normalized;
  }



  /**
   * Build query parameters for API requests
   * @param options - Request options
   * @returns URL search parameters
   */
  private buildQueryParams(options: ApiRequestOptions = {}): URLSearchParams {
    const params = new URLSearchParams();

    if (options.count) {
      params.append('count', options.count.toString());
    }

    if (options.dateRange) {
      params.append('find[date][$gte]', options.dateRange.start.getTime().toString());
      params.append('find[date][$lte]', options.dateRange.end.getTime().toString());
    }

    if (options.find) {
      Object.entries(options.find).forEach(([key, value]) => {
        params.append(`find[${key}]`, value.toString());
      });
    }

    return params;
  }

  /**
   * Retrieve glucose entries from Nightscout API
   * @param count - Number of entries to retrieve (default: 288 for 24 hours)
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of glucose entries
   */
  async getEntries(count: number = 288, dateRange?: { start: Date; end: Date }): Promise<GlucoseEntry[]> {
    return this.errorHandler.executeWithRetry(async () => {
      const params = this.buildQueryParams({ count, dateRange });
      const response: AxiosResponse<GlucoseEntry[]> = await this.axiosInstance.get(
        `/api/v1/entries.json?${params.toString()}`
      );

      // Validate response data
      if (!Array.isArray(response.data)) {
        throw new Error('Invalid response format: expected array of entries');
      }

      // Sort entries by date (newest first)
      return response.data.sort((a, b) => b.date - a.date);
    }, 'Get glucose entries');
  }

  /**
   * Retrieve treatments from Nightscout API
   * @param dateRange - Optional date range filter
   * @returns Promise resolving to array of treatments
   */
  async getTreatments(dateRange?: { start: Date; end: Date }): Promise<Treatment[]> {
    return this.errorHandler.executeWithRetry(async () => {
      const params = this.buildQueryParams({ dateRange });
      const response: AxiosResponse<Treatment[]> = await this.axiosInstance.get(
        `/api/v1/treatments.json?${params.toString()}`
      );

      // Validate response data
      if (!Array.isArray(response.data)) {
        throw new Error('Invalid response format: expected array of treatments');
      }

      // Sort treatments by created_at (newest first)
      return response.data.sort((a, b) => 
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }, 'Get treatments');
  }

  /**
   * Post a new treatment to Nightscout API
   * @param treatment - Treatment data to post
   * @returns Promise resolving to created treatment with server-assigned ID
   */
  async postTreatment(treatment: Omit<Treatment, '_id' | 'synced'>): Promise<Treatment> {
    return this.errorHandler.executeWithRetry(async () => {
      // Validate required fields
      if (!treatment.eventType || !treatment.created_at) {
        throw new Error('Treatment must have eventType and created_at fields');
      }

      const response: AxiosResponse<Treatment> = await this.axiosInstance.post(
        '/api/v1/treatments',
        treatment
      );

      // Validate response
      if (!response.data || !response.data._id) {
        throw new Error('Invalid response: treatment was not created properly');
      }

      return {
        ...response.data,
        synced: true
      };
    }, 'Post treatment');
  }

  /**
   * Validate connection to Nightscout API
   * Tests authentication and basic connectivity
   * @returns Promise resolving to connection status
   */
  async validateConnection(): Promise<ConnectionStatus> {
    try {
      const serverStatus = await this.getServerStatus();
      
      return {
        isConnected: true,
        lastSync: Date.now(),
        serverInfo: {
          version: serverStatus.version,
          apiEnabled: serverStatus.apiEnabled
        }
      };
    } catch (error) {
      return {
        isConnected: false,
        lastSync: 0,
        error: error instanceof Error ? error.message : 'Connection validation failed'
      };
    }
  }

  /**
   * Get Nightscout server status and information
   * @returns Promise resolving to server status
   */
  async getServerStatus(): Promise<NightscoutStatus> {
    return this.errorHandler.executeWithRetry(async () => {
      const response: AxiosResponse<NightscoutStatus> = await this.axiosInstance.get('/api/v1/status.json');
      
      // Validate response
      if (!response.data || !response.data.version) {
        throw new Error('Invalid server status response');
      }

      // Check if API is enabled
      if (!response.data.apiEnabled) {
        throw new Error('Nightscout API is not enabled on this server');
      }

      return response.data;
    }, 'Get server status');
  }

  /**
   * Test API authentication by making a simple authenticated request
   * @returns Promise resolving to true if authentication is successful
   */
  async testAuthentication(): Promise<boolean> {
    try {
      // Try to get a single entry to test authentication
      await this.getEntries(1);
      return true;
    } catch (error: any) {
      // Check if it's an enhanced error with authentication type
      if (error.type === 'AUTHENTICATION' || 
          (error.message && error.message.includes('Authentication failed'))) {
        return false;
      }
      // Re-throw non-authentication errors
      throw error;
    }
  }

  /**
   * Update API credentials
   * @param baseUrl - New Nightscout URL
   * @param apiSecret - New API secret
   */
  updateCredentials(baseUrl: string, apiSecret: string): void {
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.apiSecret = apiSecret;

    // Update axios instance
    this.axiosInstance.defaults.baseURL = this.baseUrl;
    this.axiosInstance.defaults.headers['api-secret'] = this.apiSecret;
  }

  /**
   * Get current base URL
   * @returns Current Nightscout base URL
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Check if API secret is configured
   * @returns True if API secret is set
   */
  hasApiSecret(): boolean {
    return Boolean(this.apiSecret && this.apiSecret.length > 0);
  }

  /**
   * Get user-friendly error message
   * @param error - Error to get message for
   * @returns User-friendly error message
   */
  getUserErrorMessage(error: Error): string {
    return this.errorHandler.getUserMessage(error);
  }

  /**
   * Get technical error message for logging
   * @param error - Error to get message for
   * @returns Technical error message
   */
  getTechnicalErrorMessage(error: Error): string {
    return this.errorHandler.getTechnicalMessage(error);
  }

  /**
   * Get connection status based on error
   * @param error - Optional error to analyze
   * @returns Connection status information
   */
  getConnectionStatus(error?: Error): {
    isConnected: boolean;
    status: string;
    canRetry: boolean;
    nextRetryIn?: number;
  } {
    return this.errorHandler.getConnectionStatus(error);
  }

  /**
   * Update retry configuration
   * @param options - New retry options
   */
  updateRetryOptions(options: {
    maxRetries?: number;
    baseDelay?: number;
    maxDelay?: number;
    backoffFactor?: number;
  }): void {
    this.errorHandler.updateRetryOptions(options);
  }
}