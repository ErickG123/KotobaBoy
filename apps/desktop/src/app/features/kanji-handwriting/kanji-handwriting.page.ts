import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import type {
  KanjiHandwritingAttempt,
  KanjiHandwritingProfile,
} from './models/kanji-handwriting-attempt.model';
import type {
  KanjiStrokeData,
  KanjiStudySummary,
  NormalizedStrokePoint,
  StrokeFeedback,
} from './models/kanji-stroke.model';
import { KanjiHandwritingService } from './services/kanji-handwriting.service';
import { StudyService } from '../study/public-api';
import { serializeStrokeSvg, validateStrokes } from './utils/handwriting-export.util';
import {
  evaluateStrokeAttempt,
  normalizePointerPoint,
  parseKanjiStudySummary,
} from './utils/handwriting.util';
import { kanjiStudyCardInput } from './utils/kanji-study-card.util';

@Component({
  selector: 'app-kanji-handwriting-page',
  templateUrl: './kanji-handwriting.page.html',
  styleUrl: './kanji-handwriting.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KanjiHandwritingPage implements AfterViewInit, OnDestroy {
  private readonly handwriting = inject(KanjiHandwritingService);
  private readonly study = inject(StudyService);
  @ViewChild('drawing') private drawing?: ElementRef<HTMLCanvasElement>;
  protected readonly character = signal('日');
  protected readonly profiles = signal<KanjiHandwritingProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly savedAttempts = signal<KanjiHandwritingAttempt[]>([]);
  protected readonly savedMessage = signal('');
  protected readonly strokeData = signal<KanjiStrokeData | null>(null);
  protected readonly summary = signal<KanjiStudySummary>({ readings: [], meaningsPt: [] });
  protected readonly strokes = signal<NormalizedStrokePoint[][]>([]);
  protected readonly guideVisible = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly feedback = signal<StrokeFeedback | null>(null);
  protected readonly studyCardBack = signal('');
  private readonly referenceSamples: NormalizedStrokePoint[][] = [];
  private readonly observer: ResizeObserver | null =
    typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.draw());
  private activePointerId: number | null = null;
  private activeStroke: NormalizedStrokePoint[] = [];
  private demoGeneration = 0;

  constructor() {
    effect(() => {
      const data = this.strokeData();
      if (!data) return;
      requestAnimationFrame(() => {
        this.sampleReferences(data);
        this.draw();
      });
    });
  }

  ngAfterViewInit(): void {
    if (this.drawing) this.observer?.observe(this.drawing.nativeElement);
    void this.lookup();
    void this.loadProfiles();
  }

  ngOnDestroy(): void {
    this.demoGeneration += 1;
    this.observer?.disconnect();
  }

  protected setCharacter(event: Event): void {
    this.character.set((event.target as HTMLInputElement).value.trim());
  }

  protected async setProfile(event: Event): Promise<void> {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    await this.loadAttempts();
  }

  protected async saveAttempt(): Promise<void> {
    const profileId = this.selectedProfileId();
    const data = this.strokeData();
    if (!profileId || !data || !this.strokes().length || this.busy()) return;
    this.busy.set(true);
    try {
      await this.handwriting.saveAttempt({
        profileId,
        literal: data.literal,
        datasetRelease: data.datasetRelease,
        strokes: this.strokes(),
        feedbackStatus: this.feedback()?.status ?? 'unknown',
        createdAt: Math.floor(Date.now() / 1000),
      });
      await this.loadAttempts();
      this.savedMessage.set('Tentativa salva localmente neste perfil.');
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected setStudyCardBack(event: Event): void {
    this.studyCardBack.set((event.target as HTMLTextAreaElement).value);
  }

  protected async saveStudyCard(): Promise<void> {
    const profileId = this.selectedProfileId();
    const literal = this.strokeData()?.literal;
    if (!profileId || !literal || this.busy()) return;
    const card = kanjiStudyCardInput(
      profileId,
      literal,
      this.studyCardBack(),
      Math.floor(Date.now() / 1_000),
    );
    if (!card) {
      this.error.set('Informe um verso para o cartão de estudo.');
      return;
    }
    this.busy.set(true);
    try {
      await this.study.saveCard(card);
      this.savedMessage.set('Cartão de kanji salvo no perfil de estudo.');
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async deleteAttempt(attempt: KanjiHandwritingAttempt): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId || !window.confirm('Apagar esta tentativa de escrita salva neste perfil?'))
      return;
    this.busy.set(true);
    try {
      await this.handwriting.deleteAttempt(profileId, attempt.id);
      await this.loadAttempts();
      this.savedMessage.set('Tentativa apagada deste perfil.');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async lookup(): Promise<void> {
    const literal = this.character().normalize('NFC');
    this.character.set(literal);
    if (!literal || Array.from(literal).length !== 1 || !/\p{Script=Han}/u.test(literal)) {
      this.error.set('Digite um único caractere para consultar a referência.');
      this.strokeData.set(null);
      this.savedAttempts.set([]);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.feedback.set(null);
    this.strokes.set([]);
    this.referenceSamples.length = 0;
    this.demoGeneration += 1;
    try {
      const [data, entry] = await Promise.all([
        this.handwriting.strokes(literal),
        this.handwriting.dictionaryEntry(literal),
      ]);
      this.strokeData.set(data);
      const summary = parseKanjiStudySummary(entry);
      this.summary.set(summary);
      this.studyCardBack.set([...summary.readings, ...summary.meaningsPt].join(' · '));
      await this.loadAttempts();
      if (!data)
        this.error.set(
          'Referência de ordem de traços indisponível. Baixe e importe o pacote de dados linguísticos indicado na ajuda.',
        );
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected toggleGuide(event: Event): void {
    this.guideVisible.set((event.target as HTMLInputElement).checked);
    this.draw();
  }

  protected pointerDown(event: PointerEvent): void {
    const point = this.pointFromEvent(event);
    if (!point || !this.strokeData() || this.activePointerId !== null) return;
    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.drawing?.nativeElement.setPointerCapture(event.pointerId);
    this.activeStroke = [point];
    this.feedback.set(null);
    this.draw();
  }

  protected pointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.activePointerId) return;
    const point = this.pointFromEvent(event);
    if (!point) return;
    this.activeStroke.push(point);
    this.draw();
  }

  protected pointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.activePointerId) return;
    if (this.activeStroke.length > 1)
      this.strokes.update((strokes) => [...strokes, [...this.activeStroke]]);
    this.activeStroke = [];
    this.activePointerId = null;
    this.draw();
  }

  protected pointerCancel(event: PointerEvent): void {
    if (event.pointerId !== this.activePointerId) return;
    this.activeStroke = [];
    this.activePointerId = null;
    this.draw();
  }

  protected undo(): void {
    this.strokes.update((strokes) => strokes.slice(0, -1));
    this.feedback.set(null);
    this.savedMessage.set('');
    this.draw();
  }

  protected clear(): void {
    this.strokes.set([]);
    this.activeStroke = [];
    this.feedback.set(null);
    this.savedMessage.set('');
    this.draw();
  }

  protected handwritingStatusLabel(status: KanjiHandwritingAttempt['feedbackStatus']): string {
    switch (status) {
      case 'unknown':
        return 'Sem autoavaliacao';
      case 'incomplete':
        return 'Incompleto';
      case 'approximate-match':
        return 'Aproximacao geometrica';
      case 'needs-practice':
        return 'Revisar tracos';
    }
  }

  protected formatAttemptDate(timestamp: number): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(timestamp * 1000),
    );
  }

  protected attemptDateTime(timestamp: number): string {
    return new Date(timestamp * 1000).toISOString();
  }

  protected compare(): void {
    this.feedback.set(evaluateStrokeAttempt(this.referenceSamples, this.strokes()));
  }

  protected exportSvg(): void {
    try {
      this.downloadDrawing(
        new Blob([serializeStrokeSvg(this.strokes())], { type: 'image/svg+xml' }),
        'svg',
      );
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  protected exportPng(): void {
    const strokes = this.strokes();
    try {
      validateStrokes(strokes);
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível preparar a imagem PNG.');
      context.strokeStyle = '#20252b';
      context.lineWidth = 6;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      for (const stroke of strokes) {
        const first = stroke[0];
        if (!first) continue;
        context.beginPath();
        context.moveTo(first.x * canvas.width, first.y * canvas.height);
        for (const point of stroke.slice(1))
          context.lineTo(point.x * canvas.width, point.y * canvas.height);
        context.stroke();
      }
      canvas.toBlob((blob) => {
        if (blob) this.downloadDrawing(blob, 'png');
        else this.error.set('Não foi possível exportar o desenho como PNG.');
      }, 'image/png');
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  private downloadDrawing(blob: Blob, extension: 'svg' | 'png'): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotobaboy-tracado-kanji.${extension}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  protected async demonstrate(): Promise<void> {
    if (!this.referenceSamples.length) return;
    const generation = ++this.demoGeneration;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let index = 0; index < this.referenceSamples.length; index += 1) {
      const samples = this.referenceSamples[index] ?? [];
      const startedAt = performance.now();
      while (generation === this.demoGeneration) {
        const progress = reducedMotion ? 1 : Math.min(1, (performance.now() - startedAt) / 450);
        this.draw(index, progress);
        if (progress >= 1) break;
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      if (generation !== this.demoGeneration || !samples.length) return;
    }
    this.draw();
  }

  protected stopDemonstration(): void {
    this.demoGeneration += 1;
    this.draw();
  }

  private pointFromEvent(event: PointerEvent): NormalizedStrokePoint | null {
    const canvas = this.drawing?.nativeElement;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return normalizePointerPoint(event.clientX, event.clientY, rect);
  }

  private sampleReferences(data: KanjiStrokeData): void {
    this.referenceSamples.length = 0;
    const [minX, minY, width, height] = data.viewBox;
    for (const reference of data.strokes) {
      try {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', reference.path);
        const length = path.getTotalLength();
        if (!Number.isFinite(length) || length <= 0) continue;
        const samples = Array.from({ length: 33 }, (_, index) => {
          const point = path.getPointAtLength((length * index) / 32);
          return { x: (point.x - minX) / width, y: (point.y - minY) / height };
        });
        this.referenceSamples.push(samples);
      } catch {
        this.referenceSamples.length = 0;
        this.error.set('O WebView não conseguiu ler a geometria desta referência.');
        return;
      }
    }
  }

  private draw(demoIndex = -1, demoProgress = 0): void {
    const canvas = this.drawing?.nativeElement;
    const data = this.strokeData();
    if (!canvas || !data) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(canvas.width, 0, 0, canvas.height, 0, 0);
    context.clearRect(0, 0, 1, 1);
    const [minX, minY, width, height] = data.viewBox;
    context.save();
    context.scale(1 / width, 1 / height);
    context.translate(-minX, -minY);
    if (this.guideVisible()) {
      context.strokeStyle = 'rgba(151, 176, 196, 0.42)';
      context.lineWidth = 1.3;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      for (const reference of data.strokes) context.stroke(new Path2D(reference.path));
    }
    if (demoIndex >= 0) {
      const points = this.referenceSamples[demoIndex] ?? [];
      this.drawPoints(
        context,
        points.slice(0, Math.max(2, Math.ceil(points.length * demoProgress))),
        4,
        '#9fc5ff',
      );
    }
    context.restore();
    context.strokeStyle = '#f4cf76';
    context.lineWidth = 0.028;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const stroke of this.strokes()) this.drawPoints(context, stroke, 4, '#f4cf76');
    if (this.activeStroke.length) this.drawPoints(context, this.activeStroke, 4, '#f4cf76');
  }

  private drawPoints(
    context: CanvasRenderingContext2D,
    points: NormalizedStrokePoint[],
    lineWidth: number,
    color: string,
  ): void {
    if (points.length < 2) return;
    context.save();
    context.setTransform(
      this.drawing?.nativeElement.width ?? 1,
      0,
      0,
      this.drawing?.nativeElement.height ?? 1,
      0,
      0,
    );
    context.strokeStyle = color;
    const cssWidth = this.drawing?.nativeElement.getBoundingClientRect().width ?? 1;
    context.lineWidth = lineWidth / cssWidth;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    points.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.stroke();
    context.restore();
  }

  private async loadProfiles(): Promise<void> {
    try {
      const profiles = await this.handwriting.profiles();
      this.profiles.set(profiles);
      const selectedId = this.selectedProfileId() || profiles[0]?.id || '';
      this.selectedProfileId.set(selectedId);
      if (selectedId) await this.loadAttempts();
    } catch (error) {
      this.setError(error);
    }
  }

  private async loadAttempts(): Promise<void> {
    const profileId = this.selectedProfileId();
    const literal = this.strokeData()?.literal;
    if (!profileId || !literal) {
      this.savedAttempts.set([]);
      return;
    }
    try {
      this.savedAttempts.set(await this.handwriting.attempts(profileId, literal));
    } catch (error) {
      this.setError(error);
    }
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
