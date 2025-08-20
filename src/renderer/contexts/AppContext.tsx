import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { GlucoseEntry, Treatment, AppSettings, ConnectionStatus, GlucoseStats } from '../../shared/types';

// State interface
export interface AppState {
  // Glucose data
  glucoseEntries: GlucoseEntry[];
  currentGlucose: GlucoseEntry | null;
  glucoseStats: GlucoseStats | null;
  
  // Treatments
  treatments: Treatment[];
  
  // Settings
  settings: AppSettings | null;
  
  // Connection status
  connectionStatus: ConnectionStatus;
  
  // UI state
  isLoading: boolean;
  error: string | null;
  lastSync: number | null;
}

// Action types
export type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_GLUCOSE_ENTRIES'; payload: GlucoseEntry[] }
  | { type: 'SET_CURRENT_GLUCOSE'; payload: GlucoseEntry | null }
  | { type: 'SET_GLUCOSE_STATS'; payload: GlucoseStats | null }
  | { type: 'SET_TREATMENTS'; payload: Treatment[] }
  | { type: 'ADD_TREATMENT'; payload: Treatment }
  | { type: 'SET_SETTINGS'; payload: AppSettings }
  | { type: 'UPDATE_SETTINGS'; payload: Partial<AppSettings> }
  | { type: 'SET_CONNECTION_STATUS'; payload: ConnectionStatus }
  | { type: 'SET_LAST_SYNC'; payload: number }
  | { type: 'RESET_STATE' };

// Initial state
const initialState: AppState = {
  glucoseEntries: [],
  currentGlucose: null,
  glucoseStats: null,
  treatments: [],
  settings: null,
  connectionStatus: {
    isConnected: false,
    lastSync: 0,
    error: undefined,
    serverInfo: undefined
  },
  isLoading: false,
  error: null,
  lastSync: null
};

// Reducer function
function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, isLoading: false };
    
    case 'SET_GLUCOSE_ENTRIES':
      return { 
        ...state, 
        glucoseEntries: action.payload || [],
        currentGlucose: action.payload && action.payload.length > 0 ? action.payload[0] : null
      };
    
    case 'SET_CURRENT_GLUCOSE':
      return { ...state, currentGlucose: action.payload };
    
    case 'SET_GLUCOSE_STATS':
      return { ...state, glucoseStats: action.payload };
    
    case 'SET_TREATMENTS':
      return { ...state, treatments: action.payload };
    
    case 'ADD_TREATMENT':
      return { 
        ...state, 
        treatments: [action.payload, ...state.treatments]
      };
    
    case 'SET_SETTINGS':
      return { ...state, settings: action.payload };
    
    case 'UPDATE_SETTINGS':
      return { 
        ...state, 
        settings: state.settings ? { ...state.settings, ...action.payload } : null
      };
    
    case 'SET_CONNECTION_STATUS':
      return { ...state, connectionStatus: action.payload };
    
    case 'SET_LAST_SYNC':
      return { ...state, lastSync: action.payload };
    
    case 'RESET_STATE':
      return initialState;
    
    default:
      return state;
  }
}

// Context interface
interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  
  // Action creators for common operations
  actions: {
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    setGlucoseEntries: (entries: GlucoseEntry[]) => void;
    setCurrentGlucose: (entry: GlucoseEntry | null) => void;
    setGlucoseStats: (stats: GlucoseStats | null) => void;
    setTreatments: (treatments: Treatment[]) => void;
    addTreatment: (treatment: Treatment) => void;
    setSettings: (settings: AppSettings) => void;
    updateSettings: (settings: Partial<AppSettings>) => void;
    reloadSettings: () => Promise<void>;
    setConnectionStatus: (status: ConnectionStatus) => void;
    setLastSync: (timestamp: number) => void;
    resetState: () => void;
  };
}

// Create context
const AppContext = createContext<AppContextType | undefined>(undefined);

// Provider component
interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Action creators
  const actions = {
    setLoading: (loading: boolean) => dispatch({ type: 'SET_LOADING', payload: loading }),
    setError: (error: string | null) => dispatch({ type: 'SET_ERROR', payload: error }),
    setGlucoseEntries: (entries: GlucoseEntry[]) => dispatch({ type: 'SET_GLUCOSE_ENTRIES', payload: entries }),
    setCurrentGlucose: (entry: GlucoseEntry | null) => dispatch({ type: 'SET_CURRENT_GLUCOSE', payload: entry }),
    setGlucoseStats: (stats: GlucoseStats | null) => dispatch({ type: 'SET_GLUCOSE_STATS', payload: stats }),
    setTreatments: (treatments: Treatment[]) => dispatch({ type: 'SET_TREATMENTS', payload: treatments }),
    addTreatment: (treatment: Treatment) => dispatch({ type: 'ADD_TREATMENT', payload: treatment }),
    setSettings: (settings: AppSettings) => dispatch({ type: 'SET_SETTINGS', payload: settings }),
    updateSettings: (settings: Partial<AppSettings>) => dispatch({ type: 'UPDATE_SETTINGS', payload: settings }),
    reloadSettings: async () => {
      try {
        if (window.electronAPI?.settings?.getSettings) {
          const freshSettings = await window.electronAPI.settings.getSettings();
          if (freshSettings) {
            dispatch({ type: 'SET_SETTINGS', payload: freshSettings });
          }
        }
      } catch (error) {
        console.error('Failed to reload settings:', error);
      }
    },
    setConnectionStatus: (status: ConnectionStatus) => dispatch({ type: 'SET_CONNECTION_STATUS', payload: status }),
    setLastSync: (timestamp: number) => dispatch({ type: 'SET_LAST_SYNC', payload: timestamp }),
    resetState: () => dispatch({ type: 'RESET_STATE' })
  };

  // Load initial data on mount
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        actions.setLoading(true);
        
        // Load settings
        if (window.electronAPI?.settings?.getSettings) {
          const settings = await window.electronAPI.settings.getSettings();
          if (settings) {
            actions.setSettings(settings);
          }
        }
        
        // Load recent glucose entries (last 24 hours)
        if (window.electronAPI?.data?.getEntries) {
          const endDate = new Date();
          const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);
          const entries = await window.electronAPI.data.getEntries({ start: startDate, end: endDate });
          actions.setGlucoseEntries(entries);
        }
        
        // Load recent treatments
        if (window.electronAPI?.data?.getTreatments) {
          const treatments = await window.electronAPI.data.getTreatments();
          actions.setTreatments(treatments);
        }
        
        // Check connection status
        if (window.electronAPI?.api?.validateConnection) {
          const status = await window.electronAPI.api.validateConnection();
          actions.setConnectionStatus(status);
        }
        
      } catch (error) {
        console.error('Failed to load initial data:', error);
        actions.setError('Failed to load initial data');
      } finally {
        actions.setLoading(false);
      }
    };

    loadInitialData();
  }, []);

  const contextValue: AppContextType = {
    state,
    dispatch,
    actions
  };

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

// Custom hook to use the context
export const useAppContext = (): AppContextType => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

// Selector hooks for specific parts of state
export const useGlucoseData = () => {
  const { state } = useAppContext();
  return {
    entries: state.glucoseEntries,
    currentGlucose: state.currentGlucose,
    stats: state.glucoseStats
  };
};

export const useTreatments = () => {
  const { state } = useAppContext();
  return state.treatments;
};

export const useSettings = () => {
  const { state } = useAppContext();
  return state.settings;
};

export const useConnectionStatus = () => {
  const { state } = useAppContext();
  return state.connectionStatus;
};

export const useAppStatus = () => {
  const { state } = useAppContext();
  return {
    isLoading: state.isLoading,
    error: state.error,
    lastSync: state.lastSync
  };
};