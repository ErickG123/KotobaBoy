import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AppStateService } from '../../core/services/app-state.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import { createMobileVocabularyPackage } from './mobile-vocabulary-export.util';

@Component({
  selector: 'app-vocabulary-page',
  imports: [KbIconComponent, KbBadgeComponent, KbEmptyStateComponent, KbSectionHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vocabulary.page.html',
  styleUrl: './vocabulary.page.scss',
})
export class VocabularyPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly tauri = inject(TauriBridgeService);

  protected readonly query = signal('');
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly includeSourceText = signal(false);

  protected readonly filteredItems = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.state.vocabularyItems();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.surface.toLowerCase().includes(q) ||
        (item.reading?.toLowerCase().includes(q) ?? false) ||
        (item.lemma?.toLowerCase().includes(q) ?? false) ||
        (item.sourcePhrase?.toLowerCase().includes(q) ?? false),
    );
  });

  async ngOnInit(): Promise<void> {
    if (this.tauri.isDesktop) {
      await this.state.refreshVocabulary();
    }
  }

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected setIncludeSourceText(event: Event): void {
    this.includeSourceText.set((event.target as HTMLInputElement).checked);
  }

  protected exportForMobile(): void {
    const items = this.filteredItems();
    if (!items.length) return;
    try {
      const content = createMobileVocabularyPackage(items, new Date(), this.includeSourceText());
      const url = URL.createObjectURL(
        new Blob([content], { type: 'application/json;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kotobaboy-vocabulario-mobile.json';
      link.click();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      this.message.set(`${items.length} item(ns) exportado(s) para consulta offline.`);
      this.error.set('');
    } catch (error) {
      this.message.set('');
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível exportar o pacote.',
      );
    }
  }

  protected async remove(id: number): Promise<void> {
    try {
      await this.tauri.invoke('remove_vocabulary', { id });
      await this.state.refreshVocabulary();
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleDateString('pt-BR');
  }
}
