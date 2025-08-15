// Type definitions for Electron API exposed through preload script

export interface ElectronAPI {
  // App info
  getVersion: () => Promise<string>;
  getPlatform: () => Promise<string>;

  // Placeholder for future API methods - will be implemented in later tasks
  // These will include:
  // - Settings management
  // - Data operations  
  // - API communication
  // - Sync operations
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}