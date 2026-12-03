import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  RecommendationKnowledgeEstimate,
  RecommendationProfile,
} from '../models/game-recommendation.model';

@Injectable({ providedIn: 'root' })
export class RecommendationKnowledgeService {
  private readonly tauri = inject(TauriBridgeService);

  profiles(): Promise<RecommendationProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  estimates(profileId: string): Promise<RecommendationKnowledgeEstimate[]> {
    return this.tauri.invoke('learning_estimates', { profileId });
  }
}
