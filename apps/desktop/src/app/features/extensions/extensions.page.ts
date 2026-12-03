import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProviderRegistrySnapshot } from './models/provider-registry.model';
import { ProviderRegistryService } from './services/provider-registry.service';
import { buildProviderRegistry } from './utils/provider-registry.util';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

@Component({
  selector: 'app-extensions-page',
  imports: [KbSectionHeaderComponent, RouterLink],
  templateUrl: './extensions.page.html',
  styleUrl: './extensions.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExtensionsPage implements OnInit {
  private readonly registry = inject(ProviderRegistryService);
  protected readonly busy = signal(false);
  protected readonly checkingOllama = signal(false);
  protected readonly checkingVoices = signal(false);
  protected readonly error = signal('');
  protected readonly snapshot = signal<ProviderRegistrySnapshot>({
    ocrConfigured: false,
    dictionaryRelease: null,
    grammarRulesetVersion: 'unknown',
    ollamaModels: null,
    localJapaneseVoices: null,
  });
  protected readonly providers = computed(() => buildProviderRegistry(this.snapshot()));

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  protected async refresh(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const [ocrConfigured, dictionaryRelease, grammarRulesetVersion] = await Promise.all([
        this.registry.ocrConfigured(),
        this.registry.dictionaryRelease(),
        this.registry.grammarRulesetVersion(),
      ]);
      this.snapshot.update((current) => ({
        ...current,
        ocrConfigured,
        dictionaryRelease,
        grammarRulesetVersion,
      }));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async checkOllama(): Promise<void> {
    if (this.checkingOllama()) return;
    this.checkingOllama.set(true);
    try {
      const ollamaModels = await this.registry.localOllamaModels();
      this.snapshot.update((current) => ({ ...current, ollamaModels }));
    } catch (error) {
      this.snapshot.update((current) => ({ ...current, ollamaModels: [] }));
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.checkingOllama.set(false);
    }
  }

  protected checkLocalVoices(): void {
    this.checkingVoices.set(true);
    try {
      const voices =
        typeof window === 'undefined' ? [] : (window.speechSynthesis?.getVoices() ?? []);
      const count = voices.filter(
        (voice) => voice.localService && voice.lang.toLowerCase().startsWith('ja'),
      ).length;
      this.snapshot.update((current) => ({ ...current, localJapaneseVoices: count }));
    } finally {
      this.checkingVoices.set(false);
    }
  }
}
