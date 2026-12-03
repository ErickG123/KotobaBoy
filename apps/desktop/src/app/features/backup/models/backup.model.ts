export interface DatabaseBackupReport {
  path: string;
  sha256: string;
  bytes: number;
  schemaVersion: number;
  createdAt: number;
}
