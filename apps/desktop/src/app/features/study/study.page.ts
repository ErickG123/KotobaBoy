import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { StudyCard, StudyCardType, StudyGrade } from './models/study-card.model';
import type { StudyProfile } from './models/study-profile.model';
import { StudyService } from './services/study.service';

@Component({
  selector: 'app-study-page',
  templateUrl: './study.page.html',
  styleUrl: './study.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudyPage implements OnInit {
  private readonly study = inject(StudyService);
  protected readonly profiles = signal<StudyProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly cards = signal<StudyCard[]>([]);
  protected readonly currentIndex = signal(0);
  protected readonly revealed = signal(false);
  protected readonly draftAnswer = signal('');
  protected readonly front = signal('');
  protected readonly back = signal('');
  protected readonly sourceText = signal('');
  protected readonly cardType = signal<StudyCardType>('phrase');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly savedMessage = signal('');
  protected readonly currentCard = computed(() => this.cards()[this.currentIndex()] ?? null);
  protected readonly remaining = computed(() =>
    Math.max(0, this.cards().length - this.currentIndex()),
  );

  async ngOnInit(): Promise<void> {
    await this.loadProfiles();
  }

  protected setProfile(event: Event): void {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }

  protected setFront(event: Event): void {
    this.front.set((event.target as HTMLInputElement).value);
  }
  protected setBack(event: Event): void {
    this.back.set((event.target as HTMLInputElement).value);
  }
  protected setSource(event: Event): void {
    this.sourceText.set((event.target as HTMLTextAreaElement).value);
  }
  protected setDraftAnswer(event: Event): void {
    this.draftAnswer.set((event.target as HTMLTextAreaElement).value);
  }
  protected setType(event: Event): void {
    this.cardType.set((event.target as HTMLSelectElement).value as StudyCardType);
  }

  protected async createProfile(): Promise<void> {
    this.busy.set(true);
    try {
      const profile = {
        id: crypto.randomUUID(),
        name: 'Meu perfil',
        createdAt: Math.floor(Date.now() / 1000),
      };
      await this.study.createProfile(profile);
      await this.loadProfiles(profile.id);
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async addCard(): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId || !this.front().trim() || !this.back().trim()) return;
    this.busy.set(true);
    try {
      await this.study.saveCard({
        profileId,
        cardType: this.cardType(),
        front: this.front().trim(),
        back: this.back().trim(),
        sourceText: this.sourceText().trim() || null,
        gameSha256: null,
        dialogId: null,
        createdAt: Math.floor(Date.now() / 1000),
      });
      this.front.set('');
      this.back.set('');
      this.sourceText.set('');
      this.savedMessage.set('Cartão salvo. Ele aparece na revisão quando vencer.');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected reveal(): void {
    this.revealed.set(true);
  }

  protected async grade(grade: StudyGrade): Promise<void> {
    const card = this.currentCard();
    if (!card || !this.selectedProfileId()) return;
    this.busy.set(true);
    try {
      await this.study.review(
        this.selectedProfileId(),
        card.id,
        grade,
        Math.floor(Date.now() / 1000),
      );
      this.revealed.set(false);
      this.draftAnswer.set('');
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async loadProfiles(preferredId = ''): Promise<void> {
    try {
      this.profiles.set(await this.study.profiles());
      const nextId = preferredId || this.profiles()[0]?.id || '';
      this.selectedProfileId.set(nextId);
      if (!nextId) {
        this.cards.set([]);
        return;
      }
      await this.refresh();
    } catch (error) {
      this.setError(error);
    }
  }

  private async refresh(resetIndex = true): Promise<void> {
    if (resetIndex) this.currentIndex.set(0);
    this.revealed.set(false);
    const profileId = this.selectedProfileId();
    this.cards.set(
      profileId ? await this.study.dueCards(profileId, Math.floor(Date.now() / 1000)) : [],
    );
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
