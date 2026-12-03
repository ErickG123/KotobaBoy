import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';

export interface GameProfileRegion {
  id: string;
  name: string;
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
  preprocessing: OcrPreprocessing;
}

export interface GameProfile {
  schemaVersion: 1;
  id: string;
  name: string;
  gameSha256: string;
  platform: 'gb' | 'gbc' | 'gba';
  gameRevision: string | null;
  strategy: 'ocr';
  regions: GameProfileRegion[];
}

export interface GameProfilePackage {
  schemaVersion: 1;
  profile: GameProfile;
  source: 'manual' | 'imported_file';
}
