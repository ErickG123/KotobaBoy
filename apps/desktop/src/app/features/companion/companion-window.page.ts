import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { TauriBridgeService, type TauriUnlisten } from '../../core/services/tauri-bridge.service';
import type { CompanionToken } from './models/companion.model';
import type { SecondaryWindowState } from './models/secondary-window.model';
import { isSecondaryWindowState } from './models/secondary-window.model';
import { CompanionService } from './services/companion.service';
import { CompanionWindowLayoutService } from './services/companion-window-layout.service';

@Component({
  selector: 'app-companion-window-page',
  templateUrl: './companion-window.page.html',
  styleUrl: './companion-window.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanionWindowPage implements OnInit, OnDestroy {
  private readonly tauri = inject(TauriBridgeService);
  private readonly companion = inject(CompanionService);
  private readonly layout = inject(CompanionWindowLayoutService);
  protected readonly current = signal<SecondaryWindowState | null>(null);
  protected readonly tokens = signal<CompanionToken[]>([]);
  protected readonly error = signal('');
  private unlisten: TauriUnlisten | null = null;
  private unlistenLayout: TauriUnlisten | null = null;

  async ngOnInit(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    try {
      this.unlisten = await this.tauri.listen<unknown>('companion-state', (payload) => {
        this.accept(payload);
      });
      this.unlistenLayout = await this.layout.restoreAndTrack();
      const initial = await this.tauri.invoke<unknown>('get_companion_state');
      if (initial !== null) this.accept(initial);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  ngOnDestroy(): void {
    this.unlisten?.();
    this.unlisten = null;
    this.unlistenLayout?.();
    this.unlistenLayout = null;
  }

  private accept(payload: unknown): void {
    if (!isSecondaryWindowState(payload)) return;
    const previous = this.current();
    if (previous && payload.revision <= previous.revision) return;
    this.current.set(payload);
    this.tokens.set([]);
    this.error.set('');
    const sourceText = payload.text?.trim();
    if (!sourceText) return;
    const isCurrentCapture = (): boolean =>
      this.current()?.sessionId === payload.sessionId &&
      this.current()?.captureId === payload.captureId &&
      this.current()?.revision === payload.revision;
    void this.companion
      .analyze(sourceText)
      .then((tokens) => {
        if (isCurrentCapture()) this.tokens.set(tokens);
      })
      .catch((error: unknown) => {
        if (isCurrentCapture()) {
          this.error.set(error instanceof Error ? error.message : String(error));
        }
      });
  }
}
