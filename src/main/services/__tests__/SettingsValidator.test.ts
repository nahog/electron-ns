import SettingsValidator from '../SettingsValidator';
import { AppSettings } from '../SettingsManager';

describe('SettingsValidator', () => {
  describe('validateSettings', () => {
    it('should validate complete valid settings', () => {
      const settings: Partial<AppSettings> = {
        nightscoutUrl: 'https://test.herokuapp.com',
        apiSecret: 'valid-secret-123',
        units: 'mg/dL',
        syncInterval: 5,
        developmentMode: false,
        theme: 'dark',
        notifications: true,
        autoStart: false
      };

      const result = SettingsValidator.validateSettings(settings);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should collect errors from multiple invalid settings', () => {
      const settings: Partial<AppSettings> = {
        nightscoutUrl: 'invalid-url',
        apiSecret: '',
        units: 'invalid' as any,
        syncInterval: -1,
        theme: 'invalid' as any
      };

      const result = SettingsValidator.validateSettings(settings);
      
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should allow empty values when allowEmpty is true', () => {
      const settings: Partial<AppSettings> = {
        nightscoutUrl: '',
        apiSecret: ''
      };

      const result = SettingsValidator.validateSettings(settings, { allowEmpty: true });
      
      expect(result.isValid).toBe(true);
    });
  });

  describe('validateField', () => {
    describe('nightscoutUrl validation', () => {
      it('should accept valid HTTPS URLs', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', 'https://test.herokuapp.com');
        expect(result.isValid).toBe(true);
      });

      it('should accept valid HTTP URLs with warning', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', 'http://test.herokuapp.com');
        expect(result.isValid).toBe(true);
        expect(result.warnings).toContain('Consider using HTTPS for better security');
      });

      it('should reject invalid URLs', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', 'not-a-url');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Invalid URL format');
      });

      it('should reject non-HTTP protocols', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', 'ftp://test.com');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Nightscout URL must use HTTP or HTTPS protocol');
      });

      it('should warn about localhost URLs', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', 'http://localhost:1337');
        expect(result.isValid).toBe(true);
        expect(result.warnings).toContain('Using localhost URL - ensure this is intended for development');
      });

      it('should require URL when allowEmpty is false', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', '');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Nightscout URL is required');
      });

      it('should allow empty URL when allowEmpty is true', () => {
        const result = SettingsValidator.validateField('nightscoutUrl', '', { allowEmpty: true });
        expect(result.isValid).toBe(true);
      });
    });

    describe('apiSecret validation', () => {
      it('should accept valid API secrets', () => {
        const result = SettingsValidator.validateField('apiSecret', 'valid-secret-123');
        expect(result.isValid).toBe(true);
      });

      it('should warn about short API secrets', () => {
        const result = SettingsValidator.validateField('apiSecret', 'short');
        expect(result.isValid).toBe(true);
        expect(result.warnings).toContain('API Secret should be at least 12 characters for security');
      });

      it('should reject common weak secrets', () => {
        const weakSecrets = ['password', 'secret', '123456789012'];
        
        weakSecrets.forEach(secret => {
          const result = SettingsValidator.validateField('apiSecret', secret);
          expect(result.isValid).toBe(false);
          expect(result.errors).toContain('API Secret appears to be a default or weak value');
        });
      });

      it('should require API secret when allowEmpty is false', () => {
        const result = SettingsValidator.validateField('apiSecret', '');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('API Secret is required');
      });

      it('should allow empty API secret when allowEmpty is true', () => {
        const result = SettingsValidator.validateField('apiSecret', '', { allowEmpty: true });
        expect(result.isValid).toBe(true);
      });
    });

    describe('units validation', () => {
      it('should accept valid units', () => {
        const validUnits = ['mg/dL', 'mmol/L'];
        
        validUnits.forEach(unit => {
          const result = SettingsValidator.validateField('units', unit);
          expect(result.isValid).toBe(true);
        });
      });

      it('should reject invalid units', () => {
        const result = SettingsValidator.validateField('units', 'invalid');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Units must be one of: mg/dL, mmol/L');
      });
    });

    describe('syncInterval validation', () => {
      it('should accept valid sync intervals', () => {
        const validIntervals = [1, 5, 15, 30, 60];
        
        validIntervals.forEach(interval => {
          const result = SettingsValidator.validateField('syncInterval', interval);
          expect(result.isValid).toBe(true);
        });
      });

      it('should reject negative intervals', () => {
        const result = SettingsValidator.validateField('syncInterval', -1);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Sync interval must be at least 1 minute');
      });

      it('should reject zero interval', () => {
        const result = SettingsValidator.validateField('syncInterval', 0);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Sync interval must be at least 1 minute');
      });

      it('should warn about very frequent intervals', () => {
        const result = SettingsValidator.validateField('syncInterval', 1);
        expect(result.isValid).toBe(true);
        expect(result.warnings).toContain('Very frequent sync intervals may impact API rate limits');
      });

      it('should warn about very long intervals', () => {
        const result = SettingsValidator.validateField('syncInterval', 120);
        expect(result.isValid).toBe(true);
        expect(result.warnings).toContain('Sync interval over 60 minutes may result in stale data');
      });

      it('should reject non-numeric intervals', () => {
        const result = SettingsValidator.validateField('syncInterval', 'not-a-number' as any);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Sync interval must be a number');
      });

      it('should reject NaN intervals', () => {
        const result = SettingsValidator.validateField('syncInterval', NaN);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Sync interval must be a number');
      });
    });

    describe('boolean validation', () => {
      const booleanFields: Array<keyof AppSettings> = ['developmentMode', 'notifications', 'autoStart'];

      booleanFields.forEach(field => {
        it(`should accept boolean values for ${field}`, () => {
          const trueResult = SettingsValidator.validateField(field, true);
          const falseResult = SettingsValidator.validateField(field, false);
          
          expect(trueResult.isValid).toBe(true);
          expect(falseResult.isValid).toBe(true);
        });

        it(`should reject non-boolean values for ${field}`, () => {
          const result = SettingsValidator.validateField(field, 'not-boolean' as any);
          expect(result.isValid).toBe(false);
          expect(result.errors).toContain(`${field} must be a boolean value`);
        });
      });
    });

    describe('theme validation', () => {
      it('should accept valid themes', () => {
        const validThemes = ['light', 'dark', 'system'];
        
        validThemes.forEach(theme => {
          const result = SettingsValidator.validateField('theme', theme);
          expect(result.isValid).toBe(true);
        });
      });

      it('should reject invalid themes', () => {
        const result = SettingsValidator.validateField('theme', 'invalid');
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Theme must be one of: light, dark, system');
      });
    });

    it('should warn about unknown settings', () => {
      const result = SettingsValidator.validateField('unknownSetting' as any, 'value');
      expect(result.warnings).toContain('Unknown setting: unknownSetting');
    });
  });

  describe('sanitizeSettings', () => {
    it('should remove invalid settings and keep valid ones', () => {
      const settings: Partial<AppSettings> = {
        nightscoutUrl: 'https://valid.com',
        apiSecret: 'valid-secret',
        units: 'invalid' as any,
        syncInterval: -1,
        theme: 'dark'
      };

      const sanitized = SettingsValidator.sanitizeSettings(settings);
      
      expect(sanitized.nightscoutUrl).toBe('https://valid.com');
      expect(sanitized.apiSecret).toBe('valid-secret');
      expect(sanitized.theme).toBe('dark');
      expect(sanitized).not.toHaveProperty('units');
      expect(sanitized).not.toHaveProperty('syncInterval');
    });

    it('should return empty object for all invalid settings', () => {
      const settings: Partial<AppSettings> = {
        units: 'invalid' as any,
        syncInterval: -1,
        theme: 'invalid' as any
      };

      const sanitized = SettingsValidator.sanitizeSettings(settings);
      
      expect(Object.keys(sanitized)).toHaveLength(0);
    });
  });

  describe('getDefaultValue', () => {
    it('should return correct default values', () => {
      expect(SettingsValidator.getDefaultValue('nightscoutUrl')).toBe('');
      expect(SettingsValidator.getDefaultValue('apiSecret')).toBe('');
      expect(SettingsValidator.getDefaultValue('units')).toBe('mg/dL');
      expect(SettingsValidator.getDefaultValue('syncInterval')).toBe(5);
      expect(SettingsValidator.getDefaultValue('developmentMode')).toBe(false);
      expect(SettingsValidator.getDefaultValue('theme')).toBe('system');
      expect(SettingsValidator.getDefaultValue('notifications')).toBe(true);
      expect(SettingsValidator.getDefaultValue('autoStart')).toBe(false);
    });
  });
});