import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import type {
  DeveloperInspectionSnapshot,
  RedactedDiagnosticSnapshot,
} from './models/developer-studio.model';
import {
  DeveloperStudioService,
  redactInspectionSnapshot,
} from './services/developer-studio.service';

@Component({
  selector: 'app-developer-studio-page',
  imports: [KbSectionHeaderComponent],
  templateUrl: './developer-studio.page.html',
  styleUrl: './developer-studio.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeveloperStudioPage implements OnDestroy {
  private readonly studio = inject(DeveloperStudioService);
  protected readonly enabled = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly snapshot = signal<DeveloperInspectionSnapshot | null>(null);
  protected readonly samples = signal<RedactedDiagnosticSnapshot[]>([]);
  private sampleTimer: ReturnType<typeof setInterval> | null = null;

  ngOnDestroy(): void {
    this.stopSampling();
  }

  protected async setEnabled(event: Event): Promise<void> {
    const enabled = (event.target as HTMLInputElement).checked;
    this.enabled.set(enabled);
    if (enabled) {
      this.stopSampling();
      await this.refresh();
      if (!this.enabled()) return;
      this.sampleTimer = setInterval(() => void this.refresh(), 1_000);
    } else {
      this.stopSampling();
    }
  }

  protected async refresh(): Promise<void> {
    if (!this.enabled() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const current = await this.studio.snapshot();
      this.snapshot.set(current);
      this.samples.update((items) => [...items, redactInspectionSnapshot(current)].slice(-60));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected bufferPercent(): number {
    const audio = this.snapshot()?.audio;
    if (!audio || audio.bufferCapacityFrames <= 0) return 0;
    return Math.max(
      0,
      Math.min(100, (audio.bufferOccupancyFrames / audio.bufferCapacityFrames) * 100),
    );
  }

  protected exportDiagnostics(): void {
    const data = {
      schemaVersion: 1,
      exportedAt: Date.now(),
      samples: this.samples(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `kotobaboy-diagnostics-${new Date().toISOString().replaceAll(':', '-')}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  protected clearSamples(): void {
    this.samples.set([]);
  }

  private stopSampling(): void {
    if (this.sampleTimer !== null) clearInterval(this.sampleTimer);
    this.sampleTimer = null;
  }
}
