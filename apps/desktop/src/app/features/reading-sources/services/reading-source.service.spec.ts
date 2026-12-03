import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { ReadingCaptureInput, ReadingPositionInput } from '../models/reading-source.model';
import { ReadingSourceService } from './reading-source.service';

describe('ReadingSourceService', () => {
  it('uses local profile-scoped commands for explicit reading history', async () => {
    const calls: Array<{ command: string; args: unknown }> = [];
    const invoke = vi.fn(async <T>(command: string, args?: unknown): Promise<T> => {
      calls.push({ command, args });
      if (command === 'save_reading_capture') return 12 as T;
      if (command === 'delete_reading_capture') return true as T;
      if (command === 'get_reading_position') return null as T;
      if (command === 'save_reading_position') return undefined as T;
      return [] as T;
    });
    await TestBed.configureTestingModule({
      providers: [
        {
          provide: TauriBridgeService,
          useValue: { isDesktop: true, invoke },
        },
      ],
    }).compileComponents();
    const service = TestBed.inject(ReadingSourceService);
    const capture: ReadingCaptureInput = {
      profileId: 'reader-one',
      sourceKind: 'local-image',
      contentHash: 'a'.repeat(64),
      displayName: 'page.png',
      textSnapshot: '明日までに準備しとく。',
      createdAt: 1,
    };
    const position: ReadingPositionInput = {
      profileId: 'reader-one',
      editionHash: 'b'.repeat(64),
      pageIndex: 4,
      direction: 'rtl',
      zoomPercent: 125,
      updatedAt: 2,
    };

    expect(await service.profiles()).toEqual([]);
    expect(await service.saveCapture(capture)).toBe(12);
    expect(await service.captures(capture.profileId)).toEqual([]);
    expect(await service.deleteCapture(capture.profileId, 12)).toBe(true);
    expect(await service.readingPosition(position.profileId, position.editionHash)).toBeNull();
    await service.saveReadingPosition(position);
    expect(calls.map((call) => call.command)).toEqual([
      'list_learner_profiles',
      'save_reading_capture',
      'list_reading_captures',
      'delete_reading_capture',
      'get_reading_position',
      'save_reading_position',
    ]);
    expect(calls[1].args).toEqual({ capture });
    expect(calls[2].args).toEqual({ profileId: 'reader-one', limit: 50 });
    expect(calls[3].args).toEqual({ profileId: 'reader-one', captureId: 12 });
    expect(calls[4].args).toEqual({ profileId: 'reader-one', editionHash: position.editionHash });
    expect(calls[5].args).toEqual({ position });
  });
});
