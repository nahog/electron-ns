import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import GlucoseTrendChart from '../GlucoseTrendChart';
import { GlucoseEntry } from '../../types/data-models';

// Mock Chart.js
jest.mock('react-chartjs-2', () => ({
  Line: ({ data, options }: any) => (
    <div data-testid="chart-mock">
      <div data-testid="chart-data">{JSON.stringify(data)}</div>
      <div data-testid="chart-options">{JSON.stringify(options)}</div>
    </div>
  )
}));

// Mock glucose entries for testing
const createMockEntry = (sgv: number, date: number, trend: number = 4, direction: string = 'Flat'): GlucoseEntry => ({
  _id: `test-${date}`,
  sgv,
  date,
  dateString: new Date(date).toISOString(),
  trend,
  direction,
  device: 'Dexcom G6',
  type: 'sgv'
});

const now = Date.now();
const mockEntries: GlucoseEntry[] = [
  createMockEntry(120, now - 5 * 60 * 1000), // 5 minutes ago
  createMockEntry(115, now - 10 * 60 * 1000), // 10 minutes ago
  createMockEntry(125, now - 15 * 60 * 1000), // 15 minutes ago
  createMockEntry(130, now - 20 * 60 * 1000), // 20 minutes ago
  createMockEntry(135, now - 25 * 60 * 1000), // 25 minutes ago
  createMockEntry(140, now - 30 * 60 * 1000), // 30 minutes ago
];

const mockHighEntries: GlucoseEntry[] = [
  createMockEntry(250, now - 5 * 60 * 1000, 2, 'SingleUp'),
  createMockEntry(240, now - 10 * 60 * 1000, 2, 'SingleUp'),
  createMockEntry(230, now - 15 * 60 * 1000, 3, 'FortyFiveUp'),
];

const mockLowEntries: GlucoseEntry[] = [
  createMockEntry(60, now - 5 * 60 * 1000, 6, 'SingleDown'),
  createMockEntry(65, now - 10 * 60 * 1000, 5, 'FortyFiveDown'),
  createMockEntry(70, now - 15 * 60 * 1000, 4, 'Flat'),
];

describe('GlucoseTrendChart', () => {
  describe('Normal rendering', () => {
    it('renders chart with glucose data', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
          height={300}
        />
      );

      expect(screen.getByTestId('chart-mock')).toBeInTheDocument();
      expect(screen.getByText(/6 readings in last 3h/)).toBeInTheDocument();
    });

    it('displays chart legend when showTargetRange is true', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
          showTargetRange={true}
        />
      );

      expect(screen.getByText('Target Range')).toBeInTheDocument();
      expect(screen.getByText('Low')).toBeInTheDocument();
      expect(screen.getByText('High')).toBeInTheDocument();
    });

    it('hides chart legend when showTargetRange is false', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
          showTargetRange={false}
        />
      );

      expect(screen.queryByText('Target Range')).not.toBeInTheDocument();
      expect(screen.queryByText('Low')).not.toBeInTheDocument();
      expect(screen.queryByText('High')).not.toBeInTheDocument();
    });

    it('displays time range information', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={12}
        />
      );

      expect(screen.getByText(/6 readings in last 12h/)).toBeInTheDocument();
    });
  });

  describe('Units conversion', () => {
    it('renders chart with mmol/L units', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mmol/L"
          timeRange={3}
        />
      );

      expect(screen.getByTestId('chart-mock')).toBeInTheDocument();
      
      // Check that chart data contains converted values
      const chartData = screen.getByTestId('chart-data');
      expect(chartData.textContent).toContain('mmol/L');
    });

    it('applies correct chart configuration for mmol/L', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mmol/L"
          timeRange={3}
        />
      );

      const chartOptions = screen.getByTestId('chart-options');
      const optionsData = JSON.parse(chartOptions.textContent || '{}');
      
      // Check that y-axis is configured for mmol/L range
      expect(optionsData.scales.y.min).toBe(2);
      expect(optionsData.scales.y.max).toBe(22);
    });
  });

  describe('Time range filtering', () => {
    const oldEntries = [
      createMockEntry(100, now - 25 * 60 * 60 * 1000), // 25 hours ago
      createMockEntry(110, now - 26 * 60 * 60 * 1000), // 26 hours ago
    ];

    it('filters entries to 3 hour range', () => {
      const mixedEntries = [...mockEntries, ...oldEntries];
      
      render(
        <GlucoseTrendChart
          entries={mixedEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      // Should only show recent entries within 3 hours
      expect(screen.getByText(/6 readings in last 3h/)).toBeInTheDocument();
    });

    it('filters entries to 24 hour range', () => {
      const mixedEntries = [...mockEntries, ...oldEntries];
      
      render(
        <GlucoseTrendChart
          entries={mixedEntries}
          units="mg/dL"
          timeRange={24}
        />
      );

      // Should show all recent entries within 24 hours
      expect(screen.getByText(/6 readings in last 24h/)).toBeInTheDocument();
    });
  });

  describe('Loading state', () => {
    it('displays loading state', () => {
      render(
        <GlucoseTrendChart
          entries={[]}
          units="mg/dL"
          timeRange={3}
          isLoading={true}
        />
      );

      expect(screen.getByText('Loading glucose data...')).toBeInTheDocument();
      expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    });

    it('applies loading CSS class', () => {
      const { container } = render(
        <GlucoseTrendChart
          entries={[]}
          units="mg/dL"
          timeRange={3}
          isLoading={true}
        />
      );

      expect(container.firstChild).toHaveClass('loading');
    });
  });

  describe('No data state', () => {
    it('displays no data message when entries array is empty', () => {
      render(
        <GlucoseTrendChart
          entries={[]}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(screen.getByText('No glucose data available')).toBeInTheDocument();
      expect(screen.getByText('Glucose readings will appear here once data is synced from your Nightscout instance.')).toBeInTheDocument();
    });

    it('applies no-data CSS class', () => {
      const { container } = render(
        <GlucoseTrendChart
          entries={[]}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(container.firstChild).toHaveClass('no-data');
    });
  });

  describe('Insufficient data state', () => {
    it('displays insufficient data message when less than 2 entries', () => {
      const singleEntry = [mockEntries[0]];
      
      render(
        <GlucoseTrendChart
          entries={singleEntry}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(screen.getByText('Insufficient data for trend')).toBeInTheDocument();
      expect(screen.getByText('At least 2 glucose readings are needed to display a trend chart for the last 3 hours.')).toBeInTheDocument();
    });

    it('shows latest reading info when insufficient data', () => {
      const singleEntry = [createMockEntry(150, now - 5 * 60 * 1000)];
      
      render(
        <GlucoseTrendChart
          entries={singleEntry}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(screen.getByText(/Latest reading: 150 mg\/dL/)).toBeInTheDocument();
    });

    it('applies insufficient-data CSS class', () => {
      const singleEntry = [mockEntries[0]];
      const { container } = render(
        <GlucoseTrendChart
          entries={singleEntry}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(container.firstChild).toHaveClass('insufficient-data');
    });
  });

  describe('Chart data processing', () => {
    it('sorts entries chronologically', () => {
      // Create entries in reverse chronological order
      const unsortedEntries = [
        createMockEntry(120, now - 5 * 60 * 1000),
        createMockEntry(130, now - 15 * 60 * 1000),
        createMockEntry(125, now - 10 * 60 * 1000),
      ];

      render(
        <GlucoseTrendChart
          entries={unsortedEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      const chartData = screen.getByTestId('chart-data');
      const data = JSON.parse(chartData.textContent || '{}');
      
      // Verify data is sorted by checking x values (timestamps)
      const xValues = data.datasets[0].data.map((point: any) => point.x);
      const sortedXValues = [...xValues].sort((a, b) => a - b);
      expect(xValues).toEqual(sortedXValues);
    });

    it('includes original entry data in chart points', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries.slice(0, 2)}
          units="mg/dL"
          timeRange={3}
        />
      );

      const chartData = screen.getByTestId('chart-data');
      const data = JSON.parse(chartData.textContent || '{}');
      
      // Check that original entry data is preserved
      const firstPoint = data.datasets[0].data[0];
      expect(firstPoint.originalEntry).toBeDefined();
      expect(firstPoint.originalEntry.sgv).toBe(mockEntries[1].sgv); // First chronologically
    });
  });

  describe('Chart configuration', () => {
    it('configures chart for mg/dL units', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      const chartOptions = screen.getByTestId('chart-options');
      const options = JSON.parse(chartOptions.textContent || '{}');
      
      expect(options.scales.y.min).toBe(40);
      expect(options.scales.y.max).toBe(400);
      expect(options.scales.y.ticks.stepSize).toBe(50);
    });

    it('configures chart for mmol/L units', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mmol/L"
          timeRange={3}
        />
      );

      const chartOptions = screen.getByTestId('chart-options');
      const options = JSON.parse(chartOptions.textContent || '{}');
      
      expect(options.scales.y.min).toBe(2);
      expect(options.scales.y.max).toBe(22);
      expect(options.scales.y.ticks.stepSize).toBe(2);
    });

    it('enables time scale on x-axis', () => {
      render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      const chartOptions = screen.getByTestId('chart-options');
      const options = JSON.parse(chartOptions.textContent || '{}');
      
      expect(options.scales.x.type).toBe('time');
    });
  });

  describe('Accessibility', () => {
    it('provides proper height styling', () => {
      const { container } = render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
          height={400}
        />
      );

      expect(container.firstChild).toHaveStyle('height: 400px');
    });

    it('uses default height when not specified', () => {
      const { container } = render(
        <GlucoseTrendChart
          entries={mockEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(container.firstChild).toHaveStyle('height: 300px');
    });
  });

  describe('Edge cases', () => {
    it('handles entries with missing trend data', () => {
      const entriesWithoutTrend = mockEntries.map(entry => ({
        ...entry,
        trend: 0,
        direction: ''
      }));

      render(
        <GlucoseTrendChart
          entries={entriesWithoutTrend}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(screen.getByTestId('chart-mock')).toBeInTheDocument();
    });

    it('handles very old entries outside time range', () => {
      const veryOldEntries = [
        createMockEntry(100, now - 48 * 60 * 60 * 1000), // 48 hours ago
        createMockEntry(110, now - 72 * 60 * 60 * 1000), // 72 hours ago
      ];

      render(
        <GlucoseTrendChart
          entries={veryOldEntries}
          units="mg/dL"
          timeRange={24}
        />
      );

      expect(screen.getByText('Insufficient data for trend')).toBeInTheDocument();
    });

    it('handles extreme glucose values', () => {
      const extremeEntries = [
        createMockEntry(30, now - 5 * 60 * 1000), // Very low
        createMockEntry(500, now - 10 * 60 * 1000), // Very high
      ];

      render(
        <GlucoseTrendChart
          entries={extremeEntries}
          units="mg/dL"
          timeRange={3}
        />
      );

      expect(screen.getByTestId('chart-mock')).toBeInTheDocument();
    });
  });
});