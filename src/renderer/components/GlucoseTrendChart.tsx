import React, { useMemo, useRef, useEffect } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  TimeScale,
  ChartOptions,
  TooltipItem
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import 'chartjs-adapter-date-fns';
import { GlucoseEntry } from '../types/data-models';
import { UnitsConverter } from '../utils/units-converter';
import '../styles/GlucoseTrendChart.css';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  TimeScale
);

interface GlucoseTrendChartProps {
  entries: GlucoseEntry[];
  units: 'mg/dL' | 'mmol/L';
  timeRange: 3 | 6 | 12 | 24; // hours
  height?: number;
  showTargetRange?: boolean;
  isLoading?: boolean;
}

/**
 * Standard glucose target ranges in mg/dL
 */
const GLUCOSE_THRESHOLDS = {
  low: 70,
  high: 180,
  veryLow: 54,
  veryHigh: 250
};

/**
 * Filters entries to the specified time range
 */
const filterEntriesByTimeRange = (entries: GlucoseEntry[], hours: number): GlucoseEntry[] => {
  const cutoffTime = Date.now() - (hours * 60 * 60 * 1000);
  return entries
    .filter(entry => entry.date >= cutoffTime)
    .sort((a, b) => a.date - b.date); // Sort chronologically
};

/**
 * Converts glucose values for display based on units
 */
const convertGlucoseValues = (entries: GlucoseEntry[], units: 'mg/dL' | 'mmol/L') => {
  return entries.map(entry => ({
    x: entry.date,
    y: units === 'mmol/L' ? UnitsConverter.mgdlToMmol(entry.sgv) : entry.sgv,
    originalEntry: entry
  }));
};

/**
 * Gets chart configuration for the specified units
 */
const getChartConfig = (units: 'mg/dL' | 'mmol/L'): {
  min: number;
  max: number;
  stepSize: number;
  targetRanges: { low: number; high: number; veryLow: number; veryHigh: number };
} => {
  if (units === 'mmol/L') {
    return {
      min: 2,
      max: 22,
      stepSize: 2,
      targetRanges: {
        veryLow: UnitsConverter.mgdlToMmol(GLUCOSE_THRESHOLDS.veryLow),
        low: UnitsConverter.mgdlToMmol(GLUCOSE_THRESHOLDS.low),
        high: UnitsConverter.mgdlToMmol(GLUCOSE_THRESHOLDS.high),
        veryHigh: UnitsConverter.mgdlToMmol(GLUCOSE_THRESHOLDS.veryHigh)
      }
    };
  }
  
  return {
    min: 40,
    max: 400,
    stepSize: 50,
    targetRanges: GLUCOSE_THRESHOLDS
  };
};

/**
 * Gets color for glucose value based on thresholds
 */
const getGlucoseColor = (value: number, thresholds: any): string => {
  if (value < thresholds.veryLow) return '#dc3545'; // Very low - red
  if (value < thresholds.low) return '#fd7e14'; // Low - orange
  if (value > thresholds.veryHigh) return '#dc3545'; // Very high - red
  if (value > thresholds.high) return '#fd7e14'; // High - orange
  return '#28a745'; // Normal - green
};

const GlucoseTrendChart: React.FC<GlucoseTrendChartProps> = ({
  entries,
  units,
  timeRange,
  height = 300,
  showTargetRange = true,
  isLoading = false
}) => {
  const chartRef = useRef<ChartJS<'line'>>(null);
  
  // Filter and convert data
  const chartData = useMemo(() => {
    const filteredEntries = filterEntriesByTimeRange(entries, timeRange);
    const convertedData = convertGlucoseValues(filteredEntries, units);
    const config = getChartConfig(units);
    
    // Create gradient for line (with fallback for test environment)
    let gradient: CanvasGradient | string = 'rgba(102, 126, 234, 0.1)';
    
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (ctx) {
        gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, 'rgba(102, 126, 234, 0.8)');
        gradient.addColorStop(1, 'rgba(102, 126, 234, 0.1)');
      }
    } catch (error) {
      // Fallback for test environment where canvas is not available
      gradient = 'rgba(102, 126, 234, 0.1)';
    }

    return {
      datasets: [
        {
          label: `Glucose (${units})`,
          data: convertedData,
          borderColor: '#667eea',
          backgroundColor: gradient,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: (context: any) => {
            const value = context.parsed.y;
            return getGlucoseColor(value, config.targetRanges);
          },
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          fill: true,
          tension: 0.4, // Smooth curves
          spanGaps: true // Connect points even with gaps
        }
      ]
    };
  }, [entries, units, timeRange, height]);

  // Chart options
  const options: ChartOptions<'line'> = useMemo(() => {
    const config = getChartConfig(units);
    
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        intersect: false,
        mode: 'index'
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          borderColor: '#667eea',
          borderWidth: 1,
          cornerRadius: 8,
          displayColors: false,
          callbacks: {
            title: (tooltipItems: TooltipItem<'line'>[]) => {
              const item = tooltipItems[0];
              const entry = (item.raw as any)?.originalEntry;
              if (entry) {
                return new Date(entry.date).toLocaleString();
              }
              return '';
            },
            label: (tooltipItem: TooltipItem<'line'>) => {
              const value = tooltipItem.parsed.y;
              const entry = (tooltipItem.raw as any)?.originalEntry;
              
              let label = `${value.toFixed(units === 'mmol/L' ? 1 : 0)} ${units}`;
              
              if (entry?.direction) {
                const trendMap: Record<string, string> = {
                  'DoubleUp': '⇈ Rising very fast',
                  'SingleUp': '↗ Rising fast',
                  'FortyFiveUp': '↗ Rising',
                  'Flat': '→ Stable',
                  'FortyFiveDown': '↘ Falling',
                  'SingleDown': '↘ Falling fast',
                  'DoubleDown': '⇊ Falling very fast'
                };
                
                const trendText = trendMap[entry.direction] || '? Unknown';
                label += `\n${trendText}`;
              }
              
              if (entry?.device) {
                label += `\nSource: ${entry.device}`;
              }
              
              return label;
            }
          }
        }
      },
      scales: {
        x: {
          type: 'time',
          time: {
            displayFormats: {
              hour: 'HH:mm',
              minute: 'HH:mm'
            },
            tooltipFormat: 'MMM dd, HH:mm'
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.1)',
            drawBorder: false
          },
          ticks: {
            color: '#6c757d',
            maxTicksLimit: 8
          }
        },
        y: {
          min: config.min,
          max: config.max,
          grid: {
            color: (context) => {
              const value = context.tick.value as number;
              // Highlight target range boundaries
              if (showTargetRange && (
                Math.abs(value - config.targetRanges.low) < 0.1 ||
                Math.abs(value - config.targetRanges.high) < 0.1
              )) {
                return 'rgba(40, 167, 69, 0.3)';
              }
              return 'rgba(0, 0, 0, 0.1)';
            },
            drawBorder: false
          },
          ticks: {
            color: '#6c757d',
            stepSize: config.stepSize,
            callback: function(value) {
              return `${value} ${units}`;
            }
          }
        }
      },
      elements: {
        point: {
          hoverBorderWidth: 3
        }
      },
      animation: {
        duration: 750,
        easing: 'easeInOutQuart'
      }
    };
  }, [units, showTargetRange]);

  // Handle loading state
  if (isLoading) {
    return (
      <div className="glucose-trend-chart loading" style={{ height }}>
        <div className="loading-overlay">
          <div className="loading-spinner" data-testid="loading-spinner"></div>
          <p>Loading glucose data...</p>
        </div>
      </div>
    );
  }

  // Handle no data state
  if (entries.length === 0) {
    return (
      <div className="glucose-trend-chart no-data" style={{ height }}>
        <div className="no-data-message">
          <div className="no-data-icon">📊</div>
          <h4>No glucose data available</h4>
          <p>Glucose readings will appear here once data is synced from your Nightscout instance.</p>
        </div>
      </div>
    );
  }

  const filteredEntries = filterEntriesByTimeRange(entries, timeRange);
  
  // Handle insufficient data
  if (filteredEntries.length < 2) {
    return (
      <div className="glucose-trend-chart insufficient-data" style={{ height }}>
        <div className="no-data-message">
          <div className="no-data-icon">⏱️</div>
          <h4>Insufficient data for trend</h4>
          <p>At least 2 glucose readings are needed to display a trend chart for the last {timeRange} hours.</p>
          {entries.length > 0 && (
            <p className="data-info">
              Latest reading: {UnitsConverter.formatGlucose(entries[0].sgv, units)} 
              ({new Date(entries[0].date).toLocaleString()})
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="glucose-trend-chart" style={{ height }}>
      {showTargetRange && (
        <div className="chart-legend">
          <div className="legend-item target">
            <span className="legend-color target-range"></span>
            <span className="legend-text">Target Range</span>
          </div>
          <div className="legend-item low">
            <span className="legend-color low-range"></span>
            <span className="legend-text">Low</span>
          </div>
          <div className="legend-item high">
            <span className="legend-color high-range"></span>
            <span className="legend-text">High</span>
          </div>
        </div>
      )}
      
      <div className="chart-container">
        <Line ref={chartRef} data={chartData} options={options} />
      </div>
      
      <div className="chart-info">
        <span className="data-points">
          {filteredEntries.length} readings in last {timeRange}h
        </span>
        {filteredEntries.length > 0 && (
          <span className="time-range">
            {new Date(filteredEntries[0].date).toLocaleTimeString()} - {new Date(filteredEntries[filteredEntries.length - 1].date).toLocaleTimeString()}
          </span>
        )}
      </div>
    </div>
  );
};

export default GlucoseTrendChart;