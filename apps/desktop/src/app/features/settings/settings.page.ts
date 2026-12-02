import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import { AppStateService } from '../../core/services/app-state.service';
import type { AudioDiagnostics } from '../../core/models/audio-diagnostics.model';
import { PreferencesService } from '../../core/services/preferences.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import type { AppTheme, EmulatorViewMode, UiDensity } from '../../shared/models/preferences.model';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

@Component({
  selector: 'app-settings-page',
  imports: [KbBadgeComponent, KbSectionHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage implements OnInit, OnDestroy {
  protected readonly prefs = inject(PreferencesService);
  protected readonly state = inject(AppStateService);
  private readonly tauri = inject(TauriBridgeService);
  protected readonly audioDiagnostics = signal<AudioDiagnostics | null>(null);
  private diagnosticsTimer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    if (!this.tauri.isDesktop) return;
    void this.refreshAudioDiagnostics();
    this.diagnosticsTimer = setInterval(() => void this.refreshAudioDiagnostics(), 1000);
  }

  ngOnDestroy(): void {
    if (this.diagnosticsTimer) clearInterval(this.diagnosticsTimer);
  }

  private async refreshAudioDiagnostics(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    try {
      this.audioDiagnostics.set(await this.tauri.invoke<AudioDiagnostics>('audio_diagnostics'));
    } catch {
      this.audioDiagnostics.set(null);
    }
  }

  protected onThemeChange(event: Event): void {
    this.prefs.setTheme((event.target as HTMLSelectElement).value as AppTheme);
  }

  protected onDensityChange(event: Event): void {
    this.prefs.setUiDensity((event.target as HTMLSelectElement).value as UiDensity);
  }

  protected onReduceMotion(event: Event): void {
    this.prefs.setReduceMotion((event.target as HTMLInputElement).checked);
  }

  protected onJpScale(event: Event): void {
    this.prefs.setJpFontScale(Number((event.target as HTMLInputElement).value));
  }

  protected onShowFurigana(event: Event): void {
    this.prefs.setShowFurigana((event.target as HTMLInputElement).checked);
  }

  protected onImmersion(event: Event): void {
    this.prefs.setImmersionMode((event.target as HTMLInputElement).checked);
  }

  protected onPixelPerfect(event: Event): void {
    this.prefs.setPixelPerfect((event.target as HTMLInputElement).checked);
  }

  protected onViewMode(event: Event): void {
    this.prefs.setEmulatorViewMode((event.target as HTMLSelectElement).value as EmulatorViewMode);
  }

  protected onPauseOnCapture(event: Event): void {
    this.prefs.setPauseOnCapture((event.target as HTMLInputElement).checked);
  }

  protected onOcrPrep(event: Event): void {
    this.prefs.setOcrPreprocessing((event.target as HTMLSelectElement).value as OcrPreprocessing);
  }
}
