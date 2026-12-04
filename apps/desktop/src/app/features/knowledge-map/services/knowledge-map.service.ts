import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  KnowledgeEstimate,
  KnowledgeEvidenceRecord,
  LearnerProfile,
  LearningEvidence,
} from '../models/knowledge-map.model';

@Injectable({ providedIn: 'root' })
export class KnowledgeMapService {
  private readonly tauri = inject(TauriBridgeService);

  profiles(): Promise<LearnerProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }
  createProfile(profile: LearnerProfile): Promise<void> {
    return this.tauri.invoke('create_learner_profile', { profile });
  }
  deleteProfile(profileId: string): Promise<boolean> {
    return this.tauri.invoke('delete_learner_profile', { profileId });
  }
  record(evidence: LearningEvidence): Promise<boolean> {
    return this.tauri.invoke('record_learning_evidence', { evidence });
  }
  estimates(profileId: string): Promise<KnowledgeEstimate[]> {
    return this.tauri.invoke('learning_estimates', { profileId });
  }
  evidence(profileId: string): Promise<KnowledgeEvidenceRecord[]> {
    return this.tauri.invoke('list_learning_evidence', { profileId, limit: 200 });
  }
  setEvidenceExcluded(profileId: string, eventId: string, excluded: boolean): Promise<boolean> {
    return this.tauri.invoke('set_learning_evidence_excluded', {
      profileId,
      eventId,
      excluded,
    });
  }
}
