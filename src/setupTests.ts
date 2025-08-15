import '@testing-library/jest-dom';

// Mock electron APIs for testing
const mockElectronAPI = {
  getVersion: jest.fn().mockResolvedValue('1.0.0'),
  getPlatform: jest.fn().mockResolvedValue('darwin'),
};

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true,
});

// Mock window.electronAPI for TypeScript
declare global {
  interface Window {
    electronAPI: typeof mockElectronAPI;
  }
}