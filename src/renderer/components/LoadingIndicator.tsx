/**
 * Loading Indicator component for user feedback
 * Requirements: 4.5 - Loading states and progress indicators
 */

import React from 'react';
import '../styles/LoadingIndicator.css';

interface LoadingIndicatorProps {
  size?: 'small' | 'medium' | 'large';
  message?: string;
  overlay?: boolean;
  progress?: number; // 0-100 for progress bar
  className?: string;
}

const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  size = 'medium',
  message,
  overlay = false,
  progress,
  className = ''
}) => {
  const renderSpinner = () => (
    <div className={`loading-spinner ${size}`}>
      <div className="spinner-ring">
        <div></div>
        <div></div>
        <div></div>
        <div></div>
      </div>
    </div>
  );

  const renderProgressBar = () => {
    if (typeof progress !== 'number') return null;
    
    return (
      <div className="loading-progress">
        <div className="progress-bar">
          <div 
            className="progress-fill"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
        <div className="progress-text">
          {Math.round(progress)}%
        </div>
      </div>
    );
  };

  const content = (
    <div className={`loading-indicator ${size} ${className}`}>
      {renderSpinner()}
      {message && <div className="loading-message">{message}</div>}
      {renderProgressBar()}
    </div>
  );

  if (overlay) {
    return (
      <div className="loading-overlay">
        {content}
      </div>
    );
  }

  return content;
};

// Specialized loading components for common use cases
export const PageLoader: React.FC<{ message?: string }> = ({ message = 'Loading...' }) => (
  <LoadingIndicator size="large" message={message} overlay />
);

export const ButtonLoader: React.FC<{ message?: string }> = ({ message }) => (
  <LoadingIndicator size="small" message={message} />
);

export const InlineLoader: React.FC<{ message?: string }> = ({ message }) => (
  <LoadingIndicator size="small" message={message} className="inline" />
);

export const SyncLoader: React.FC<{ progress?: number }> = ({ progress }) => (
  <LoadingIndicator 
    size="medium" 
    message="Syncing data..." 
    progress={progress}
  />
);

export default LoadingIndicator;