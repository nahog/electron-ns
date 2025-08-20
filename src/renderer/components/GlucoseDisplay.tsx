import React from 'react';
import { GlucoseEntry } from '../types/data-models';
import { UnitsConverter } from '../utils/units-converter';
import '../styles/GlucoseDisplay.css';

interface GlucoseDisplayProps {
  currentGlucose: GlucoseEntry | null;
  units: 'mg/dL' | 'mmol/L';
  isLoading?: boolean;
}

/**
 * Maps Nightscout trend values to display arrows and descriptions
 * Based on Nightscout API documentation
 */
const TREND_ARROWS: Record<number, { arrow: string; description: string }> = {
  1: { arrow: '⇈', description: 'Rising very fast' },
  2: { arrow: '↗', description: 'Rising fast' },
  3: { arrow: '↗', description: 'Rising' },
  4: { arrow: '→', description: 'Stable' },
  5: { arrow: '↘', description: 'Falling' },
  6: { arrow: '↘', description: 'Falling fast' },
  7: { arrow: '⇊', description: 'Falling very fast' }
};

/**
 * Maps direction strings to trend arrows (fallback for when trend number is not available)
 */
const DIRECTION_ARROWS: Record<string, { arrow: string; description: string }> = {
  'DoubleUp': { arrow: '⇈', description: 'Rising very fast' },
  'SingleUp': { arrow: '↗', description: 'Rising fast' },
  'FortyFiveUp': { arrow: '↗', description: 'Rising' },
  'Flat': { arrow: '→', description: 'Stable' },
  'FortyFiveDown': { arrow: '↘', description: 'Falling' },
  'SingleDown': { arrow: '↘', description: 'Falling fast' },
  'DoubleDown': { arrow: '⇊', description: 'Falling very fast' },
  'NOT COMPUTABLE': { arrow: '?', description: 'Unknown' },
  'RATE OUT OF RANGE': { arrow: '?', description: 'Rate out of range' }
};

/**
 * Gets color class based on glucose value ranges
 * Standard diabetes management thresholds
 */
const getGlucoseColorClass = (value: number): string => {
  if (value < 70) return 'glucose-low';
  if (value > 180) return 'glucose-high';
  return 'glucose-normal';
};

/**
 * Gets trend arrow and description from glucose entry
 */
const getTrendInfo = (entry: GlucoseEntry): { arrow: string; description: string } => {
  // Try trend number first (more reliable)
  if (entry.trend && TREND_ARROWS[entry.trend]) {
    return TREND_ARROWS[entry.trend];
  }
  
  // Fallback to direction string
  if (entry.direction && DIRECTION_ARROWS[entry.direction]) {
    return DIRECTION_ARROWS[entry.direction];
  }
  
  // Default fallback
  return { arrow: '?', description: 'Unknown trend' };
};

/**
 * Formats the time since last reading
 */
const formatTimeSince = (timestamp: number): string => {
  const now = Date.now();
  const diffMinutes = Math.floor((now - timestamp) / (1000 * 60));
  
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes === 1) return '1 minute ago';
  if (diffMinutes < 60) return `${diffMinutes} minutes ago`;
  
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
};

const GlucoseDisplay: React.FC<GlucoseDisplayProps> = ({ 
  currentGlucose, 
  units, 
  isLoading = false 
}) => {
  if (isLoading) {
    return (
      <div className="glucose-display loading">
        <div className="glucose-value-container">
          <div className="glucose-value loading-shimmer">--</div>
          <div className="glucose-units loading-shimmer">{units}</div>
        </div>
        <div className="glucose-trend loading-shimmer">
          <span className="trend-arrow">?</span>
        </div>
        <div className="glucose-timestamp loading-shimmer">Loading...</div>
      </div>
    );
  }

  if (!currentGlucose) {
    return (
      <div className="glucose-display no-data">
        <div className="glucose-value-container">
          <div className="glucose-value">--</div>
          <div className="glucose-units">{units}</div>
        </div>
        <div className="glucose-trend">
          <span className="trend-arrow">?</span>
          <span className="trend-description">No data</span>
        </div>
        <div className="glucose-timestamp">No recent readings</div>
      </div>
    );
  }

  const formattedValue = UnitsConverter.formatGlucoseValue(currentGlucose.sgv, units);
  const colorClass = getGlucoseColorClass(currentGlucose.sgv);
  const trendInfo = getTrendInfo(currentGlucose);
  const timeSince = formatTimeSince(currentGlucose.date);

  return (
    <div className={`glucose-display ${colorClass}`}>
      <div className="glucose-value-container">
        <div className="glucose-value" title={`${currentGlucose.sgv} mg/dL`}>
          {formattedValue}
        </div>
        <div className="glucose-units">{units}</div>
      </div>
      
      <div className="glucose-trend" title={trendInfo.description}>
        <span className="trend-arrow">{trendInfo.arrow}</span>
        <span className="trend-description">{trendInfo.description}</span>
      </div>
      
      <div className="glucose-timestamp" title={new Date(currentGlucose.date).toLocaleString()}>
        {timeSince}
      </div>
      
      {currentGlucose.device && (
        <div className="glucose-device" title={`Source: ${currentGlucose.device}`}>
          {currentGlucose.device}
        </div>
      )}
    </div>
  );
};

export default GlucoseDisplay;