import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { AudioDiagnostics } from '../../../core/models/audio-diagnostics.model';
import type {
  DeveloperInspectionSnapshot,
  EmulatorInspectionStatus,
  MemoryDomainName,
  RedactedDiagnosticSnapshot,
} from '../models/developer-studio.model';

@Injectable({ providedIn: 'root' })
export class DeveloperStudioService {
  private readonly tauri = inject(TauriBridgeService);

  async snapshot(): Promise<DeveloperInspectionSnapshot> {
    const [emulator, audio, ocrConfigured, dictionaryRelease] = await Promise.all([
      this.tauri.invoke<EmulatorInspectionStatus>('emulator_status'),
      this.tauri.invoke<AudioDiagnostics>('audio_diagnostics'),
      this.tauri.invoke<boolean>('ocr_status'),
      this.tauri.invoke<string | null>('language_data_release'),
    ]);
    return { capturedAt: Date.now(), emulator, audio, ocrConfigured, dictionaryRelease };
  }

  readMemory(domain: MemoryDomainName, offset: number, length: number): Promise<number[]> {
    return this.tauri.invoke('read_emulator_memory', { domain, offset, length });
  }
}

export function redactInspectionSnapshot(
  snapshot: DeveloperInspectionSnapshot,
): RedactedDiagnosticSnapshot {
  const { audio, emulator } = snapshot;
  return {
    capturedAt: snapshot.capturedAt,
    sessionState: emulator.status.state,
    capabilities: emulator.capabilities,
    audio: {
      sampleRateHz: audio.sampleRateHz,
      channels: audio.channels,
      outputSampleRateHz: audio.outputSampleRateHz,
      outputChannels: audio.outputChannels,
      streamActive: audio.streamActive,
      callbackFrames: audio.callbackFrames,
      producedFrames: audio.producedFrames,
      droppedFrames: audio.droppedFrames,
      underrunFrames: audio.underrunFrames,
      bufferCapacityFrames: audio.bufferCapacityFrames,
      bufferOccupancyFrames: audio.bufferOccupancyFrames,
      nonSilentSamples: audio.nonSilentSamples,
    },
    ocrConfigured: snapshot.ocrConfigured,
  };
}
