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
  KnowledgeDimension,
  KnowledgeEstimate,
  KnowledgeEvidenceRecord,
  KnowledgeEventType,
  KnowledgeItemType,
  LearnerProfile,
} from './models/knowledge-map.model';
import { KnowledgeMapService } from './services/knowledge-map.service';

@Component({
  selector: 'app-knowledge-map-page',
  templateUrl: './knowledge-map.page.html',
  styleUrl: './knowledge-map.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KnowledgeMapPage implements OnInit {
  protected readonly state = inject(AppStateService);
  private readonly knowledge = inject(KnowledgeMapService);
  protected readonly profiles = signal<LearnerProfile[]>([]);
  protected readonly estimates = signal<KnowledgeEstimate[]>([]);
  protected readonly evidenceRecords = signal<KnowledgeEvidenceRecord[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly selectedGameSha256 = signal('');
  protected readonly profileName = signal('Meu perfil');
  protected readonly itemType = signal<KnowledgeItemType>('lexeme');
  protected readonly lemma = signal('');
  protected readonly reading = signal('');
  protected readonly senseKey = signal('');
  protected readonly dimension = signal<KnowledgeDimension>('meaning');
  protected readonly eventType = signal<KnowledgeEventType>('selfAssessment');
  protected readonly correct = signal<boolean | null>(true);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly selectedGame = computed(
    () => this.state.games().find((game) => game.sha256 === this.selectedGameSha256()) ?? null,
  );
  protected readonly requiresResult = computed(() =>
    ['answer', 'review', 'selfAssessment'].includes(this.eventType()),
  );
  protected readonly uniqueEstimateCount = computed(
    () =>
      new Set(
        this.estimates().map(
          (estimate) =>
            `${estimate.item.itemType}:${estimate.item.lemma}:${estimate.item.reading ?? ''}:${estimate.item.senseKey ?? ''}`,
        ),
      ).size,
  );

  async ngOnInit(): Promise<void> {
    try {
      this.profiles.set(await this.knowledge.profiles());
      if (this.profiles().length) {
        this.selectedProfileId.set(this.profiles()[0]?.id ?? '');
        await this.refresh();
      }
    } catch (error) {
      this.setError(error);
    }
  }

  protected setProfileName(event: Event): void {
    this.profileName.set((event.target as HTMLInputElement).value);
  }
  protected setProfile(event: Event): void {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }
  protected setGame(event: Event): void {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
  }
  protected setItemType(event: Event): void {
    this.itemType.set((event.target as HTMLSelectElement).value as KnowledgeItemType);
  }
  protected setLemma(event: Event): void {
    this.lemma.set((event.target as HTMLInputElement).value);
  }
  protected setReading(event: Event): void {
    this.reading.set((event.target as HTMLInputElement).value);
  }
  protected setSenseKey(event: Event): void {
    this.senseKey.set((event.target as HTMLInputElement).value);
  }
  protected setDimension(event: Event): void {
    this.dimension.set((event.target as HTMLSelectElement).value as KnowledgeDimension);
  }
  protected setEventType(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as KnowledgeEventType;
    this.eventType.set(value);
    if (!['answer', 'review', 'selfAssessment'].includes(value)) this.correct.set(null);
    else if (this.correct() === null) this.correct.set(true);
  }
  protected setCorrect(event: Event): void {
    this.correct.set((event.target as HTMLInputElement).value === 'true');
  }

  protected async createProfile(): Promise<void> {
    const name = this.profileName().trim();
    if (!name) return;
    this.busy.set(true);
    try {
      const profile = { id: crypto.randomUUID(), name, createdAt: Math.floor(Date.now() / 1000) };
      await this.knowledge.createProfile(profile);
      this.profiles.set(await this.knowledge.profiles());
      this.selectedProfileId.set(profile.id);
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async deleteProfile(): Promise<void> {
    const profile = this.selectedProfile();
    if (!profile || !window.confirm(`Excluir o perfil “${profile.name}” e suas evidências?`))
      return;
    this.busy.set(true);
    try {
      await this.knowledge.deleteProfile(profile.id);
      this.profiles.set(await this.knowledge.profiles());
      this.selectedProfileId.set(this.profiles()[0]?.id ?? '');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async recordEvidence(): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId || !this.lemma().trim() || (this.requiresResult() && this.correct() === null))
      return;
    this.busy.set(true);
    try {
      await this.knowledge.record({
        eventId: crypto.randomUUID(),
        profileId,
        item: {
          itemType: this.itemType(),
          lemma: this.lemma().trim(),
          reading: this.reading().trim() || null,
          senseKey: this.senseKey().trim() || null,
        },
        dimension: this.dimension(),
        eventType: this.eventType(),
        correct: this.requiresResult() ? this.correct() : null,
        gameSha256: this.selectedGameSha256() || null,
        dialogId: null,
        occurredAt: Math.floor(Date.now() / 1000),
      });
      this.lemma.set('');
      this.reading.set('');
      this.senseKey.set('');
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async setEvidenceExcluded(
    evidence: KnowledgeEvidenceRecord,
    excluded: boolean,
  ): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId) return;
    this.busy.set(true);
    try {
      await this.knowledge.setEvidenceExcluded(profileId, evidence.eventId, excluded);
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected eventResult(evidence: KnowledgeEvidenceRecord): string {
    if (evidence.correct === null) return 'sem resultado';
    return evidence.correct ? 'correto' : 'incorreto';
  }

  protected formatEvidenceDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString('pt-BR');
  }

  protected statusLabel(status: KnowledgeEstimate['status']): string {
    switch (status) {
      case 'unknown':
        return 'Desconhecido';
      case 'studying':
        return 'Em estudo';
      case 'recognized':
        return 'Reconhecido';
      case 'consolidated':
        return 'Consolidado';
    }
  }

  protected dimensionLabel(dimension: KnowledgeDimension): string {
    switch (dimension) {
      case 'recognition':
        return 'Reconhecimento';
      case 'meaning':
        return 'Significado';
      case 'reading':
        return 'Leitura';
      case 'sentenceUse':
        return 'Uso em frase';
      case 'retention':
        return 'Retenção';
      case 'writing':
        return 'Escrita';
    }
  }

  private selectedProfile(): LearnerProfile | null {
    return this.profiles().find((profile) => profile.id === this.selectedProfileId()) ?? null;
  }

  private async refresh(): Promise<void> {
    if (!this.selectedProfileId()) {
      this.estimates.set([]);
      this.evidenceRecords.set([]);
      return;
    }
    try {
      const [estimates, evidence] = await Promise.all([
        this.knowledge.estimates(this.selectedProfileId()),
        this.knowledge.evidence(this.selectedProfileId()),
      ]);
      this.estimates.set(estimates);
      this.evidenceRecords.set(evidence);
    } catch (error) {
      this.setError(error);
    }
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
