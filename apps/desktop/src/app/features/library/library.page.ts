import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import type { GameSummary, RomIdentity } from '../../shared/models/game.model';
import type { CompatibilityFilter } from './models/compatibility.model';
import { CompatibilityService } from './services/compatibility.service';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { KbSectionHeaderComponent } from '../../shared/ui/section-header/kb-section-header.component';

type PlatformFilter = 'all' | 'gb' | 'gbc' | 'gba';
type SortKey = 'name' | 'platform' | 'size';
type ViewLayout = 'grid' | 'list';

@Component({
  selector: 'app-library-page',
  imports: [KbIconComponent, KbBadgeComponent, KbEmptyStateComponent, KbSectionHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './library.page.html',
  styleUrl: './library.page.scss',
})
export class LibraryPage {
  protected readonly state = inject(AppStateService);
  protected readonly tauri = inject(TauriBridgeService);
  protected readonly compatibility = inject(CompatibilityService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly platformFilter = signal<PlatformFilter>('all');
  protected readonly compatibilityFilter = signal<CompatibilityFilter>('all');
  protected readonly sortBy = signal<SortKey>('name');
  protected readonly viewLayout = signal<ViewLayout>('grid');
  protected readonly expandedDetailsSha = signal<string | null>(null);

  protected toggleDetails(sha256: string): void {
    this.expandedDetailsSha.update((current) => (current === sha256 ? null : sha256));
  }

  protected readonly platformOptions: Array<{ value: PlatformFilter; label: string }> = [
    { value: 'all', label: 'Todos' },
    { value: 'gb', label: 'GB' },
    { value: 'gbc', label: 'GBC' },
    { value: 'gba', label: 'GBA' },
  ];

  protected readonly filteredGames = computed(() => {
    const q = this.query().trim().toLowerCase();
    const platform = this.platformFilter();
    const compat = this.compatibilityFilter();
    const sort = this.sortBy();

    const filtered = this.state.games().filter((game) => {
      if (platform !== 'all' && game.platform.toLowerCase() !== platform) return false;
      if (compat !== 'all' && this.compatibility.summaryFor(game.sha256).status !== compat) {
        return false;
      }
      if (!q) return true;
      return game.fileName.toLowerCase().includes(q) || game.sha256.toLowerCase().includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sort === 'platform') return a.platform.localeCompare(b.platform);
      if (sort === 'size') return b.sizeBytes - a.sizeBytes;
      return a.fileName.localeCompare(b.fileName);
    });
  });

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onSortChange(event: Event): void {
    this.sortBy.set((event.target as HTMLSelectElement).value as SortKey);
  }

  protected onCompatibilityFilterChange(event: Event): void {
    this.compatibilityFilter.set((event.target as HTMLSelectElement).value as CompatibilityFilter);
  }

  protected compatibilityLabel(sha256: string): string {
    const summary = this.compatibility.summaryFor(sha256);
    switch (summary.status) {
      case 'verified':
        return `Compatível (${summary.verifiedCount} verif.)`;
      case 'partial':
        return `Parcial (${summary.verifiedCount} verif., ${summary.partialCount + summary.outdatedCount} pend.)`;
      case 'failed':
        return `Falha (${summary.failedCount})`;
      default:
        return 'Sem evidência';
    }
  }

  protected resetFilters(): void {
    this.query.set('');
    this.platformFilter.set('all');
    this.compatibilityFilter.set('all');
  }

  protected async importRom(): Promise<void> {
    if (!this.tauri.isDesktop || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()) {
        await this.tauri.invoke('flush_sram');
      }
      const identity = await this.tauri.invoke<RomIdentity | null>('select_and_load_rom');
      if (!identity) return;
      this.state.setActiveRom(identity);
      this.state.emulatorPaused.set(false);
      await this.state.refreshLibrary();
      await this.router.navigateByUrl('/emulator');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async launchGame(game: GameSummary): Promise<void> {
    if (!this.tauri.isDesktop || this.busy() || !game.available) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()?.sha256 !== game.sha256) {
        if (this.state.activeRom()) {
          await this.tauri.invoke('flush_sram');
        }
        const identity = await this.tauri.invoke<RomIdentity>('launch_catalog_game', {
          sha256: game.sha256,
        });
        this.state.setActiveRom(identity);
        this.state.emulatorPaused.set(false);
      }
      await this.router.navigateByUrl('/emulator');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeGame(sha256: string): Promise<void> {
    if (!this.tauri.isDesktop || this.busy()) return;
    this.error.set('');
    try {
      await this.tauri.invoke('remove_library_game', { sha256 });
      await this.state.refreshLibrary();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
    return `${Math.round(bytes / 1024)} KiB`;
  }
}
