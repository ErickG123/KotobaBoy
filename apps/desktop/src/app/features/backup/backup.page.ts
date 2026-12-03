import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BackupService } from './services/backup.service';
import type { DatabaseBackupPreview, DatabaseBackupReport } from './models/backup.model';

@Component({
  selector: 'app-backup-page',
  imports: [DatePipe],
  templateUrl: './backup.page.html',
  styleUrl: './backup.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackupPage {
  private readonly service = inject(BackupService);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly report = signal<DatabaseBackupReport | null>(null);
  protected readonly preview = signal<DatabaseBackupPreview | null>(null);

  protected async createBackup(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.report.set(null);
    try {
      this.report.set(await this.service.createDatabaseBackup());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async inspectBackup(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.preview.set(null);
    try {
      this.preview.set(await this.service.inspectDatabaseBackup());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
