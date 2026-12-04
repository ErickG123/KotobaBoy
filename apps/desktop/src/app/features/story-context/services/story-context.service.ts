import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  ContextBundle,
  KnowledgeAssertion,
  KnowledgeAssertionRevision,
  KnowledgeEntity,
  KnowledgeEntityType,
  KnowledgeOrigin,
  StoryDialogSummary,
} from '../models/story-context.model';

@Injectable({ providedIn: 'root' })
export class StoryContextService {
  private readonly tauri = inject(TauriBridgeService);

  sessionId(): Promise<string> {
    return this.tauri.invoke('current_app_session');
  }
  dialogs(gameSha256: string): Promise<StoryDialogSummary[]> {
    return this.tauri.invoke('list_dialogs', { gameSha256 });
  }
  entities(gameSha256: string): Promise<KnowledgeEntity[]> {
    return this.tauri.invoke('list_knowledge_entities', { gameSha256 });
  }
  assertions(gameSha256: string): Promise<KnowledgeAssertion[]> {
    return this.tauri.invoke('list_knowledge_assertions', { gameSha256 });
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
  ): Promise<number> {
    return this.tauri.invoke('save_knowledge_entity', {
      gameSha256,
      entityType,
      canonicalName,
      aliases,
    });
  }
  createAssertion(
    entityId: number,
    gameSha256: string,
    dialogId: number,
    statement: string,
    origin: KnowledgeOrigin,
  ): Promise<number> {
    return this.tauri.invoke('save_knowledge_assertion', {
      entityId,
      gameSha256,
      dialogId,
      statement,
      origin,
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
  retrieve(gameSha256: string, cursorDialogId: number, query: string): Promise<ContextBundle> {
    return this.tauri.invoke('retrieve_story_context', { gameSha256, cursorDialogId, query });
  }
}
