export type OverlayMode = 'off' | 'subtitle' | 'bilingual';
export type OverlayPosition = 'above' | 'below';
export type OverlayContrast = 'standard' | 'high';

export interface OverlayPositionPoint {
  xPercent: number;
  yPercent: number;
}

export interface OverlayPreferences {
  mode: OverlayMode;
  position: OverlayPosition;
  customPosition: boolean;
  positionXPercent: number;
  positionYPercent: number;
  contrast: OverlayContrast;
  opacity: number;
  fontScale: number;
  widthPercent: number;
  durationSeconds: number;
  showFurigana: boolean;
}

export interface OverlayTextSegment {
  text: string;
  reading: string | null;
  tooltip: string | null;
}

export interface OverlayPayload {
  romSha256: string;
  sessionId: string;
  generation: number;
  frameSequence: number | null;
  sourceText: string;
  translatedText: string;
  expiresAt: number;
  roi: {
    x: number;
    y: number;
    width: number;
    height: number;
    frameWidth: number;
    frameHeight: number;
  } | null;
}

export interface OverlayExpectation {
  romSha256: string;
  sessionId: string;
  generation: number;
  sourceText: string;
  now: number;
  assistanceLevel: number;
  enabled: boolean;
}
