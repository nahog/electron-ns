/**
 * Global Error Boundary for React components
 * Requirements: 5.5, 4.5 - Error handling and user feedback
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import '../styles/ErrorBoundary.css';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  errorId: string | null;
}

class ErrorBoundary extends Component<Props, State> {
  private retryCount: number = 0;
  private maxRetries: number = 3;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    // Update state so the next render will show the fallback UI
    return {
      hasError: true,
      error,
      errorId: `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log error details
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    
    this.setState({
      error,
      errorInfo
    });

    // Call custom error handler if provided
    if (this.props.onError) {
      this.props.onError(error, errorInfo);
    }

    // Report error to main process for logging
    this.reportError(error, errorInfo);
  }

  private reportError = async (error: Error, errorInfo: ErrorInfo) => {
    try {
      if (window.electronAPI?.diagnostics?.reportError) {
        await window.electronAPI.diagnostics.reportError({
          message: error.message,
          stack: error.stack || '',
          componentStack: errorInfo.componentStack || '',
          errorId: this.state.errorId || 'unknown',
          timestamp: Date.now(),
          userAgent: navigator.userAgent,
          url: window.location.href
        });
      }
    } catch (reportingError) {
      console.error('Failed to report error:', reportingError);
    }
  };

  private handleRetry = () => {
    if (this.retryCount < this.maxRetries) {
      this.retryCount++;
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
        errorId: null
      });
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleReportIssue = () => {
    const errorDetails = {
      message: this.state.error?.message || 'Unknown error',
      stack: this.state.error?.stack || '',
      componentStack: this.state.errorInfo?.componentStack || '',
      errorId: this.state.errorId || 'unknown',
      timestamp: new Date().toISOString()
    };

    // Open issue reporting (could be GitHub, email, etc.)
    const issueUrl = `https://github.com/your-repo/nightscout-desktop-client/issues/new?title=Error%20Report&body=${encodeURIComponent(
      `**Error ID:** ${errorDetails.errorId}\n\n**Error Message:** ${errorDetails.message}\n\n**Stack Trace:**\n\`\`\`\n${errorDetails.stack}\n\`\`\`\n\n**Component Stack:**\n\`\`\`\n${errorDetails.componentStack}\n\`\`\`\n\n**Timestamp:** ${errorDetails.timestamp}`
    )}`;

    if (window.electronAPI?.shell?.openExternal) {
      window.electronAPI.shell.openExternal(issueUrl);
    } else {
      // Fallback for development
      window.open(issueUrl, '_blank');
    }
  };

  private renderErrorDetails = () => {
    if (!this.state.error || !this.state.errorInfo) return null;

    return (
      <details className="error-details">
        <summary>Technical Details</summary>
        <div className="error-content">
          <div className="error-section">
            <h4>Error Message</h4>
            <pre>{this.state.error.message}</pre>
          </div>
          
          <div className="error-section">
            <h4>Stack Trace</h4>
            <pre>{this.state.error.stack}</pre>
          </div>
          
          <div className="error-section">
            <h4>Component Stack</h4>
            <pre>{this.state.errorInfo.componentStack}</pre>
          </div>
          
          {this.state.errorId && (
            <div className="error-section">
              <h4>Error ID</h4>
              <code>{this.state.errorId}</code>
            </div>
          )}
        </div>
      </details>
    );
  };

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default error UI
      return (
        <div className="error-boundary">
          <div className="error-container">
            <div className="error-icon">⚠️</div>
            
            <h1>Something went wrong</h1>
            
            <p className="error-message">
              We're sorry, but something unexpected happened. The application has encountered an error and needs to recover.
            </p>

            <div className="error-actions">
              {this.retryCount < this.maxRetries && (
                <button 
                  className="error-button primary"
                  onClick={this.handleRetry}
                >
                  Try Again ({this.maxRetries - this.retryCount} attempts left)
                </button>
              )}
              
              <button 
                className="error-button secondary"
                onClick={this.handleReload}
              >
                Reload Application
              </button>
              
              <button 
                className="error-button tertiary"
                onClick={this.handleReportIssue}
              >
                Report Issue
              </button>
            </div>

            {this.renderErrorDetails()}

            <div className="error-suggestions">
              <h3>What you can try:</h3>
              <ul>
                <li>Check your internet connection</li>
                <li>Verify your Nightscout URL and API secret in settings</li>
                <li>Try reloading the application</li>
                <li>If the problem persists, please report the issue</li>
              </ul>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;