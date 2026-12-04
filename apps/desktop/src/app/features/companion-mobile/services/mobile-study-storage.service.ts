import { Injectable } from '@angular/core';
import type { StudyGrade } from '../../study/public-api';
import type {
  MobileHistoryItem,
  MobileStudyState,
  MobileVocabularyItem,
} from '../models/mobile-study.model';
import {
  mergeMobileCards,
  mergeMobileStudyStates,
  importMobileHistory,
  importMobileVocabulary,
  reviewMobileCard,
} from '../utils/mobile-study-merge.util';
import {
  createEmptyMobileStudyState,
  parseMobileStudyState,
  serializeMobileStudyState,
} from '../utils/mobile-study.util';
import {
  MOBILE_DEVICE_STORAGE_KEY,
  MOBILE_STUDY_STORAGE_KEY,
} from '../utils/mobile-study.constant';

@Injectable({ providedIn: 'root' })
export class MobileStudyStorageService {
  load(): MobileStudyState {
    const stored = localStorage.getItem(MOBILE_STUDY_STORAGE_KEY);
    if (stored) {
      const state = parseMobileStudyState(stored);
      localStorage.setItem(MOBILE_DEVICE_STORAGE_KEY, state.deviceId);
      return state;
    }
    return createEmptyMobileStudyState(this.loadDeviceId());
  }

  importCards(
    state: MobileStudyState,
    incoming: Parameters<typeof mergeMobileCards>[1],
  ): MobileStudyState {
    return this.save(mergeMobileCards(state, incoming));
  }

  importStudyState(state: MobileStudyState, incoming: MobileStudyState): MobileStudyState {
    return this.save(mergeMobileStudyStates(state, incoming));
  }

  importVocabulary(state: MobileStudyState, incoming: MobileVocabularyItem[]): MobileStudyState {
    return this.save(importMobileVocabulary(state, incoming));
  }

  importHistory(state: MobileStudyState, incoming: MobileHistoryItem[]): MobileStudyState {
    return this.save(importMobileHistory(state, incoming));
  }

  review(
    state: MobileStudyState,
    cardId: string,
    grade: StudyGrade,
    reviewedAt: number,
    eventId: string,
  ): MobileStudyState {
    return this.save(reviewMobileCard(state, cardId, grade, reviewedAt, eventId));
  }

  private loadDeviceId(): string {
    const existing = localStorage.getItem(MOBILE_DEVICE_STORAGE_KEY);
    if (existing) return existing;
    const deviceId = crypto.randomUUID();
    localStorage.setItem(MOBILE_DEVICE_STORAGE_KEY, deviceId);
    return deviceId;
  }

  private save(state: MobileStudyState): MobileStudyState {
    localStorage.setItem(MOBILE_STUDY_STORAGE_KEY, serializeMobileStudyState(state));
    return state;
  }
}
