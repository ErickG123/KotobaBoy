import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import type { RomIdentity } from '../../shared/models/game.model';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

@Component({
  selector: 'app-home-page',
  imports: [
    RouterLink,
    KbIconComponent,
    KbBadgeComponent,
    KbEmptyStateComponent,
    KbSectionHeaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  protected readonly state = inject(AppStateService);
  protected readonly tauri = inject(TauriBridgeService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly featuredGame = computed(() => {
    const active = this.state.activeGame();
    if (active) return active;
    return this.state.games()[0] ?? null;
  });

  protected readonly recentGames = computed(() => this.state.games().slice(0, 4));
  protected readonly recentWords = computed(() => this.state.vocabularyItems().slice(0, 5));

  protected async importAndLaunch(): Promise<void> {
    if (!this.tauri.isDesktop || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()) {
        await this.tauri.invoke('flush_sram');
      }
      const identity = await this.tauri.invoke<RomIdentity | null>('select_and_load_rom');
      if (!identity) return;
      this.state.activeRom.set(identity);
      this.state.emulatorPaused.set(false);
      await this.state.refreshLibrary();
      await this.router.navigateByUrl('/emulator');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async launchGame(sha256: string): Promise<void> {
    if (!this.tauri.isDesktop || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()?.sha256 !== sha256) {
        if (this.state.activeRom()) {
          await this.tauri.invoke('flush_sram');
        }
        const identity = await this.tauri.invoke<RomIdentity>('launch_catalog_game', { sha256 });
        this.state.activeRom.set(identity);
        this.state.emulatorPaused.set(false);
      }
      await this.router.navigateByUrl('/emulator');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
    return `${Math.round(bytes / 1024)} KiB`;
  }

  protected formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleDateString('pt-BR');
  }
}
