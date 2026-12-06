import { Injectable, inject, signal } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  KnowledgeEstimate,
  KnowledgeEvidenceRecord,
  KnowledgeProfileArchive,
  LearnerProfile,
  LearningProfileSettings,
  LearningEvidence,
} from '../models/knowledge-map.model';

const ACTIVE_PROFILE_KEY = 'kotobaboy.learning.active-profile.v1';

function readActiveProfileId(): string {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY) ?? '';
  } catch {
    return '';
  }
}

@Injectable({ providedIn: 'root' })
export class KnowledgeMapService {
  private readonly tauri = inject(TauriBridgeService);
  readonly activeProfileId = signal(readActiveProfileId());

  setActiveProfileId(profileId: string): void {
    this.activeProfileId.set(profileId);
    try {
      if (profileId) localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
      else localStorage.removeItem(ACTIVE_PROFILE_KEY);
    } catch {
      // Keep the in-memory selection if local preferences are unavailable.
    }
  }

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
  exportProfile(profileId: string): Promise<KnowledgeProfileArchive> {
    return this.tauri.invoke('export_knowledge_profile', { profileId });
  }
  importProfile(archive: KnowledgeProfileArchive): Promise<number> {
    return this.tauri.invoke('import_knowledge_profile', { archive });
  }
  profileSettings(profileId: string): Promise<LearningProfileSettings> {
    return this.tauri.invoke('learning_profile_settings', { profileId });
  }
  setProfileSettings(profileId: string, settings: LearningProfileSettings): Promise<void> {
    return this.tauri.invoke('set_learning_profile_settings', { profileId, settings });
  }
  setEvidenceExcluded(profileId: string, eventId: string, excluded: boolean): Promise<boolean> {
    return this.tauri.invoke('set_learning_evidence_excluded', {
      profileId,
      eventId,
      excluded,
    });
  }
}
