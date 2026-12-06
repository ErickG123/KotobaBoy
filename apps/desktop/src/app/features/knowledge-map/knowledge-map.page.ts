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
  LearningProfileSettings,
  LearnerProfile,
} from './models/knowledge-map.model';
import { KnowledgeMapService } from './services/knowledge-map.service';
import { isKnowledgeProfileArchive } from './validators/knowledge-profile-archive.validator';

const MAX_KNOWLEDGE_ARCHIVE_BYTES = 12 * 1024 * 1024;
const DEFAULT_PROFILE_SETTINGS: LearningProfileSettings = {
  timezone: 'UTC',
  assessmentPolicy: {
    version: 'qualitative-v1',
    minimumEvidence: 3,
    recognizedThresholdMilli: 500,
    consolidatedThresholdMilli: 800,
  },
};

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
  protected readonly settings = signal<LearningProfileSettings>(DEFAULT_PROFILE_SETTINGS);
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
  protected readonly message = signal('');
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
        const activeProfileId = this.knowledge.activeProfileId();
        const selectedProfile = this.profiles().some((profile) => profile.id === activeProfileId)
          ? activeProfileId
          : (this.profiles()[0]?.id ?? '');
        this.selectedProfileId.set(selectedProfile);
        this.knowledge.setActiveProfileId(selectedProfile);
        await this.refresh();
      } else {
        this.knowledge.setActiveProfileId('');
      }
    } catch (error) {
      this.setError(error);
    }
  }

  protected setProfileName(event: Event): void {
    this.profileName.set((event.target as HTMLInputElement).value);
  }
  protected setProfile(event: Event): void {
    const profileId = (event.target as HTMLSelectElement).value;
    this.selectedProfileId.set(profileId);
    this.knowledge.setActiveProfileId(profileId);
    this.message.set('');
    void this.refresh();
  }
  protected setTimezone(event: Event): void {
    if (!(event.currentTarget instanceof HTMLInputElement)) return;
    const timezone = event.currentTarget.value;
    this.settings.update((settings) => ({ ...settings, timezone }));
  }
  protected setMinimumEvidence(event: Event): void {
    this.updatePolicyValue('minimumEvidence', event);
  }
  protected setRecognizedThreshold(event: Event): void {
    this.updatePolicyValue('recognizedThresholdMilli', event, 10);
  }
  protected setConsolidatedThreshold(event: Event): void {
    this.updatePolicyValue('consolidatedThresholdMilli', event, 10);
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
      const settings = {
        ...DEFAULT_PROFILE_SETTINGS,
        timezone: this.currentTimezone(),
      };
      await this.knowledge.setProfileSettings(profile.id, settings);
      this.settings.set(settings);
      this.profiles.set(await this.knowledge.profiles());
      this.selectedProfileId.set(profile.id);
      this.knowledge.setActiveProfileId(profile.id);
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveSettings(): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId) return;
    const settings = this.settings();
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: settings.timezone });
    } catch {
      this.setError('Informe um fuso IANA válido, por exemplo America/Sao_Paulo.');
      return;
    }
    this.busy.set(true);
    try {
      await this.knowledge.setProfileSettings(profileId, settings);
      await this.refresh();
      this.message.set('Preferências de fuso e avaliação salvas neste perfil.');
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
      this.knowledge.setActiveProfileId(this.selectedProfileId());
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async exportProfile(): Promise<void> {
    const profile = this.selectedProfile();
    if (!profile) return;
    this.busy.set(true);
    try {
      const archive = await this.knowledge.exportProfile(profile.id);
      const blob = new Blob([JSON.stringify(archive, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      if (blob.size > MAX_KNOWLEDGE_ARCHIVE_BYTES) {
        throw new Error('O perfil excede o limite de 12 MiB para exportação.');
      }
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${this.profileFileName(profile.name)}-knowledge.json`;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      this.message.set(
        'Arquivo local do perfil exportado. Ele contém somente dados de aprendizado.',
      );
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async importProfile(event: Event): Promise<void> {
    if (!(event.currentTarget instanceof HTMLInputElement)) return;
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_KNOWLEDGE_ARCHIVE_BYTES) {
      this.setError('O arquivo excede o limite de 12 MiB.');
      return;
    }

    this.busy.set(true);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isKnowledgeProfileArchive(parsed)) {
        throw new Error('O arquivo não corresponde ao formato de perfil de conhecimento v1.');
      }
      const imported = await this.knowledge.importProfile(parsed);
      this.profiles.set(await this.knowledge.profiles());
      this.selectedProfileId.set(parsed.profile.id);
      this.knowledge.setActiveProfileId(parsed.profile.id);
      await this.refresh();
      this.message.set(
        `${imported} evidência(s) nova(s) importada(s). Registros já existentes foram preservados.`,
      );
      this.error.set('');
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

  private profileFileName(name: string): string {
    const normalized = name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return normalized || 'kotobaboy-profile';
  }

  private currentTimezone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }

  private updatePolicyValue(
    field: 'minimumEvidence' | 'recognizedThresholdMilli' | 'consolidatedThresholdMilli',
    event: Event,
    multiplier = 1,
  ): void {
    if (!(event.currentTarget instanceof HTMLInputElement)) return;
    const value = Number(event.currentTarget.value) * multiplier;
    this.settings.update((settings) => {
      const assessmentPolicy = { ...settings.assessmentPolicy, [field]: value };
      const usesDefaults =
        assessmentPolicy.minimumEvidence ===
          DEFAULT_PROFILE_SETTINGS.assessmentPolicy.minimumEvidence &&
        assessmentPolicy.recognizedThresholdMilli ===
          DEFAULT_PROFILE_SETTINGS.assessmentPolicy.recognizedThresholdMilli &&
        assessmentPolicy.consolidatedThresholdMilli ===
          DEFAULT_PROFILE_SETTINGS.assessmentPolicy.consolidatedThresholdMilli;
      assessmentPolicy.version = usesDefaults ? 'qualitative-v1' : 'qualitative-custom-v1';
      return { ...settings, assessmentPolicy };
    });
  }

  private async refresh(): Promise<void> {
    if (!this.selectedProfileId()) {
      this.estimates.set([]);
      this.evidenceRecords.set([]);
      this.settings.set(DEFAULT_PROFILE_SETTINGS);
      return;
    }
    try {
      const [estimates, evidence, settings] = await Promise.all([
        this.knowledge.estimates(this.selectedProfileId()),
        this.knowledge.evidence(this.selectedProfileId()),
        this.knowledge.profileSettings(this.selectedProfileId()),
      ]);
      this.estimates.set(estimates);
      this.evidenceRecords.set(evidence);
      this.settings.set(settings);
    } catch (error) {
      this.setError(error);
    }
  }

  private setError(error: unknown): void {
    this.message.set('');
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
