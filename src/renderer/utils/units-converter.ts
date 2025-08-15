/**
 * Units conversion utilities for glucose values
 * Handles conversion between mg/dL and mmol/L units
 * Requirements: 4.2 - Units selection and conversion
 */

/**
 * Conversion factor from mg/dL to mmol/L
 * 1 mmol/L = 18.0182 mg/dL (commonly rounded to 18)
 */
const MGDL_TO_MMOL_FACTOR = 18.0;

/**
 * UnitsConverter class providing static methods for glucose unit conversions
 */
export class UnitsConverter {
  /**
   * Converts glucose value from mg/dL to mmol/L
   * @param mgdl - Glucose value in mg/dL
   * @returns Glucose value in mmol/L, rounded to 1 decimal place
   */
  static mgdlToMmol(mgdl: number): number {
    if (typeof mgdl !== 'number' || isNaN(mgdl) || mgdl < 0) {
      throw new Error('Invalid glucose value: must be a positive number');
    }
    return Math.round((mgdl / MGDL_TO_MMOL_FACTOR) * 10) / 10;
  }

  /**
   * Converts glucose value from mmol/L to mg/dL
   * @param mmol - Glucose value in mmol/L
   * @returns Glucose value in mg/dL, rounded to nearest integer
   */
  static mmolToMgdl(mmol: number): number {
    if (typeof mmol !== 'number' || isNaN(mmol) || mmol < 0) {
      throw new Error('Invalid glucose value: must be a positive number');
    }
    return Math.round(mmol * MGDL_TO_MMOL_FACTOR);
  }

  /**
   * Formats glucose value with appropriate units
   * @param value - Glucose value in mg/dL (always stored internally as mg/dL)
   * @param units - Target units for display ('mg/dL' or 'mmol/L')
   * @returns Formatted string with value and units
   */
  static formatGlucose(value: number, units: 'mg/dL' | 'mmol/L'): string {
    if (typeof value !== 'number' || isNaN(value) || value < 0) {
      return 'Invalid';
    }

    if (units === 'mmol/L') {
      const mmolValue = this.mgdlToMmol(value);
      return `${mmolValue.toFixed(1)} mmol/L`;
    }
    
    return `${Math.round(value)} mg/dL`;
  }

  /**
   * Formats glucose value without units (for charts and compact displays)
   * @param value - Glucose value in mg/dL
   * @param units - Target units for display
   * @returns Formatted number string without units
   */
  static formatGlucoseValue(value: number, units: 'mg/dL' | 'mmol/L'): string {
    if (typeof value !== 'number' || isNaN(value) || value < 0) {
      return '--';
    }

    if (units === 'mmol/L') {
      return this.mgdlToMmol(value).toFixed(1);
    }
    
    return Math.round(value).toString();
  }

  /**
   * Converts glucose threshold values based on target units
   * @param thresholds - Threshold object with low/high values in mg/dL
   * @param units - Target units
   * @returns Threshold object in target units
   */
  static convertThresholds(
    thresholds: { low: number; high: number }, 
    units: 'mg/dL' | 'mmol/L'
  ): { low: number; high: number } {
    if (units === 'mmol/L') {
      return {
        low: this.mgdlToMmol(thresholds.low),
        high: this.mgdlToMmol(thresholds.high)
      };
    }
    
    return { ...thresholds };
  }

  /**
   * Gets the appropriate decimal places for display based on units
   * @param units - Units to check
   * @returns Number of decimal places to use
   */
  static getDecimalPlaces(units: 'mg/dL' | 'mmol/L'): number {
    return units === 'mmol/L' ? 1 : 0;
  }

  /**
   * Gets the appropriate step size for input controls
   * @param units - Units to check
   * @returns Step size for numeric inputs
   */
  static getStepSize(units: 'mg/dL' | 'mmol/L'): number {
    return units === 'mmol/L' ? 0.1 : 1;
  }

  /**
   * Validates if a glucose value is within reasonable bounds
   * @param value - Glucose value in mg/dL
   * @returns True if value is within reasonable bounds (20-600 mg/dL)
   */
  static isValidGlucoseValue(value: number): boolean {
    return typeof value === 'number' && value >= 20 && value <= 600;
  }

  /**
   * Gets color coding for glucose values based on thresholds
   * @param value - Glucose value in mg/dL
   * @param thresholds - Low and high thresholds in mg/dL
   * @returns Color category: 'low', 'normal', 'high'
   */
  static getGlucoseColor(
    value: number, 
    thresholds: { low: number; high: number }
  ): 'low' | 'normal' | 'high' {
    if (value < thresholds.low) {
      return 'low';
    } else if (value > thresholds.high) {
      return 'high';
    }
    return 'normal';
  }

  /**
   * Formats a range of glucose values
   * @param min - Minimum value in mg/dL
   * @param max - Maximum value in mg/dL
   * @param units - Target units for display
   * @returns Formatted range string
   */
  static formatGlucoseRange(min: number, max: number, units: 'mg/dL' | 'mmol/L'): string {
    const minFormatted = this.formatGlucoseValue(min, units);
    const maxFormatted = this.formatGlucoseValue(max, units);
    const unitLabel = units;
    
    return `${minFormatted}-${maxFormatted} ${unitLabel}`;
  }

  /**
   * Parses a glucose value from user input, handling both units
   * @param input - User input string
   * @param inputUnits - Units of the input value
   * @returns Glucose value in mg/dL (internal storage format)
   */
  static parseGlucoseInput(input: string, inputUnits: 'mg/dL' | 'mmol/L'): number {
    const numericValue = parseFloat(input.replace(/[^\d.-]/g, ''));
    
    if (isNaN(numericValue) || numericValue < 0) {
      throw new Error('Invalid glucose value');
    }

    // Convert to mg/dL for internal storage
    if (inputUnits === 'mmol/L') {
      return this.mmolToMgdl(numericValue);
    }
    
    return Math.round(numericValue);
  }

  /**
   * Gets appropriate chart axis configuration for glucose units
   * @param units - Target units
   * @returns Chart axis configuration object
   */
  static getChartAxisConfig(units: 'mg/dL' | 'mmol/L'): {
    min: number;
    max: number;
    stepSize: number;
    unit: string;
  } {
    if (units === 'mmol/L') {
      return {
        min: 2,
        max: 22,
        stepSize: 2,
        unit: 'mmol/L'
      };
    }
    
    return {
      min: 40,
      max: 400,
      stepSize: 50,
      unit: 'mg/dL'
    };
  }
}