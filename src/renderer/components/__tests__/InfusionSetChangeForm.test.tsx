import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import InfusionSetChangeForm from '../InfusionSetChangeForm';
import { Treatment } from '../../types/data-models';

// Mock the CSS import
jest.mock('../../styles/InfusionSetChangeForm.css', () => ({}));

describe('InfusionSetChangeForm', () => {
  const mockOnSubmit = jest.fn();
  const mockOnCancel = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderForm = (props = {}) => {
    return render(
      <InfusionSetChangeForm
        onSubmit={mockOnSubmit}
        onCancel={mockOnCancel}
        isSubmitting={false}
        {...props}
      />
    );
  };

  describe('Form Rendering', () => {
    it('renders the form with all required elements', () => {
      renderForm();

      expect(screen.getByText('Log Infusion Set Change')).toBeInTheDocument();
      expect(screen.getByText('Record when you changed your insulin pump infusion set')).toBeInTheDocument();
      expect(screen.getByLabelText('Date and Time *')).toBeInTheDocument();
      expect(screen.getByLabelText('Notes (Optional)')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save Infusion Set Change' })).toBeInTheDocument();
    });

    it('initializes timestamp with current date/time', () => {
      renderForm();
      
      const timestampInput = screen.getByLabelText('Date and Time *') as HTMLInputElement;
      expect(timestampInput.value).toBeTruthy();
      
      // Just check that we have a valid timestamp format, don't check exact time
      expect(timestampInput.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    });

    it('shows character count for notes field', () => {
      renderForm();
      
      expect(screen.getByText('0/500 characters')).toBeInTheDocument();
    });
  });

  describe('Form Validation', () => {
    it('shows error when timestamp is empty', async () => {
      const user = userEvent.setup();
      renderForm();

      const timestampInput = screen.getByLabelText('Date and Time *');
      await user.clear(timestampInput);
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(screen.getByText('Timestamp is required')).toBeInTheDocument();
      });
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('shows error when timestamp is in the future', async () => {
      const user = userEvent.setup();
      renderForm();

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 1); // Set to tomorrow to ensure it's definitely in the future
      const futureTimestamp = futureDate.toISOString().slice(0, 16);

      const timestampInput = screen.getByLabelText('Date and Time *');
      await user.clear(timestampInput);
      await user.type(timestampInput, futureTimestamp);
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(screen.getByText('Timestamp cannot be in the future')).toBeInTheDocument();
      });
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('shows error when timestamp is more than 7 days in the past', async () => {
      const user = userEvent.setup();
      renderForm();

      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 8);
      const pastTimestamp = pastDate.toISOString().slice(0, 16);

      const timestampInput = screen.getByLabelText('Date and Time *');
      await user.clear(timestampInput);
      await user.type(timestampInput, pastTimestamp);
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(screen.getByText('Timestamp cannot be more than 7 days in the past')).toBeInTheDocument();
      });
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('shows error when notes exceed 500 characters', async () => {
      const user = userEvent.setup();
      renderForm();

      // We need to bypass the maxLength attribute to test the validation
      const notesInput = screen.getByLabelText('Notes (Optional)') as HTMLTextAreaElement;
      const longNotes = 'a'.repeat(501);
      
      // Set the value directly to bypass maxLength
      fireEvent.change(notesInput, { target: { value: longNotes } });
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(screen.getByText('Notes cannot exceed 500 characters')).toBeInTheDocument();
      });
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('updates character count as user types in notes', async () => {
      const user = userEvent.setup();
      renderForm();

      const notesInput = screen.getByLabelText('Notes (Optional)');
      await user.type(notesInput, 'Test notes');

      expect(screen.getByText('10/500 characters')).toBeInTheDocument();
    });

    it('clears field errors when user starts typing', async () => {
      const user = userEvent.setup();
      renderForm();

      // First trigger an error
      const timestampInput = screen.getByLabelText('Date and Time *');
      await user.clear(timestampInput);
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(screen.getByText('Timestamp is required')).toBeInTheDocument();
      });

      // Then start typing to clear the error
      const validTimestamp = new Date().toISOString().slice(0, 16);
      await user.type(timestampInput, validTimestamp);

      await waitFor(() => {
        expect(screen.queryByText('Timestamp is required')).not.toBeInTheDocument();
      });
    });
  });

  describe('Form Submission', () => {
    it('submits form with valid data', async () => {
      const user = userEvent.setup();
      renderForm();

      const testNotes = 'Infusion set changed after 3 days';
      const notesInput = screen.getByLabelText('Notes (Optional)');
      await user.type(notesInput, testNotes);

      const submitButton = screen.getByRole('button', { name: 'Save Infusion Set Change' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith({
          eventType: 'Site Change',
          created_at: expect.any(String),
          enteredBy: 'Nightscout Desktop Client',
          notes: testNotes
        });
      });
    });

    it('submits form without notes when notes are empty', async () => {
      const user = userEvent.setup();
      renderForm();

      const submitButton = screen.getByRole('button', { name: 'Save Infusion Set Change' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith({
          eventType: 'Site Change',
          created_at: expect.any(String),
          enteredBy: 'Nightscout Desktop Client',
          notes: undefined
        });
      });
    });

    it('trims whitespace from notes', async () => {
      const user = userEvent.setup();
      renderForm();

      const notesWithWhitespace = '  Test notes  ';
      const notesInput = screen.getByLabelText('Notes (Optional)');
      await user.type(notesInput, notesWithWhitespace);

      const submitButton = screen.getByRole('button', { name: 'Save Infusion Set Change' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            notes: 'Test notes'
          })
        );
      });
    });

    it('shows submit error when onSubmit throws', async () => {
      const user = userEvent.setup();
      const errorMessage = 'Network error';
      mockOnSubmit.mockRejectedValueOnce(new Error(errorMessage));
      
      renderForm();

      const submitButton = screen.getByRole('button', { name: 'Save Infusion Set Change' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(errorMessage)).toBeInTheDocument();
      });
    });
  });

  describe('Form Interactions', () => {
    it('calls onCancel when cancel button is clicked', async () => {
      const user = userEvent.setup();
      renderForm();

      const cancelButton = screen.getByRole('button', { name: 'Cancel' });
      await user.click(cancelButton);

      expect(mockOnCancel).toHaveBeenCalled();
    });

    it('disables form when isSubmitting is true', () => {
      renderForm({ isSubmitting: true });

      expect(screen.getByLabelText('Date and Time *')).toBeDisabled();
      expect(screen.getByLabelText('Notes (Optional)')).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    });

    it('shows loading state when submitting', () => {
      renderForm({ isSubmitting: true });

      expect(screen.getByRole('button', { name: 'Saving...' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save Infusion Set Change' })).not.toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has proper form labels and associations', () => {
      renderForm();

      const timestampInput = screen.getByLabelText('Date and Time *');
      const notesInput = screen.getByLabelText('Notes (Optional)');

      expect(timestampInput).toHaveAttribute('id', 'timestamp');
      expect(notesInput).toHaveAttribute('id', 'notes');
    });

    it('marks required fields appropriately', () => {
      renderForm();

      const timestampInput = screen.getByLabelText('Date and Time *');
      expect(timestampInput).toHaveAttribute('required');
    });

    it('provides proper error announcements', async () => {
      const user = userEvent.setup();
      renderForm();

      const timestampInput = screen.getByLabelText('Date and Time *');
      await user.clear(timestampInput);
      
      const form = document.querySelector('form');
      fireEvent.submit(form!);

      await waitFor(() => {
        const errorMessage = screen.getByText('Timestamp is required');
        expect(errorMessage).toHaveClass('error-message');
      });
    });
  });
});