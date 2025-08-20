import React, { useState, useCallback } from 'react';
import { Treatment } from '../types/data-models';
import '../styles/InfusionSetChangeForm.css';

interface InfusionSetChangeFormProps {
  onSubmit: (treatment: Omit<Treatment, '_id' | 'synced'>) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

interface FormData {
  timestamp: string;
  notes: string;
}

interface FormErrors {
  timestamp?: string;
  notes?: string;
  submit?: string;
}

const InfusionSetChangeForm: React.FC<InfusionSetChangeFormProps> = ({
  onSubmit,
  onCancel,
  isSubmitting = false
}) => {
  // Initialize with current date/time
  const [formData, setFormData] = useState<FormData>({
    timestamp: new Date().toISOString().slice(0, 16), // Format for datetime-local input
    notes: ''
  });
  
  const [errors, setErrors] = useState<FormErrors>({});

  // Validate form data
  const validateForm = useCallback((): boolean => {
    const newErrors: FormErrors = {};
    
    // Validate timestamp
    if (!formData.timestamp) {
      newErrors.timestamp = 'Timestamp is required';
    } else {
      const selectedDate = new Date(formData.timestamp);
      const now = new Date();
      
      if (selectedDate > now) {
        newErrors.timestamp = 'Timestamp cannot be in the future';
      }
      
      // Check if timestamp is more than 7 days in the past
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      if (selectedDate < sevenDaysAgo) {
        newErrors.timestamp = 'Timestamp cannot be more than 7 days in the past';
      }
    }
    
    // Notes validation (optional but if provided, should be reasonable length)
    if (formData.notes && formData.notes.length > 500) {
      newErrors.notes = 'Notes cannot exceed 500 characters';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formData]);

  // Handle form submission
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }
    
    try {
      const treatment: Omit<Treatment, '_id' | 'synced'> = {
        eventType: 'Site Change',
        created_at: new Date(formData.timestamp).toISOString(),
        enteredBy: 'Nightscout Desktop Client',
        notes: formData.notes.trim() || undefined
      };
      
      await onSubmit(treatment);
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        submit: error instanceof Error ? error.message : 'Failed to submit infusion set change'
      }));
    }
  }, [formData, validateForm, onSubmit]);

  // Handle input changes
  const handleInputChange = useCallback((field: keyof FormData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    
    // Clear field-specific errors when user starts typing
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: undefined
      }));
    }
  }, [errors]);

  return (
    <div className="infusion-set-change-form">
      <div className="form-header">
        <h3>Log Infusion Set Change</h3>
        <p>Record when you changed your insulin pump infusion set</p>
      </div>
      
      <form onSubmit={handleSubmit} className="form-content">
        <div className="form-group">
          <label htmlFor="timestamp" className="form-label">
            Date and Time *
          </label>
          <input
            id="timestamp"
            type="datetime-local"
            value={formData.timestamp}
            onChange={(e) => handleInputChange('timestamp', e.target.value)}
            className={`form-input ${errors.timestamp ? 'error' : ''}`}
            disabled={isSubmitting}
            required
          />
          {errors.timestamp && (
            <span className="error-message">{errors.timestamp}</span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="notes" className="form-label">
            Notes (Optional)
          </label>
          <textarea
            id="notes"
            value={formData.notes}
            onChange={(e) => handleInputChange('notes', e.target.value)}
            placeholder="Add any additional notes about the infusion set change..."
            className={`form-textarea ${errors.notes ? 'error' : ''}`}
            disabled={isSubmitting}
            rows={3}
            maxLength={500}
          />
          <div className="character-count">
            {formData.notes.length}/500 characters
          </div>
          {errors.notes && (
            <span className="error-message">{errors.notes}</span>
          )}
        </div>

        {errors.submit && (
          <div className="form-error">
            <span className="error-message">{errors.submit}</span>
          </div>
        )}

        <div className="form-actions">
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-secondary"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Saving...' : 'Save Infusion Set Change'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default InfusionSetChangeForm;