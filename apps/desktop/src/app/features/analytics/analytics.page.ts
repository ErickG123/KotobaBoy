import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import type {
  AnalyticsProfileSettings,
  DailyLearningAggregate,
  KnowledgeEstimate,
  LearnerProfile,
} from './models/analytics.model';
import { AnalyticsService } from './services/analytics.service';
import { createLocalDayWindows } from './utils/local-day-window.util';

@Component({
  selector: 'app-analytics-page',
  imports: [DecimalPipe],
  templateUrl: './analytics.page.html',
  styleUrl: './analytics.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsPage implements OnInit {
  private readonly service = inject(AnalyticsService);
  protected readonly profiles = signal<LearnerProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly selectedGameSha256 = signal('');
  protected readonly days = signal(30);
  protected readonly aggregates = signal<DailyLearningAggregate[]>([]);
  protected readonly estimates = signal<KnowledgeEstimate[]>([]);
  protected readonly profileSettings = signal<AnalyticsProfileSettings>({ timezone: 'UTC' });
  protected readonly dailyGoal = signal(10);
  protected readonly profileName = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly totals = computed(() =>
    this.aggregates().reduce(
      (sum, row) => ({
        exposures: sum.exposures + row.exposures,
        lookups: sum.lookups + row.lookups,
        reveals: sum.reveals + row.reveals,
        answers: sum.answers + row.answers,
        correct: sum.correct + row.correctAnswers,
        reviews: sum.reviews + row.srsReviews,
      }),
      { exposures: 0, lookups: 0, reveals: 0, answers: 0, correct: 0, reviews: 0 },
    ),
  );
  protected readonly knowledgeCounts = computed(() => {
    const result = new Map<string, number>();
    for (const estimate of this.estimates())
      result.set(estimate.status, (result.get(estimate.status) ?? 0) + 1);
    return [...result.entries()].sort(([left], [right]) => left.localeCompare(right));
  });
  protected readonly accuracy = computed(() =>
    this.totals().answers ? (this.totals().correct / this.totals().answers) * 100 : null,
  );
  protected readonly todayReviewProgress = computed(() => {
    const today = createLocalDayWindows(1, this.profileSettings().timezone, Date.now())[0]
      ?.localDay;
    return this.aggregates().find((day) => day.localDay === today)?.srsReviews ?? 0;
  });
  protected readonly todayGoalPercent = computed(() =>
    this.dailyGoal() < 1
      ? 0
      : Math.min(100, Math.round((this.todayReviewProgress() / this.dailyGoal()) * 100)),
  );

  async ngOnInit(): Promise<void> {
    try {
      this.profiles.set(await this.service.profiles());
      this.selectedProfileId.set(this.profiles()[0]?.id ?? '');
      await this.refresh();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  protected async refresh(): Promise<void> {
    const id = this.selectedProfileId();
    if (!id || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const [estimates, goal, profileSettings] = await Promise.all([
        this.service.estimates(id),
        this.service.goal(id),
        this.service.profileSettings(id),
      ]);
      const windows = createLocalDayWindows(this.days(), profileSettings.timezone, Date.now());
      const aggregates = await this.service.analyticsForWindows(
        id,
        this.selectedGameSha256() || null,
        windows,
      );
      this.aggregates.set(aggregates);
      this.estimates.set(estimates);
      this.dailyGoal.set(goal?.target ?? 10);
      this.profileSettings.set(profileSettings);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async createProfile(): Promise<void> {
    const name = this.profileName().trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    try {
      const profileId = await this.service.createProfile(name);
      this.profileName.set('');
      this.profiles.set(await this.service.profiles());
      this.selectedProfileId.set(profileId);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
    await this.refresh();
  }

  protected async saveGoal(): Promise<void> {
    const id = this.selectedProfileId();
    if (!id) return;
    try {
      await this.service.setGoal(id, this.dailyGoal());
    } catch (error) {
      this.error.set(this.message(error));
    }
  }
  protected setProfile(event: Event): void {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }
  protected setGame(event: Event): void {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }
  protected setDays(event: Event): void {
    this.days.set(Number((event.target as HTMLSelectElement).value));
    void this.refresh();
  }
  protected setGoal(event: Event): void {
    this.dailyGoal.set(Number((event.target as HTMLInputElement).value));
  }
  protected setProfileName(event: Event): void {
    this.profileName.set((event.target as HTMLInputElement).value);
  }
  protected export(format: 'json' | 'csv' | 'markdown'): void {
    const payload = {
      schemaVersion: 1,
      algorithmVersion: 'profile-local-day-event-aggregate-v1',
      exportedAt: new Date().toISOString(),
      profileId: this.selectedProfileId(),
      periodDays: this.days(),
      gameSha256: this.selectedGameSha256() || null,
      timezone: this.profileSettings().timezone,
      totals: this.totals(),
      knowledgeStatusCounts: Object.fromEntries(this.knowledgeCounts()),
      daily: this.aggregates(),
    };
    const content =
      format === 'json'
        ? JSON.stringify(payload, null, 2)
        : format === 'csv'
          ? [
              'localDay,exposures,lookups,reveals,answers,correctAnswers,selfAssessments,srsReviews',
              ...this.aggregates().map((row) =>
                [
                  row.localDay,
                  row.exposures,
                  row.lookups,
                  row.reveals,
                  row.answers,
                  row.correctAnswers,
                  row.selfAssessments,
                  row.srsReviews,
                ].join(','),
              ),
            ].join('\n')
          : `# Relatório de estudo\n\n- Perfil: ${payload.profileId}\n- Período: ${payload.periodDays} dias\n- Fuso do perfil: ${payload.timezone}\n- Algoritmo: ${payload.algorithmVersion}\n- Dados globais de diálogos não foram atribuídos a este perfil.\n\n| Dia local | Exposições | Consultas | Ajuda | Respostas | Corretas | Revisões SRS |\n|---|---:|---:|---:|---:|---:|---:|\n${this.aggregates()
              .map(
                (row) =>
                  `| ${row.localDay} | ${row.exposures} | ${row.lookups} | ${row.reveals} | ${row.answers} | ${row.correctAnswers} | ${row.srsReviews} |`,
              )
              .join('\n')}`;
    const mime =
      format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'text/markdown';
    const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotobaboy-analytics.${format === 'markdown' ? 'md' : format}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  private message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
