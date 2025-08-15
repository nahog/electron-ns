import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // App info
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getPlatform: () => ipcRenderer.invoke('app:getPlatform'),

  // Placeholder for future API methods - will be implemented in later tasks
  // These will include:
  // - Settings management
  // - Data operations
  // - API communication
  // - Sync operations
});

// Type definitions are in src/renderer/types/electron.d.ts