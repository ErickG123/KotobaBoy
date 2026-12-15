import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import type {
  KnowledgeAssertion,
  KnowledgeAssertionRevision,
  KnowledgeEntity,
  KnowledgeEntityType,
  KnowledgeOrigin,
  SpeakerProfile,
  DialogSpeakerAssignment,
  DialogSpeakerAssignmentHistory,
  KnowledgeAssertionConflict,
  StoryDialogSummary,
  StoryLearnerProfile,
} from './models/story-context.model';
import { StoryContextService } from './services/story-context.service';

@Component({
  selector: 'app-story-context-page',
  imports: [RouterLink],
  templateUrl: './story-context.page.html',
  styleUrl: './story-context.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoryContextPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly story = inject(StoryContextService);
  protected readonly sessionId = signal('');
  protected readonly selectedGameSha256 = signal('');
  protected readonly profiles = signal<StoryLearnerProfile[]>([]);
  protected readonly selectedProfileId = signal('default');
  protected readonly currentBranchOnly = signal(false);
  protected readonly dialogs = signal<StoryDialogSummary[]>([]);
  protected readonly entities = signal<KnowledgeEntity[]>([]);
  protected readonly assertions = signal<KnowledgeAssertion[]>([]);
  protected readonly speakerProfiles = signal<SpeakerProfile[]>([]);
  protected readonly speakerAssignments = signal<DialogSpeakerAssignment[]>([]);
  protected readonly speakerHistory = signal<DialogSpeakerAssignmentHistory[]>([]);
  protected readonly conflicts = signal<KnowledgeAssertionConflict[]>([]);
  protected readonly mergeSourceId = signal(0);
  protected readonly mergeTargetId = signal(0);
  protected readonly splitSourceId = signal(0);
  protected readonly splitName = signal('');
  protected readonly splitAliases = signal('');
  protected readonly splitType = signal<KnowledgeEntityType>('character');
  protected readonly conflictAssertionAId = signal(0);
  protected readonly conflictAssertionBId = signal(0);
  protected readonly conflictResolutionNote = signal('');
  protected readonly includeAllSessions = signal(false);
  protected readonly speakerEntityId = signal(0);
  protected readonly speakerPronouns = signal('');
  protected readonly speakerHonorifics = signal('');
  protected readonly speakerFormality = signal('');
  protected readonly speakerContractions = signal('');
  protected readonly speakerDialect = signal('');
  protected readonly speakerExpressions = signal('');
  protected readonly selectedSpeakerProfileId = signal(0);
  protected readonly assertionRevisions = signal<KnowledgeAssertionRevision[]>([]);
  protected readonly editingAssertionId = signal(0);
  protected readonly assertionDraft = signal('');
  protected readonly assertionDraftOrigin = signal<KnowledgeOrigin>('observation');
  protected readonly revisionAssertionId = signal(0);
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
  protected readonly characterEntities = computed(() =>
    this.entities().filter((entity) => entity.entityType === 'character'),
  );

  async ngOnInit(): Promise<void> {
    try {
      const [sessionId, profiles] = await Promise.all([
        this.story.sessionId(),
        this.story.profiles().catch(() => []),
      ]);
      this.sessionId.set(sessionId);
      this.profiles.set(profiles);
      if (profiles.length > 0) {
        this.selectedProfileId.set(profiles[0].id);
      }
    } catch (error) {
      this.setError(error);
    }
    const requestedHash = this.route.snapshot.queryParamMap.get('gameSha256');
    const game =
      this.state.games().find((candidate) => candidate.sha256 === requestedHash) ??
      this.state.activeGame() ??
      this.state.games()[0];
    if (game) {
      this.selectedGameSha256.set(game.sha256);
      await this.refresh();
    }
  }

  protected async setProfile(event: Event): Promise<void> {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value || 'default');
    this.selectedEntityId.set(0);
    this.contextText.set('');
    this.selectedSpeakerProfileId.set(0);
    await this.refresh();
  }

  protected setCurrentBranchOnly(event: Event): void {
    this.currentBranchOnly.set((event.target as HTMLInputElement).checked);
  }

  protected async setGame(event: Event): Promise<void> {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
    this.selectedEntityId.set(0);
    this.selectedDialogId.set(0);
    this.contextText.set('');
    this.selectedSpeakerProfileId.set(0);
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
  protected setSpeakerEntity(event: Event): void {
    const entityId = Number((event.target as HTMLSelectElement).value);
    const existing = this.speakerProfiles().find((profile) => profile.entityId === entityId);
    this.speakerEntityId.set(entityId);
    this.speakerPronouns.set(existing?.pronouns ?? '');
    this.speakerHonorifics.set(existing?.honorifics ?? '');
    this.speakerFormality.set(existing?.formality ?? '');
    this.speakerContractions.set(existing?.contractions ?? '');
    this.speakerDialect.set(existing?.dialect ?? '');
    this.speakerExpressions.set(existing?.recurringExpressions.join('\n') ?? '');
  }
  protected setSpeakerPronouns(event: Event): void {
    this.speakerPronouns.set((event.target as HTMLInputElement).value);
  }
  protected setSpeakerHonorifics(event: Event): void {
    this.speakerHonorifics.set((event.target as HTMLInputElement).value);
  }
  protected setSpeakerFormality(event: Event): void {
    this.speakerFormality.set((event.target as HTMLInputElement).value);
  }
  protected setSpeakerContractions(event: Event): void {
    this.speakerContractions.set((event.target as HTMLInputElement).value);
  }
  protected setSpeakerDialect(event: Event): void {
    this.speakerDialect.set((event.target as HTMLInputElement).value);
  }
  protected setSpeakerExpressions(event: Event): void {
    this.speakerExpressions.set((event.target as HTMLTextAreaElement).value);
  }
  protected setSpeakerProfile(event: Event): void {
    this.selectedSpeakerProfileId.set(Number((event.target as HTMLSelectElement).value));
  }

  protected async saveSpeakerProfile(): Promise<void> {
    const game = this.selectedGame();
    const entityId = this.speakerEntityId();
    if (!game || !entityId) return;
    this.busy.set(true);
    try {
      await this.story.saveSpeakerProfile(
        game.sha256,
        {
          entityId,
          pronouns: this.speakerPronouns().trim() || null,
          honorifics: this.speakerHonorifics().trim() || null,
          formality: this.speakerFormality().trim() || null,
          contractions: this.speakerContractions().trim() || null,
          dialect: this.speakerDialect().trim() || null,
          recurringExpressions: this.speakerExpressions()
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 32),
        },
        this.selectedProfileId(),
      );
      this.speakerPronouns.set('');
      this.speakerHonorifics.set('');
      this.speakerFormality.set('');
      this.speakerContractions.set('');
      this.speakerDialect.set('');
      this.speakerExpressions.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async assignSpeaker(): Promise<void> {
    const game = this.selectedGame();
    const dialogId = this.selectedDialogId();
    if (!game || !dialogId) return;
    this.busy.set(true);
    try {
      await this.story.assignSpeaker(
        game.sha256,
        dialogId,
        this.selectedSpeakerProfileId() || null,
        this.selectedProfileId(),
      );
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected speakerName(profileId: number): string {
    const profile = this.speakerProfiles().find((item) => item.id === profileId);
    return (
      this.characterEntities().find((entity) => entity.id === profile?.entityId)?.canonicalName ??
      'Personagem removido'
    );
  }
  protected assignedSpeaker(dialogId: number): string {
    const profileId = this.speakerAssignments().find(
      (item) => item.dialogId === dialogId,
    )?.speakerProfileId;
    return profileId ? this.speakerName(profileId) : 'Falante não identificado';
  }
  protected setDialog(event: Event): void {
    const dialogId = Number((event.target as HTMLSelectElement).value);
    this.selectedDialogId.set(dialogId);
    const assigned = this.speakerAssignments().find(
      (item) => item.dialogId === dialogId,
    )?.speakerProfileId;
    this.selectedSpeakerProfileId.set(assigned ?? 0);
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
  protected setAssertionDraft(event: Event): void {
    this.assertionDraft.set((event.target as HTMLTextAreaElement).value);
  }
  protected setAssertionDraftOrigin(event: Event): void {
    this.assertionDraftOrigin.set((event.target as HTMLSelectElement).value as KnowledgeOrigin);
  }

  protected beginEdit(assertion: KnowledgeAssertion): void {
    this.editingAssertionId.set(assertion.id);
    this.assertionDraft.set(assertion.statement);
    this.assertionDraftOrigin.set(assertion.origin);
  }

  protected cancelEdit(): void {
    this.editingAssertionId.set(0);
    this.assertionDraft.set('');
  }

  protected async saveAssertionEdit(assertion: KnowledgeAssertion): Promise<void> {
    const game = this.selectedGame();
    const statement = this.assertionDraft().trim();
    if (!game || !statement || statement.length > 1_000) return;
    this.busy.set(true);
    try {
      await this.story.reviseAssertion(
        game.sha256,
        assertion.id,
        statement,
        this.assertionDraftOrigin(),
      );
      this.cancelEdit();
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async archiveAssertion(assertion: KnowledgeAssertion): Promise<void> {
    const game = this.selectedGame();
    if (!game || assertion.deletedAt !== null) return;
    if (!window.confirm('Arquivar esta afirmação? O histórico permitirá restaurá-la.')) return;
    this.busy.set(true);
    try {
      await this.story.archiveAssertion(game.sha256, assertion.id);
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async showAssertionHistory(assertion: KnowledgeAssertion): Promise<void> {
    const game = this.selectedGame();
    if (!game) return;
    this.revisionAssertionId.set(assertion.id);
    this.busy.set(true);
    try {
      this.assertionRevisions.set(await this.story.assertionRevisions(game.sha256, assertion.id));
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async restoreAssertionRevision(
    assertion: KnowledgeAssertion,
    revision: KnowledgeAssertionRevision,
  ): Promise<void> {
    const game = this.selectedGame();
    if (!game) return;
    this.busy.set(true);
    try {
      await this.story.restoreAssertionRevision(game.sha256, assertion.id, revision.id);
      this.revisionAssertionId.set(0);
      this.assertionRevisions.set([]);
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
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
        this.selectedProfileId(),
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
        this.selectedProfileId(),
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
        (
          await this.story.retrieve(
            game.sha256,
            this.selectedDialogId(),
            this.query().trim(),
            this.includeAllSessions(),
            this.selectedProfileId(),
            this.currentBranchOnly(),
          )
        ).text,
      );
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected setIncludeAllSessions(event: Event): void {
    this.includeAllSessions.set((event.target as HTMLInputElement).checked);
  }
  protected setMergeSourceId(event: Event): void {
    this.mergeSourceId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setMergeTargetId(event: Event): void {
    this.mergeTargetId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setSplitSourceId(event: Event): void {
    this.splitSourceId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setSplitType(event: Event): void {
    this.splitType.set((event.target as HTMLSelectElement).value as KnowledgeEntityType);
  }
  protected setSplitName(event: Event): void {
    this.splitName.set((event.target as HTMLInputElement).value);
  }
  protected setSplitAliases(event: Event): void {
    this.splitAliases.set((event.target as HTMLInputElement).value);
  }
  protected setConflictAssertionAId(event: Event): void {
    this.conflictAssertionAId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setConflictAssertionBId(event: Event): void {
    this.conflictAssertionBId.set(Number((event.target as HTMLSelectElement).value));
  }
  protected setConflictResolutionNote(event: Event): void {
    this.conflictResolutionNote.set((event.target as HTMLInputElement).value);
  }

  protected async mergeEntities(): Promise<void> {
    const game = this.selectedGame();
    const src = this.mergeSourceId();
    const tgt = this.mergeTargetId();
    if (!game || !src || !tgt || src === tgt) return;
    if (!window.confirm('Mesclar a entidade de origem na entidade de destino?')) return;
    this.busy.set(true);
    try {
      await this.story.mergeEntities(game.sha256, src, tgt);
      this.mergeSourceId.set(0);
      this.mergeTargetId.set(0);
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async splitEntity(): Promise<void> {
    const game = this.selectedGame();
    const src = this.splitSourceId();
    const name = this.splitName().trim();
    if (!game || !src || !name) return;
    this.busy.set(true);
    try {
      await this.story.splitEntity(
        game.sha256,
        src,
        this.splitType(),
        name,
        this.splitAliases()
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        [],
      );
      this.splitName.set('');
      this.splitAliases.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async flagConflict(): Promise<void> {
    const game = this.selectedGame();
    const a = this.conflictAssertionAId();
    const b = this.conflictAssertionBId();
    if (!game || !a || !b || a === b) return;
    this.busy.set(true);
    try {
      await this.story.flagAssertionConflict(game.sha256, a, b, this.selectedProfileId());
      this.conflictAssertionAId.set(0);
      this.conflictAssertionBId.set(0);
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async resolveConflict(
    conflict: KnowledgeAssertionConflict,
    winningAssertionId: number | null,
    archiveLoser: boolean,
  ): Promise<void> {
    const game = this.selectedGame();
    if (!game) return;
    this.busy.set(true);
    try {
      await this.story.resolveAssertionConflict(
        game.sha256,
        conflict.id,
        winningAssertionId,
        archiveLoser,
        this.conflictResolutionNote().trim(),
      );
      this.conflictResolutionNote.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected assertionLabel(assertionId: number): string {
    const item = this.assertions().find((entry) => entry.id === assertionId);
    return item ? `#${item.id} · ${item.statement.slice(0, 60)}` : `Afirmação #${assertionId}`;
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
      this.speakerProfiles.set([]);
      this.speakerAssignments.set([]);
      return;
    }
    try {
      const profileId = this.selectedProfileId();
      const [dialogs, entities, assertions] = await Promise.all([
        this.story.dialogs(hash),
        this.story.entities(hash, profileId),
        this.story.assertions(hash, profileId),
      ]);
      this.dialogs.set(dialogs);
      this.entities.set(entities);
      this.assertions.set(assertions);
      const [profiles, assignments, history, conflicts] = await Promise.all([
        this.story.speakerProfiles(hash, profileId),
        this.story.speakerAssignments(hash, profileId),
        this.story.speakerAssignmentHistory(hash, undefined, profileId),
        this.story.assertionConflicts(hash, profileId),
      ]);
      this.speakerProfiles.set(profiles);
      this.speakerAssignments.set(assignments);
      this.speakerHistory.set(history);
      this.conflicts.set(conflicts);
      const current = dialogs.filter((dialog) => dialog.sessionId === this.sessionId());
      if (!current.some((dialog) => dialog.id === this.selectedDialogId()))
        this.selectedDialogId.set(current[0]?.id ?? 0);
      const assignedSpeakerId = this.speakerAssignments().find(
        (item) => item.dialogId === this.selectedDialogId(),
      )?.speakerProfileId;
      this.selectedSpeakerProfileId.set(assignedSpeakerId ?? 0);
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
