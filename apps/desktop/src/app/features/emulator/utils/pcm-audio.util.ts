import type { PcmPacket } from '../models/audio-packet.model';

export function parsePcmPacket(buffer: ArrayBuffer): PcmPacket | null {
  if (buffer.byteLength < 4) return null;
  const view = new DataView(buffer);
  const sampleRate = view.getUint32(0, true);
  const sampleBytes = buffer.byteLength - 4;
  if (sampleRate < 8_000 || sampleRate > 192_000 || sampleBytes % 4 !== 0) return null;
  return { sampleRate, frameCount: sampleBytes / 4, view, dataOffset: 4 };
}
