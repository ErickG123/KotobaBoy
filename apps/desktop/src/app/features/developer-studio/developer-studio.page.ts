import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import type {
  DeveloperInspectionSnapshot,
  MemoryDomainName,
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
  protected readonly memoryDomain = signal<MemoryDomainName>('wram');
  protected readonly memoryOffset = signal(0);
  protected readonly memoryLength = signal(64);
  protected readonly memoryDump = signal('');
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

  protected setMemoryDomain(event: Event): void {
    this.memoryDomain.set((event.target as HTMLSelectElement).value as MemoryDomainName);
  }

  protected setMemoryOffset(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    const parsed =
      raw.startsWith('0x') || raw.startsWith('0X') ? Number.parseInt(raw, 16) : Number(raw);
    this.memoryOffset.set(Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0);
  }

  protected setMemoryLength(event: Event): void {
    const parsed = Number((event.target as HTMLInputElement).value);
    this.memoryLength.set(
      Number.isFinite(parsed) ? Math.max(1, Math.min(256, Math.floor(parsed))) : 64,
    );
  }

  protected async readMemory(): Promise<void> {
    if (!this.enabled() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const bytes = await this.studio.readMemory(
        this.memoryDomain(),
        this.memoryOffset(),
        this.memoryLength(),
      );
      const lines: string[] = [];
      for (let i = 0; i < bytes.length; i += 16) {
        const addr = (this.memoryOffset() + i).toString(16).toUpperCase().padStart(6, '0');
        const hex = bytes
          .slice(i, i + 16)
          .map((value) => value.toString(16).toUpperCase().padStart(2, '0'))
          .join(' ');
        lines.push(`${addr}: ${hex}`);
      }
      this.memoryDump.set(lines.join('\n'));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  private stopSampling(): void {
    if (this.sampleTimer !== null) clearInterval(this.sampleTimer);
    this.sampleTimer = null;
  }
}
