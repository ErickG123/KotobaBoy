import { describe, expect, it } from 'vitest';
import type { DeveloperInspectionSnapshot } from '../models/developer-studio.model';
import { redactInspectionSnapshot } from './developer-studio.service';

describe('redactInspectionSnapshot', () => {
  it('exports counters without device names, errors, ROM identity, or dictionary details', () => {
    const snapshot: DeveloperInspectionSnapshot = {
      capturedAt: 1234,
      emulator: {
        status: { state: 'running' },
        capabilities: {
          gb: true,
          gbc: true,
          gba: true,
          audioOutput: 'ready',
          saveStates: 'ready',
          memoryDomains: 'unsupported',
        },
        modifiedSession: true,
      },
      audio: {
        sampleRateHz: 32768,
        channels: 2,
        producedFrames: 30,
        droppedFrames: 1,
        nonSilentSamples: 42,
        deviceName: 'private-output-name',
        outputSampleRateHz: 48_000,
        outputChannels: 2,
        streamActive: true,
        callbackFrames: 29,
        underrunFrames: 0,
        bufferCapacityFrames: 1024,
        bufferOccupancyFrames: 5,
        outputError: 'private-device-error',
      },
      ocrConfigured: true,
      dictionaryRelease: 'private-dictionary-path',
    };
    const exported = JSON.stringify(redactInspectionSnapshot(snapshot));
    expect(exported).not.toContain('private-output-name');
    expect(exported).not.toContain('private-device-error');
    expect(exported).not.toContain('private-dictionary-path');
    expect(exported).toContain('underrunFrames');
    expect(exported).not.toContain('modifiedSession');
  });
});
