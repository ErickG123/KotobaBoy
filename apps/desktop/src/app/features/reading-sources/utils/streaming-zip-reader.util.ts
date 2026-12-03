import { AsyncUnzipInflate, Unzip } from 'fflate';
import type { UnzipFile } from 'fflate';
import { normalizeSafeArchivePath } from './reading-source.util';

export type SafeZipEntry = {
  path: string;
  stream: UnzipFile;
  compressedBytes: number | null;
  originalBytes: number | null;
  compression: number;
};

export type SafeZipArchive = {
  entries: SafeZipEntry[];
  dispose(): void;
};

export async function openStreamingLocalZip(
  file: File,
  limits: { maxBytes: number; maxEntries: number },
  signal?: AbortSignal,
): Promise<SafeZipArchive> {
  if (
    !Number.isInteger(file.size) ||
    file.size < 22 ||
    file.size > limits.maxBytes ||
    !Number.isInteger(limits.maxEntries) ||
    limits.maxEntries < 1
  ) {
    throw new Error('O arquivo compactado excede os limites aceitos.');
  }
  throwIfAborted(signal);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries: SafeZipEntry[] = [];
  const unzip = new Unzip();
  unzip.register(AlwaysWorkerUnzipInflate);
  let entryCount = 0;
  let archiveError: Error | null = null;
  unzip.onfile = (stream) => {
    if (archiveError) {
      stream.terminate();
      return;
    }
    try {
      entryCount += 1;
      if (entryCount > limits.maxEntries) {
        throw new Error('O arquivo compactado excede o limite de entradas.');
      }
      entries.push({
        path: normalizeSafeArchivePath(stream.name),
        stream,
        compressedBytes: stream.size ?? null,
        originalBytes: stream.originalSize ?? null,
        compression: stream.compression,
      });
    } catch (error) {
      archiveError = error instanceof Error ? error : new Error(String(error));
      stream.terminate();
    }
  };

  const dispose = (): void => {
    for (const entry of entries) entry.stream.terminate();
  };
  try {
    for (let offset = 0; offset < bytes.length; offset += 1024 * 1024) {
      throwIfAborted(signal);
      const end = Math.min(offset + 1024 * 1024, bytes.length);
      unzip.push(bytes.subarray(offset, end), end === bytes.length);
      if (archiveError) throw archiveError;
      await yieldToEventLoop();
    }
    return { entries, dispose };
  } catch (error) {
    dispose();
    if (error instanceof Error && error.name === 'AbortError') throw error;
    if (
      error instanceof Error &&
      (error.message.includes('inseguro') || error.message.includes('excede o limite'))
    ) {
      throw error;
    }
    throw new Error('O arquivo compactado é inválido ou usa uma compactação não suportada.');
  }
}

export async function readZipEntryBytes(
  entry: SafeZipEntry,
  maxOutputBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let byteLength = 0;
    let settled = false;
    const finish = (error: Error | null, output?: Uint8Array): void => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', cancel);
      if (error) reject(error);
      else if (output) resolve(output);
      else reject(new Error(`Não foi possível ler ${entry.path}.`));
    };
    const cancel = (): void => {
      entry.stream.terminate();
      finish(new DOMException('A leitura foi cancelada.', 'AbortError'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    entry.stream.ondata = (error, data, final) => {
      if (error) {
        entry.stream.terminate();
        finish(new Error(`Não foi possível descompactar ${entry.path}.`));
        return;
      }
      if (data?.byteLength) {
        byteLength += data.byteLength;
        if (byteLength > maxOutputBytes) {
          entry.stream.terminate();
          finish(new Error(`A entrada ${entry.path} excede o limite de expansão.`));
          return;
        }
        chunks.push(data.slice());
      }
      if (!final) return;
      const output = new Uint8Array(byteLength);
      let offset = 0;
      for (const chunk of chunks) {
        output.set(chunk, offset);
        offset += chunk.byteLength;
      }
      finish(null, output);
    };
    try {
      entry.stream.start();
    } catch {
      entry.stream.terminate();
      finish(new Error(`A entrada ${entry.path} usa uma compactação não suportada.`));
    }
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('A leitura foi cancelada.', 'AbortError');
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

class AlwaysWorkerUnzipInflate extends AsyncUnzipInflate {
  static override readonly compression = AsyncUnzipInflate.compression;

  constructor(filename: string, compressedSize?: number, originalSize?: number) {
    void compressedSize;
    void originalSize;
    super(filename, 320_000);
  }
}
