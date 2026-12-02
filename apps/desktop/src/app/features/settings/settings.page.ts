import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import { AppStateService } from '../../core/services/app-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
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
export class SettingsPage {
  protected readonly prefs = inject(PreferencesService);
  protected readonly state = inject(AppStateService);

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
