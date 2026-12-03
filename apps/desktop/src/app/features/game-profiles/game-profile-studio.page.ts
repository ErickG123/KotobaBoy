import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import type {
  GameProfile,
  GameProfilePackage,
  GameProfileRegion,
} from './models/game-profile.model';
import { GameProfileStorageService } from './services/game-profile-storage.service';

@Component({
  selector: 'app-game-profile-studio-page',
  imports: [KbIconComponent, RouterLink],
  templateUrl: './game-profile-studio.page.html',
  styleUrl: './game-profile-studio.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameProfileStudioPage {
  protected readonly state = inject(AppStateService);
  private readonly storage = inject(GameProfileStorageService);
  protected readonly selectedGameSha256 = signal('');
  protected readonly selectedProfileId = signal('');
  protected readonly profiles = signal<GameProfile[]>([]);
  protected readonly profileName = signal('Perfil de diálogo');
  protected readonly gameRevision = signal('');
  protected readonly regionName = signal('Caixa de diálogo');
  protected readonly regionX = signal('8');
  protected readonly regionY = signal('88');
  protected readonly regionWidth = signal('144');
  protected readonly regionHeight = signal('48');
  protected readonly pendingImport = signal<GameProfilePackage | null>(null);
  protected readonly error = signal('');
  protected readonly selectedGame = computed(
    () => this.state.games().find((game) => game.sha256 === this.selectedGameSha256()) ?? null,
  );
  protected readonly selectedProfile = computed(
    () => this.profiles().find((profile) => profile.id === this.selectedProfileId()) ?? null,
  );

  protected setGame(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const game = this.state.games().find((item) => item.sha256 === value);
    this.selectedGameSha256.set(game?.sha256 ?? '');
    this.selectedProfileId.set('');
    this.profiles.set(game ? this.storage.list(game.sha256) : []);
    this.pendingImport.set(null);
    this.error.set('');
  }

  protected setProfileName(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.profileName.set(event.target.value);
  }

  protected setGameRevision(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.gameRevision.set(event.target.value);
  }

  protected setRegionField(field: 'name' | 'x' | 'y' | 'width' | 'height', event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (field === 'name') this.regionName.set(target.value);
    else if (field === 'x') this.regionX.set(target.value);
    else if (field === 'y') this.regionY.set(target.value);
    else if (field === 'width') this.regionWidth.set(target.value);
    else this.regionHeight.set(target.value);
  }

  protected createProfile(): void {
    const game = this.selectedGame();
    const platform = normalizePlatform(game?.platform);
    const name = this.profileName().trim();
    if (!game || !platform || !name || name.length > 64) {
      this.error.set('Escolha uma ROM compatível e informe um nome de até 64 caracteres.');
      return;
    }
    const profile: GameProfile = {
      schemaVersion: 1,
      id: crypto.randomUUID(),
      name,
      gameSha256: game.sha256.toLowerCase(),
      platform,
      gameRevision: this.gameRevision().trim() || null,
      strategy: 'ocr',
      regions: [],
    };
    this.persist(profile);
  }

  protected addRegion(): void {
    const profile = this.selectedProfile();
    if (!profile || profile.regions.length >= 32) return;
    const region: GameProfileRegion = {
      id: crypto.randomUUID(),
      name: this.regionName().trim(),
      order: profile.regions.length + 1,
      x: Number(this.regionX()),
      y: Number(this.regionY()),
      width: Number(this.regionWidth()),
      height: Number(this.regionHeight()),
      preprocessing: 'original',
    };
    const next = { ...profile, regions: [...profile.regions, region] };
    this.persist(next);
  }

  protected removeRegion(regionId: string): void {
    const profile = this.selectedProfile();
    if (!profile) return;
    const regions = profile.regions
      .filter((region) => region.id !== regionId)
      .map((region, index) => ({ ...region, order: index + 1 }));
    this.persist({ ...profile, regions });
  }

  protected selectProfile(profile: GameProfile): void {
    this.selectedProfileId.set(profile.id);
    this.profileName.set(profile.name);
    this.gameRevision.set(profile.gameRevision ?? '');
    this.error.set('');
  }

  protected updateProfileDetails(): void {
    const profile = this.selectedProfile();
    if (!profile) return;
    const name = this.profileName().trim();
    const revision = this.gameRevision().trim();
    if (!name || name.length > 64 || revision.length > 64) {
      this.error.set('O nome e a revisão aceitam até 64 caracteres; o nome é obrigatório.');
      return;
    }
    this.persist({ ...profile, name, gameRevision: revision || null });
  }

  protected deleteProfile(profile: GameProfile): void {
    if (!window.confirm(`Excluir o perfil “${profile.name}” deste jogo?`)) return;
    if (!this.storage.remove(profile.gameSha256, profile.id)) {
      this.error.set('Não foi possível remover o perfil local.');
      return;
    }
    this.profiles.update((items) => items.filter((item) => item.id !== profile.id));
    this.selectedProfileId.set('');
  }

  protected async importProfile(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    const game = this.selectedGame();
    if (!file || !game) return;
    if (file.size > 64 * 1024) {
      this.error.set('O pacote de perfil excede o limite de 64 KiB.');
      return;
    }
    try {
      const imported = this.storage.parsePackage(await file.text(), game.sha256);
      const platform = normalizePlatform(game.platform);
      if (!imported || !platform || imported.profile.platform !== platform) {
        this.error.set('O perfil não corresponde ao hash e ao console desta ROM.');
        return;
      }
      this.pendingImport.set(imported);
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected confirmImport(): void {
    const imported = this.pendingImport();
    if (!imported) return;
    if (!this.storage.save(imported.profile)) {
      this.error.set('Não foi possível salvar o perfil importado neste dispositivo.');
      return;
    }
    this.pendingImport.set(null);
    this.profiles.set(this.storage.list(imported.profile.gameSha256));
    this.selectProfile(imported.profile);
  }

  protected cancelImport(): void {
    this.pendingImport.set(null);
  }

  protected exportProfile(profile: GameProfile): void {
    const serialized = this.storage.serialize(profile);
    if (!serialized) {
      this.error.set('O perfil não pôde ser validado para exportação.');
      return;
    }
    const url = URL.createObjectURL(new Blob([serialized], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotobaboy-profile-${profile.gameSha256.slice(0, 12)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  protected maxWidth(): number {
    return this.selectedProfile()?.platform === 'gba' ? 240 : 160;
  }

  protected maxHeight(): number {
    return this.selectedProfile()?.platform === 'gba' ? 160 : 144;
  }

  private persist(profile: GameProfile): void {
    if (!this.storage.save(profile)) {
      this.error.set('Perfil inválido ou limite de armazenamento local atingido.');
      return;
    }
    this.profiles.set(this.storage.list(profile.gameSha256));
    this.selectedProfileId.set(profile.id);
    this.error.set('');
  }
}

function normalizePlatform(value: string | undefined): GameProfile['platform'] | null {
  const normalized = value?.toLowerCase();
  return normalized === 'gb' || normalized === 'gbc' || normalized === 'gba' ? normalized : null;
}
