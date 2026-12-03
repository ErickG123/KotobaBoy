import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import type {
  ComponentResourceUsage,
  ManagedComponentStatus,
} from './models/component-manager.model';
import { ComponentManagerService } from './services/component-manager.service';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

@Component({
  selector: 'app-component-manager-page',
  imports: [KbSectionHeaderComponent],
  templateUrl: './component-manager.page.html',
  styleUrl: './component-manager.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComponentManagerPage implements OnInit {
  private readonly manager = inject(ComponentManagerService);
  protected readonly busy = signal(false);
  protected readonly checkingModels = signal(false);
  protected readonly error = signal('');
  protected readonly appVersion = signal('');
  protected readonly platform = signal('');
  protected readonly components = signal<ManagedComponentStatus[]>([]);
  protected readonly resources = signal<ComponentResourceUsage | null>(null);
  protected readonly ollamaModels = signal<string[] | null>(null);

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  protected async refresh(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const [health, runtime, ocrConfigured, languageRelease, resources] = await Promise.all([
        this.manager.health(),
        this.manager.runtime(),
        this.manager.ocrConfigured(),
        this.manager.languageRelease(),
        this.manager.resources(),
      ]);
      this.appVersion.set(health.appVersion);
      this.platform.set(health.platform);
      this.resources.set(resources);
      this.components.set([
        {
          id: 'mgba',
          label: 'Core mGBA',
          state: health.services.emulator === 'ready' ? 'ready' : 'unavailable',
          version: 'mgba-0.10.5',
          detail: 'Runtime GB/GBC/GBA integrado; atualização é parte de um release do app.',
          managedByApp: true,
        },
        {
          id: 'audio',
          label: 'Saída de áudio CPAL',
          state: runtime.capabilities.audioOutput,
          version: null,
          detail: 'Backend nativo distribuído junto do aplicativo.',
          managedByApp: true,
        },
        {
          id: 'ocr',
          label: 'Worker OCR local',
          state: ocrConfigured ? 'ready' : 'unavailable',
          version: null,
          detail:
            'Disponibilidade observada no runtime; instalação/remover não são gerenciadas por esta tela.',
          managedByApp: false,
        },
        {
          id: 'language-data',
          label: 'Dados japoneses locais',
          state: languageRelease ? 'ready' : 'unavailable',
          version: languageRelease,
          detail: 'Banco opcional mantido em armazenamento local; nenhum download foi iniciado.',
          managedByApp: false,
        },
        {
          id: 'ollama',
          label: 'Ollama local',
          state:
            this.ollamaModels() === null
              ? 'not-checked'
              : this.ollamaModels()?.length
                ? 'ready'
                : 'unavailable',
          version: null,
          detail:
            'Provider opcional no próprio computador; só é consultado quando você aciona a verificação.',
          managedByApp: false,
        },
        {
          id: 'tts',
          label: 'Vozes TTS do sistema',
          state: 'not-managed',
          version: null,
          detail: 'Vozes são fornecidas pelo Windows/WebView; o app não instala nem remove vozes.',
          managedByApp: false,
        },
      ]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async checkOllama(): Promise<void> {
    if (this.checkingModels()) return;
    this.checkingModels.set(true);
    try {
      this.ollamaModels.set(await this.manager.localModels());
      await this.refresh();
    } catch (error) {
      this.ollamaModels.set([]);
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.checkingModels.set(false);
    }
  }

  protected formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  }

  protected totalResources(): number {
    const usage = this.resources();
    if (!usage) return 0;
    return (
      usage.appDatabaseBytes +
      usage.languageDatabaseBytes +
      usage.captures.bytes +
      usage.ocrCache.bytes
    );
  }
}
