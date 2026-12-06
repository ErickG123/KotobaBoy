export interface ScreenshotMetadata {
  id: string;
  romSha256: string;
  capturedAt: string;
  width: number;
  height: number;
  frameSequence?: number;
  sessionId?: string;
}

export interface StoredScreenshot extends ScreenshotMetadata {
  image: Blob;
}

export interface ScreenshotViewModel extends ScreenshotMetadata {
  thumbnailUrl: string;
}
