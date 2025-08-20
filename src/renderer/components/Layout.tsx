import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAppStatus, useConnectionStatus } from '../contexts/AppContext';
import OfflineIndicator from './OfflineIndicator';
import '../styles/Layout.css';

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [appVersion, setAppVersion] = useState<string>('');
  const [platform, setPlatform] = useState<string>('');
  const { isLoading, error } = useAppStatus();
  const connectionStatus = useConnectionStatus();

  useEffect(() => {
    // Load app info
    const loadAppInfo = async () => {
      try {
        const version = await window.electronAPI.getVersion();
        const platformInfo = await window.electronAPI.getPlatform();
        setAppVersion(version);
        setPlatform(platformInfo);
      } catch (error) {
        console.error('Failed to load app info:', error);
      }
    };

    loadAppInfo();
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <h1>Nightscout Desktop Client</h1>
        <div className="app-info">
          <div className="version-info">
            <span>v{appVersion}</span>
            <span>({platform})</span>
          </div>
          <div className={`connection-status ${connectionStatus.isConnected ? 'connected' : 'disconnected'}`}>
            <span className="status-indicator"></span>
            <span>{connectionStatus.isConnected ? 'Connected' : 'Offline'}</span>
          </div>
        </div>
      </header>

      <nav className="app-nav">
        <NavLink 
          to="/dashboard" 
          className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
        >
          Dashboard
        </NavLink>
        <NavLink 
          to="/statistics" 
          className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
        >
          Statistics
        </NavLink>
        <NavLink 
          to="/settings" 
          className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
        >
          Settings
        </NavLink>
      </nav>

      <main className="app-main">
        <OfflineIndicator variant="banner" />
        {error && (
          <div className="error-banner">
            <span>⚠️ {error}</span>
          </div>
        )}
        {isLoading && (
          <div className="loading-overlay">
            <div className="loading-spinner"></div>
          </div>
        )}
        {children}
      </main>

      <footer className="app-footer">
        <p>Nightscout Desktop Client - Modern glucose monitoring</p>
      </footer>
    </div>
  );
};

export default Layout;