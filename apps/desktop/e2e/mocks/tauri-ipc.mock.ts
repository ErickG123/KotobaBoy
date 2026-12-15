import type { Page } from '@playwright/test';
import type {
  AudioDiagnosticsMock,
  HealthResponseMock,
  OcrResultMock,
  TauriMockScenario,
} from '../models/tauri-mock.model';

function createDefaultScenario(scenario: TauriMockScenario = {}): Required<TauriMockScenario> {
  const defaultHealth: HealthResponseMock = {
    appVersion: '0.1.0-e2e',
    platform: 'windows',
    services: {
      emulator: 'ready',
      ocr: scenario.ocrReady === false ? 'unavailable' : 'ready',
      languageData: 'ready',
      sessionState: scenario.activeRom ? 'running' : 'idle',
      ...scenario.health?.services,
    },
    ...scenario.health,
  };

  const defaultAudio: AudioDiagnosticsMock = {
    sampleRateHz: 96_000,
    channels: 2,
    producedFrames: 4_800,
    droppedFrames: 0,
    nonSilentSamples: 9_600,
    deviceName: 'E2E Virtual Audio Device',
    outputSampleRateHz: 48_000,
    outputChannels: 2,
    streamActive: true,
    callbackFrames: 2_400,
    underrunFrames: 0,
    bufferCapacityFrames: 16_384,
    bufferOccupancyFrames: 512,
    outputError: null,
    ...scenario.audioDiagnostics,
  };

  return {
    health: defaultHealth,
    games: scenario.games ?? [],
    activeRom: scenario.activeRom ?? null,
    selectRomResult: scenario.selectRomResult ?? null,
    ocrReady: scenario.ocrReady ?? true,
    ocrResult: scenario.ocrResult ?? {
      text: '冒険に出かけよう！',
      modelRevision: 'manga-ocr-e2e-v1',
      elapsedMs: 35,
    },
    deferOcr: scenario.deferOcr ?? false,
    ocrError: scenario.ocrError ?? null,
    vocabulary: scenario.vocabulary ?? [],
    languageDataRelease: scenario.languageDataRelease ?? '2026.12.01-e2e',
    audioDiagnostics: defaultAudio,
    commandErrors: scenario.commandErrors ?? {},
  };
}

export async function installTauriMock(
  page: Page,
  scenario: TauriMockScenario = {},
): Promise<void> {
  const resolved = createDefaultScenario(scenario);

  await page.addInitScript((initial: ReturnType<typeof createDefaultScenario>) => {
    interface CallbackEntry {
      fn: (payload: unknown) => void;
      once: boolean;
    }

    interface ListenerEntry {
      event: string;
      handlerId: number;
    }

    interface PendingOcrJob {
      resolve: (value: OcrResultMock) => void;
      reject: (reason?: unknown) => void;
    }

    const callbacks = new Map<number, CallbackEntry>();
    const listeners = new Map<number, ListenerEntry>();
    let nextCallbackId = 1;
    let nextListenerId = 1;

    let games = structuredClone(initial.games);
    let activeRom = structuredClone(initial.activeRom);
    let nextSelectRom = structuredClone(initial.selectRomResult);
    let vocabulary = structuredClone(initial.vocabulary);
    const ocrReady = initial.ocrReady;
    const deferOcr = initial.deferOcr;
    const ocrError = initial.ocrError;
    const defaultOcrResult = initial.ocrResult;
    const commandErrors: Record<string, string> = { ...initial.commandErrors };

    let paused = false;
    let speedMultiplier = 1;
    let frameSequence = 1;
    let audioMuted = false;
    let audioVolume = 80;
    const audioDiagnostics = { ...initial.audioDiagnostics };

    const calls: Array<{ cmd: string; args: Record<string, unknown> | null; timestampMs: number }> =
      [];
    const pendingOcrJobs: PendingOcrJob[] = [];

    const dialogs: Array<{
      id: number;
      gameSha256: string;
      text: string;
      correctedText: string | null;
      translation: string | null;
      createdAt: string;
    }> = [];
    const glossary: Array<{
      id: number;
      gameSha256: string;
      sourceTerm: string;
      targetTerm: string;
      note: string;
    }> = [];
    const studyCards: Array<Record<string, unknown>> = [];
    const learnerProfiles = [{ id: 1, name: 'Perfil E2E', createdAt: '2026-12-01T00:00:00Z' }];
    const stateSlots: Array<{ slot: number; label: string; updatedAt: string }> = [
      { slot: 1, label: 'Slot 1', updatedAt: '2026-12-01T00:00:00Z' },
    ];

    function buildFramePacket(
      width: number,
      height: number,
      seq: number,
    ): ArrayBuffer {
      const stride = width * 4;
      const headerBytes = 28;
      const buffer = new ArrayBuffer(headerBytes + stride * height);
      const view = new DataView(buffer);
      view.setBigUint64(0, BigInt(seq), true);
      view.setUint32(16, width, true);
      view.setUint32(20, height, true);
      view.setUint32(24, stride, true);

      const pixels = new Uint8ClampedArray(buffer, headerBytes);
      const tint = (seq * 17) % 200;
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = 30 + (tint % 60);
        pixels[i + 1] = 110;
        pixels[i + 2] = 90 + (tint % 80);
        pixels[i + 3] = 255;
      }
      return buffer;
    }

    function emitEvent(event: string, payload: unknown): void {
      for (const listener of listeners.values()) {
        if (listener.event !== event) continue;
        const cb = callbacks.get(listener.handlerId);
        if (!cb) continue;
        cb.fn({ event, id: listener.handlerId, payload });
        if (cb.once) callbacks.delete(listener.handlerId);
      }
    }

    function transformCallback(fn: (payload: unknown) => void, once = false): number {
      const id = nextCallbackId++;
      callbacks.set(id, { fn, once });
      return id;
    }

    function sanitizeArgs(rawArgs: unknown): Record<string, unknown> | null {
      if (rawArgs === undefined || rawArgs === null) return null;
      if (rawArgs instanceof Uint8Array || rawArgs instanceof ArrayBuffer) {
        return { byteLength: rawArgs.byteLength };
      }
      if (typeof rawArgs === 'object') {
        return { ...(rawArgs as Record<string, unknown>) };
      }
      return { value: rawArgs };
    }

    async function invoke(
      cmd: string,
      args?: unknown,
    ): Promise<unknown> {
      calls.push({ cmd, args: sanitizeArgs(args), timestampMs: Date.now() });

      const injectedError = commandErrors[cmd];
      if (injectedError) {
        throw new Error(injectedError);
      }

      const params =
        args && typeof args === 'object' && !(args instanceof Uint8Array)
          ? (args as Record<string, unknown>)
          : {};

      switch (cmd) {
        case 'plugin:event|listen': {
          const eventName = String(params['event'] ?? '');
          const handlerId = Number(params['handler'] ?? 0);
          const id = nextListenerId++;
          listeners.set(id, { event: eventName, handlerId });
          return id;
        }
        case 'plugin:event|unlisten': {
          const eventId = Number(params['eventId'] ?? 0);
          listeners.delete(eventId);
          return null;
        }
        case 'plugin:dialog|open':
        case 'plugin:dialog|save':
          return null;

        case 'current_window_label':
          return 'main';
        case 'health':
          return initial.health;
        case 'emulator_status':
          return {
            status: {
              state: activeRom ? (paused ? 'paused' : 'running') : 'idle',
              platform: activeRom?.platform ?? null,
              romSha256: activeRom?.sha256 ?? null,
              frameCount: frameSequence,
              fps: paused ? 0 : 60 * speedMultiplier,
              speedMultiplier,
              rewindBufferedFrames: 120,
            },
            capabilities: {
              gb: true,
              gbc: true,
              gba: true,
              audioOutput: audioDiagnostics.outputError ? 'unavailable' : 'ready',
              saveStates: 'ready',
              memoryDomains: 'ready',
            },
            modifiedSession: false,
          };
        case 'library_games':
          return games;
        case 'select_and_load_rom': {
          if (!nextSelectRom) return null;
          activeRom = { ...nextSelectRom };
          paused = false;
          if (!games.some((g) => g.sha256 === activeRom?.sha256)) {
            games = [
              ...games,
              {
                sha256: activeRom.sha256,
                platform: activeRom.platform,
                fileName: `imported-${activeRom.platform}.${activeRom.platform}`,
                sizeBytes: activeRom.sizeBytes,
                available: true,
              },
            ];
          }
          return activeRom;
        }
        case 'launch_catalog_game': {
          const sha = String(params['sha256'] ?? '');
          const found = games.find((g) => g.sha256 === sha);
          if (!found) throw new Error('Jogo não encontrado na biblioteca.');
          activeRom = {
            platform: found.platform,
            sha256: found.sha256,
            sizeBytes: found.sizeBytes,
          };
          paused = false;
          frameSequence = 1;
          return activeRom;
        }
        case 'remove_library_game': {
          const sha = String(params['sha256'] ?? '');
          games = games.filter((g) => g.sha256 !== sha);
          return null;
        }
        case 'read_latest_frame': {
          if (!paused) frameSequence += 1;
          const isGba = activeRom?.platform === 'gba';
          return buildFramePacket(isGba ? 240 : 160, isGba ? 160 : 144, frameSequence);
        }
        case 'pause_emulator':
          paused = true;
          return null;
        case 'resume_emulator':
          paused = false;
          return null;
        case 'reset_emulator':
          frameSequence = 1;
          paused = false;
          return null;
        case 'advance_emulator_frame':
          frameSequence += 1;
          return null;
        case 'set_emulator_speed':
          speedMultiplier = Number(params['multiplier'] ?? 1);
          return null;
        case 'set_emulator_rewind_policy':
        case 'rewind_emulator':
        case 'set_emulator_keys':
        case 'flush_sram':
        case 'set_emulator_cheats':
          return null;
        case 'read_emulator_memory':
          return Array.from({ length: Number(params['length'] ?? 64) }, (_, idx) => idx % 256);

        case 'audio_diagnostics':
          return {
            ...audioDiagnostics,
            streamActive: !audioMuted && !audioDiagnostics.outputError,
          };
        case 'set_audio_volume':
          audioVolume = Number(params['volume'] ?? audioVolume);
          return null;
        case 'set_audio_muted':
          audioMuted = Boolean(params['muted']);
          return null;

        case 'save_state':
        case 'load_state':
        case 'save_state_slot':
        case 'load_state_slot':
        case 'rename_state_slot':
          return stateSlots[0];
        case 'quick_resume_available':
          return false;
        case 'list_state_slots':
          return stateSlots;
        case 'export_save_state':
        case 'import_save_state':
          return true;

        case 'ocr_status':
          return ocrReady;
        case 'cancel_ocr': {
          while (pendingOcrJobs.length > 0) {
            const job = pendingOcrJobs.shift();
            job?.reject(new Error('OCR cancelado pelo usuário.'));
          }
          return null;
        }
        case 'recognize_crop': {
          if (ocrError) {
            throw new Error(ocrError);
          }
          if (!deferOcr) {
            return defaultOcrResult;
          }
          return await new Promise<OcrResultMock>((resolve, reject) => {
            pendingOcrJobs.push({ resolve, reject });
          });
        }

        case 'list_vocabulary':
          return vocabulary;
        case 'save_vocabulary': {
          const item = {
            id: vocabulary.length + 1,
            surface: String(params['surface'] ?? '冒険'),
            reading: String(params['reading'] ?? 'ぼうけん'),
            baseForm: String(params['baseForm'] ?? '冒険'),
            meaningPt: String(params['meaningPt'] ?? 'aventura'),
            jlptLevel: 'N3',
            gameSha256: activeRom?.sha256 ?? null,
            createdAt: new Date().toISOString(),
          };
          vocabulary = [item, ...vocabulary];
          return item;
        }
        case 'remove_vocabulary': {
          const id = Number(params['id'] ?? 0);
          vocabulary = vocabulary.filter((v) => v.id !== id);
          return null;
        }

        case 'language_data_release':
          return initial.languageDataRelease;
        case 'grammar_ruleset_version':
          return 'e2e-grammar-1.0';
        case 'analyze_japanese': {
          const text = String(params['text'] ?? '');
          if (!text) return [];
          return [
            {
              surface: '冒険',
              reading: 'ぼうけん',
              baseForm: '冒険',
              partOfSpeech: '名詞',
              jlptLevel: 'N3',
              meanings: ['aventura'],
            },
            {
              surface: 'に',
              reading: 'に',
              baseForm: 'に',
              partOfSpeech: '助詞',
              jlptLevel: 'N5',
              meanings: ['para', 'em'],
            },
            {
              surface: '出かけよう',
              reading: 'でかけよう',
              baseForm: '出かける',
              partOfSpeech: '動詞',
              jlptLevel: 'N5',
              meanings: ['sair', 'partir'],
            },
          ];
        }
        case 'analyze_japanese_grammar':
          return {
            matches: [
              {
                patternId: 'volitional-よう',
                title: 'Forma volitiva (〜よう)',
                level: 'N4',
                explanationPt: 'Expressa convite ou intenção de agir ("vamos...").',
                matchedText: '出かけよう',
              },
            ],
          };
        case 'lookup_japanese_word':
          return [
            {
              expression: String(params['term'] ?? '冒険'),
              reading: 'ぼうけん',
              meanings: ['aventura', 'expedição'],
              jlptLevel: 'N3',
            },
          ];
        case 'lookup_kanji':
          return {
            literal: String(params['literal'] ?? '冒'),
            meanings: ['arriscar', 'ousar'],
            onyomi: ['ボウ'],
            kunyomi: ['おか.す'],
            jlptLevel: 'N3',
            strokeCount: 9,
          };
        case 'lookup_kanji_strokes':
          return null;
        case 'analyze_game_corpus':
          return { totalTokens: 120, uniqueWords: 45, estimatedJlpt: 'N4' };

        case 'list_dialogs':
        case 'list_companion_dialogs':
          return dialogs;
        case 'save_dialog': {
          const entry = {
            id: dialogs.length + 1,
            gameSha256: String(params['gameSha256'] ?? ''),
            text: String(params['text'] ?? ''),
            correctedText: null,
            translation: null,
            createdAt: new Date().toISOString(),
          };
          dialogs.unshift(entry);
          return entry;
        }
        case 'correct_dialog':
        case 'remove_dialog':
        case 'save_translation':
        case 'store_capture_png':
          return null;

        case 'list_glossary':
          return glossary;
        case 'save_glossary_entry': {
          const entry = {
            id: glossary.length + 1,
            gameSha256: String(params['gameSha256'] ?? ''),
            sourceTerm: String(params['sourceTerm'] ?? '冒険'),
            targetTerm: String(params['targetTerm'] ?? 'aventura'),
            note: String(params['note'] ?? ''),
          };
          glossary.push(entry);
          return entry;
        }
        case 'remove_glossary_entry':
          return null;

        case 'list_learner_profiles':
          return learnerProfiles;
        case 'create_learner_profile':
          return learnerProfiles[0];
        case 'learning_estimates':
          return [];
        case 'learning_profile_settings':
          return { targetJlpt: 'N4', studyMode: 'assisted' };
        case 'daily_learning_analytics_for_windows':
          return [];
        case 'daily_review_goal':
          return { dailyGoal: 20, reviewedToday: 5 };
        case 'set_daily_review_goal':
          return null;
        case 'list_due_study_cards':
        case 'list_study_cards':
          return studyCards;
        case 'save_study_card':
        case 'review_study_card':
        case 'record_study_attempt':
          return null;
        case 'list_corrected_study_sources':
        case 'list_study_attempts':
        case 'list_kanji_handwriting_attempts':
        case 'list_adventure_timeline':
        case 'list_adventure_sessions':
        case 'list_knowledge_entities':
        case 'list_knowledge_assertions':
        case 'list_speaker_profiles':
        case 'list_dialog_speaker_assignments':
        case 'list_knowledge_assertion_conflicts':
        case 'list_reading_captures':
          return [];
        case 'get_reading_position':
          return null;
        case 'current_app_session':
          return {
            gameSha256: activeRom?.sha256 ?? null,
            sessionNumber: 1,
          };
        case 'local_ollama_models':
          return [];
        case 'translate_locally':
          return {
            naturalTranslation: 'Vamos partir em uma aventura!',
            literalTranslation: 'Para a aventura vamos sair!',
          };
        case 'cancel_translation':
        case 'cancel_companion_chat':
        case 'publish_companion_state':
        case 'open_companion_window':
          return null;
        case 'companion_chat_locally':
          return {
            reply: '「冒険に出かけよう！」significa "Vamos partir em uma aventura!".',
          };
        case 'get_companion_state':
          return null;
        case 'resource_usage':
          return {
            appDatabaseBytes: 65_536,
            languageDatabaseBytes: 1_048_576,
            captures: { count: 1, bytes: 12_288 },
            ocrCache: { count: 2, bytes: 24_576 },
          };
        case 'create_database_backup':
          return { path: 'e2e-backup.sqlite3', sizeBytes: 65_536 };
        case 'inspect_database_backup':
          return { valid: true, schemaVersion: 1, tableCount: 12 };
        case 'restore_database_backup':
        case 'prune_pre_restore_backups':
          return null;

        default:
          throw new Error(`Unknown Tauri command in E2E mock: ${cmd}`);
      }
    }

    const targetWindow = window as unknown as Record<string, unknown>;
    targetWindow['isTauri'] = true;
    targetWindow['__TAURI_INTERNALS__'] = {
      invoke,
      transformCallback,
      metadata: {
        currentWindow: { label: 'main' },
        currentWebview: { label: 'main' },
      },
    };
    targetWindow['__TAURI_EVENT_PLUGIN_INTERNALS__'] = {
      unregisterListener: (event: string, eventId: number) => {
        const entry = listeners.get(eventId);
        if (entry && entry.event === event) {
          listeners.delete(eventId);
        }
      },
    };
    targetWindow['__KOTOBABOY_E2E_MOCK__'] = {
      calls,
      resolvePendingOcr: (result?: OcrResultMock) => {
        const job = pendingOcrJobs.shift();
        if (!job) return false;
        job.resolve(result ?? defaultOcrResult);
        return true;
      },
      rejectPendingOcr: (message: string) => {
        const job = pendingOcrJobs.shift();
        if (!job) return false;
        job.reject(new Error(message));
        return true;
      },
      pendingOcrCount: () => pendingOcrJobs.length,
      emitEvent,
      setNextSelectRom: (rom: typeof nextSelectRom) => {
        nextSelectRom = rom;
      },
      setCommandError: (cmd: string, message: string | null) => {
        if (message === null) {
          delete commandErrors[cmd];
        } else {
          commandErrors[cmd] = message;
        }
      },
    };
  }, resolved);
}
