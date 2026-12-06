import type { FramePacketMetadata } from '../models/frame-packet.model';

const FRAME_HEADER_BYTES = 28;

export function parseFramePacketMetadata(buffer: ArrayBuffer): FramePacketMetadata | null {
  if (buffer.byteLength < FRAME_HEADER_BYTES) return null;

  const view = new DataView(buffer);
  const sequence = view.getBigUint64(0, true);
  const width = view.getUint32(16, true);
  const height = view.getUint32(20, true);
  const stride = view.getUint32(24, true);
  if (
    width === 0 ||
    height === 0 ||
    stride !== width * 4 ||
    buffer.byteLength !== FRAME_HEADER_BYTES + stride * height
  ) {
    return null;
  }

  return {
    sequence: sequence <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(sequence) : null,
    width,
    height,
    stride,
  };
}
