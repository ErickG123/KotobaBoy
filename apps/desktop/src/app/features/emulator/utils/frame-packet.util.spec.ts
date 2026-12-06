import { describe, expect, it } from 'vitest';
import { parseFramePacketMetadata } from './frame-packet.util';

function packet(sequence: bigint, width = 2, height = 1, stride = width * 4): ArrayBuffer {
  const buffer = new ArrayBuffer(28 + stride * height);
  const view = new DataView(buffer);
  view.setBigUint64(0, sequence, true);
  view.setUint32(16, width, true);
  view.setUint32(20, height, true);
  view.setUint32(24, stride, true);
  return buffer;
}

describe('parseFramePacketMetadata', () => {
  it('reads native sequence and RGBA dimensions from the fixed little-endian header', () => {
    expect(parseFramePacketMetadata(packet(118n))).toEqual({
      sequence: 118,
      width: 2,
      height: 1,
      stride: 8,
    });
  });

  it('rejects truncated packets and inconsistent dimensions or stride', () => {
    expect(parseFramePacketMetadata(new ArrayBuffer(27))).toBeNull();
    expect(parseFramePacketMetadata(packet(1n, 0, 1, 0))).toBeNull();
    expect(parseFramePacketMetadata(packet(1n, 2, 1, 4))).toBeNull();
    expect(parseFramePacketMetadata(packet(1n).slice(0, 31))).toBeNull();
  });

  it('keeps a valid frame while omitting an inexact JavaScript sequence', () => {
    expect(parseFramePacketMetadata(packet(BigInt(Number.MAX_SAFE_INTEGER) + 1n))).toEqual({
      sequence: null,
      width: 2,
      height: 1,
      stride: 8,
    });
  });
});
