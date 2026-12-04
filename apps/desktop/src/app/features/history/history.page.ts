import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { DialogRecord, TranslationMemorySuggestion } from './models/dialog.model';
import { findTranslationMemorySuggestions } from './utils/translation-memory.util';
import { AppStateService } from '../../core/services/app-state.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import { createMobileHistoryPackage } from './mobile-history-export.util';

@Component({
  selector: 'app-history-page',
  imports: [KbIconComponent, KbBadgeComponent, KbEmptyStateComponent, KbSectionHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './history.page.html',
  styleUrl: './history.page.scss',
})
export class HistoryPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly tauri = inject(TauriBridgeService);
  private readonly route = inject(ActivatedRoute);

  protected readonly selectedGame = signal('');
  protected readonly dialogs = signal<DialogRecord[]>([]);
  protected readonly query = signal('');
  protected readonly focusedDialogId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly exportMessage = signal('');
  protected readonly mobileSelectedIds = signal<number[]>([]);
  private readonly edits = signal<Record<number, string>>({});
  protected readonly translationSuggestions = signal<Record<number, TranslationMemorySuggestion[]>>(
    {},
  );
  private readonly translationDrafts = signal<
    Record<
      number,
      { context: string; naturalText: string; literalText: string; explanationText: string }
    >
  >({});

  protected readonly filteredDialogs = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.dialogs();
    return this.dialogs().filter((d) => {
      const text = (d.correctedText ?? d.rawText).toLowerCase();
      const raw = d.rawText.toLowerCase();
      const tr = d.translations.some((t) => t.translatedText.toLowerCase().includes(q));
      return text.includes(q) || raw.includes(q) || tr;
    });
  });

  async ngOnInit(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    await this.state.refreshLibrary();
    const games = this.state.games();
    if (games.length) {
      const queryGame = this.route.snapshot.queryParamMap.get('gameSha256');
      const selectedGame = games.some((game) => game.sha256 === queryGame)
        ? (queryGame ?? '')
        : (this.state.activeRom()?.sha256 ?? games[0]?.sha256 ?? '');
      this.selectedGame.set(selectedGame);
      const requestedDialogId = Number(this.route.snapshot.queryParamMap.get('dialogId'));
      this.focusedDialogId.set(
        Number.isSafeInteger(requestedDialogId) && requestedDialogId > 0 ? requestedDialogId : null,
      );
      await this.refresh();
      const focused = this.focusedDialogId();
      if (focused && this.dialogs().some((dialog) => dialog.id === focused)) {
        requestAnimationFrame(() =>
          document
            .getElementById(`dialog-${focused}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
        );
      }
    }
  }

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected isSelectedForMobile(id: number): boolean {
    return this.mobileSelectedIds().includes(id);
  }

  protected toggleMobileSelection(id: number, event: Event): void {
    const selected = (event.target as HTMLInputElement).checked;
    this.mobileSelectedIds.update((current) =>
      selected
        ? current.includes(id)
          ? current
          : [...current, id]
        : current.filter((selectedId) => selectedId !== id),
    );
    this.exportMessage.set('');
  }

  protected exportSelectedForMobile(): void {
    const selectedIds = new Set(this.mobileSelectedIds());
    const selected = this.dialogs()
      .filter((dialog) => selectedIds.has(dialog.id))
      .map((dialog) => ({
        rawText: dialog.rawText,
        correctedText: this.correctionFor(dialog),
      }));
    try {
      const content = createMobileHistoryPackage(selected, new Date());
      const url = URL.createObjectURL(
        new Blob([content], { type: 'application/json;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kotobaboy-historico-selecionado-mobile.json';
      link.click();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      this.exportMessage.set(`${selected.length} diálogo(s) selecionado(s) exportado(s).`);
      this.error.set('');
    } catch (error) {
      this.exportMessage.set('');
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível exportar o pacote.',
      );
    }
  }

  protected selectGame(event: Event): void {
    this.selectedGame.set((event.target as HTMLSelectElement).value);
    this.mobileSelectedIds.set([]);
    void this.refresh();
  }

  protected async refresh(): Promise<void> {
    const sha = this.selectedGame();
    if (!sha || !this.tauri.isDesktop) return;
    try {
      const dialogs = await this.tauri.invoke<DialogRecord[]>('list_dialogs', { gameSha256: sha });
      this.dialogs.set(dialogs);
      const dialogIds = new Set(dialogs.map((dialog) => dialog.id));
      this.mobileSelectedIds.update((selected) => selected.filter((id) => dialogIds.has(id)));
      this.edits.set({});
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected correctionFor(dialog: Pick<DialogRecord, 'id' | 'rawText' | 'correctedText'>): string {
    return this.edits()[dialog.id] ?? dialog.correctedText ?? dialog.rawText;
  }

  protected updateCorrection(id: number, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.edits.update((current) => ({ ...current, [id]: value }));
  }

  protected async saveCorrection(
    dialog: Pick<DialogRecord, 'id' | 'rawText' | 'correctedText'>,
  ): Promise<void> {
    try {
      await this.tauri.invoke('correct_dialog', {
        id: dialog.id,
        correctedText: this.correctionFor(dialog),
      });
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async removeDialog(id: number): Promise<void> {
    if (!window.confirm('Apagar este diálogo, tradução e recorte local?')) return;
    try {
      await this.tauri.invoke('remove_dialog', { id });
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected hasSearchedSuggestions(dialog: DialogRecord): boolean {
    return Object.hasOwn(this.translationSuggestions(), dialog.id);
  }
  protected suggestionsFor(dialog: DialogRecord): TranslationMemorySuggestion[] {
    return this.translationSuggestions()[dialog.id] ?? [];
  }

  protected suggestSimilarTranslations(dialog: DialogRecord): void {
    const sourceText = dialog.correctedText ?? dialog.rawText;
    const suggestions = findTranslationMemorySuggestions(sourceText, this.dialogs(), dialog.id);
    this.translationSuggestions.update((current) => ({ ...current, [dialog.id]: suggestions }));
  }
  protected translationDraftFor(dialog: DialogRecord): {
    context: string;
    naturalText: string;
    literalText: string;
    explanationText: string;
  } {
    const saved = this.translationDrafts()[dialog.id];
    if (saved) return saved;
    const revision = dialog.translationRevisions[0];
    const translation = dialog.translations[0];
    return {
      context: revision?.context ?? translation?.context ?? '',
      naturalText: revision?.naturalText ?? translation?.translatedText ?? '',
      literalText: revision?.literalText ?? '',
      explanationText: revision?.explanationText ?? '',
    };
  }

  protected updateTranslationDraft(
    dialogId: number,
    key: 'context' | 'naturalText' | 'literalText' | 'explanationText',
    event: Event,
  ): void {
    const value = (event.target as HTMLTextAreaElement | HTMLInputElement).value;
    const current = this.translationDrafts()[dialogId] ?? {
      context: '',
      naturalText: '',
      literalText: '',
      explanationText: '',
    };
    this.translationDrafts.update((drafts) => ({
      ...drafts,
      [dialogId]: { ...current, [key]: value },
    }));
  }

  protected async saveTranslationReview(dialog: DialogRecord): Promise<void> {
    const draft = this.translationDraftFor(dialog);
    try {
      await this.tauri.invoke('save_translation_revision', {
        dialogId: dialog.id,
        revision: {
          context: draft.context,
          naturalText: draft.naturalText,
          literalText: draft.literalText.trim() ? draft.literalText : null,
          explanationText: draft.explanationText.trim() ? draft.explanationText : null,
        },
      });
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async restoreTranslationReview(
    dialog: DialogRecord,
    revisionId: number,
  ): Promise<void> {
    if (
      !window.confirm('Restaurar esta revisão como uma nova versão? O histórico será preservado.')
    ) {
      return;
    }
    try {
      await this.tauri.invoke('restore_translation_revision', {
        dialogId: dialog.id,
        revisionId,
      });
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }
  protected formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString('pt-BR');
  }
}
