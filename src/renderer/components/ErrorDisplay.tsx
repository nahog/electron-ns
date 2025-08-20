/**
 * Error Display component for showing user-friendly error messages
 * Requirements: 5.5, 4.5 - Error handling and user feedback
 */

import React, { useEffect, useState } from 'react';
import { useErrorContext, AppError, ErrorSeverity } from '../contexts/ErrorContext';
import '../styles/ErrorDisplay.css';

interface ErrorDisplayProps {
  inline?: boolean;
  showDetails?: boolean;
  maxErrors?: number;
}

const ErrorDisplay: React.FC<ErrorDisplayProps> = ({
  inline = false,
  showDetails = false,
  maxErrors = 3
}) => {
  const { state, removeError, hideError, markErrorResolved } = useErrorContext();
  const [expandedErrors, setExpandedErrors] = useState<Set<string>>(new Set());

  // Auto-dismiss low severity errors after 5 seconds
  useEffect(() => {
    const timers: NodeJS.Timeout[] = [];

    state.errors.forEach(error => {
      if (error.severity === ErrorSeverity.LOW) {
        const timer = setTimeout(() => {
          removeError(error.id);
        }, 5000);
        timers.push(timer);
      }
    });

    return () => {
      timers.forEach(timer => clearTimeout(timer));
    };
  }, [state.errors, removeError]);

  const toggleErrorDetails = (errorId: string) => {
    const newExpanded = new Set(expandedErrors);
    if (newExpanded.has(errorId)) {
      newExpanded.delete(errorId);
    } else {
      newExpanded.add(errorId);
    }
    setExpandedErrors(newExpanded);
  };

  const handleErrorAction = async (error: AppError, actionIndex: number) => {
    if (error.actions?.[actionIndex]) {
      try {
        await error.actions[actionIndex].action();
        if (error.recoverable) {
          markErrorResolved(error.id);
        }
      } catch (actionError) {
        console.error('Error action failed:', actionError);
      }
    }
  };

  const getSeverityIcon = (severity: ErrorSeverity): string => {
    switch (severity) {
      case ErrorSeverity.LOW:
        return '💡';
      case ErrorSeverity.MEDIUM:
        return '⚠️';
      case ErrorSeverity.HIGH:
        return '❌';
      case ErrorSeverity.CRITICAL:
        return '🚨';
      default:
        return '❓';
    }
  };

  const getSeverityClass = (severity: ErrorSeverity): string => {
    switch (severity) {
      case ErrorSeverity.LOW:
        return 'error-low';
      case ErrorSeverity.MEDIUM:
        return 'error-medium';
      case ErrorSeverity.HIGH:
        return 'error-high';
      case ErrorSeverity.CRITICAL:
        return 'error-critical';
      default:
        return 'error-unknown';
    }
  };

  const formatTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
  };

  // Show critical error modal
  if (state.isShowingError && state.currentError?.severity === ErrorSeverity.CRITICAL) {
    const error = state.currentError;
    return (
      <div className="error-modal-overlay">
        <div className="error-modal">
          <div className="error-modal-header">
            <div className="error-icon critical">🚨</div>
            <h2>Critical Error</h2>
          </div>
          
          <div className="error-modal-content">
            <p className="error-message">{error.userMessage || error.message}</p>
            
            {showDetails && error.details && (
              <details className="error-details">
                <summary>Technical Details</summary>
                <pre>{error.details}</pre>
              </details>
            )}
          </div>
          
          <div className="error-modal-actions">
            {error.actions?.map((action, index) => (
              <button
                key={index}
                className={`error-action ${action.primary ? 'primary' : 'secondary'}`}
                onClick={() => handleErrorAction(error, index)}
              >
                {action.label}
              </button>
            ))}
            
            <button
              className="error-action tertiary"
              onClick={hideError}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show inline errors
  const visibleErrors = state.errors
    .filter(error => error.severity !== ErrorSeverity.CRITICAL)
    .slice(0, maxErrors);

  if (visibleErrors.length === 0) {
    return null;
  }

  const containerClass = inline ? 'error-display inline' : 'error-display';

  return (
    <div className={containerClass}>
      {visibleErrors.map(error => (
        <div
          key={error.id}
          className={`error-item ${getSeverityClass(error.severity)}`}
        >
          <div className="error-header">
            <div className="error-icon">
              {getSeverityIcon(error.severity)}
            </div>
            
            <div className="error-content">
              <div className="error-message">
                {error.userMessage || error.message}
              </div>
              <div className="error-timestamp">
                {formatTimestamp(error.timestamp)}
              </div>
            </div>
            
            <div className="error-controls">
              {showDetails && error.details && (
                <button
                  className="error-toggle"
                  onClick={() => toggleErrorDetails(error.id)}
                  aria-label="Toggle error details"
                >
                  {expandedErrors.has(error.id) ? '▼' : '▶'}
                </button>
              )}
              
              <button
                className="error-close"
                onClick={() => removeError(error.id)}
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          </div>
          
          {expandedErrors.has(error.id) && error.details && (
            <div className="error-details-content">
              <pre>{error.details}</pre>
            </div>
          )}
          
          {error.actions && error.actions.length > 0 && (
            <div className="error-actions">
              {error.actions.map((action, index) => (
                <button
                  key={index}
                  className={`error-action ${action.primary ? 'primary' : 'secondary'}`}
                  onClick={() => handleErrorAction(error, index)}
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

// Specialized error display components
export const InlineErrorDisplay: React.FC<{ showDetails?: boolean }> = ({ showDetails = false }) => (
  <ErrorDisplay inline showDetails={showDetails} maxErrors={1} />
);

export const ErrorToast: React.FC = () => (
  <div className="error-toast-container">
    <ErrorDisplay maxErrors={5} />
  </div>
);

export const ErrorSummary: React.FC = () => {
  const { state } = useErrorContext();

  const getSeverityIcon = (severity: ErrorSeverity): string => {
    switch (severity) {
      case ErrorSeverity.LOW:
        return '💡';
      case ErrorSeverity.MEDIUM:
        return '⚠️';
      case ErrorSeverity.HIGH:
        return '❌';
      case ErrorSeverity.CRITICAL:
        return '🚨';
      default:
        return '❓';
    }
  };

  const getSeverityClass = (severity: ErrorSeverity): string => {
    switch (severity) {
      case ErrorSeverity.LOW:
        return 'error-low';
      case ErrorSeverity.MEDIUM:
        return 'error-medium';
      case ErrorSeverity.HIGH:
        return 'error-high';
      case ErrorSeverity.CRITICAL:
        return 'error-critical';
      default:
        return 'error-unknown';
    }
  };
  
  if (state.errors.length === 0) {
    return null;
  }

  const errorCounts = state.errors.reduce((counts, error) => {
    counts[error.severity] = (counts[error.severity] || 0) + 1;
    return counts;
  }, {} as Record<ErrorSeverity, number>);

  return (
    <div className="error-summary">
      <div className="error-summary-title">
        {state.errors.length} active error{state.errors.length !== 1 ? 's' : ''}
      </div>
      <div className="error-summary-breakdown">
        {Object.entries(errorCounts).map(([severity, count]) => (
          <span key={severity} className={`error-count ${getSeverityClass(severity as ErrorSeverity)}`}>
            {getSeverityIcon(severity as ErrorSeverity)} {count}
          </span>
        ))}
      </div>
    </div>
  );
};

export default ErrorDisplay;