import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  DailyLearningAggregate,
  DailyReviewGoal,
  KnowledgeEstimate,
  LearnerProfile,
} from '../models/analytics.model';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly tauri = inject(TauriBridgeService);

  profiles(): Promise<LearnerProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }
  analytics(
    profileId: string,
    days: number,
    gameSha256: string | null,
    now: number,
  ): Promise<DailyLearningAggregate[]> {
    return this.tauri.invoke('daily_learning_analytics', { profileId, days, gameSha256, now });
  }
  estimates(profileId: string): Promise<KnowledgeEstimate[]> {
    return this.tauri.invoke('learning_estimates', { profileId });
  }
  goal(profileId: string): Promise<DailyReviewGoal | null> {
    return this.tauri.invoke('daily_review_goal', { profileId });
  }
  setGoal(profileId: string, target: number): Promise<DailyReviewGoal> {
    return this.tauri.invoke('set_daily_review_goal', {
      profileId,
      target,
      updatedAt: Math.floor(Date.now() / 1000),
    });
  }
  async createProfile(name: string): Promise<string> {
    const id = `learner-${crypto.randomUUID()}`;
    await this.tauri.invoke('create_learner_profile', {
      profile: { id, name, createdAt: Math.floor(Date.now() / 1000) },
    });
    return id;
  }
}
