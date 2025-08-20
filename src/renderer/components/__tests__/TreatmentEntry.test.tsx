import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import TreatmentEntry from '../TreatmentEntry';
import { Treatment } from '../../types/data-models';

// Mock the child components
jest.mock('../Modal', () => ({ children, isOpen, onClose }: any) => 
  isOpen ? <div data-testid="modal" onClick={onClose}>{children}</div> : null
);

jest.mock('../SensorChangeForm', () => ({ onSubmit, onCancel, isSubmitting }: any) => (
  <div data-testid="sensor-form">
    <button onClick={() => onSubmit({ eventType: 'Sensor Change', created_at: new Date().toISOString(), enteredBy: 'test' })}>
      Submit Sensor
    </button>
    <button onClick={onCancel}>Cancel Sensor</button>
    {isSubmitting && <span>Submitting...</span>}
  </div>
));

jest.mock('../InfusionSetChangeForm', () => ({ onSubmit, onCancel, isSubmitting }: any) => (
  <div data-testid="infusion-form">
    <button onClick={() => onSubmit({ eventType: 'Site Change', created_at: new Date().toISOString(), enteredBy: 'test' })}>
      Submit Infusion
    </button>
    <button onClick={onCancel}>Cancel Infusion</button>
    {isSubmitting && <span>Submitting...</span>}
  </div>
));

// Mock the contexts
const mockSubmitTreatment = jest.fn();
const mockConnectionStatus = { isConnected: true };

jest.mock('../../contexts/SyncContext', () => ({
  useSyncContext: () => ({
    submitTreatment: mockSubmitTreatment
  })
}));

jest.mock('../../contexts/AppContext', () => ({
  useConnectionStatus: () => mockConnectionStatus
}));

// Mock CSS imports
jest.mock('../../styles/TreatmentEntry.css', () => ({}));

describe('TreatmentEntry', () => {
  const mockOnTreatmentAdded = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <TreatmentEntry
        onTreatmentAdded={mockOnTreatmentAdded}
        {...props}
      />
    );
  };

  describe('Component Rendering', () => {
    it('renders the treatment entry interface', () => {
      renderComponent();

      expect(screen.getByText('Log Treatment')).toBeInTheDocument();
      expect(screen.getByText('Record sensor changes and infusion set changes')).toBeInTheDocument();
      expect(screen.getByText('Sensor Change')).toBeInTheDocument();
      expect(screen.getByText('Log CGM sensor replacement')).toBeInTheDocument();
      expect(screen.getByText('Infusion Set Change')).toBeInTheDocument();
      expect(screen.getByText('Log pump site replacement')).toBeInTheDocument();
    });

    it('shows offline notice when not connected', () => {
      mockConnectionStatus.isConnected = false;
      renderComponent();

      expect(screen.getByText('Offline mode - treatments will sync when connection is restored')).toBeInTheDocument();
    });

    it('does not show offline notice when connected', () => {
      mockConnectionStatus.isConnected = true;
      renderComponent();

      expect(screen.queryByText('Offline mode - treatments will sync when connection is restored')).not.toBeInTheDocument();
    });
  });

  describe('Modal Interactions', () => {
    it('opens sensor change modal when sensor button is clicked', async () => {
      const user = userEvent.setup();
      renderComponent();

      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      expect(screen.getByTestId('sensor-form')).toBeInTheDocument();
    });

    it('opens infusion set change modal when infusion button is clicked', async () => {
      const user = userEvent.setup();
      renderComponent();

      const infusionButton = screen.getByRole('button', { name: /infusion set change/i });
      await user.click(infusionButton);

      expect(screen.getByTestId('infusion-form')).toBeInTheDocument();
    });

    it('closes modal when cancel is clicked', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      expect(screen.getByTestId('sensor-form')).toBeInTheDocument();

      // Cancel the form
      const cancelButton = screen.getByText('Cancel Sensor');
      await user.click(cancelButton);

      expect(screen.queryByTestId('sensor-form')).not.toBeInTheDocument();
    });
  });

  describe('Treatment Submission', () => {
    it('submits sensor change treatment successfully', async () => {
      const user = userEvent.setup();
      mockSubmitTreatment.mockResolvedValueOnce(undefined);
      
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Sensor');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockSubmitTreatment).toHaveBeenCalledWith({
          eventType: 'Sensor Change',
          created_at: expect.any(String),
          enteredBy: 'test'
        });
      });

      // Modal should close after successful submission
      expect(screen.queryByTestId('sensor-form')).not.toBeInTheDocument();
    });

    it('submits infusion set change treatment successfully', async () => {
      const user = userEvent.setup();
      mockSubmitTreatment.mockResolvedValueOnce(undefined);
      
      renderComponent();

      // Open infusion modal
      const infusionButton = screen.getByRole('button', { name: /infusion set change/i });
      await user.click(infusionButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Infusion');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockSubmitTreatment).toHaveBeenCalledWith({
          eventType: 'Site Change',
          created_at: expect.any(String),
          enteredBy: 'test'
        });
      });

      // Modal should close after successful submission
      expect(screen.queryByTestId('infusion-form')).not.toBeInTheDocument();
    });

    it('calls onTreatmentAdded callback when treatment is submitted', async () => {
      const user = userEvent.setup();
      mockSubmitTreatment.mockResolvedValueOnce(undefined);
      
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Sensor');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnTreatmentAdded).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'Sensor Change',
            _id: expect.any(String),
            synced: true // Should be true when connected
          })
        );
      });
    });

    it('handles submission errors gracefully', async () => {
      const user = userEvent.setup();
      const errorMessage = 'Network error';
      mockSubmitTreatment.mockRejectedValueOnce(new Error(errorMessage));
      
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Sensor');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockSubmitTreatment).toHaveBeenCalled();
      });

      // Modal should remain open on error
      expect(screen.getByTestId('sensor-form')).toBeInTheDocument();
    });

    it('disables buttons during submission', async () => {
      const user = userEvent.setup();
      let resolveSubmit: () => void;
      const submitPromise = new Promise<void>((resolve) => {
        resolveSubmit = resolve;
      });
      mockSubmitTreatment.mockReturnValueOnce(submitPromise);
      
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Sensor');
      await user.click(submitButton);

      // Check that buttons are disabled during submission
      expect(screen.getByRole('button', { name: /sensor change/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /infusion set change/i })).toBeDisabled();
      expect(screen.getByText('Submitting...')).toBeInTheDocument();

      // Resolve the submission
      resolveSubmit!();
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /sensor change/i })).not.toBeDisabled();
      });
    });
  });

  describe('Connection Status Integration', () => {
    it('sets synced status based on connection status', async () => {
      const user = userEvent.setup();
      mockConnectionStatus.isConnected = false;
      mockSubmitTreatment.mockResolvedValueOnce(undefined);
      
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      // Submit the form
      const submitButton = screen.getByText('Submit Sensor');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnTreatmentAdded).toHaveBeenCalledWith(
          expect.objectContaining({
            synced: false // Should be false when offline
          })
        );
      });
    });
  });

  describe('Accessibility', () => {
    it('has proper button labels and descriptions', () => {
      renderComponent();

      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      const infusionButton = screen.getByRole('button', { name: /infusion set change/i });

      expect(sensorButton).toBeInTheDocument();
      expect(infusionButton).toBeInTheDocument();
      expect(screen.getByText('Log CGM sensor replacement')).toBeInTheDocument();
      expect(screen.getByText('Log pump site replacement')).toBeInTheDocument();
    });

    it('provides proper modal accessibility', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Open sensor modal
      const sensorButton = screen.getByRole('button', { name: /sensor change/i });
      await user.click(sensorButton);

      const modal = screen.getByTestId('modal');
      expect(modal).toBeInTheDocument();
    });
  });
});