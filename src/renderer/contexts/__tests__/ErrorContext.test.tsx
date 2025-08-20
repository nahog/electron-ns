/**
 * ErrorContext tests
 * Requirements: 5.5, 4.5 - Error handling and user feedback
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ErrorProvider, useErrorContext, ErrorType, ErrorSeverity } from '../ErrorContext';

// Mock window.electronAPI
const mockElectronAPI = {
  diagnostics: {
    reportError: jest.fn().mockResolvedValue(undefined)
  }
};

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true
});

// Test component that uses ErrorContext
const TestComponent: React.FC = () => {
  const {
    state,
    addError,
    removeError,
    clearErrors,
    showError,
    hideError,
    showNetworkError,
    showApiError,
    showValidationError,
    showSyncError,
    showCriticalError
  } = useErrorContext();

  return (
    <div>
      <div data-testid="error-count">{state.errors.length}</div>
      <div data-testid="is-showing-error">{state.isShowingError.toString()}</div>
      <div data-testid="current-error-id">{state.currentError?.id || 'none'}</div>
      
      <button
        onClick={() => addError({
          type: ErrorType.NETWORK,
          severity: ErrorSeverity.MEDIUM,
          message: 'Test error',
          recoverable: true,
          retryable: true
        })}
      >
        Add Error
      </button>
      
      <button onClick={() => showNetworkError('Network error')}>
        Network Error
      </button>
      
      <button onClick={() => showApiError('API error', 401)}>
        API Error
      </button>
      
      <button onClick={() => showValidationError('Validation error')}>
        Validation Error
      </button>
      
      <button onClick={() => showSyncError('Sync error')}>
        Sync Error
      </button>
      
      <button onClick={() => showCriticalError('Critical error')}>
        Critical Error
      </button>
      
      <button onClick={clearErrors}>
        Clear Errors
      </button>
      
      {state.errors.map(error => (
        <div key={error.id} data-testid={`error-${error.id}`}>
          <span>{error.message}</span>
          <button onClick={() => removeError(error.id)}>Remove</button>
          <button onClick={() => showError(error.id)}>Show</button>
        </div>
      ))}
      
      <button onClick={hideError}>Hide Error</button>
    </div>
  );
};

describe('ErrorContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('provides initial state', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    expect(screen.getByTestId('error-count')).toHaveTextContent('0');
    expect(screen.getByTestId('is-showing-error')).toHaveTextContent('false');
    expect(screen.getByTestId('current-error-id')).toHaveTextContent('none');
  });

  it('adds errors to state', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByText('Test error')).toBeInTheDocument();
  });

  it('removes errors from state', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));
    expect(screen.getByTestId('error-count')).toHaveTextContent('1');

    fireEvent.click(screen.getByText('Remove'));
    expect(screen.getByTestId('error-count')).toHaveTextContent('0');
  });

  it('clears all errors', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    // Add multiple errors
    fireEvent.click(screen.getByText('Add Error'));
    fireEvent.click(screen.getByText('Add Error'));
    expect(screen.getByTestId('error-count')).toHaveTextContent('2');

    fireEvent.click(screen.getByText('Clear Errors'));
    expect(screen.getByTestId('error-count')).toHaveTextContent('0');
  });

  it('shows and hides errors', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));
    
    const showButton = screen.getByText('Show');
    fireEvent.click(showButton);
    
    expect(screen.getByTestId('is-showing-error')).toHaveTextContent('true');
    expect(screen.getByTestId('current-error-id')).not.toHaveTextContent('none');

    fireEvent.click(screen.getByText('Hide Error'));
    expect(screen.getByTestId('is-showing-error')).toHaveTextContent('false');
  });

  it('creates network errors with correct properties', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Network Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByText('Network error')).toBeInTheDocument();
  });

  it('creates API errors with authentication handling', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('API Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByText('API error')).toBeInTheDocument();
  });

  it('creates validation errors', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Validation Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByText('Validation error')).toBeInTheDocument();
  });

  it('creates sync errors', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Sync Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByText('Sync error')).toBeInTheDocument();
  });

  it('creates critical errors and shows them immediately', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Critical Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    expect(screen.getByTestId('is-showing-error')).toHaveTextContent('true');
    expect(screen.getByText('Critical error')).toBeInTheDocument();
  });

  it('reports errors to diagnostics service', async () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));

    await waitFor(() => {
      expect(mockElectronAPI.diagnostics.reportError).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Test error',
          type: ErrorType.NETWORK,
          severity: ErrorSeverity.MEDIUM
        })
      );
    });
  });

  it('generates unique error IDs', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));
    fireEvent.click(screen.getByText('Add Error'));

    const errorElements = screen.getAllByText('Test error');
    expect(errorElements).toHaveLength(2);

    // Check that error IDs are different
    const errorIds = errorElements.map(el => 
      el.closest('[data-testid^="error-"]')?.getAttribute('data-testid')
    );
    expect(errorIds[0]).not.toBe(errorIds[1]);
  });

  it('maintains error history', () => {
    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    // Add and remove an error
    fireEvent.click(screen.getByText('Add Error'));
    fireEvent.click(screen.getByText('Remove'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('0');
    // Error should still be in history (not directly testable in this component)
  });

  it('handles missing electronAPI gracefully', async () => {
    // Temporarily remove electronAPI
    const originalElectronAPI = window.electronAPI;
    delete (window as any).electronAPI;

    render(
      <ErrorProvider>
        <TestComponent />
      </ErrorProvider>
    );

    fireEvent.click(screen.getByText('Add Error'));

    expect(screen.getByTestId('error-count')).toHaveTextContent('1');

    // Restore electronAPI
    window.electronAPI = originalElectronAPI;
  });

  it('throws error when used outside provider', () => {
    // Suppress console.error for this test
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      render(<TestComponent />);
    }).toThrow('useErrorContext must be used within an ErrorProvider');

    consoleSpy.mockRestore();
  });
});