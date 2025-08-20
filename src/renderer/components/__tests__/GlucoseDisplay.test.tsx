import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import GlucoseDisplay from '../GlucoseDisplay';
import { GlucoseEntry } from '../../types/data-models';

// Mock glucose entry data
const mockGlucoseEntry: GlucoseEntry = {
  _id: 'test-id-1',
  sgv: 120,
  date: Date.now() - 5 * 60 * 1000, // 5 minutes ago
  dateString: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  trend: 4, // Flat
  direction: 'Flat',
  device: 'Dexcom G6',
  type: 'sgv'
};

const mockHighGlucoseEntry: GlucoseEntry = {
  ...mockGlucoseEntry,
  _id: 'test-id-2',
  sgv: 250,
  trend: 2, // Rising fast
  direction: 'SingleUp'
};

const mockLowGlucoseEntry: GlucoseEntry = {
  ...mockGlucoseEntry,
  _id: 'test-id-3',
  sgv: 60,
  trend: 6, // Falling fast
  direction: 'SingleDown'
};

describe('GlucoseDisplay', () => {
  describe('Normal glucose display', () => {
    it('renders current glucose value in mg/dL', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('120')).toBeInTheDocument();
      expect(screen.getByText('mg/dL')).toBeInTheDocument();
    });

    it('renders current glucose value in mmol/L', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mmol/L" />);
      
      expect(screen.getByText('6.7')).toBeInTheDocument();
      expect(screen.getByText('mmol/L')).toBeInTheDocument();
    });

    it('displays trend arrow and description', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('→')).toBeInTheDocument();
      expect(screen.getByText('Stable')).toBeInTheDocument();
    });

    it('displays time since last reading', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('5 minutes ago')).toBeInTheDocument();
    });

    it('displays device information', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('Dexcom G6')).toBeInTheDocument();
    });

    it('applies normal glucose color class', () => {
      const { container } = render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      expect(container.firstChild).toHaveClass('glucose-normal');
    });
  });

  describe('High glucose display', () => {
    it('applies high glucose color class', () => {
      const { container } = render(<GlucoseDisplay currentGlucose={mockHighGlucoseEntry} units="mg/dL" />);
      
      expect(container.firstChild).toHaveClass('glucose-high');
    });

    it('displays rising trend arrow', () => {
      render(<GlucoseDisplay currentGlucose={mockHighGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('↗')).toBeInTheDocument();
      expect(screen.getByText('Rising fast')).toBeInTheDocument();
    });
  });

  describe('Low glucose display', () => {
    it('applies low glucose color class', () => {
      const { container } = render(<GlucoseDisplay currentGlucose={mockLowGlucoseEntry} units="mg/dL" />);
      
      expect(container.firstChild).toHaveClass('glucose-low');
    });

    it('displays falling trend arrow', () => {
      render(<GlucoseDisplay currentGlucose={mockLowGlucoseEntry} units="mg/dL" />);
      
      expect(screen.getByText('↘')).toBeInTheDocument();
      expect(screen.getByText('Falling fast')).toBeInTheDocument();
    });
  });

  describe('Loading state', () => {
    it('displays loading state', () => {
      render(<GlucoseDisplay currentGlucose={null} units="mg/dL" isLoading={true} />);
      
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.getByText('--')).toBeInTheDocument();
    });

    it('applies loading class', () => {
      const { container } = render(<GlucoseDisplay currentGlucose={null} units="mg/dL" isLoading={true} />);
      
      expect(container.firstChild).toHaveClass('loading');
    });
  });

  describe('No data state', () => {
    it('displays no data message when glucose is null', () => {
      render(<GlucoseDisplay currentGlucose={null} units="mg/dL" />);
      
      expect(screen.getByText('No recent readings')).toBeInTheDocument();
      expect(screen.getByText('No data')).toBeInTheDocument();
    });

    it('applies no-data class', () => {
      const { container } = render(<GlucoseDisplay currentGlucose={null} units="mg/dL" />);
      
      expect(container.firstChild).toHaveClass('no-data');
    });
  });

  describe('Trend arrow mapping', () => {
    it('maps trend numbers to correct arrows', () => {
      const trendTests = [
        { trend: 1, direction: 'DoubleUp', expectedArrow: '⇈', expectedDesc: 'Rising very fast' },
        { trend: 2, direction: 'SingleUp', expectedArrow: '↗', expectedDesc: 'Rising fast' },
        { trend: 3, direction: 'FortyFiveUp', expectedArrow: '↗', expectedDesc: 'Rising' },
        { trend: 4, direction: 'Flat', expectedArrow: '→', expectedDesc: 'Stable' },
        { trend: 5, direction: 'FortyFiveDown', expectedArrow: '↘', expectedDesc: 'Falling' },
        { trend: 6, direction: 'SingleDown', expectedArrow: '↘', expectedDesc: 'Falling fast' },
        { trend: 7, direction: 'DoubleDown', expectedArrow: '⇊', expectedDesc: 'Falling very fast' }
      ];

      trendTests.forEach(({ trend, direction, expectedArrow, expectedDesc }) => {
        const testEntry = { ...mockGlucoseEntry, trend, direction };
        const { rerender } = render(<GlucoseDisplay currentGlucose={testEntry} units="mg/dL" />);
        
        expect(screen.getByText(expectedArrow)).toBeInTheDocument();
        expect(screen.getByText(expectedDesc)).toBeInTheDocument();
        
        rerender(<div />); // Clear for next test
      });
    });

    it('falls back to direction string when trend number is missing', () => {
      const testEntry = { ...mockGlucoseEntry, trend: 0, direction: 'SingleUp' };
      render(<GlucoseDisplay currentGlucose={testEntry} units="mg/dL" />);
      
      expect(screen.getByText('↗')).toBeInTheDocument();
      expect(screen.getByText('Rising fast')).toBeInTheDocument();
    });

    it('shows unknown trend when both trend and direction are invalid', () => {
      const testEntry = { ...mockGlucoseEntry, trend: 0, direction: 'INVALID' };
      render(<GlucoseDisplay currentGlucose={testEntry} units="mg/dL" />);
      
      expect(screen.getByText('?')).toBeInTheDocument();
      expect(screen.getByText('Unknown trend')).toBeInTheDocument();
    });
  });

  describe('Time formatting', () => {
    it('formats recent times correctly', () => {
      const now = Date.now();
      const timeTests = [
        { timestamp: now - 30 * 1000, expected: 'Just now' },
        { timestamp: now - 60 * 1000, expected: '1 minute ago' },
        { timestamp: now - 5 * 60 * 1000, expected: '5 minutes ago' },
        { timestamp: now - 60 * 60 * 1000, expected: '1 hour ago' },
        { timestamp: now - 2 * 60 * 60 * 1000, expected: '2 hours ago' },
        { timestamp: now - 24 * 60 * 60 * 1000, expected: '1 day ago' },
        { timestamp: now - 3 * 24 * 60 * 60 * 1000, expected: '3 days ago' }
      ];

      timeTests.forEach(({ timestamp, expected }) => {
        const testEntry = { ...mockGlucoseEntry, date: timestamp };
        const { rerender } = render(<GlucoseDisplay currentGlucose={testEntry} units="mg/dL" />);
        
        expect(screen.getByText(expected)).toBeInTheDocument();
        
        rerender(<div />); // Clear for next test
      });
    });
  });

  describe('Accessibility', () => {
    it('provides tooltip with full timestamp', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      const timestampElement = screen.getByText('5 minutes ago');
      expect(timestampElement).toHaveAttribute('title', expect.stringContaining('2025'));
    });

    it('provides tooltip with trend description', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      const trendElement = screen.getByText('→').parentElement;
      expect(trendElement).toHaveAttribute('title', 'Stable');
    });

    it('provides tooltip with device information', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mg/dL" />);
      
      const deviceElement = screen.getByText('Dexcom G6');
      expect(deviceElement).toHaveAttribute('title', 'Source: Dexcom G6');
    });

    it('provides tooltip with raw mg/dL value when displaying mmol/L', () => {
      render(<GlucoseDisplay currentGlucose={mockGlucoseEntry} units="mmol/L" />);
      
      const valueElement = screen.getByText('6.7');
      expect(valueElement).toHaveAttribute('title', '120 mg/dL');
    });
  });

  describe('Units conversion', () => {
    it('correctly converts and displays mmol/L values', () => {
      const testCases = [
        { mgdl: 72, mmol: '4.0' },
        { mgdl: 108, mmol: '6.0' },
        { mgdl: 180, mmol: '10.0' },
        { mgdl: 270, mmol: '15.0' }
      ];

      testCases.forEach(({ mgdl, mmol }) => {
        const testEntry = { ...mockGlucoseEntry, sgv: mgdl };
        const { rerender } = render(<GlucoseDisplay currentGlucose={testEntry} units="mmol/L" />);
        
        expect(screen.getByText(mmol)).toBeInTheDocument();
        
        rerender(<div />); // Clear for next test
      });
    });
  });
});