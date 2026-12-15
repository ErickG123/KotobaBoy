import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { StudyProfile } from '../models/study-profile.model';
import type {
  MobileStudyMergeCardInput,
  MobileStudyMergeEventInput,
  MobileStudyMergeResult,
  StudyCard,
  StudyCardInput,
  StudyCorrectedSource,
  StudyAttempt,
  StudyAttemptInput,
  StudyExerciseToken,
  StudyGlossaryEntry,
  StudyGrade,
  StudySchedule,
} from '../models/study-card.model';

@Injectable({ providedIn: 'root' })
export class StudyService {
  private readonly tauri = inject(TauriBridgeService);

  profiles(): Promise<StudyProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  createProfile(profile: StudyProfile): Promise<void> {
    return this.tauri.invoke('create_learner_profile', { profile });
  }

  saveCard(card: StudyCardInput): Promise<number> {
    return this.tauri.invoke('save_study_card', { card });
  }

  importCards(cards: StudyCardInput[]): Promise<number> {
    return this.tauri.invoke('import_study_cards', { cards });
  }

  mergeMobileBackup(
    profileId: string,
    cards: MobileStudyMergeCardInput[],
    events: MobileStudyMergeEventInput[],
  ): Promise<MobileStudyMergeResult> {
    return this.tauri.invoke('merge_mobile_study_backup', { profileId, cards, events });
  }

  dueCards(profileId: string, now: number): Promise<StudyCard[]> {
    return this.tauri.invoke('list_due_study_cards', { profileId, now, limit: 100 });
  }

  allCards(profileId: string): Promise<StudyCard[]> {
    return this.tauri.invoke('list_study_cards', { profileId, limit: 5_000 });
  }

  setCardSuspended(profileId: string, cardId: number, suspended: boolean): Promise<boolean> {
    return this.tauri.invoke('set_study_card_suspended', {
      profileId,
      cardId,
      suspended,
      changedAt: Math.floor(Date.now() / 1000),
    });
  }

  setCardArchived(profileId: string, cardId: number, archived: boolean): Promise<boolean> {
    return this.tauri.invoke('set_study_card_archived', {
      profileId,
      cardId,
      archived,
      changedAt: Math.floor(Date.now() / 1000),
    });
  }

  correctedSources(): Promise<StudyCorrectedSource[]> {
    return this.tauri.invoke('list_corrected_study_sources', { limit: 100 });
  }

  analyzeJapanese(text: string): Promise<StudyExerciseToken[]> {
    return this.tauri.invoke('analyze_japanese', { text });
  }

  glossary(gameSha256: string): Promise<StudyGlossaryEntry[]> {
    return this.tauri.invoke('list_glossary', { gameSha256 });
  }

  review(
    profileId: string,
    cardId: number,
    grade: StudyGrade,
    reviewedAt: number,
  ): Promise<StudySchedule> {
    return this.tauri.invoke('review_study_card', { profileId, cardId, grade, reviewedAt });
  }

  recordAttempt(attempt: StudyAttemptInput): Promise<boolean> {
    return this.tauri.invoke('record_study_attempt', { attempt });
  }

  attempts(profileId: string, limit = 20): Promise<StudyAttempt[]> {
    return this.tauri.invoke('list_study_attempts', { profileId, limit });
  }
}
