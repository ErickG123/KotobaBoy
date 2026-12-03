import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AppStateService } from '../../core/services/app-state.service';
import type {
  KnowledgeAssertion,
  KnowledgeEntity,
  KnowledgeEntityType,
  KnowledgeOrigin,
  StoryDialogSummary,
} from './models/story-context.model';
import { StoryContextService } from './services/story-context.service';

@Component({
  selector: 'app-story-context-page',
  templateUrl: './story-context.page.html',
  styleUrl: './story-context.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoryContextPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly story = inject(StoryContextService);
  protected readonly sessionId = signal('');
  protected readonly selectedGameSha256 = signal('');
  protected readonly dialogs = signal<StoryDialogSummary[]>([]);
  protected readonly entities = signal<KnowledgeEntity[]>([]);
  protected readonly assertions = signal<KnowledgeAssertion[]>([]);
  protected readonly entityType = signal<KnowledgeEntityType>('character');
  protected readonly entityName = signal('');
  protected readonly entityAliases = signal('');
  protected readonly selectedEntityId = signal(0);
  protected readonly selectedDialogId = signal(0);
  protected readonly statement = signal('');
  protected readonly origin = signal<KnowledgeOrigin>('observation');
  protected readonly query = signal('');
  protected readonly contextText = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly activeSessionDialogs = computed(() =>
    this.dialogs().filter((dialog) => dialog.sessionId === this.sessionId()),
  );
  protected readonly selectedGame = computed(
    () => this.state.games().find((game) => game.sha256 === this.selectedGameSha256()) ?? null,
  );
  protected readonly selectedAssertionDialog = computed(
    () =>
      this.activeSessionDialogs().find((dialog) => dialog.id === this.selectedDialogId()) ?? null,
  );

  async ngOnInit(): Promise<void> {
    try {
      this.sessionId.set(await this.story.sessionId());
    } catch (error) {
      this.setError(error);
    }
    const game = this.state.activeGame() ?? this.state.games()[0];
    if (game) {
      this.selectedGameSha256.set(game.sha256);
      await this.refresh();
    }
  }

  protected async setGame(event: Event): Promise<void> {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
    this.selectedEntityId.set(0);
    this.selectedDialogId.set(0);
    this.contextText.set('');
    await this.refresh();
  }

  protected setEntityType(event: Event): void {
    this.entityType.set((event.target as HTMLSelectElement).value as KnowledgeEntityType);
  }
  protected setEntityName(event: Event): void {
    this.entityName.set((event.target as HTMLInputElement).value);
  }
  protected setEntityAliases(event: Event): void {
    this.entityAliases.set((event.target as HTMLInputElement).value);
  }
  protected setEntity(event: Event): void {
    this.selectedEntityId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setDialog(event: Event): void {
    this.selectedDialogId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setStatement(event: Event): void {
    this.statement.set((event.target as HTMLTextAreaElement).value);
  }
  protected setOrigin(event: Event): void {
    this.origin.set((event.target as HTMLSelectElement).value as KnowledgeOrigin);
  }
  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected async createEntity(): Promise<void> {
    const game = this.selectedGame();
    if (!game || !this.entityName().trim()) return;
    this.busy.set(true);
    try {
      const id = await this.story.createEntity(
        game.sha256,
        this.entityType(),
        this.entityName().trim(),
        this.entityAliases()
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      );
      this.selectedEntityId.set(id);
      this.entityName.set('');
      this.entityAliases.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async createAssertion(): Promise<void> {
    const game = this.selectedGame();
    if (!game || !this.selectedEntityId() || !this.selectedDialogId() || !this.statement().trim())
      return;
    this.busy.set(true);
    try {
      await this.story.createAssertion(
        this.selectedEntityId(),
        game.sha256,
        this.selectedDialogId(),
        this.statement().trim(),
        this.origin(),
      );
      this.statement.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async retrieve(): Promise<void> {
    const game = this.selectedGame();
    if (!game || !this.selectedDialogId()) return;
    this.busy.set(true);
    try {
      this.contextText.set(
        (await this.story.retrieve(game.sha256, this.selectedDialogId(), this.query().trim())).text,
      );
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected entityNameFor(assertion: KnowledgeAssertion): string {
    return (
      this.entities().find((entity) => entity.id === assertion.entityId)?.canonicalName ??
      'Entidade removida'
    );
  }

  protected formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString('pt-BR');
  }

  private async refresh(): Promise<void> {
    const hash = this.selectedGameSha256();
    if (!hash) {
      this.dialogs.set([]);
      this.entities.set([]);
      this.assertions.set([]);
      return;
    }
    try {
      const [dialogs, entities, assertions] = await Promise.all([
        this.story.dialogs(hash),
        this.story.entities(hash),
        this.story.assertions(hash),
      ]);
      this.dialogs.set(dialogs);
      this.entities.set(entities);
      this.assertions.set(assertions);
      const current = dialogs.filter((dialog) => dialog.sessionId === this.sessionId());
      if (!current.some((dialog) => dialog.id === this.selectedDialogId()))
        this.selectedDialogId.set(current[0]?.id ?? 0);
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
