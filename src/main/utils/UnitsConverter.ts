/**
 * Units conversion utilities for glucose values
 * Requirements: 4.2 - Units selection and conversion
 */

export class UnitsConverter {
  // Conversion factor: mg/dL to mmol/L
  private static readonly MGDL_TO_MMOL_FACTOR = 0.0555;

  /**
   * Convert glucose value from mg/dL to mmol/L
   */
  static mgdlToMmol(mgdl: number): number {
    return Math.round(mgdl * this.MGDL_TO_MMOL_FACTOR * 10) / 10;
  }

  /**
   * Convert glucose value from mmol/L to mg/dL
   */
  static mmolToMgdl(mmol: number): number {
    return Math.round(mmol / this.MGDL_TO_MMOL_FACTOR);
  }

  /**
   * Format glucose value with appropriate units
   */
  static formatGlucose(value: number, units: 'mg/dL' | 'mmol/L'): string {
    if (units === 'mmol/L') {
      return `${value.toFixed(1)} mmol/L`;
    }
    return `${Math.round(value)} mg/dL`;
  }

  /**
   * Convert glucose value between units
   */
  static convertValue(value: number, fromUnits: 'mg/dL' | 'mmol/L', toUnits: 'mg/dL' | 'mmol/L'): number {
    if (fromUnits === toUnits) {
      return value;
    }

    if (fromUnits === 'mg/dL' && toUnits === 'mmol/L') {
      return this.mgdlToMmol(value);
    }

    if (fromUnits === 'mmol/L' && toUnits === 'mg/dL') {
      return this.mmolToMgdl(value);
    }

    return value;
  }
}