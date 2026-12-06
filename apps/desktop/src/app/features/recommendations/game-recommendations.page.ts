import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { AppStateService } from '../../core/services/app-state.service';
import type {
  ChallengeBand,
  GameCorpusAnalysis,
  GameCorpusMetrics,
  LearningObjective,
  GameRecommendationSnapshot,
  RecommendationKnowledgeEstimate,
  RecommendationProfile,
} from './models/game-recommendation.model';
import { GameRecommendationService } from './services/game-recommendation.service';
import { RecommendationKnowledgeService } from './services/recommendation-knowledge.service';
import {
  calculateCorpusMetrics,
  createGameRecommendationSnapshot,
  rankGameRecommendations,
} from './utils/game-recommendation.util';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';
import {
  MAX_GAME_RECOMMENDATION_SNAPSHOT_BYTES,
  parseGameRecommendationSnapshot,
} from './utils/game-recommendation-snapshot.util';

@Component({
  selector: 'app-game-recommendations-page',
  imports: [KbSectionHeaderComponent],
  templateUrl: './game-recommendations.page.html',
  styleUrl: './game-recommendations.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameRecommendationsPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly knowledge = inject(RecommendationKnowledgeService);
  private readonly analyzer = inject(GameRecommendationService);
  protected readonly profiles = signal<RecommendationProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly estimates = signal<RecommendationKnowledgeEstimate[] | null>(null);
  protected readonly analyses = signal<Record<string, GameCorpusAnalysis>>({});
  protected readonly objective = signal<LearningObjective>('vocabulary');
  protected readonly challenge = signal<ChallengeBand>('balanced');
  protected readonly hideWithoutData = signal(true);
  protected readonly busyGame = signal('');
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly importedSnapshot = signal<GameRecommendationSnapshot | null>(null);
  protected readonly metrics = computed(() => {
    const estimateSet = this.estimates();
    return Object.fromEntries(
      Object.entries(this.analyses()).map(([sha, corpus]) => [
        sha,
        calculateCorpusMetrics(corpus, estimateSet),
      ]),
    ) as Record<string, GameCorpusMetrics>;
  });
  protected readonly recommendations = computed(() => {
    const analyzed = this.metrics();
    const candidates = this.state
      .games()
      .filter((game) => !this.hideWithoutData() || analyzed[game.sha256] !== undefined)
      .flatMap((game) => {
        const metrics = analyzed[game.sha256];
        return metrics ? [{ gameSha256: game.sha256, metrics }] : [];
      });
    return rankGameRecommendations(candidates, this.objective(), this.challenge());
  });
  protected readonly unrankedGames = computed(() => {
    if (this.hideWithoutData()) return [];
    const analyzed = this.analyses();
    return this.state.games().filter((game) => analyzed[game.sha256] === undefined);
  });

  async ngOnInit(): Promise<void> {
    try {
      this.profiles.set(await this.knowledge.profiles());
      const profile = this.profiles()[0];
      if (profile) {
        this.selectedProfileId.set(profile.id);
        await this.loadEstimates(profile.id);
      }
    } catch (error) {
      this.showError(error);
    }
  }

  protected async selectProfile(event: Event): Promise<void> {
    const profileId = (event.target as HTMLSelectElement).value;
    this.selectedProfileId.set(profileId);
    await this.loadEstimates(profileId);
  }

  private async loadEstimates(profileId: string): Promise<void> {
    this.estimates.set(profileId ? await this.knowledge.estimates(profileId) : null);
  }

  protected setObjective(event: Event): void {
    this.objective.set((event.target as HTMLSelectElement).value as LearningObjective);
  }

  protected setChallenge(event: Event): void {
    this.challenge.set((event.target as HTMLSelectElement).value as ChallengeBand);
  }

  protected setHideWithoutData(event: Event): void {
    this.hideWithoutData.set((event.target as HTMLInputElement).checked);
  }

  protected async analyze(gameSha256: string): Promise<void> {
    if (this.busyGame()) return;
    this.busyGame.set(gameSha256);
    this.error.set('');
    this.notice.set('');
    try {
      const result = await this.analyzer.analyze(gameSha256);
      this.analyses.update((current) => ({ ...current, [gameSha256]: result }));
    } catch (error) {
      this.showError(error);
    } finally {
      this.busyGame.set('');
    }
  }

  protected exportSnapshot(gameSha256: string): void {
    const corpus = this.corpusFor(gameSha256);
    if (!corpus || this.busyGame()) return;
    const profileId = this.selectedProfileId() || null;
    const estimates = this.estimates();
    if (profileId && estimates === null) {
      this.showError(new Error('Carregue as evidências do perfil antes de exportar o snapshot.'));
      return;
    }
    if (
      !window.confirm(
        'O arquivo inclui tokens japoneses reconhecidos e metadados do corpus, o SHA-256 do jogo e, se selecionado, evidências lexicais do perfil. Ele pode revelar trechos de diálogo. Não inclui ROM, imagens ou texto bruto dos diálogos. Salvar este arquivo localmente?',
      )
    ) {
      return;
    }
    const snapshot = createGameRecommendationSnapshot(
      corpus,
      profileId,
      estimates,
      this.objective(),
      this.challenge(),
      Date.now(),
    );
    this.analyzer.downloadSnapshot(snapshot);
    this.notice.set('Snapshot JSON exportado. Guarde o arquivo em local protegido.');
    this.error.set('');
  }

  protected async importSnapshot(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    this.notice.set('');
    this.importedSnapshot.set(null);
    if (file.size > MAX_GAME_RECOMMENDATION_SNAPSHOT_BYTES) {
      this.error.set('O snapshot de recomendações excede 5 MiB.');
      return;
    }
    try {
      const snapshot = parseGameRecommendationSnapshot(await file.text());
      this.importedSnapshot.set(snapshot);
      this.notice.set(
        'Snapshot validado e aberto somente para consulta. Nenhum dado foi aplicado ao perfil.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Não foi possível ler o snapshot.');
    }
  }

  protected closeImportedSnapshot(): void {
    this.importedSnapshot.set(null);
  }

  protected corpusFor(sha256: string): GameCorpusAnalysis | null {
    return this.analyses()[sha256] ?? null;
  }

  protected metricsFor(sha256: string): GameCorpusMetrics | null {
    return this.metrics()[sha256] ?? null;
  }

  protected displayName(sha256: string): string {
    return (
      this.state.games().find((game) => game.sha256 === sha256)?.fileName ?? sha256.slice(0, 12)
    );
  }

  protected coverageLabel(value: number | null): string {
    return value === null
      ? 'Sem evidências comparáveis'
      : `${Math.round(value * 100)}% com domínio registrado`;
  }

  protected formatDate(value: number | null): string {
    return value === null ? '—' : new Date(value * 1000).toLocaleDateString('pt-BR');
  }

  private showError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
