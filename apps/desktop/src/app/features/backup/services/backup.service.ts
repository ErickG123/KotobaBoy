import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { DatabaseBackupReport } from '../models/backup.model';

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly tauri = inject(TauriBridgeService);
  createDatabaseBackup(): Promise<DatabaseBackupReport | null> {
    return this.tauri.invoke('create_database_backup');
  }
}
