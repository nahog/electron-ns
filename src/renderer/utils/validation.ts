/**
 * Validation utilities for data models
 * Provides validation functions for glucose entries, treatments, and settings
 */

import { GlucoseEntry, Treatment, AppSettings, GlucoseStats } from '../types/data-models';

/**
 * Validation result interface
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

/**
 * Validates a glucose entry object
 * Requirements: 1.1 - Ensure glucose data integrity
 */
export function validateGlucoseEntry(entry: any): ValidationResult {
  const errors: string[] = [];

  // Check required fields
  if (!entry._id || typeof entry._id !== 'string') {
    errors.push('_id is required and must be a string');
  }

  if (typeof entry.sgv !== 'number' || entry.sgv < 0 || entry.sgv > 1000) {
    errors.push('sgv must be a number between 0 and 1000');
  }

  if (typeof entry.date !== 'number' || entry.date <= 0) {
    errors.push('date must be a positive number (timestamp)');
  }

  if (!entry.dateString || typeof entry.dateString !== 'string') {
    errors.push('dateString is required and must be a string');
  }

  if (typeof entry.trend !== 'number') {
    errors.push('trend must be a number');
  }

  if (!entry.direction || typeof entry.direction !== 'string') {
    errors.push('direction is required and must be a string');
  }

  // Validate direction values
  const validDirections = ['Flat', 'SingleUp', 'DoubleUp', 'SingleDown', 'DoubleDown', 'FortyFiveUp', 'FortyFiveDown'];
  if (entry.direction && !validDirections.includes(entry.direction)) {
    errors.push(`direction must be one of: ${validDirections.join(', ')}`);
  }

  // Validate date consistency
  if (entry.date && entry.dateString) {
    const dateFromTimestamp = new Date(entry.date).toISOString();
    if (!entry.dateString.startsWith(dateFromTimestamp.substring(0, 19))) {
      errors.push('date and dateString must be consistent');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates a treatment object
 * Requirements: 2.1 - Ensure treatment data integrity
 */
export function validateTreatment(treatment: any): ValidationResult {
  const errors: string[] = [];

  // Check required fields
  if (!treatment.eventType || typeof treatment.eventType !== 'string') {
    errors.push('eventType is required and must be a string');
  }

  // Validate eventType values
  const validEventTypes = ['Sensor Change', 'Site Change', 'Note', 'Insulin', 'Carbs'];
  if (treatment.eventType && !validEventTypes.includes(treatment.eventType)) {
    errors.push(`eventType must be one of: ${validEventTypes.join(', ')}`);
  }

  if (!treatment.created_at || typeof treatment.created_at !== 'string') {
    errors.push('created_at is required and must be a string');
  }

  if (!treatment.enteredBy || typeof treatment.enteredBy !== 'string') {
    errors.push('enteredBy is required and must be a string');
  }

  // Validate optional fields
  if (treatment.notes && typeof treatment.notes !== 'string') {
    errors.push('notes must be a string if provided');
  }

  if (treatment.duration && (typeof treatment.duration !== 'number' || treatment.duration < 0)) {
    errors.push('duration must be a positive number if provided');
  }

  if (treatment.synced && typeof treatment.synced !== 'boolean') {
    errors.push('synced must be a boolean if provided');
  }

  if (treatment.insulin && (typeof treatment.insulin !== 'number' || treatment.insulin < 0)) {
    errors.push('insulin must be a positive number if provided');
  }

  if (treatment.carbs && (typeof treatment.carbs !== 'number' || treatment.carbs < 0)) {
    errors.push('carbs must be a positive number if provided');
  }

  // Validate date format
  if (treatment.created_at) {
    const date = new Date(treatment.created_at);
    if (isNaN(date.getTime())) {
      errors.push('created_at must be a valid ISO date string');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates application settings object
 * Requirements: 5.1 - Validate configuration settings
 */
export function validateAppSettings(settings: any): ValidationResult {
  const errors: string[] = [];

  // Check required fields
  if (!settings.nightscoutUrl || typeof settings.nightscoutUrl !== 'string') {
    errors.push('nightscoutUrl is required and must be a string');
  }

  // Validate URL format
  if (settings.nightscoutUrl) {
    try {
      const url = new URL(settings.nightscoutUrl);
      if (!['http:', 'https:'].includes(url.protocol)) {
        errors.push('nightscoutUrl must use http or https protocol');
      }
    } catch {
      errors.push('nightscoutUrl must be a valid URL');
    }
  }

  if (!settings.apiSecret || typeof settings.apiSecret !== 'string') {
    errors.push('apiSecret is required and must be a string');
  }

  if (settings.apiSecret && settings.apiSecret.length < 12) {
    errors.push('apiSecret must be at least 12 characters long');
  }

  // Validate units
  if (!settings.units || !['mg/dL', 'mmol/L'].includes(settings.units)) {
    errors.push('units must be either "mg/dL" or "mmol/L"');
  }

  // Validate sync interval
  if (typeof settings.syncInterval !== 'number' || settings.syncInterval < 1 || settings.syncInterval > 60) {
    errors.push('syncInterval must be a number between 1 and 60 minutes');
  }

  // Validate boolean fields
  const booleanFields = ['developmentMode', 'notifications', 'autoStart'];
  booleanFields.forEach(field => {
    if (settings[field] !== undefined && typeof settings[field] !== 'boolean') {
      errors.push(`${field} must be a boolean if provided`);
    }
  });

  // Validate theme
  if (settings.theme && !['light', 'dark', 'system'].includes(settings.theme)) {
    errors.push('theme must be one of: light, dark, system');
  }

  // Validate glucose thresholds
  if (settings.glucoseThresholds) {
    if (typeof settings.glucoseThresholds.low !== 'number' || settings.glucoseThresholds.low < 40 || settings.glucoseThresholds.low > 100) {
      errors.push('glucoseThresholds.low must be a number between 40 and 100');
    }
    if (typeof settings.glucoseThresholds.high !== 'number' || settings.glucoseThresholds.high < 140 || settings.glucoseThresholds.high > 300) {
      errors.push('glucoseThresholds.high must be a number between 140 and 300');
    }
    if (settings.glucoseThresholds.low >= settings.glucoseThresholds.high) {
      errors.push('glucoseThresholds.low must be less than glucoseThresholds.high');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates glucose statistics object
 * Requirements: 3.1 - Ensure statistics data integrity
 */
export function validateGlucoseStats(stats: any): ValidationResult {
  const errors: string[] = [];

  // Check required numeric fields
  const numericFields = ['average', 'median', 'standardDeviation', 'coefficientOfVariation'];
  numericFields.forEach(field => {
    if (typeof stats[field] !== 'number' || stats[field] < 0) {
      errors.push(`${field} must be a positive number`);
    }
  });

  // Validate time in range
  if (!stats.timeInRange || typeof stats.timeInRange !== 'object') {
    errors.push('timeInRange is required and must be an object');
  } else {
    const tirFields = ['low', 'target', 'high'];
    tirFields.forEach(field => {
      if (typeof stats.timeInRange[field] !== 'number' || stats.timeInRange[field] < 0 || stats.timeInRange[field] > 100) {
        errors.push(`timeInRange.${field} must be a number between 0 and 100`);
      }
    });

    // Check that percentages add up to approximately 100
    const total = stats.timeInRange.low + stats.timeInRange.target + stats.timeInRange.high;
    if (Math.abs(total - 100) > 0.1) {
      errors.push('timeInRange percentages must add up to 100');
    }
  }

  // Validate episodes
  if (!stats.episodes || typeof stats.episodes !== 'object') {
    errors.push('episodes is required and must be an object');
  } else {
    if (typeof stats.episodes.highCount !== 'number' || stats.episodes.highCount < 0) {
      errors.push('episodes.highCount must be a non-negative number');
    }
    if (typeof stats.episodes.lowCount !== 'number' || stats.episodes.lowCount < 0) {
      errors.push('episodes.lowCount must be a non-negative number');
    }
  }

  // Validate data coverage
  if (typeof stats.dataCoverage !== 'number' || stats.dataCoverage < 0 || stats.dataCoverage > 100) {
    errors.push('dataCoverage must be a number between 0 and 100');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Utility function to create default app settings
 */
export function createDefaultAppSettings(): AppSettings {
  return {
    nightscoutUrl: '',
    apiSecret: '',
    units: 'mg/dL',
    syncInterval: 5,
    developmentMode: false,
    theme: 'system',
    notifications: true,
    autoStart: false,
    glucoseThresholds: {
      low: 70,
      high: 180
    }
  };
}

/**
 * Utility function to sanitize glucose entry for display
 */
export function sanitizeGlucoseEntry(entry: any): GlucoseEntry | null {
  const validation = validateGlucoseEntry(entry);
  if (!validation.isValid) {
    console.warn('Invalid glucose entry:', validation.errors);
    return null;
  }
  
  return {
    _id: entry._id,
    sgv: entry.sgv,
    date: entry.date,
    dateString: entry.dateString,
    trend: entry.trend,
    direction: entry.direction,
    device: entry.device || 'unknown',
    type: entry.type || 'sgv'
  };
}

/**
 * Utility function to sanitize treatment for storage/display
 */
export function sanitizeTreatment(treatment: any): Treatment | null {
  const validation = validateTreatment(treatment);
  if (!validation.isValid) {
    console.warn('Invalid treatment:', validation.errors);
    return null;
  }
  
  return {
    _id: treatment._id,
    eventType: treatment.eventType,
    created_at: treatment.created_at,
    enteredBy: treatment.enteredBy,
    notes: treatment.notes,
    duration: treatment.duration,
    synced: treatment.synced || false,
    insulin: treatment.insulin,
    carbs: treatment.carbs
  };
}