import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import type {
  AdventureEvent,
  AdventureEventType,
  AdventureProfile,
  AdventureSessionSummary,
} from './models/adventure-timeline.model';
import { AdventureTimelineService } from './services/adventure-timeline.service';
import { groupAdventureEventsBySessionAndDay } from './utils/adventure-timeline.util';
import { parseAdventureSnapshotReference } from './utils/adventure-snapshot.util';

@Component({
  selector: 'app-adventure-timeline-page',
  imports: [RouterLink, DatePipe],
  templateUrl: './adventure-timeline.page.html',
  styleUrl: './adventure-timeline.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdventureTimelinePage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly timeline = inject(AdventureTimelineService);
  protected readonly profiles = signal<AdventureProfile[]>([]);
  protected readonly selectedGameSha256 = signal('');
  protected readonly selectedProfileId = signal('');
  protected readonly sessions = signal<AdventureSessionSummary[]>([]);
  protected readonly selectedSessionId = signal('');
  protected readonly search = signal('');
  protected readonly events = signal<AdventureEvent[]>([]);
  protected readonly selectedEventId = signal('');
  protected readonly noteTitle = signal('');
  protected readonly noteText = signal('');
  protected readonly bookmarkTitle = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly hasMore = computed(() => this.events().length >= 100);
  protected readonly selectedEvent = computed(
    () => this.events().find((event) => event.eventId === this.selectedEventId()) ?? null,
  );
  protected readonly groups = computed(() => groupAdventureEventsBySessionAndDay(this.events()));

  async ngOnInit(): Promise<void> {
    try {
      this.profiles.set(await this.timeline.profiles());
      this.selectedProfileId.set(this.profiles()[0]?.id ?? '');
      await this.refreshSessions();
      await this.refresh();
    } catch (error) {
      this.setError(error);
    }
  }

  protected async setGame(event: Event): Promise<void> {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
    this.selectedSessionId.set('');
    await this.refreshSessions();
    await this.refresh();
  }

  protected setSession(event: Event): void {
    this.selectedSessionId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }

  protected setProfile(event: Event): void {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }

  protected setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected setNoteTitle(event: Event): void {
    this.noteTitle.set((event.target as HTMLInputElement).value);
  }
  protected setNoteText(event: Event): void {
    this.noteText.set((event.target as HTMLTextAreaElement).value);
  }
  protected setBookmarkTitle(event: Event): void {
    this.bookmarkTitle.set((event.target as HTMLInputElement).value);
  }

  protected async refresh(): Promise<void> {
    this.busy.set(true);
    this.events.set([]);
    this.selectedEventId.set('');
    try {
      this.events.set(
        await this.timeline.list({
          gameSha256: this.selectedGameSha256() || null,
          profileId: this.selectedProfileId() || null,
          sessionId: this.selectedSessionId() || null,
          search: this.search().trim(),
          cursor: null,
        }),
      );
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async searchNow(): Promise<void> {
    await this.refresh();
  }

  protected async loadMore(): Promise<void> {
    const last = this.events().at(-1);
    if (!last || this.busy()) return;
    this.busy.set(true);
    try {
      const page = await this.timeline.list({
        gameSha256: this.selectedGameSha256() || null,
        profileId: this.selectedProfileId() || null,
        sessionId: this.selectedSessionId() || null,
        search: this.search().trim(),
        cursor: { occurredAt: last.occurredAt, eventId: last.eventId },
      });
      this.events.update((events) => [...events, ...page]);
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected selectEvent(event: AdventureEvent): void {
    this.selectedEventId.set(this.selectedEventId() === event.eventId ? '' : event.eventId);
    this.noteTitle.set(event.title.slice(0, 100));
    this.noteText.set(this.eventDetailText(event).slice(0, 5_000));
    this.bookmarkTitle.set(event.title.slice(0, 100));
    this.notice.set('');
  }

  protected async saveNote(): Promise<void> {
    const event = this.selectedEvent();
    const profileId = this.selectedProfileId();
    if (!event || !profileId || !this.noteText().trim()) return;
    this.busy.set(true);
    try {
      const id = event.eventType === 'note' ? this.eventNumericId(event) : null;
      await this.timeline.saveNote({
        id,
        profileId,
        gameSha256: event.gameSha256,
        sessionId: event.sessionId,
        dialogId: event.dialogId,
        title: this.noteTitle().trim() || event.title.slice(0, 100),
        note: this.noteText().trim(),
      });
      this.notice.set('Anotação salva neste perfil.');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveBookmark(): Promise<void> {
    const event = this.selectedEvent();
    const profileId = this.selectedProfileId();
    if (!event || !profileId || !this.bookmarkTitle().trim()) return;
    this.busy.set(true);
    try {
      const id = event.eventType === 'bookmark' ? this.eventNumericId(event) : null;
      await this.timeline.saveBookmark({
        id,
        profileId,
        gameSha256: event.gameSha256,
        sessionId: event.sessionId,
        dialogId: event.dialogId,
        title: this.bookmarkTitle().trim(),
        contextText: event.detail || event.title,
      });
      this.notice.set('Marcador salvo neste perfil.');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeSelected(): Promise<void> {
    const event = this.selectedEvent();
    const profileId = this.selectedProfileId();
    if (!event || !profileId || !['note', 'bookmark'].includes(event.eventType)) return;
    const kind = event.eventType === 'note' ? 'anotação' : 'marcador';
    if (
      !window.confirm(
        `Remover esta ${kind} do perfil? O histórico de diálogo e o mapa de conhecimento não serão apagados.`,
      )
    )
      return;
    this.busy.set(true);
    try {
      const id = this.eventNumericId(event);
      if (event.eventType === 'note') await this.timeline.removeNote(profileId, id);
      else await this.timeline.removeBookmark(profileId, id);
      this.selectedEventId.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected canRestoreSnapshot(event: AdventureEvent): boolean {
    return (
      event.eventType === 'saveState' &&
      !!event.gameSha256 &&
      event.gameSha256 === this.state.activeRom()?.sha256 &&
      parseAdventureSnapshotReference(event.detail) !== null
    );
  }

  protected async restoreSnapshot(event: AdventureEvent): Promise<void> {
    const gameSha256 = event.gameSha256;
    const reference = parseAdventureSnapshotReference(event.detail);
    if (!gameSha256 || !reference || !this.canRestoreSnapshot(event) || this.busy()) return;
    if (
      !window.confirm(
        'Voltar a este estado salvo? O estado atual será protegido em um backup local antes da restauração.',
      )
    ) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.timeline.restoreSnapshot(gameSha256, reference);
      this.state.invalidateActiveRomSession();
      try {
        await this.timeline.recordSnapshotRestored(gameSha256, reference);
        this.notice.set('Snapshot restaurado. O estado anterior foi salvo em backup local.');
      } catch {
        this.notice.set(
          'Snapshot restaurado e estado anterior protegido; não foi possível registrar o retorno no histórico.',
        );
      }
      this.busy.set(false);
      await this.refresh();
    } catch (error) {
      this.setError(error);
      this.busy.set(false);
    }
  }

  protected eventDetailText(event: AdventureEvent): string {
    const reference = parseAdventureSnapshotReference(event.detail);
    if (!reference) return event.detail;
    return `Snapshot local do ${reference.slotId} · salvo ${this.snapshotDate(reference.savedAt)}.`;
  }

  protected export(format: 'json' | 'csv' | 'markdown'): void {
    const payload = this.events().map((event) => ({
      eventId: event.eventId,
      type: event.eventType,
      gameSha256: event.gameSha256,
      sessionId: event.sessionId,
      profileId: event.profileId,
      dialogId: event.dialogId,
      title: event.title,
      detail: event.detail,
      occurredAtUtc: new Date(event.occurredAt * 1000).toISOString(),
    }));
    const text =
      format === 'json'
        ? JSON.stringify(payload, null, 2)
        : format === 'csv'
          ? this.toCsv(payload)
          : payload
              .map(
                (event) =>
                  `## ${event.title}\n\n${event.type} · ${event.occurredAtUtc}\n\n${event.detail}\n`,
              )
              .join('\n');
    const mime =
      format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'text/markdown';
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotobaboy-timeline.${format === 'markdown' ? 'md' : format}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  protected eventLabel(type: AdventureEventType): string {
    const labels: Record<AdventureEventType, string> = {
      sessionStarted: 'Início de sessão',
      sessionEnded: 'Fim de sessão',
      dialog: 'Diálogo',
      vocabulary: 'Vocabulário',
      review: 'Revisão',
      note: 'Anotação',
      bookmark: 'Marcador',
      screenshot: 'Captura',
      saveState: 'Estado salvo',
      rewind: 'Retrocesso',
    };
    return labels[type];
  }

  protected formatTimestamp(timestamp: number): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(
      timestamp * 1000,
    );
  }

  private async refreshSessions(): Promise<void> {
    try {
      this.sessions.set(await this.timeline.sessions(this.selectedGameSha256() || null));
    } catch (error) {
      this.setError(error);
    }
  }

  private eventNumericId(event: AdventureEvent): number {
    const value = Number(event.eventId.split(':')[1]);
    return Number.isSafeInteger(value) ? value : 0;
  }

  private toCsv(rows: Array<Record<string, string | number | null>>): string {
    const fields = [
      'eventId',
      'type',
      'gameSha256',
      'sessionId',
      'profileId',
      'dialogId',
      'title',
      'detail',
      'occurredAtUtc',
    ];
    const escape = (value: string | number | null | undefined): string =>
      `"${String(value ?? '').replaceAll('"', '""')}"`;
    return [
      fields.join(','),
      ...rows.map((row) => fields.map((field) => escape(row[field] ?? '')).join(',')),
    ].join('\r\n');
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }

  private snapshotDate(savedAt: string): string {
    const timestamp = Number(BigInt(savedAt) / 1_000_000n);
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(
      timestamp,
    );
  }
}
