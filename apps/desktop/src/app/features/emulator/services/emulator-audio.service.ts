import { Injectable, inject } from '@angular/core';
import { parsePcmPacket } from '../utils/pcm-audio.util';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';

@Injectable()
export class EmulatorAudioService {
  private readonly tauri = inject(TauriBridgeService);
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private readonly activeSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;
  private pumpBusy = false;

  async activate(hasActiveRom: boolean, volume: number, muted: boolean): Promise<string | null> {
    if (!hasActiveRom || !this.tauri.isDesktop) return null;
    try {
      this.context ??= new AudioContext();
      if (!this.gain) {
        this.gain = this.context.createGain();
        this.gain.connect(this.context.destination);
      }
      this.setGain(volume, muted);
      if (this.context.state === 'suspended') await this.context.resume();
      return null;
    } catch (error) {
      return `Áudio indisponível: ${String(error)}`;
    }
  }

  async pump(hasActiveRom: boolean, paused: boolean): Promise<string | null> {
    const context = this.context;
    if (!context || context.state !== 'running' || !hasActiveRom || paused || this.pumpBusy) {
      return null;
    }

    this.pumpBusy = true;
    try {
      const packetData = await this.tauri.invoke<ArrayBuffer>('read_audio_samples');
      const packet = parsePcmPacket(packetData);
      if (!packet) throw new Error('Pacote PCM inválido');
      const { frameCount, sampleRate, dataOffset, view } = packet;
      if (!frameCount) return null;

      const buffer = context.createBuffer(2, frameCount, sampleRate);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      for (let index = 0; index < frameCount; index++) {
        left[index] = view.getInt16(dataOffset + index * 4, true) / 32768;
        right[index] = view.getInt16(dataOffset + index * 4 + 2, true) / 32768;
      }

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gain ?? context.destination);
      this.nextPlaybackTime = Math.max(this.nextPlaybackTime, context.currentTime + 0.025);
      this.activeSources.add(source);
      source.onended = () => this.activeSources.delete(source);
      source.start(this.nextPlaybackTime);
      this.nextPlaybackTime += buffer.duration;
      return null;
    } catch (error) {
      return `Falha ao reproduzir áudio: ${String(error)}`;
    } finally {
      this.pumpBusy = false;
    }
  }

  setGain(volume: number, muted: boolean): void {
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.015);
    }
  }

  stop(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // The source may have finished between scheduling and cleanup.
      }
      source.disconnect();
    }
    this.activeSources.clear();
    this.nextPlaybackTime = this.context?.currentTime ?? 0;
  }

  async close(): Promise<void> {
    await this.context?.close();
    this.context = null;
    this.gain = null;
  }
}
