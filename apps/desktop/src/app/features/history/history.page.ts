import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { DialogRecord } from './models/dialog.model';
import { AppStateService } from '../../core/services/app-state.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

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
  private readonly edits = signal<Record<number, string>>({});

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

  protected selectGame(event: Event): void {
    this.selectedGame.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }

  protected async refresh(): Promise<void> {
    const sha = this.selectedGame();
    if (!sha || !this.tauri.isDesktop) return;
    try {
      this.dialogs.set(
        await this.tauri.invoke<DialogRecord[]>('list_dialogs', { gameSha256: sha }),
      );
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

  protected formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString('pt-BR');
  }
}
