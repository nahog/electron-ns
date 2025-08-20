import React, { useState, useEffect } from 'react';
import { useAppContext, useGlucoseData, useConnectionStatus, useSettings, useAppStatus } from '../contexts/AppContext';
import GlucoseDisplay from './GlucoseDisplay';
import ConnectionStatus from './ConnectionStatus';
import GlucoseTrendChart from './GlucoseTrendChart';
import TimeRangeSelector from './TimeRangeSelector';
import TreatmentEntry from './TreatmentEntry';
import OfflineIndicator from './OfflineIndicator';
import OfflineQueue from './OfflineQueue';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useRealTimeData, useForceRefresh } from '../hooks/useRealTimeData';
import '../styles/Dashboard.css';

const Dashboard: React.FC = () => {
  const { currentGlucose, entries } = useGlucoseData();
  const connectionStatus = useConnectionStatus();
  const settings = useSettings();
  const { isLoading, lastSync } = useAppStatus();
  const { isOffline } = useNetworkStatus();
  
  // Real-time data management
  const { status: realTimeStatus, isEnabled: isRealTimeEnabled } = useRealTimeData();
  const forceRefresh = useForceRefresh();
  
  // State for chart time range
  const [timeRange, setTimeRange] = useState<3 | 6 | 12 | 24>(12);

  // Default to mg/dL if settings not loaded yet
  const units = settings?.units || 'mg/dL';

  // Handle manual refresh
  const handleRefresh = async () => {
    try {
      await forceRefresh();
    } catch (error) {
      console.error('Manual refresh failed:', error);
    }
  };

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Dashboard</h2>
        <p>Real-time glucose monitoring</p>
      </div>
      
      <div className="dashboard-content">
        <div className="dashboard-card glucose-card">
          <div className="card-header">
            <h3>Current Glucose</h3>
            {isOffline && <OfflineIndicator variant="icon" />}
          </div>
          <div className="card-content">
            <GlucoseDisplay 
              currentGlucose={currentGlucose}
              units={units}
              isLoading={isLoading}
            />
          </div>
        </div>
        
        <div className="dashboard-card trend-card">
          <div className="card-header">
            <h3>Glucose Trend</h3>
            <div className="trend-controls">
              <TimeRangeSelector 
                selectedRange={timeRange}
                onRangeChange={setTimeRange}
                disabled={isLoading}
              />
              <button 
                className="refresh-button"
                onClick={handleRefresh}
                disabled={isLoading}
                title="Force refresh data"
              >
                🔄
              </button>
            </div>
          </div>
          <div className="card-content">
            <GlucoseTrendChart
              entries={entries}
              units={units}
              timeRange={timeRange}
              height={300}
              showTargetRange={true}
              isLoading={isLoading}
            />
          </div>
        </div>
        
        <div className="dashboard-card connection-card">
          <div className="card-header">
            <h3>Connection Status</h3>
          </div>
          <div className="card-content">
            <ConnectionStatus 
              connectionStatus={connectionStatus}
              lastSync={lastSync}
            />
          </div>
        </div>
        
        <div className="dashboard-card treatment-card">
          <div className="card-content">
            <TreatmentEntry />
          </div>
        </div>
        
        <div className="dashboard-card queue-card">
          <div className="card-content">
            <OfflineQueue variant="full" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;