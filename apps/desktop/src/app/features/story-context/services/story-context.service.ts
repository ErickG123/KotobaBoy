import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  ContextBundle,
  KnowledgeAssertion,
  KnowledgeAssertionRevision,
  KnowledgeEntity,
  KnowledgeEntityType,
  KnowledgeOrigin,
  SpeakerProfile,
  SpeakerProfileDraft,
  DialogSpeakerAssignment,
  DialogSpeakerAssignmentHistory,
  KnowledgeAssertionConflict,
  StoryDialogSummary,
  StoryLearnerProfile,
} from '../models/story-context.model';

@Injectable({ providedIn: 'root' })
export class StoryContextService {
  private readonly tauri = inject(TauriBridgeService);

  sessionId(): Promise<string> {
    return this.tauri.invoke('current_app_session');
  }
  profiles(): Promise<StoryLearnerProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }
  dialogs(gameSha256: string): Promise<StoryDialogSummary[]> {
    return this.tauri.invoke('list_dialogs', { gameSha256 });
  }
  entities(gameSha256: string, profileId = 'default'): Promise<KnowledgeEntity[]> {
    return this.tauri.invoke('list_knowledge_entities', { gameSha256, profileId });
  }
  assertions(gameSha256: string, profileId = 'default'): Promise<KnowledgeAssertion[]> {
    return this.tauri.invoke('list_knowledge_assertions', { gameSha256, profileId });
  }
  speakerProfiles(gameSha256: string, profileId = 'default'): Promise<SpeakerProfile[]> {
    return this.tauri.invoke('list_speaker_profiles', { gameSha256, profileId });
  }
  saveSpeakerProfile(
    gameSha256: string,
    profile: SpeakerProfileDraft,
    profileId = 'default',
  ): Promise<number> {
    return this.tauri.invoke('save_speaker_profile', { gameSha256, draft: profile, profileId });
  }
  speakerAssignments(
    gameSha256: string,
    profileId = 'default',
  ): Promise<DialogSpeakerAssignment[]> {
    return this.tauri.invoke('list_dialog_speaker_assignments', { gameSha256, profileId });
  }
  assignSpeaker(
    gameSha256: string,
    dialogId: number,
    speakerProfileId: number | null,
    profileId = 'default',
  ): Promise<void> {
    return this.tauri.invoke('assign_dialog_speaker', {
      gameSha256,
      dialogId,
      speakerProfileId,
      profileId,
    });
  }
  assertionRevisions(
    gameSha256: string,
    assertionId: number,
  ): Promise<KnowledgeAssertionRevision[]> {
    return this.tauri.invoke('list_knowledge_assertion_revisions', { gameSha256, assertionId });
  }
  createEntity(
    gameSha256: string,
    entityType: KnowledgeEntityType,
    canonicalName: string,
    aliases: string[],
    profileId = 'default',
  ): Promise<number> {
    return this.tauri.invoke('save_knowledge_entity', {
      gameSha256,
      entityType,
      canonicalName,
      aliases,
      profileId,
    });
  }
  createAssertion(
    entityId: number,
    gameSha256: string,
    dialogId: number,
    statement: string,
    origin: KnowledgeOrigin,
    profileId = 'default',
  ): Promise<number> {
    return this.tauri.invoke('save_knowledge_assertion', {
      entityId,
      gameSha256,
      dialogId,
      statement,
      origin,
      profileId,
    });
  }
  reviseAssertion(
    gameSha256: string,
    assertionId: number,
    statement: string,
    origin: KnowledgeOrigin,
  ): Promise<void> {
    return this.tauri.invoke('revise_knowledge_assertion', {
      gameSha256,
      assertionId,
      statement,
      origin,
    });
  }
  archiveAssertion(gameSha256: string, assertionId: number): Promise<void> {
    return this.tauri.invoke('archive_knowledge_assertion', { gameSha256, assertionId });
  }
  restoreAssertionRevision(
    gameSha256: string,
    assertionId: number,
    revisionId: number,
  ): Promise<void> {
    return this.tauri.invoke('restore_knowledge_assertion_revision', {
      gameSha256,
      assertionId,
      revisionId,
    });
  }
  retrieve(
    gameSha256: string,
    cursorDialogId: number,
    query: string,
    includeAllSessions = false,
    profileId = 'default',
    currentBranchOnly = false,
  ): Promise<ContextBundle> {
    return this.tauri.invoke('retrieve_story_context', {
      gameSha256,
      cursorDialogId,
      query,
      includeAllSessions,
      profileId,
      currentBranchOnly,
    });
  }
  mergeEntities(gameSha256: string, sourceEntityId: number, targetEntityId: number): Promise<void> {
    return this.tauri.invoke('merge_knowledge_entities', {
      gameSha256,
      sourceEntityId,
      targetEntityId,
    });
  }
  splitEntity(
    gameSha256: string,
    sourceEntityId: number,
    newEntityType: KnowledgeEntityType,
    newCanonicalName: string,
    newAliases: string[],
    assertionIds: number[],
  ): Promise<number> {
    return this.tauri.invoke('split_knowledge_entity', {
      gameSha256,
      sourceEntityId,
      newEntityType,
      newCanonicalName,
      newAliases,
      assertionIds,
    });
  }
  assertionConflicts(
    gameSha256: string,
    profileId = 'default',
  ): Promise<KnowledgeAssertionConflict[]> {
    return this.tauri.invoke('list_knowledge_assertion_conflicts', { gameSha256, profileId });
  }
  flagAssertionConflict(
    gameSha256: string,
    assertionAId: number,
    assertionBId: number,
    profileId = 'default',
  ): Promise<number> {
    return this.tauri.invoke('flag_knowledge_assertion_conflict', {
      gameSha256,
      assertionAId,
      assertionBId,
      profileId,
    });
  }
  resolveAssertionConflict(
    gameSha256: string,
    conflictId: number,
    winningAssertionId: number | null,
    archiveLoser: boolean,
    resolutionNote: string,
  ): Promise<void> {
    return this.tauri.invoke('resolve_knowledge_assertion_conflict', {
      gameSha256,
      conflictId,
      winningAssertionId,
      archiveLoser,
      resolutionNote,
    });
  }
  speakerAssignmentHistory(
    gameSha256: string,
    dialogId?: number,
    profileId = 'default',
  ): Promise<DialogSpeakerAssignmentHistory[]> {
    return this.tauri.invoke('list_dialog_speaker_assignment_history', {
      gameSha256,
      dialogId: dialogId ?? null,
      profileId,
    });
  }
}
