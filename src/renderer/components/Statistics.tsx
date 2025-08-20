/**
 * Statistics Component - Display comprehensive glucose statistics
 * Requirements: 3.1, 3.2, 3.5, 3.6 - Statistics display and validation
 */

import React, { useState, useEffect } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { GlucoseStats, GlucoseEntry } from '../types/data-models';
import TimeRangeSelector from './TimeRangeSelector';
import '../styles/Statistics.css';

interface StatsPeriod {
  label: string;
  days: number;
  hours?: number;
}

const STATS_PERIODS: StatsPeriod[] = [
  { label: 'Today', days: 0, hours: 24 },
  { label: 'Yesterday', days: 1, hours: 24 },
  { label: 'Last 3 Days', days: 3 },
  { label: 'Last Week', days: 7 },
  { label: 'Last 2 Weeks', days: 14 },
  { label: 'Last Month', days: 30 }
];

const Statistics: React.FC = () => {
  const { state } = useAppContext();
  const [selectedPeriod, setSelectedPeriod] = useState<StatsPeriod>(STATS_PERIODS[0]);
  const [currentStats, setCurrentStats] = useState<GlucoseStats | null>(null);
  const [dailyStats, setDailyStats] = useState<GlucoseStats[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calculate statistics when period changes or data updates
  useEffect(() => {
    calculateStatistics();
  }, [selectedPeriod, state.glucoseEntries, state.settings?.units]);

  const calculateStatistics = async () => {
    if (!state.glucoseEntries || state.glucoseEntries.length === 0 || !state.settings) {
      setCurrentStats(null);
      setDailyStats([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const units = state.settings.units || 'mg/dL';

      if (selectedPeriod.hours) {
        // Single period calculation (Today/Yesterday)
        const stats = await window.electronAPI.stats.calculateStats(
          state.glucoseEntries,
          selectedPeriod.hours,
          units
        );
        setCurrentStats(stats);
        setDailyStats([]);
      } else {
        // Multi-day calculation
        const stats = await window.electronAPI.stats.calculateDailyStats(
          selectedPeriod.days,
          units
        );
        setDailyStats(stats);
        
        // Calculate overall stats for the period
        const overallStats = await window.electronAPI.stats.calculateStats(
          state.glucoseEntries,
          selectedPeriod.days * 24,
          units
        );
        setCurrentStats(overallStats);
      }
    } catch (err) {
      console.error('Error calculating statistics:', err);
      setError('Failed to calculate statistics');
    } finally {
      setLoading(false);
    }
  };

  const formatGlucoseValue = (value: number): string => {
    const units = state.settings?.units || 'mg/dL';
    if (units === 'mmol/L') {
      return `${value} mmol/L`;
    }
    return `${Math.round(value)} mg/dL`;
  };

  const getDataCoverageColor = (coverage: number): string => {
    if (coverage >= 70) return '#28a745'; // Green
    if (coverage >= 50) return '#ffc107'; // Yellow
    return '#dc3545'; // Red
  };

  const getDataCoverageText = (coverage: number): string => {
    if (coverage >= 70) return 'Good';
    if (coverage >= 50) return 'Fair';
    return 'Poor';
  };

  if (loading) {
    return (
      <div className="statistics">
        <div className="statistics-header">
          <h2>Statistics</h2>
          <p>Loading glucose insights...</p>
        </div>
        <div className="loading-spinner">
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="statistics">
        <div className="statistics-header">
          <h2>Statistics</h2>
          <p className="error-message">{error}</p>
        </div>
      </div>
    );
  }

  if (!currentStats) {
    return (
      <div className="statistics">
        <div className="statistics-header">
          <h2>Statistics</h2>
          <p>No glucose data available for statistics</p>
        </div>
        <div className="no-data-message">
          <p>Connect to your Nightscout instance to view glucose statistics</p>
        </div>
      </div>
    );
  }

  return (
    <div className="statistics">
      <div className="statistics-header">
        <h2>Statistics</h2>
        <p>Glucose insights and analysis</p>
      </div>

      {/* Period Selector */}
      <div className="period-selector">
        {STATS_PERIODS.map((period) => (
          <button
            key={period.label}
            className={`period-button ${selectedPeriod.label === period.label ? 'active' : ''}`}
            onClick={() => setSelectedPeriod(period)}
          >
            {period.label}
          </button>
        ))}
      </div>

      {/* Data Coverage Warning */}
      {currentStats.dataCoverage < 70 && (
        <div className="data-coverage-warning">
          <div className="warning-icon">⚠️</div>
          <div className="warning-content">
            <strong>Limited Data Coverage</strong>
            <p>
              Only {currentStats.dataCoverage.toFixed(1)}% data coverage for this period. 
              Statistics may not be fully representative. At least 70% coverage is recommended.
            </p>
          </div>
        </div>
      )}

      <div className="statistics-content">
        {/* Overview Card */}
        <div className="stats-card overview-card">
          <h3>Overview - {selectedPeriod.label}</h3>
          <div className="stats-grid">
            <div className="stat-item">
              <span className="stat-label">Average</span>
              <span className="stat-value primary">{formatGlucoseValue(currentStats.average)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Median</span>
              <span className="stat-value">{formatGlucoseValue(currentStats.median)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Standard Deviation</span>
              <span className="stat-value">{formatGlucoseValue(currentStats.standardDeviation)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Coefficient of Variation</span>
              <span className="stat-value">{currentStats.coefficientOfVariation.toFixed(1)}%</span>
            </div>
          </div>
          <div className="data-coverage">
            <span className="coverage-label">Data Coverage:</span>
            <span 
              className="coverage-value"
              style={{ color: getDataCoverageColor(currentStats.dataCoverage) }}
            >
              {currentStats.dataCoverage.toFixed(1)}% ({getDataCoverageText(currentStats.dataCoverage)})
            </span>
          </div>
        </div>

        {/* Time in Range Card */}
        <div className="stats-card time-in-range-card">
          <h3>Time in Range</h3>
          <div className="time-in-range-chart">
            <div className="range-bar">
              <div 
                className="range-segment low"
                style={{ width: `${currentStats.timeInRange.low}%` }}
              >
                {currentStats.timeInRange.low > 5 && (
                  <span className="range-label">{currentStats.timeInRange.low.toFixed(1)}%</span>
                )}
              </div>
              <div 
                className="range-segment target"
                style={{ width: `${currentStats.timeInRange.target}%` }}
              >
                {currentStats.timeInRange.target > 5 && (
                  <span className="range-label">{currentStats.timeInRange.target.toFixed(1)}%</span>
                )}
              </div>
              <div 
                className="range-segment high"
                style={{ width: `${currentStats.timeInRange.high}%` }}
              >
                {currentStats.timeInRange.high > 5 && (
                  <span className="range-label">{currentStats.timeInRange.high.toFixed(1)}%</span>
                )}
              </div>
            </div>
          </div>
          <div className="range-legend">
            <div className="legend-item">
              <div className="legend-color low"></div>
              <span>Low (&lt;{state.settings?.units === 'mmol/L' ? '3.9' : '70'})</span>
              <strong>{currentStats.timeInRange.low.toFixed(1)}%</strong>
            </div>
            <div className="legend-item">
              <div className="legend-color target"></div>
              <span>Target ({state.settings?.units === 'mmol/L' ? '3.9-10.0' : '70-180'})</span>
              <strong>{currentStats.timeInRange.target.toFixed(1)}%</strong>
            </div>
            <div className="legend-item">
              <div className="legend-color high"></div>
              <span>High (&gt;{state.settings?.units === 'mmol/L' ? '10.0' : '180'})</span>
              <strong>{currentStats.timeInRange.high.toFixed(1)}%</strong>
            </div>
          </div>
        </div>

        {/* Episodes Card */}
        <div className="stats-card episodes-card">
          <h3>Episodes</h3>
          <div className="episodes-grid">
            <div className="episode-item high">
              <div className="episode-count">{currentStats.episodes.highCount}</div>
              <div className="episode-label">High Episodes</div>
              <div className="episode-description">
                Periods above {state.settings?.units === 'mmol/L' ? '10.0 mmol/L' : '180 mg/dL'}
              </div>
            </div>
            <div className="episode-item low">
              <div className="episode-count">{currentStats.episodes.lowCount}</div>
              <div className="episode-label">Low Episodes</div>
              <div className="episode-description">
                Periods below {state.settings?.units === 'mmol/L' ? '3.9 mmol/L' : '70 mg/dL'}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Breakdown (for multi-day periods) */}
        {dailyStats.length > 0 && (
          <div className="stats-card daily-breakdown-card">
            <h3>Daily Breakdown</h3>
            <div className="daily-stats-table">
              <div className="table-header">
                <span>Day</span>
                <span>Average</span>
                <span>Time in Range</span>
                <span>Episodes</span>
                <span>Coverage</span>
              </div>
              {dailyStats.map((dayStats, index) => {
                const date = new Date();
                date.setDate(date.getDate() - (dailyStats.length - 1 - index));
                
                return (
                  <div key={index} className="table-row">
                    <span className="day-label">
                      {date.toLocaleDateString('en-US', { 
                        weekday: 'short', 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </span>
                    <span className="average-value">
                      {dayStats.average > 0 ? formatGlucoseValue(dayStats.average) : 'No data'}
                    </span>
                    <span className="tir-value">
                      {dayStats.average > 0 ? `${dayStats.timeInRange.target.toFixed(0)}%` : '-'}
                    </span>
                    <span className="episodes-value">
                      {dayStats.average > 0 ? `${dayStats.episodes.highCount + dayStats.episodes.lowCount}` : '-'}
                    </span>
                    <span 
                      className="coverage-value"
                      style={{ color: getDataCoverageColor(dayStats.dataCoverage) }}
                    >
                      {dayStats.dataCoverage.toFixed(0)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Statistics;