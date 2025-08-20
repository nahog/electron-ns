import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import TimeRangeSelector from '../TimeRangeSelector';

describe('TimeRangeSelector', () => {
  const mockOnRangeChange = jest.fn();

  beforeEach(() => {
    mockOnRangeChange.mockClear();
  });

  describe('Rendering', () => {
    it('renders all time range options', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(screen.getByText('3h')).toBeInTheDocument();
      expect(screen.getByText('6h')).toBeInTheDocument();
      expect(screen.getByText('12h')).toBeInTheDocument();
      expect(screen.getByText('24h')).toBeInTheDocument();
    });

    it('marks the selected range as active', () => {
      render(
        <TimeRangeSelector
          selectedRange={6}
          onRangeChange={mockOnRangeChange}
        />
      );

      const sixHourButton = screen.getByText('6h');
      expect(sixHourButton).toHaveClass('active');
      
      const twelveHourButton = screen.getByText('12h');
      expect(twelveHourButton).not.toHaveClass('active');
    });

    it('provides tooltips with full descriptions', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(screen.getByTitle('Last 3 hours')).toBeInTheDocument();
      expect(screen.getByTitle('Last 6 hours')).toBeInTheDocument();
      expect(screen.getByTitle('Last 12 hours')).toBeInTheDocument();
      expect(screen.getByTitle('Last 24 hours')).toBeInTheDocument();
    });

    it('provides aria-labels for accessibility', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(screen.getByLabelText('Last 3 hours')).toBeInTheDocument();
      expect(screen.getByLabelText('Last 6 hours')).toBeInTheDocument();
      expect(screen.getByLabelText('Last 12 hours')).toBeInTheDocument();
      expect(screen.getByLabelText('Last 24 hours')).toBeInTheDocument();
    });
  });

  describe('Interaction', () => {
    it('calls onRangeChange when a different option is clicked', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const sixHourButton = screen.getByText('6h');
      fireEvent.click(sixHourButton);

      expect(mockOnRangeChange).toHaveBeenCalledWith(6);
      expect(mockOnRangeChange).toHaveBeenCalledTimes(1);
    });

    it('calls onRangeChange when clicking the same option', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const twelveHourButton = screen.getByText('12h');
      fireEvent.click(twelveHourButton);

      expect(mockOnRangeChange).toHaveBeenCalledWith(12);
      expect(mockOnRangeChange).toHaveBeenCalledTimes(1);
    });

    it('handles all time range options correctly', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      fireEvent.click(screen.getByText('3h'));
      expect(mockOnRangeChange).toHaveBeenCalledWith(3);

      fireEvent.click(screen.getByText('6h'));
      expect(mockOnRangeChange).toHaveBeenCalledWith(6);

      fireEvent.click(screen.getByText('12h'));
      expect(mockOnRangeChange).toHaveBeenCalledWith(12);

      fireEvent.click(screen.getByText('24h'));
      expect(mockOnRangeChange).toHaveBeenCalledWith(24);

      expect(mockOnRangeChange).toHaveBeenCalledTimes(4);
    });
  });

  describe('Disabled state', () => {
    it('disables all buttons when disabled prop is true', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
          disabled={true}
        />
      );

      expect(screen.getByText('3h')).toBeDisabled();
      expect(screen.getByText('6h')).toBeDisabled();
      expect(screen.getByText('12h')).toBeDisabled();
      expect(screen.getByText('24h')).toBeDisabled();
    });

    it('applies disabled CSS class when disabled', () => {
      const { container } = render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
          disabled={true}
        />
      );

      expect(container.firstChild).toHaveClass('disabled');
    });

    it('does not call onRangeChange when disabled button is clicked', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
          disabled={true}
        />
      );

      const sixHourButton = screen.getByText('6h');
      fireEvent.click(sixHourButton);

      expect(mockOnRangeChange).not.toHaveBeenCalled();
    });

    it('enables all buttons when disabled prop is false', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
          disabled={false}
        />
      );

      expect(screen.getByText('3h')).not.toBeDisabled();
      expect(screen.getByText('6h')).not.toBeDisabled();
      expect(screen.getByText('12h')).not.toBeDisabled();
      expect(screen.getByText('24h')).not.toBeDisabled();
    });
  });

  describe('Default props', () => {
    it('works without disabled prop (defaults to false)', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(screen.getByText('3h')).not.toBeDisabled();
      expect(screen.getByText('6h')).not.toBeDisabled();
      expect(screen.getByText('12h')).not.toBeDisabled();
      expect(screen.getByText('24h')).not.toBeDisabled();
    });

    it('does not apply disabled class by default', () => {
      const { container } = render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(container.firstChild).not.toHaveClass('disabled');
    });
  });

  describe('Keyboard navigation', () => {
    it('supports keyboard focus', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const threeHourButton = screen.getByText('3h');
      threeHourButton.focus();
      
      expect(threeHourButton).toHaveFocus();
    });

    it('supports keyboard navigation between buttons', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const buttons = screen.getAllByRole('button');
      
      // Test that all buttons can be focused
      buttons.forEach(button => {
        button.focus();
        expect(button).toHaveFocus();
      });
    });

    it('maintains focus state correctly', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const sixHourButton = screen.getByText('6h');
      const twelveHourButton = screen.getByText('12h');
      
      sixHourButton.focus();
      expect(sixHourButton).toHaveFocus();
      
      twelveHourButton.focus();
      expect(twelveHourButton).toHaveFocus();
      expect(sixHourButton).not.toHaveFocus();
    });
  });

  describe('Button types', () => {
    it('renders buttons with correct type attribute', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const buttons = screen.getAllByRole('button');
      buttons.forEach(button => {
        expect(button).toHaveAttribute('type', 'button');
      });
    });
  });

  describe('CSS classes', () => {
    it('applies correct CSS classes to container', () => {
      const { container } = render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      expect(container.firstChild).toHaveClass('time-range-selector');
    });

    it('applies correct CSS classes to options container', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const optionsContainer = screen.getByText('3h').parentElement;
      expect(optionsContainer).toHaveClass('range-options');
    });

    it('applies correct CSS classes to individual options', () => {
      render(
        <TimeRangeSelector
          selectedRange={12}
          onRangeChange={mockOnRangeChange}
        />
      );

      const buttons = screen.getAllByRole('button');
      buttons.forEach(button => {
        expect(button).toHaveClass('range-option');
      });
    });
  });
});