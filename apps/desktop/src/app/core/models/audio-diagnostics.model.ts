export interface AudioDiagnostics {
  sampleRateHz: number;
  channels: number;
  producedFrames: number;
  droppedFrames: number;
  nonSilentSamples: number;
  deviceName: string | null;
  outputSampleRateHz: number | null;
  outputChannels: number | null;
  streamActive: boolean;
  callbackFrames: number;
  underrunFrames: number;
  bufferCapacityFrames: number;
  bufferOccupancyFrames: number;
  outputError: string | null;
}
