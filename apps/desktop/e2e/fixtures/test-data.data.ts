import type {
  GameSummaryMock,
  OcrResultMock,
  RomIdentityMock,
  VocabularyItemMock,
} from '../models/tauri-mock.model';

export const FIXTURE_GAME_GB: GameSummaryMock = {
  sha256: '1111111111111111111111111111111111111111111111111111111111111111',
  platform: 'gb',
  fileName: 'kotobaboy-homebrew.gb',
  sizeBytes: 32_768,
  available: true,
};

export const FIXTURE_GAME_GBC: GameSummaryMock = {
  sha256: '2222222222222222222222222222222222222222222222222222222222222222',
  platform: 'gbc',
  fileName: 'kotobaboy-homebrew.gbc',
  sizeBytes: 65_536,
  available: true,
};

export const FIXTURE_GAME_GBA: GameSummaryMock = {
  sha256: '3333333333333333333333333333333333333333333333333333333333333333',
  platform: 'gba',
  fileName: 'kotobaboy-homebrew.gba',
  sizeBytes: 131_072,
  available: true,
};

export const FIXTURE_GAMES: GameSummaryMock[] = [
  FIXTURE_GAME_GB,
  FIXTURE_GAME_GBC,
  FIXTURE_GAME_GBA,
];

export const FIXTURE_ROM_GB: RomIdentityMock = {
  platform: FIXTURE_GAME_GB.platform,
  sha256: FIXTURE_GAME_GB.sha256,
  sizeBytes: FIXTURE_GAME_GB.sizeBytes,
};

export const FIXTURE_ROM_GBA: RomIdentityMock = {
  platform: FIXTURE_GAME_GBA.platform,
  sha256: FIXTURE_GAME_GBA.sha256,
  sizeBytes: FIXTURE_GAME_GBA.sizeBytes,
};

export const FIXTURE_OCR_RESULT: OcrResultMock = {
  text: '冒険に出かけよう！',
  modelRevision: 'manga-ocr-e2e-v1',
  elapsedMs: 42,
};

export const FIXTURE_VOCABULARY: VocabularyItemMock[] = [
  {
    id: 1,
    surface: '冒険',
    reading: 'ぼうけん',
    baseForm: '冒険',
    meaningPt: 'aventura; expedição',
    jlptLevel: 'N3',
    gameSha256: FIXTURE_GAME_GB.sha256,
    createdAt: '2026-12-01T12:00:00Z',
  },
  {
    id: 2,
    surface: '出かける',
    reading: 'でかける',
    baseForm: '出かける',
    meaningPt: 'sair; partir',
    jlptLevel: 'N5',
    gameSha256: FIXTURE_GAME_GBA.sha256,
    createdAt: '2026-12-02T12:00:00Z',
  },
];
