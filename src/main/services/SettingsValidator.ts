import { AppSettings } from './SettingsManager';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface SettingsValidationOptions {
  allowEmpty?: boolean;
  validateUrl?: boolean;
  validateApiSecret?: boolean;
}

export class SettingsValidator {
  /**
   * Validate all application settings
   */
  public static validateSettings(
    settings: Partial<AppSettings>,
    options: SettingsValidationOptions = {}
  ): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: []
    };

    // If development mode is enabled, don't require Nightscout credentials
    const isDevelopmentMode = settings.developmentMode === true;
    const validationOptions = {
      ...options,
      validateUrl: isDevelopmentMode ? false : options.validateUrl,
      validateApiSecret: isDevelopmentMode ? false : options.validateApiSecret,
      allowEmpty: isDevelopmentMode ? true : options.allowEmpty
    };

    // Validate each setting
    for (const [key, value] of Object.entries(settings)) {
      const fieldResult = this.validateField(key as keyof AppSettings, value, validationOptions);
      result.errors.push(...fieldResult.errors);
      result.warnings.push(...fieldResult.warnings);
    }

    result.isValid = result.errors.length === 0;
    return result;
  }

  /**
   * Validate a specific setting field
   */
  public static validateField(
    key: keyof AppSettings,
    value: any,
    options: SettingsValidationOptions = {}
  ): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: []
    };

    switch (key) {
      case 'nightscoutUrl':
        this.validateNightscoutUrl(value, result, options);
        break;
      case 'apiSecret':
        this.validateApiSecret(value, result, options);
        break;
      case 'units':
        this.validateUnits(value, result);
        break;
      case 'syncInterval':
        this.validateSyncInterval(value, result);
        break;
      case 'developmentMode':
      case 'notifications':
      case 'autoStart':
        this.validateBoolean(key, value, result);
        break;
      case 'theme':
        this.validateTheme(value, result);
        break;
      default:
        result.warnings.push(`Unknown setting: ${key}`);
    }

    result.isValid = result.errors.length === 0;
    return result;
  }

  /**
   * Validate Nightscout URL
   */
  private static validateNightscoutUrl(
    url: string,
    result: ValidationResult,
    options: SettingsValidationOptions
  ): void {
    if (!url || url.trim() === '') {
      // Only require URL if not in development mode and not allowing empty
      if (!options.allowEmpty && options.validateUrl !== false) {
        result.errors.push('Nightscout URL is required');
      }
      return;
    }

    // Basic URL format validation
    try {
      const parsedUrl = new URL(url);

      // Check protocol
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        result.errors.push('Nightscout URL must use HTTP or HTTPS protocol');
      }

      // Recommend HTTPS for security
      if (parsedUrl.protocol === 'http:' && !options.allowEmpty) {
        result.warnings.push('Consider using HTTPS for better security');
      }

      // Check for localhost/development URLs
      if (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1') {
        result.warnings.push('Using localhost URL - ensure this is intended for development');
      }

    } catch (error) {
      result.errors.push('Invalid URL format');
    }
  }

  /**
   * Validate API Secret
   */
  private static validateApiSecret(
    apiSecret: string,
    result: ValidationResult,
    options: SettingsValidationOptions
  ): void {
    if (!apiSecret || apiSecret.trim() === '') {
      // Only require API Secret if not in development mode and not allowing empty
      if (!options.allowEmpty && options.validateApiSecret !== false) {
        result.errors.push('API Secret is required');
      }
      return;
    }

    // Check minimum length
    if (apiSecret.length < 12) {
      result.warnings.push('API Secret should be at least 12 characters for security');
    }

    // Check for common weak patterns
    if (apiSecret.toLowerCase() === 'password' ||
      apiSecret.toLowerCase() === 'secret' ||
      apiSecret === '123456789012') {
      result.errors.push('API Secret appears to be a default or weak value');
    }
  }

  /**
   * Validate units setting
   */
  private static validateUnits(units: string, result: ValidationResult): void {
    const validUnits = ['mg/dL', 'mmol/L'];
    if (!validUnits.includes(units)) {
      result.errors.push(`Units must be one of: ${validUnits.join(', ')}`);
    }
  }

  /**
   * Validate sync interval
   */
  private static validateSyncInterval(interval: number, result: ValidationResult): void {
    if (typeof interval !== 'number' || isNaN(interval)) {
      result.errors.push('Sync interval must be a number');
      return;
    }

    if (interval < 1) {
      result.errors.push('Sync interval must be at least 1 minute');
    }

    if (interval > 60) {
      result.warnings.push('Sync interval over 60 minutes may result in stale data');
    }

    // Recommend reasonable intervals
    if (interval < 2) {
      result.warnings.push('Very frequent sync intervals may impact API rate limits');
    }
  }

  /**
   * Validate boolean settings
   */
  private static validateBoolean(key: string, value: any, result: ValidationResult): void {
    if (typeof value !== 'boolean') {
      result.errors.push(`${key} must be a boolean value`);
    }
  }

  /**
   * Validate theme setting
   */
  private static validateTheme(theme: string, result: ValidationResult): void {
    const validThemes = ['light', 'dark', 'system'];
    if (!validThemes.includes(theme)) {
      result.errors.push(`Theme must be one of: ${validThemes.join(', ')}`);
    }
  }

  /**
   * Sanitize settings by removing invalid values and applying defaults
   */
  public static sanitizeSettings(settings: Partial<AppSettings>): Partial<AppSettings> {
    const sanitized: Partial<AppSettings> = {};

    for (const [key, value] of Object.entries(settings)) {
      const validation = this.validateField(key as keyof AppSettings, value, { allowEmpty: true });

      if (validation.isValid) {
        (sanitized as any)[key] = value;
      } else {
        console.warn(`Removing invalid setting ${key}:`, validation.errors);
      }
    }

    return sanitized;
  }

  /**
   * Get default value for a setting
   */
  public static getDefaultValue(key: keyof AppSettings): any {
    const defaults: AppSettings = {
      nightscoutUrl: '',
      apiSecret: '',
      units: 'mg/dL',
      syncInterval: 5,
      developmentMode: false,
      theme: 'system',
      notifications: true,
      autoStart: false
    };

    return defaults[key];
  }
}

export default SettingsValidator;