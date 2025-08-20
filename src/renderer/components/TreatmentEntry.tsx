import React, { useState, useCallback } from 'react';
import { Treatment } from '../types/data-models';
import { useSyncContext } from '../contexts/SyncContext';
import { useAppContext, useConnectionStatus } from '../contexts/AppContext';
import Modal from './Modal';
import SensorChangeForm from './SensorChangeForm';
import InfusionSetChangeForm from './InfusionSetChangeForm';
import '../styles/TreatmentEntry.css';

type TreatmentType = 'sensor' | 'infusion-set' | null;

interface TreatmentEntryProps {
  onTreatmentAdded?: (treatment: Treatment) => void;
}

const TreatmentEntry: React.FC<TreatmentEntryProps> = ({ onTreatmentAdded }) => {
  const [activeModal, setActiveModal] = useState<TreatmentType>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { submitTreatment } = useSyncContext();
  const connectionStatus = useConnectionStatus();

  // Handle treatment submission
  const handleTreatmentSubmit = useCallback(async (treatment: Omit<Treatment, '_id' | 'synced'>) => {
    setIsSubmitting(true);
    
    try {
      // Submit the treatment (handles both online and offline scenarios)
      await submitTreatment(treatment);
      
      // Notify parent component if provided
      if (onTreatmentAdded) {
        const treatmentWithId: Treatment = {
          ...treatment,
          _id: `temp-${Date.now()}`, // Temporary ID
          synced: connectionStatus.isConnected
        };
        onTreatmentAdded(treatmentWithId);
      }
      
      // Close the modal
      setActiveModal(null);
      
      // Show success message (you might want to add a toast notification system)
      console.log(`${treatment.eventType} logged successfully`);
      
    } catch (error) {
      console.error('Failed to submit treatment:', error);
      throw error; // Re-throw to let the form handle the error display
    } finally {
      setIsSubmitting(false);
    }
  }, [submitTreatment, onTreatmentAdded, connectionStatus.isConnected]);

  // Handle modal close
  const handleModalClose = useCallback(() => {
    if (!isSubmitting) {
      setActiveModal(null);
    }
  }, [isSubmitting]);

  return (
    <div className="treatment-entry">
      <div className="treatment-entry-header">
        <h3>Log Treatment</h3>
        <p>Record sensor changes and infusion set changes</p>
      </div>
      
      <div className="treatment-buttons">
        <button
          className="treatment-btn sensor-btn"
          onClick={() => setActiveModal('sensor')}
          disabled={isSubmitting}
        >
          <div className="btn-icon">📊</div>
          <div className="btn-content">
            <div className="btn-title">Sensor Change</div>
            <div className="btn-description">Log CGM sensor replacement</div>
          </div>
        </button>
        
        <button
          className="treatment-btn infusion-btn"
          onClick={() => setActiveModal('infusion-set')}
          disabled={isSubmitting}
        >
          <div className="btn-icon">💉</div>
          <div className="btn-content">
            <div className="btn-title">Infusion Set Change</div>
            <div className="btn-description">Log pump site replacement</div>
          </div>
        </button>
      </div>
      
      {!connectionStatus.isConnected && (
        <div className="offline-notice">
          <span className="offline-icon">📱</span>
          <span>Offline mode - treatments will sync when connection is restored</span>
        </div>
      )}

      {/* Sensor Change Modal */}
      <Modal
        isOpen={activeModal === 'sensor'}
        onClose={handleModalClose}
        size="medium"
        closeOnOverlayClick={!isSubmitting}
        closeOnEscape={!isSubmitting}
      >
        <SensorChangeForm
          onSubmit={handleTreatmentSubmit}
          onCancel={handleModalClose}
          isSubmitting={isSubmitting}
        />
      </Modal>

      {/* Infusion Set Change Modal */}
      <Modal
        isOpen={activeModal === 'infusion-set'}
        onClose={handleModalClose}
        size="medium"
        closeOnOverlayClick={!isSubmitting}
        closeOnEscape={!isSubmitting}
      >
        <InfusionSetChangeForm
          onSubmit={handleTreatmentSubmit}
          onCancel={handleModalClose}
          isSubmitting={isSubmitting}
        />
      </Modal>
    </div>
  );
};

export default TreatmentEntry;