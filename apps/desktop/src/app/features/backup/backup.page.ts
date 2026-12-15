import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BackupService } from './services/backup.service';
import type {
  DatabaseBackupPreview,
  DatabaseBackupReport,
  DatabaseBackupRestoreReport,
  PreRestorePruneReport,
} from './models/backup.model';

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
  protected readonly restoreReport = signal<DatabaseBackupRestoreReport | null>(null);
  protected readonly pruneReport = signal<PreRestorePruneReport | null>(null);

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

  protected async restoreBackup(): Promise<void> {
    const backup = this.preview();
    if (this.busy() || !backup) return;
    if (
      !window.confirm(
        'Restaurar este backup substituirá todos os dados atuais do banco local. Um backup de segurança do estado atual será criado antes. O aplicativo tentará reverter se a restauração falhar. Continuar?',
      )
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.restoreReport.set(null);
    try {
      this.restoreReport.set(await this.service.restoreDatabaseBackup(backup.path));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async pruneRollbacks(): Promise<void> {
    if (this.busy()) return;
    if (
      !window.confirm(
        'Remover snapshots pre-restore antigos mantendo os 3 mais recentes no diretório de dados?',
      )
    ) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      this.pruneReport.set(await this.service.prunePreRestoreBackups(3));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
