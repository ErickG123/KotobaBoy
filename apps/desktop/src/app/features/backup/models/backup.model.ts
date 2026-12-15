export interface DatabaseBackupReport {
  path: string;
  sha256: string;
  bytes: number;
  schemaVersion: number;
  createdAt: number;
}

export interface DatabaseBackupPreview {
  path: string;
  sha256: string;
  bytes: number;
  schemaVersion: number;
  supportedSchemaVersion: number;
  formatVersion: number;
  createdAt: number;
  requiresMigration: boolean;
}

export interface DatabaseBackupRestoreReport {
  path: string;
  rollbackPath: string;
  schemaVersion: number;
}

export interface PreRestorePruneReport {
  removedCount: number;
  remainingCount: number;
}
