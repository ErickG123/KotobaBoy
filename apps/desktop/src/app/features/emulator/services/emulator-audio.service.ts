import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';

@Injectable()
export class EmulatorAudioService {
  private readonly tauri = inject(TauriBridgeService);

  async activate(volume: number, muted: boolean): Promise<string | null> {
    if (!this.tauri.isDesktop) return null;
    try {
      await this.setGain(volume, muted);
      return null;
    } catch (error) {
      return `Saída de áudio indisponível: ${String(error)}`;
    }
  }

  async setGain(volume: number, muted: boolean): Promise<void> {
    if (!this.tauri.isDesktop) return;
    await this.tauri.invoke('set_audio_volume', { volume });
    await this.tauri.invoke('set_audio_muted', { muted });
  }
}
