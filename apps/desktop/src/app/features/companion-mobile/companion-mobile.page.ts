import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { StudyGrade } from '../study/public-api';
import type { MobileStudyCard, MobileStudyState } from './models/mobile-study.model';
import { MobileStudyStorageService } from './services/mobile-study-storage.service';
import {
  createMobileStudyCards,
  createMobileStudyPackage,
  createMobileStudySyncPackage,
  parseMobileHistoryPackage,
  parseMobileVocabularyPackage,
  parseMobileStudySyncPackage,
} from './utils/mobile-study-package.util';
import { MAX_PACKAGE_BYTES } from './utils/mobile-study.constant';
import { parseStudyCardImport } from '../study/public-api';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Component({
  selector: 'app-companion-mobile-page',
  templateUrl: './companion-mobile.page.html',
  styleUrl: './companion-mobile.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanionMobilePage implements OnInit {
  private readonly storage = inject(MobileStudyStorageService);
  protected readonly state = signal<MobileStudyState | null>(null);
  protected readonly now = signal(Math.floor(Date.now() / 1_000));
  protected readonly importBusy = signal(false);
  protected readonly revealed = signal(false);
  protected readonly includeSourceText = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly cards = computed(() => this.state()?.cards ?? []);
  protected readonly vocabulary = computed(() => this.state()?.vocabulary ?? []);
  protected readonly history = computed(() => this.state()?.history ?? []);
  protected readonly dueCards = computed(() =>
    this.cards()
      .filter((card) => card.dueAt <= this.now())
      .sort((left, right) => left.dueAt - right.dueAt),
  );
  protected readonly currentCard = computed<MobileStudyCard | null>(
    () => this.dueCards()[0] ?? null,
  );

  ngOnInit(): void {
    try {
      this.state.set(this.storage.load());
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível abrir os dados locais.',
      );
    }
  }

  protected async importPackage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const state = this.state();
    if (!file || !state) return;
    if (file.size > MAX_PACKAGE_BYTES) {
      this.error.set('O arquivo JSON excede o limite de 2 MiB para transferência móvel.');
      return;
    }
    this.importBusy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const json = await file.text();
      const value: unknown = JSON.parse(json);
      if (isRecord(value) && value['format'] === 'kotobaboy-mobile-history') {
        const incoming = parseMobileHistoryPackage(json);
        const next = this.storage.importHistory(state, incoming);
        const added = next.history.length - state.history.length;
        this.state.set(next);
        this.message.set(
          added > 0
            ? `${added} texto(s) selecionado(s) importado(s) para leitura offline.`
            : 'Os textos selecionados deste pacote já estão neste dispositivo.',
        );
        return;
      }
      if (isRecord(value) && value['format'] === 'kotobaboy-mobile-vocabulary') {
        const incoming = parseMobileVocabularyPackage(json);
        const next = this.storage.importVocabulary(state, incoming);
        const added = next.vocabulary.length - state.vocabulary.length;
        this.state.set(next);
        this.message.set(
          added > 0
            ? `${added} item(ns) de vocabulário importado(s) para consulta offline.`
            : 'O vocabulário deste pacote já está neste dispositivo.',
        );
        return;
      }
      if (isRecord(value) && value['format'] === 'kotobaboy-mobile-study-sync') {
        const incoming = parseMobileStudySyncPackage(json);
        const next = this.storage.importStudyState(state, incoming);
        const addedEvents = next.reviewEvents.length - state.reviewEvents.length;
        this.state.set(next);
        this.revealed.set(false);
        this.message.set(
          addedEvents > 0
            ? `${addedEvents} revisão(ões) causalmente encadeada(s) importada(s).`
            : 'Este pacote de revisão já está atualizado neste dispositivo.',
        );
        return;
      }
      const cards = parseStudyCardImport(json);
      const packageId = this.readPackageId(json);
      const incoming = createMobileStudyCards(cards, packageId);
      const next = this.storage.importCards(state, incoming);
      const added = next.cards.length - state.cards.length;
      this.state.set(next);
      this.revealed.set(false);
      this.message.set(
        added > 0
          ? `${added} cartão(ões) novo(s) adicionados neste dispositivo.`
          : 'Os cartões do pacote já estão neste dispositivo.',
      );
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível importar o pacote.',
      );
    } finally {
      this.importBusy.set(false);
    }
  }

  protected reveal(): void {
    this.revealed.set(true);
  }

  protected async grade(grade: StudyGrade): Promise<void> {
    const state = this.state();
    const card = this.currentCard();
    if (!state || !card || !this.revealed()) return;
    const now = Math.floor(Date.now() / 1_000);
    try {
      this.state.set(this.storage.review(state, card.id, grade, now, crypto.randomUUID()));
      this.now.set(now);
      this.revealed.set(false);
      this.error.set('');
      this.message.set('Revisão salva somente neste dispositivo.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Não foi possível salvar a revisão.');
    }
  }

  protected setIncludeSourceText(event: Event): void {
    this.includeSourceText.set((event.target as HTMLInputElement).checked);
  }

  protected exportPackage(): void {
    const cards = this.cards();
    if (!cards.length) return;
    try {
      const content = createMobileStudyPackage(cards, new Date(), this.includeSourceText());
      const url = URL.createObjectURL(
        new Blob([content], { type: 'application/json;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kotobaboy-cartoes-mobile.json';
      link.click();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      this.message.set('Pacote de cartões exportado. O histórico de revisão não foi incluído.');
      this.error.set('');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível exportar o pacote.',
      );
    }
  }

  protected exportReviewPackage(): void {
    const state = this.state();
    if (!state || (!state.cards.length && !state.vocabulary.length)) return;
    try {
      const content = createMobileStudySyncPackage(state, new Date(), this.includeSourceText());
      const url = URL.createObjectURL(
        new Blob([content], { type: 'application/json;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kotobaboy-revisoes-mobile.json';
      link.click();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      this.message.set(
        'Backup causal exportado. Transfira o arquivo manualmente e mantenha-o privado.',
      );
      this.error.set('');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível exportar as revisões.',
      );
    }
  }

  private readPackageId(json: string): string {
    const value: unknown = JSON.parse(json);
    if (
      typeof value !== 'object' ||
      value === null ||
      !('exportedAt' in value) ||
      typeof value.exportedAt !== 'string'
    ) {
      throw new Error('O pacote não contém uma data de exportação válida.');
    }
    const packageId = value.exportedAt;
    if (typeof packageId !== 'string' || packageId.length === 0 || packageId.length > 100) {
      throw new Error('O pacote não contém uma data de exportação válida.');
    }
    return packageId;
  }
}
