export interface HealthResponse {
  appVersion: string;
  platform: string;
  services: {
    emulator: 'unavailable' | 'ready';
    ocr: 'unavailable' | 'ready';
    languageData: 'unavailable' | 'ready';
  };
}

export type BackendConnectionState = 'checking' | 'desktop' | 'browser' | 'error';
