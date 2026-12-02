export interface PcmPacket {
  sampleRate: number;
  frameCount: number;
  view: DataView;
  dataOffset: number;
}
