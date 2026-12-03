export interface SaveSlot {
  id: string;
  name: string;
  romSha256: string;
  savedAt: string;
  width: number;
  height: number;
  thumbnailPng: number[];
}

export interface SaveSlotViewModel extends SaveSlot {
  savedAtLabel: string;
  thumbnailUrl: string;
}
