export interface GameSummary {
  sha256: string;
  platform: string;
  fileName: string;
  sizeBytes: number;
  available: boolean;
}

export interface RomIdentity {
  platform: string;
  sha256: string;
  sizeBytes: number;
}
