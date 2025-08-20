/**
 * Data validation utilities for glucose entries and treatments
 * Requirements: Data integrity and validation
 */

import { GlucoseEntry, Treatment } from '../../shared/types';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

/**
 * Validate glucose entry data
 */
export function validateGlucoseEntry(entry: any): ValidationResult {
  const errors: string[] = [];

  if (!entry) {
    errors.push('Entry is required');
    return { isValid: false, errors };
  }

  if (!entry._id || typeof entry._id !== 'string') {
    errors.push('Entry ID is required and must be a string');
  }

  if (typeof entry.sgv !== 'number' || entry.sgv < 0 || entry.sgv > 1000) {
    errors.push('SGV must be a number between 0 and 1000');
  }

  if (typeof entry.date !== 'number' || entry.date <= 0) {
    errors.push('Date must be a positive number (timestamp)');
  }

  if (!entry.dateString || typeof entry.dateString !== 'string') {
    errors.push('Date string is required');
  }

  if (typeof entry.trend !== 'number') {
    errors.push('Trend must be a number');
  }

  if (!entry.direction || typeof entry.direction !== 'string') {
    errors.push('Direction is required and must be a string');
  }

  const validDirections = ['Flat', 'SingleUp', 'DoubleUp', 'SingleDown', 'DoubleDown', 'FortyFiveUp', 'FortyFiveDown', 'NOT COMPUTABLE', 'RATE OUT OF RANGE'];
  if (entry.direction && !validDirections.includes(entry.direction)) {
    errors.push(`Direction must be one of: ${validDirections.join(', ')}`);
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validate treatment data
 */
export function validateTreatment(treatment: any): ValidationResult {
  const errors: string[] = [];

  if (!treatment) {
    errors.push('Treatment is required');
    return { isValid: false, errors };
  }

  const validEventTypes = ['Sensor Change', 'Site Change', 'Note', 'Insulin', 'Carbs'];
  if (!treatment.eventType || !validEventTypes.includes(treatment.eventType)) {
    errors.push(`Event type must be one of: ${validEventTypes.join(', ')}`);
  }

  if (!treatment.created_at || typeof treatment.created_at !== 'string') {
    errors.push('Created at is required and must be an ISO date string');
  } else {
    const date = new Date(treatment.created_at);
    if (isNaN(date.getTime())) {
      errors.push('Created at must be a valid ISO date string');
    }
  }

  if (!treatment.enteredBy || typeof treatment.enteredBy !== 'string') {
    errors.push('Entered by is required and must be a string');
  }

  if (treatment.notes && typeof treatment.notes !== 'string') {
    errors.push('Notes must be a string if provided');
  }

  if (treatment.duration && (typeof treatment.duration !== 'number' || treatment.duration < 0)) {
    errors.push('Duration must be a positive number if provided');
  }

  if (treatment.insulin && (typeof treatment.insulin !== 'number' || treatment.insulin < 0)) {
    errors.push('Insulin must be a positive number if provided');
  }

  if (treatment.carbs && (typeof treatment.carbs !== 'number' || treatment.carbs < 0)) {
    errors.push('Carbs must be a positive number if provided');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}