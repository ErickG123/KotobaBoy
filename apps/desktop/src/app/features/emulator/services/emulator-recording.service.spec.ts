import { describe, expect, it } from 'vitest';
import { chooseRecordingMimeType } from './emulator-recording.service';

describe('chooseRecordingMimeType', () => {
  it('prefers VP9 when supported and falls back to VP8', () => {
    expect(chooseRecordingMimeType((mimeType) => mimeType.includes('vp9'))).toEqual({
      mimeType: 'video/webm;codecs=vp9',
      extension: 'webm',
    });
    expect(chooseRecordingMimeType((mimeType) => mimeType.includes('vp8'))).toEqual({
      mimeType: 'video/webm;codecs=vp8',
      extension: 'webm',
    });
  });

  it('reports no encoder when the WebView supports none of the tested WebM types', () => {
    expect(chooseRecordingMimeType(() => false)).toBeNull();
  });
});
