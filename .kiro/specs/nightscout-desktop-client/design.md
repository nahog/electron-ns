# Design Document

## Overview

The Nightscout Desktop Client is an Electron-based application that provides a modern, attractive interface for monitoring glucose data from Nightscout instances. The application follows a modular architecture with clear separation between the main process (Node.js backend) and renderer process (frontend UI), enabling secure API communication while maintaining a responsive user interface.

The design emphasizes real-time data visualization, offline functionality, and intuitive user interactions. The application will use modern web technologies within the Electron framework to deliver a native desktop experience across Windows, macOS, and Linux platforms.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Electron Main Process"
        A[Main Process] --> B[API Service]
        A --> C[Data Store]
        A --> D[Settings Manager]
        A --> E[Sync Manager]
    end
    
    subgraph "Electron Renderer Process"
        F[React App] --> G[Dashboard View]
        F --> H[Statistics View]
        F --> I[Settings View]
        F --> J[Entry Forms]
    end
    
    subgraph "External Services"
        K[Nightscout API]
        L[Local Storage]
    end
    
    B --> K
    C --> L
    E --> K
    A <--> F
```

### Technology Stack

- **Framework**: Electron (v37.3.0+)
- **Frontend**: React with TypeScript
- **Styling**: CSS Modules with modern CSS features
- **Charts**: Chart.js or D3.js for glucose trend visualization
- **State Management**: React Context API with useReducer
- **Data Storage**: SQLite for local data persistence
- **HTTP Client**: Axios for API communication
- **Security**: Electron's contextIsolation and preload scripts

### Process Communication

The application uses Electron's IPC (Inter-Process Communication) to securely communicate between the main and renderer processes:

- **Main Process**: Handles API calls, data persistence, and system-level operations
- **Renderer Process**: Manages UI rendering and user interactions
- **Preload Script**: Provides secure bridge between processes using contextIsolation

## Components and Interfaces

### Main Process Components

#### 1. API Service (`src/main/services/ApiService.js`)
```javascript
class ApiService {
  constructor(baseUrl, apiSecret)
  async getEntries(count, dateRange)
  async getTreatments(dateRange)
  async postTreatment(treatment)
  async validateConnection()
  async getServerStatus()
}
```

#### 2. Data Store (`src/main/store/DataStore.js`)
```javascript
class DataStore {
  async saveEntries(entries)
  async getEntries(dateRange)
  async saveTreatments(treatments)
  async getTreatments(dateRange)
  async getLastSync()
  async updateLastSync(timestamp)
}
```

#### 3. Sync Manager (`src/main/services/SyncManager.js`)
```javascript
class SyncManager {
  async syncData()
  async syncPendingTreatments()
  startPeriodicSync(interval)
  stopPeriodicSync()
  handleOfflineQueue()
}
```

#### 4. Settings Manager (`src/main/services/SettingsManager.js`)
```javascript
class SettingsManager {
  async getSettings()
  async saveSettings(settings)
  async encryptCredentials(credentials)
  async decryptCredentials()
  async getUnits() // 'mg/dL' or 'mmol/L'
  async setUnits(unit)
  async getApiEndpoint()
  async setApiEndpoint(url)
}
```

#### 5. Mock API Service (`src/main/services/MockApiService.js`)
```javascript
class MockApiService {
  constructor()
  async getEntries(count, dateRange) // Returns simulated glucose data
  async getTreatments(dateRange) // Returns mock treatments
  async postTreatment(treatment) // Simulates treatment creation
  async validateConnection() // Always returns success
  async getServerStatus() // Returns mock server info
  generateRealisticGlucoseData(hours) // Creates realistic glucose patterns
}
```

### Renderer Process Components

#### 1. Dashboard Component (`src/renderer/components/Dashboard.tsx`)
- Real-time glucose display
- Trend graph (3-24 hours)
- Connection status indicator
- Quick action buttons

#### 2. Statistics Component (`src/renderer/components/Statistics.tsx`)
- Daily statistics view
- Weekly overview with charts
- Time in range calculations
- Glucose variability metrics

#### 3. Entry Forms (`src/renderer/components/EntryForms/`)
- Sensor change form
- Infusion set change form
- Form validation and submission

#### 4. Settings Component (`src/renderer/components/Settings.tsx`)
- Nightscout URL configuration
- API secret management
- Units selection (mg/dL vs mmol/L)
- Sync interval settings
- Display preferences
- Development mode toggle (enables mock API)
- Connection testing interface

### Data Models

#### Glucose Entry
```typescript
interface GlucoseEntry {
  _id: string;
  sgv: number; // glucose value in mg/dL
  date: number; // timestamp
  dateString: string;
  trend: number; // trend arrow
  direction: string;
  device: string;
  type: string;
}
```

#### Treatment Entry
```typescript
interface Treatment {
  _id?: string;
  eventType: 'Sensor Change' | 'Site Change' | 'Note';
  created_at: string;
  enteredBy: string;
  notes?: string;
  duration?: number;
  synced?: boolean; // local field for offline handling
}
```

#### Application Settings
```typescript
interface AppSettings {
  nightscoutUrl: string;
  apiSecret: string; // encrypted when stored
  units: 'mg/dL' | 'mmol/L';
  syncInterval: number; // minutes
  developmentMode: boolean; // enables mock API
  theme: 'light' | 'dark' | 'system';
  notifications: boolean;
  autoStart: boolean;
}
```

#### Statistics Data
```typescript
interface GlucoseStats {
  average: number;
  median: number;
  standardDeviation: number;
  coefficientOfVariation: number;
  timeInRange: {
    low: number; // <70 mg/dL
    target: number; // 70-180 mg/dL
    high: number; // >180 mg/dL
  };
  episodes: {
    highCount: number;
    lowCount: number;
  };
}
```

## Data Models

### Local Database Schema

#### entries table
```sql
CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  sgv INTEGER NOT NULL,
  date INTEGER NOT NULL,
  dateString TEXT NOT NULL,
  trend INTEGER,
  direction TEXT,
  device TEXT,
  type TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### treatments table
```sql
CREATE TABLE treatments (
  id TEXT PRIMARY KEY,
  eventType TEXT NOT NULL,
  created_at TEXT NOT NULL,
  enteredBy TEXT,
  notes TEXT,
  duration INTEGER,
  synced BOOLEAN DEFAULT FALSE,
  local_created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### settings table
```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  encrypted BOOLEAN DEFAULT FALSE,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### mock_data table (for development mode)
```sql
CREATE TABLE mock_data (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL, -- 'entry' or 'treatment'
  data TEXT NOT NULL, -- JSON data
  timestamp INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### API Integration

#### Nightscout API Endpoints
- `GET /api/v1/entries.json` - Retrieve glucose entries
- `GET /api/v1/treatments.json` - Retrieve treatments
- `POST /api/v1/treatments` - Create new treatment
- `GET /api/v1/status.json` - Server status and info

#### Authentication
- API Secret passed via `api-secret` header
- HTTPS enforcement for all API calls (except development mode)
- Token validation on app startup

#### Development Mode Features
- **Mock API Server**: Local HTTP server that mimics Nightscout API
- **Realistic Data Generation**: Generates glucose patterns with:
  - Normal daily variations (80-120 mg/dL baseline)
  - Post-meal spikes (up to 180-200 mg/dL)
  - Occasional lows (60-70 mg/dL)
  - Realistic trend arrows and timing
- **Configurable Scenarios**: Preset glucose patterns for testing:
  - Stable day (minimal variation)
  - High variability day
  - Hypoglycemic episodes
  - Dawn phenomenon patterns
- **Treatment Simulation**: Mock treatments that affect glucose patterns
- **No Network Required**: Fully functional offline development environment

#### Units Conversion
```typescript
class UnitsConverter {
  static mgdlToMmol(mgdl: number): number {
    return Math.round((mgdl / 18.0) * 10) / 10;
  }
  
  static mmolToMgdl(mmol: number): number {
    return Math.round(mmol * 18.0);
  }
  
  static formatGlucose(value: number, units: 'mg/dL' | 'mmol/L'): string {
    if (units === 'mmol/L') {
      return `${this.mgdlToMmol(value)} mmol/L`;
    }
    return `${value} mg/dL`;
  }
}

## Error Handling

### Network Error Handling
```typescript
class NetworkErrorHandler {
  private retryAttempts = 0;
  private maxRetries = 3;
  
  async handleApiError(error: AxiosError) {
    if (error.code === 'NETWORK_ERROR') {
      return this.handleOfflineMode();
    }
    
    if (error.response?.status === 401) {
      return this.handleAuthError();
    }
    
    if (this.retryAttempts < this.maxRetries) {
      return this.retryWithBackoff();
    }
    
    throw error;
  }
}
```

### Offline Mode Strategy
1. **Data Persistence**: Store last 48 hours of glucose data locally
2. **Queue Management**: Queue treatments for sync when online
3. **Status Indication**: Clear visual indicators for offline state
4. **Graceful Degradation**: Show cached data with timestamps

### User Error Handling
- Form validation with clear error messages
- Connection status indicators
- Retry mechanisms with user feedback
- Graceful fallbacks for missing data

## Testing Strategy

### Unit Testing
- **Framework**: Jest with React Testing Library
- **Coverage**: All service classes and utility functions
- **Mocking**: API calls and Electron APIs
- **Test Files**: `*.test.js` alongside source files

### Integration Testing
- **API Integration**: Test Nightscout API communication
- **Database Operations**: Test SQLite operations
- **IPC Communication**: Test main-renderer communication

### End-to-End Testing
- **Framework**: Playwright or Spectron
- **Scenarios**: 
  - Complete user workflows
  - Offline/online transitions
  - Data synchronization
  - Settings management

### Manual Testing Checklist
- [ ] Glucose data display accuracy
- [ ] Real-time updates
- [ ] Offline functionality
- [ ] Treatment entry and sync
- [ ] Statistics calculations
- [ ] Cross-platform compatibility
- [ ] Performance under load
- [ ] Security of stored credentials
- [ ] Units conversion (mg/dL ↔ mmol/L)
- [ ] Configuration management
- [ ] Development mode functionality
- [ ] Mock API data generation
- [ ] Settings persistence and encryption

## Security Considerations

### Data Protection
- **Credential Storage**: Encrypted using Electron's safeStorage API
- **Local Database**: SQLite with encryption at rest
- **Memory Protection**: Clear sensitive data from memory
- **HTTPS Only**: All API communications over HTTPS

### Application Security
- **Context Isolation**: Enabled for renderer processes
- **Node Integration**: Disabled in renderer
- **Preload Scripts**: Minimal, secure API exposure
- **Content Security Policy**: Strict CSP headers

### Privacy
- **Local Data**: All data stored locally, no third-party analytics
- **API Credentials**: Never logged or transmitted to other services
- **User Control**: Clear data deletion options

## Performance Optimization

### Data Management
- **Pagination**: Load glucose data in chunks
- **Caching**: Intelligent caching of API responses
- **Database Indexing**: Proper indexes on date fields
- **Memory Management**: Cleanup of old data

### UI Performance
- **Virtual Scrolling**: For large data sets
- **Debounced Updates**: Prevent excessive re-renders
- **Lazy Loading**: Load components as needed
- **Chart Optimization**: Efficient rendering of glucose trends

### Network Optimization
- **Request Batching**: Combine multiple API calls
- **Compression**: Enable gzip compression
- **Connection Pooling**: Reuse HTTP connections
- **Smart Polling**: Adaptive polling intervals based on data freshness