import React, { useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import './styles/App.css';

// Placeholder components - will be implemented in later tasks
const Dashboard = () => <div className="page">Dashboard - Coming Soon</div>;
const Statistics = () => <div className="page">Statistics - Coming Soon</div>;
const Settings = () => <div className="page">Settings - Coming Soon</div>;

const App: React.FC = () => {
  const [appVersion, setAppVersion] = useState<string>('');
  const [platform, setPlatform] = useState<string>('');

  useEffect(() => {
    // Test the IPC communication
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
          <span>v{appVersion}</span>
          <span>({platform})</span>
        </div>
      </header>

      <nav className="app-nav">
        <a href="#dashboard">Dashboard</a>
        <a href="#statistics">Statistics</a>
        <a href="#settings">Settings</a>
      </nav>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/statistics" element={<Statistics />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>

      <footer className="app-footer">
        <p>Nightscout Desktop Client - Modern glucose monitoring</p>
      </footer>
    </div>
  );
};

export default App;