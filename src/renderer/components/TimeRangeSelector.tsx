import React from 'react';
import '../styles/TimeRangeSelector.css';

interface TimeRangeSelectorProps {
  selectedRange: 3 | 6 | 12 | 24;
  onRangeChange: (range: 3 | 6 | 12 | 24) => void;
  disabled?: boolean;
}

const TIME_RANGE_OPTIONS = [
  { value: 3 as const, label: '3h', description: 'Last 3 hours' },
  { value: 6 as const, label: '6h', description: 'Last 6 hours' },
  { value: 12 as const, label: '12h', description: 'Last 12 hours' },
  { value: 24 as const, label: '24h', description: 'Last 24 hours' }
];

const TimeRangeSelector: React.FC<TimeRangeSelectorProps> = ({
  selectedRange,
  onRangeChange,
  disabled = false
}) => {
  return (
    <div className={`time-range-selector ${disabled ? 'disabled' : ''}`}>
      <div className="range-options">
        {TIME_RANGE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`range-option ${selectedRange === option.value ? 'active' : ''}`}
            onClick={() => onRangeChange(option.value)}
            disabled={disabled}
            title={option.description}
            aria-label={option.description}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default TimeRangeSelector;