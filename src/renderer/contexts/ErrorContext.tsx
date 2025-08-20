/**
 * Error Context for global error handling and user notifications
 * Requirements: 5.5, 4.5 - Error handling and user feedback
 */

import React, { createContext, useContext, useReducer, useCallback, ReactNode } from 'react';

// Error types
export enum ErrorType {
  NETWORK = 'NETWORK',
  API = 'API',
  VALIDATION = 'VALIDATION',
  SYNC = 'SYNC',
  DATABASE = 'DATABASE',
  AUTHENTICATION = 'AUTHENTICATION',
  UNKNOWN = 'UNKNOWN'
}

export enum ErrorSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

// Error interface
export interface AppError {
  id: string;
  type: ErrorType;
  severity: ErrorSeverity;
  message: string;
  details?: string;
  timestamp: number;
  context?: Record<string, any>;
  recoverable: boolean;
  retryable: boolean;
  userMessage?: string;
  actions?: ErrorAction[];
}

// Error action interface
export interface ErrorAction {
  label: string;
  action: () => void | Promise<void>;
  primary?: boolean;
}

// Error state
interface ErrorState {
  errors: AppError[];
  isShowingError: boolean;
  currentError: AppError | null;
  errorHistory: AppError[];
  maxHistorySize: number;
}

// Error actions
type ErrorContextAction =
  | { type: 'ADD_ERROR'; payload: AppError }
  | { type: 'REMOVE_ERROR'; payload: string }
  | { type: 'CLEAR_ERRORS' }
  | { type: 'SHOW_ERROR'; payload: string }
  | { type: 'HIDE_ERROR' }
  | { type: 'MARK_ERROR_RESOLVED'; payload: string }
  | { type: 'UPDATE_ERROR'; payload: { id: string; updates: Partial<AppError> } };

// Initial state
const initialState: ErrorState = {
  errors: [],
  isShowingError: false,
  currentError: null,
  errorHistory: [],
  maxHistorySize: 50
};

// Reducer
function errorReducer(state: ErrorState, action: ErrorContextAction): ErrorState {
  switch (action.type) {
    case 'ADD_ERROR': {
      const newError = action.payload;
      const updatedErrors = [...state.errors, newError];
      const updatedHistory = [...state.errorHistory, newError];
      
      // Trim history if needed
      const trimmedHistory = updatedHistory.length > state.maxHistorySize
        ? updatedHistory.slice(-state.maxHistorySize)
        : updatedHistory;

      return {
        ...state,
        errors: updatedErrors,
        errorHistory: trimmedHistory,
        currentError: newError.severity === ErrorSeverity.CRITICAL ? newError : state.currentError,
        isShowingError: newError.severity === ErrorSeverity.CRITICAL ? true : state.isShowingError
      };
    }

    case 'REMOVE_ERROR': {
      const errorId = action.payload;
      const updatedErrors = state.errors.filter(error => error.id !== errorId);
      const currentError = state.currentError?.id === errorId ? null : state.currentError;
      
      return {
        ...state,
        errors: updatedErrors,
        currentError,
        isShowingError: currentError ? state.isShowingError : false
      };
    }

    case 'CLEAR_ERRORS':
      return {
        ...state,
        errors: [],
        currentError: null,
        isShowingError: false
      };

    case 'SHOW_ERROR': {
      const errorId = action.payload;
      const error = state.errors.find(e => e.id === errorId);
      
      return {
        ...state,
        currentError: error || null,
        isShowingError: !!error
      };
    }

    case 'HIDE_ERROR':
      return {
        ...state,
        isShowingError: false,
        currentError: null
      };

    case 'MARK_ERROR_RESOLVED': {
      const errorId = action.payload;
      const updatedErrors = state.errors.filter(error => error.id !== errorId);
      
      return {
        ...state,
        errors: updatedErrors
      };
    }

    case 'UPDATE_ERROR': {
      const { id, updates } = action.payload;
      const updatedErrors = state.errors.map(error =>
        error.id === id ? { ...error, ...updates } : error
      );
      
      return {
        ...state,
        errors: updatedErrors,
        currentError: state.currentError?.id === id 
          ? { ...state.currentError, ...updates }
          : state.currentError
      };
    }

    default:
      return state;
  }
}

// Context interface
interface ErrorContextType {
  state: ErrorState;
  
  // Error management
  addError: (error: Omit<AppError, 'id' | 'timestamp'>) => string;
  removeError: (id: string) => void;
  clearErrors: () => void;
  showError: (id: string) => void;
  hideError: () => void;
  markErrorResolved: (id: string) => void;
  updateError: (id: string, updates: Partial<AppError>) => void;
  
  // Convenience methods
  showNetworkError: (message: string, details?: string) => string;
  showApiError: (message: string, statusCode?: number, details?: string) => string;
  showValidationError: (message: string, field?: string) => string;
  showSyncError: (message: string, retryAction?: () => Promise<void>) => string;
  showCriticalError: (message: string, details?: string, actions?: ErrorAction[]) => string;
  
  // Recovery actions
  retryLastAction: () => Promise<void>;
  reportError: (error: AppError) => Promise<void>;
}

// Create context
const ErrorContext = createContext<ErrorContextType | undefined>(undefined);

// Provider component
interface ErrorProviderProps {
  children: ReactNode;
}

export const ErrorProvider: React.FC<ErrorProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(errorReducer, initialState);

  // Generate unique error ID
  const generateErrorId = useCallback(() => {
    return `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  // Add error
  const addError = useCallback((errorData: Omit<AppError, 'id' | 'timestamp'>) => {
    const error: AppError = {
      ...errorData,
      id: generateErrorId(),
      timestamp: Date.now()
    };

    dispatch({ type: 'ADD_ERROR', payload: error });

    // Report error to main process
    if (window.electronAPI?.diagnostics?.reportError) {
      window.electronAPI.diagnostics.reportError({
        message: error.message,
        stack: error.details || '',
        errorId: error.id,
        timestamp: error.timestamp,
        type: error.type,
        severity: error.severity,
        context: error.context
      }).catch(console.error);
    }

    return error.id;
  }, [generateErrorId]);

  // Remove error
  const removeError = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_ERROR', payload: id });
  }, []);

  // Clear all errors
  const clearErrors = useCallback(() => {
    dispatch({ type: 'CLEAR_ERRORS' });
  }, []);

  // Show specific error
  const showError = useCallback((id: string) => {
    dispatch({ type: 'SHOW_ERROR', payload: id });
  }, []);

  // Hide current error
  const hideError = useCallback(() => {
    dispatch({ type: 'HIDE_ERROR' });
  }, []);

  // Mark error as resolved
  const markErrorResolved = useCallback((id: string) => {
    dispatch({ type: 'MARK_ERROR_RESOLVED', payload: id });
  }, []);

  // Update error
  const updateError = useCallback((id: string, updates: Partial<AppError>) => {
    dispatch({ type: 'UPDATE_ERROR', payload: { id, updates } });
  }, []);

  // Convenience method: Network error
  const showNetworkError = useCallback((message: string, details?: string) => {
    return addError({
      type: ErrorType.NETWORK,
      severity: ErrorSeverity.MEDIUM,
      message,
      details,
      recoverable: true,
      retryable: true,
      userMessage: 'Network connection issue. Please check your internet connection and try again.',
      actions: [
        {
          label: 'Retry',
          action: async () => {
            // Trigger a connection test
            if (window.electronAPI?.api?.validateConnection) {
              try {
                await window.electronAPI.api.validateConnection();
              } catch (error) {
                console.error('Retry failed:', error);
              }
            }
          },
          primary: true
        }
      ]
    });
  }, [addError]);

  // Convenience method: API error
  const showApiError = useCallback((message: string, statusCode?: number, details?: string) => {
    const severity = statusCode === 401 ? ErrorSeverity.HIGH : ErrorSeverity.MEDIUM;
    const userMessage = statusCode === 401 
      ? 'Authentication failed. Please check your API credentials in settings.'
      : 'Server error occurred. Please try again later.';

    return addError({
      type: ErrorType.API,
      severity,
      message,
      details,
      recoverable: statusCode !== 401,
      retryable: statusCode !== 401,
      userMessage,
      context: { statusCode },
      actions: statusCode === 401 ? [
        {
          label: 'Open Settings',
          action: () => {
            // Navigate to settings
            window.location.hash = '/settings';
          },
          primary: true
        }
      ] : undefined
    });
  }, [addError]);

  // Convenience method: Validation error
  const showValidationError = useCallback((message: string, field?: string) => {
    return addError({
      type: ErrorType.VALIDATION,
      severity: ErrorSeverity.LOW,
      message,
      recoverable: true,
      retryable: false,
      userMessage: message,
      context: { field }
    });
  }, [addError]);

  // Convenience method: Sync error
  const showSyncError = useCallback((message: string, retryAction?: () => Promise<void>) => {
    return addError({
      type: ErrorType.SYNC,
      severity: ErrorSeverity.MEDIUM,
      message,
      recoverable: true,
      retryable: true,
      userMessage: 'Data synchronization failed. Your data is safe locally.',
      actions: retryAction ? [
        {
          label: 'Retry Sync',
          action: retryAction,
          primary: true
        }
      ] : undefined
    });
  }, [addError]);

  // Convenience method: Critical error
  const showCriticalError = useCallback((message: string, details?: string, actions?: ErrorAction[]) => {
    return addError({
      type: ErrorType.UNKNOWN,
      severity: ErrorSeverity.CRITICAL,
      message,
      details,
      recoverable: false,
      retryable: false,
      userMessage: 'A critical error occurred. The application may need to be restarted.',
      actions: actions || [
        {
          label: 'Reload App',
          action: () => window.location.reload(),
          primary: true
        }
      ]
    });
  }, [addError]);

  // Retry last action
  const retryLastAction = useCallback(async () => {
    const lastError = state.errors[state.errors.length - 1];
    if (lastError?.actions?.[0]) {
      try {
        await lastError.actions[0].action();
        markErrorResolved(lastError.id);
      } catch (error) {
        console.error('Retry failed:', error);
      }
    }
  }, [state.errors, markErrorResolved]);

  // Report error
  const reportError = useCallback(async (error: AppError) => {
    try {
      if (window.electronAPI?.diagnostics?.reportError) {
        await window.electronAPI.diagnostics.reportError({
          message: error.message,
          stack: error.details || '',
          errorId: error.id,
          timestamp: error.timestamp,
          type: error.type,
          severity: error.severity,
          context: error.context
        });
      }
    } catch (reportingError) {
      console.error('Failed to report error:', reportingError);
    }
  }, []);

  const contextValue: ErrorContextType = {
    state,
    addError,
    removeError,
    clearErrors,
    showError,
    hideError,
    markErrorResolved,
    updateError,
    showNetworkError,
    showApiError,
    showValidationError,
    showSyncError,
    showCriticalError,
    retryLastAction,
    reportError
  };

  return (
    <ErrorContext.Provider value={contextValue}>
      {children}
    </ErrorContext.Provider>
  );
};

// Custom hook to use the error context
export const useErrorContext = (): ErrorContextType => {
  const context = useContext(ErrorContext);
  if (context === undefined) {
    throw new Error('useErrorContext must be used within an ErrorProvider');
  }
  return context;
};

// Convenience hooks
export const useErrorHandler = () => {
  const { showNetworkError, showApiError, showValidationError, showSyncError, showCriticalError } = useErrorContext();
  
  return {
    handleNetworkError: showNetworkError,
    handleApiError: showApiError,
    handleValidationError: showValidationError,
    handleSyncError: showSyncError,
    handleCriticalError: showCriticalError
  };
};

export const useErrorState = () => {
  const { state } = useErrorContext();
  return {
    errors: state.errors,
    hasErrors: state.errors.length > 0,
    currentError: state.currentError,
    isShowingError: state.isShowingError,
    errorHistory: state.errorHistory
  };
};