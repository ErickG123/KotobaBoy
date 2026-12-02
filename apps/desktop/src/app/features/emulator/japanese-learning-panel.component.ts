import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  DictionaryWord,
  JapaneseTokenSummary,
  KanjiInfo,
  TranslationResult,
} from './models/japanese-analysis.model';
import type { RomIdentity } from '../../shared/models/game.model';
import { PreferencesService } from '../../core/services/preferences.service';
import { KbBadgeComponent, type KbBadgeTone } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';

type PosCategory = 'noun' | 'verb' | 'adj' | 'particle' | 'adverb' | 'other';

export function classifyPartOfSpeech(pos: string | null): PosCategory {
  if (!pos) return 'other';
  if (pos.includes('名詞')) return 'noun';
  if (pos.includes('動詞') && !pos.includes('助動詞')) return 'verb';
  if (pos.includes('形容詞')) return 'adj';
  if (pos.includes('助詞')) return 'particle';
  if (pos.includes('副詞')) return 'adverb';
  return 'other';
}

export function posLabelPtBr(pos: string | null): string {
  switch (classifyPartOfSpeech(pos)) {
    case 'noun':
      return 'Substantivo';
    case 'verb':
      return 'Verbo';
    case 'adj':
      return 'Adjetivo';
    case 'particle':
      return 'Partícula';
    case 'adverb':
      return 'Advérbio';
    default:
      return pos || 'Outro';
  }
}

export function jlptBadgeTone(jlpt: string | null): KbBadgeTone {
  const normalized = jlpt?.toUpperCase();
  if (normalized === 'N5') return 'n5';
  if (normalized === 'N4') return 'n4';
  if (normalized === 'N3') return 'n3';
  if (normalized === 'N2') return 'n2';
  if (normalized === 'N1') return 'n1';
  return 'neutral';
}

export function hasKanji(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

@Component({
  selector: 'kb-japanese-learning-panel',
  imports: [KbIconComponent, KbBadgeComponent, KbEmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './japanese-learning-panel.component.html',
  styleUrl: './japanese-learning-panel.component.scss',
})
export class JapaneseLearningPanelComponent {
  protected readonly prefs = inject(PreferencesService);

  readonly rom = input<RomIdentity | null>(null);
  readonly ocrText = input<string | null>(null);
  readonly ocrRevision = input<string>('');
  readonly dialogSaving = input<boolean>(false);
  readonly tokens = input<JapaneseTokenSummary[]>([]);
  readonly dictionaryResults = input<DictionaryWord[]>([]);
  readonly dictionaryRelease = input<string | null>(null);
  readonly kanjiInfo = input<KanjiInfo | null>(null);
  readonly savedVocabulary = input<Record<string, boolean>>({});
  readonly translationModels = input<string[]>([]);
  readonly selectedTranslationModel = input<string>('');
  readonly translationOptIn = input<boolean>(false);
  readonly translationContextOptIn = input<boolean>(false);
  readonly translationBusy = input<boolean>(false);
  readonly translation = input<TranslationResult | null>(null);

  readonly textChanged = output<Event>();
  readonly analyzeRequested = output<void>();
  readonly saveDialogRequested = output<void>();
  readonly lookupWordRequested = output<string>();
  readonly lookupKanjiRequested = output<string>();
  readonly saveVocabularyRequested = output<JapaneseTokenSummary>();
  readonly loadModelsRequested = output<void>();
  readonly translationOptInChanged = output<Event>();
  readonly translationContextOptInChanged = output<Event>();
  readonly modelSelected = output<Event>();
  readonly translateRequested = output<void>();
  readonly cancelTranslationRequested = output<void>();

  protected readonly editing = signal(false);
  protected readonly copied = signal(false);
  protected readonly selectedTokenIndex = signal<number | null>(null);

  protected readonly selectedToken = computed(() => {
    const idx = this.selectedTokenIndex();
    const list = this.tokens();
    if (idx === null || idx < 0 || idx >= list.length) return null;
    return list[idx] ?? null;
  });

  protected classifyPos = classifyPartOfSpeech;
  protected posLabel = posLabelPtBr;
  protected jlptTone = jlptBadgeTone;
  protected hasKanji = hasKanji;

  protected selectToken(index: number, token: JapaneseTokenSummary): void {
    this.selectedTokenIndex.set(index);
    this.lookupWordRequested.emit(token.lemma || token.surface);
  }

  protected toggleImmersion(): void {
    this.prefs.setImmersionMode(!this.prefs.immersionMode());
  }

  protected formatKanjiReadings(readings: Array<{ value: string }>): string {
    return readings.map((r) => r.value).join(' / ');
  }

  protected formatKanjiMeanings(meanings: Array<{ lang?: string; value: string }>): string {
    return meanings.map((m) => `${m.lang || 'en'}: ${m.value}`).join(' · ');
  }

  protected async copyText(): Promise<void> {
    const text = this.ocrText();
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1400);
    } catch {
      /* Clipboard write may be denied in restricted environments. */
    }
  }
}
