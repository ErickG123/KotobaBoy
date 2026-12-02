export type OcrPreprocessing =
  'original' | 'nearest-2x' | 'nearest-4x' | 'nearest-6x' | 'gray-contrast-4x' | 'threshold-4x';

export interface OcrImageOptions {
  scale: number;
  filter: 'none' | 'gray-contrast' | 'threshold';
}
