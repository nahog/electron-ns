import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import { SyncProvider } from './contexts/SyncContext';
import { ErrorProvider } from './contexts/ErrorContext';
import ErrorBoundary from './components/ErrorBoundary';
import ErrorDisplay from './components/ErrorDisplay';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import Statistics from './components/Statistics';
import Settings from './components/Settings';
import './styles/App.css';

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ErrorProvider>
        <AppProvider>
          <SyncProvider>
            <Layout>
              <ErrorDisplay />
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/statistics" element={<Statistics />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </Layout>
          </SyncProvider>
        </AppProvider>
      </ErrorProvider>
    </ErrorBoundary>
  );
};

export default App;