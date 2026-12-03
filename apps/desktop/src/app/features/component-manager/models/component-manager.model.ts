export interface ComponentFolderUsage {
  bytes: number;
  files: number;
  entriesScanned: number;
  scanLimited: boolean;
}

export interface ComponentResourceUsage {
  appDatabaseBytes: number;
  languageDatabaseBytes: number;
  captures: ComponentFolderUsage;
  ocrCache: ComponentFolderUsage;
}

export interface ComponentHealth {
  appVersion: string;
  platform: string;
  services: {
    emulator: string;
    ocr: string;
    languageData: string;
  };
}

export interface ComponentRuntimeStatus {
  capabilities: {
    audioOutput: 'ready' | 'unavailable' | 'unsupported';
  };
}

export interface ManagedComponentStatus {
  id: string;
  label: string;
  state: 'ready' | 'unavailable' | 'unsupported' | 'not-managed' | 'not-checked';
  version: string | null;
  detail: string;
  managedByApp: boolean;
}
