import { Injectable, inject, signal } from '@angular/core';
import type {
  EmulatorRecordingStatus,
  EncoderCapabilities,
  RecordingMimeType,
  RecordingOptions,
  RecordingSession,
} from '../models/recording.model';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';

const DEFAULT_RECORDING_OPTIONS: RecordingOptions = {
  frameRate: 30,
  videoBitsPerSecond: 2_000_000,
  maxDurationMs: 60_000,
  maxBytes: 64 * 1024 * 1024,
};
const MAX_PENDING_BYTES = 4 * 1024 * 1024;
const RECORDING_OPTIONS_KEY = 'kotobaboy.emulator.recording-options.v1';
const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'] as const;

function readRecordingOptions(): RecordingOptions {
  try {
    const serialized = localStorage.getItem(RECORDING_OPTIONS_KEY);
    if (!serialized) return { ...DEFAULT_RECORDING_OPTIONS };
    const parsed: unknown = JSON.parse(serialized);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_RECORDING_OPTIONS };
    }
    const values = parsed as Record<string, unknown>;
    const frameRate = values['frameRate'];
    const videoBitsPerSecond = values['videoBitsPerSecond'];
    const maxDurationMs = values['maxDurationMs'];
    const maxBytes = values['maxBytes'];
    return {
      frameRate: frameRate === 15 || frameRate === 30 || frameRate === 60 ? frameRate : 30,
      videoBitsPerSecond:
        videoBitsPerSecond === 1_000_000 ||
        videoBitsPerSecond === 2_000_000 ||
        videoBitsPerSecond === 4_000_000
          ? videoBitsPerSecond
          : 2_000_000,
      maxDurationMs:
        maxDurationMs === 15_000 || maxDurationMs === 30_000 || maxDurationMs === 60_000
          ? maxDurationMs
          : 60_000,
      maxBytes:
        maxBytes === 16 * 1024 * 1024 ||
        maxBytes === 32 * 1024 * 1024 ||
        maxBytes === 64 * 1024 * 1024
          ? maxBytes
          : 64 * 1024 * 1024,
    };
  } catch {
    return { ...DEFAULT_RECORDING_OPTIONS };
  }
}

export function chooseRecordingMimeType(
  isTypeSupported: (mimeType: string) => boolean,
): RecordingMimeType | null {
  const mimeType = MIME_CANDIDATES.find(isTypeSupported);
  return mimeType ? { mimeType, extension: 'webm' } : null;
}

@Injectable({ providedIn: 'root' })
export class EmulatorRecordingService {
  private readonly tauri = inject(TauriBridgeService);
  readonly status = signal<EmulatorRecordingStatus>({
    supported: typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined',
    active: false,
    durationMs: 0,
    bytesWritten: 0,
    error: null,
    savedPath: null,
  });
  readonly options = signal<RecordingOptions>(readRecordingOptions());
  readonly capabilities = signal<EncoderCapabilities>({
    available: false,
    mimeType: null,
    audioCapture: false,
  });

  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private session: RecordingSession | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private pendingBytes = 0;
  private acceptedBytes = 0;
  private stopPromise: Promise<void> | null = null;
  private finalizePromise: Promise<string | null> | null = null;
  private cancelRequested = false;

  constructor() {
    const supported =
      typeof MediaRecorder !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
      chooseRecordingMimeType((mimeType) => MediaRecorder.isTypeSupported(mimeType)) !== null;
    const mimeType = supported
      ? chooseRecordingMimeType((value) => MediaRecorder.isTypeSupported(value))
      : null;
    this.status.update((status) => ({ ...status, supported }));
    this.capabilities.set({
      available: supported && mimeType !== null,
      mimeType,
      audioCapture: false,
    });
  }

  updateOptions(update: Partial<RecordingOptions>): void {
    if (this.recorder) return;
    const next = { ...this.options(), ...update };
    const valid =
      [15, 30, 60].includes(next.frameRate) &&
      [1_000_000, 2_000_000, 4_000_000].includes(next.videoBitsPerSecond) &&
      [15_000, 30_000, 60_000].includes(next.maxDurationMs) &&
      [16, 32, 64].some((mib) => next.maxBytes === mib * 1024 * 1024);
    if (!valid) return;
    this.options.set(next);
    try {
      localStorage.setItem(RECORDING_OPTIONS_KEY, JSON.stringify(next));
    } catch {
      this.setError('A preferência de gravação não pôde ser persistida.');
    }
  }

  async start(canvas: HTMLCanvasElement): Promise<boolean> {
    if (!this.tauri.isDesktop || !this.status().supported || this.recorder) return false;
    this.status.update((status) => ({
      ...status,
      error: null,
      savedPath: null,
      bytesWritten: 0,
      durationMs: 0,
    }));
    const id = await this.tauri.invoke<string | null>('begin_video_recording');
    if (!id) return false;
    const mime = this.capabilities().mimeType;
    if (!mime) {
      await this.tauri.invoke('cancel_video_recording', { sessionId: id });
      this.setError('Este WebView nao oferece um encoder WebM compatível.');
      return false;
    }
    try {
      this.stream = canvas.captureStream(this.options().frameRate);
      this.session = { id, startedAt: performance.now() };
      this.cancelRequested = false;
      this.pendingBytes = 0;
      this.acceptedBytes = 0;
      this.writeQueue = Promise.resolve();
      this.recorder = new MediaRecorder(this.stream, {
        mimeType: mime.mimeType,
        videoBitsPerSecond: this.options().videoBitsPerSecond,
      });
      this.recorder.addEventListener('dataavailable', (event) => this.enqueueChunk(event.data));
      this.recorder.addEventListener('error', (event) => {
        this.setError(event.error?.message ?? 'O encoder de vídeo falhou.');
        void this.cancel();
      });
      this.recorder.start(1000);
      this.status.update((status) => ({ ...status, active: true }));
      this.timer = setInterval(() => this.updateDuration(), 250);
      return true;
    } catch (error) {
      await this.tauri.invoke('cancel_video_recording', { sessionId: id }).catch(() => undefined);
      this.releaseStream();
      this.recorder = null;
      this.session = null;
      this.setError(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  stop(): Promise<string | null> {
    if (this.finalizePromise) return this.finalizePromise;
    this.finalizePromise = this.finishRecording().finally(() => {
      this.finalizePromise = null;
    });
    return this.finalizePromise;
  }

  private async finishRecording(): Promise<string | null> {
    const recorder = this.recorder;
    const session = this.session;
    if (!recorder || !session) return null;
    await this.requestRecorderStop(recorder);
    await this.writeQueue;
    this.updateDuration();
    this.releaseStream();
    this.recorder = null;
    this.session = null;
    this.status.update((status) => ({ ...status, active: false }));
    if (this.cancelRequested || this.status().error) {
      await this.tauri.invoke('cancel_video_recording', { sessionId: session.id });
      return null;
    }
    const path = await this.tauri.invoke<string | null>('finish_video_recording', {
      sessionId: session.id,
    });
    this.status.update((status) => ({ ...status, savedPath: path }));
    return path;
  }

  async cancel(): Promise<void> {
    this.cancelRequested = true;
    const recorder = this.recorder;
    if (recorder && recorder.state !== 'inactive') await this.requestRecorderStop(recorder);
    await this.writeQueue.catch(() => undefined);
    const session = this.session;
    this.releaseStream();
    this.recorder = null;
    this.session = null;
    this.status.update((status) => ({ ...status, active: false }));
    if (session) {
      await this.tauri
        .invoke('cancel_video_recording', { sessionId: session.id })
        .catch(() => undefined);
    }
  }

  private enqueueChunk(blob: Blob): void {
    if (blob.size === 0 || !this.session) return;
    this.pendingBytes += blob.size;
    this.acceptedBytes += blob.size;
    if (this.pendingBytes > MAX_PENDING_BYTES) {
      this.setError('A gravação esta produzindo dados mais rapido do que o armazenamento local.');
      void this.cancel();
      return;
    }
    if (this.acceptedBytes > this.options().maxBytes) {
      const limitMiB = this.options().maxBytes / (1024 * 1024);
      this.setError(
        `A gravação excedeu o limite de ${limitMiB} MiB; o arquivo temporário foi descartado.`,
      );
      void this.cancel();
      return;
    }
    this.writeQueue = this.writeQueue
      .then(async () => {
        const sessionId = this.session?.id;
        if (!sessionId) throw new Error('A gravacao deixou de estar ativa.');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        for (let offset = 0; offset < bytes.length; offset += 1024 * 1024) {
          const chunk = Array.from(
            bytes.subarray(offset, Math.min(offset + 1024 * 1024, bytes.length)),
          );
          const total = await this.tauri.invoke<number>('append_video_recording_chunk', {
            sessionId,
            bytes: chunk,
          });
          this.status.update((status) => ({ ...status, bytesWritten: total }));
        }
      })
      .catch((error: unknown) => {
        this.setError(error instanceof Error ? error.message : String(error));
        void this.cancel();
      })
      .finally(() => {
        this.pendingBytes = Math.max(0, this.pendingBytes - blob.size);
      });
  }

  private requestRecorderStop(recorder: MediaRecorder): Promise<void> {
    if (recorder.state === 'inactive') return Promise.resolve();
    if (this.stopPromise) return this.stopPromise;
    this.stopPromise = new Promise<void>((resolve) => {
      recorder.addEventListener('stop', () => resolve(), { once: true });
      recorder.stop();
    }).finally(() => {
      this.stopPromise = null;
    });
    return this.stopPromise;
  }

  private updateDuration(): void {
    if (!this.recorder) return;
    const durationMs = Math.max(0, Math.floor(performance.now() - (this.session?.startedAt ?? 0)));
    this.status.update((status) => ({ ...status, durationMs }));
    if (durationMs >= this.options().maxDurationMs) void this.stop();
  }

  private releaseStream(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private setError(error: string): void {
    this.status.update((status) => ({ ...status, error }));
  }
}
