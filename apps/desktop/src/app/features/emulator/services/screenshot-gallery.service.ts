import { Injectable } from '@angular/core';
import type { StoredScreenshot } from '../models/screenshot-metadata.model';

const DATABASE_NAME = 'kotobaboy-emulator-gallery';
const DATABASE_VERSION = 1;
const STORE_NAME = 'screenshots';
const MAX_SCREENSHOTS_PER_ROM = 100;

@Injectable({ providedIn: 'root' })
export class ScreenshotGalleryService {
  private databasePromise: Promise<IDBDatabase> | null = null;

  async list(romSha256: string): Promise<StoredScreenshot[]> {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const rawEntries: unknown = await requestResult(store.index('romSha256').getAll(romSha256));
    const entries = storedScreenshots(rawEntries);
    return entries.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt));
  }

  async add(screenshot: StoredScreenshot): Promise<void> {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const rawEntries: unknown = await requestResult(
      store.index('romSha256').getAll(screenshot.romSha256),
    );
    const entries = storedScreenshots(rawEntries);
    entries.sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));
    const overflow = Math.max(0, entries.length - MAX_SCREENSHOTS_PER_ROM + 1);
    for (const stale of entries.slice(0, overflow)) store.delete(stale.id);
    store.add(screenshot);
    await transactionDone(transaction);
  }

  async delete(id: string): Promise<void> {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);
    await transactionDone(transaction);
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('romSha256', 'romSha256');
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error ?? new Error('Falha ao abrir a galeria local.'));
      request.onblocked = () => reject(new Error('A galeria local está ocupada por outra janela.'));
    });
    const cached = opening.catch((error: unknown) => {
      this.databasePromise = null;
      throw error;
    });
    this.databasePromise = cached;
    return cached;
  }
}

function storedScreenshots(value: unknown): StoredScreenshot[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isStoredScreenshot);
}

function isStoredScreenshot(value: unknown): value is StoredScreenshot {
  if (typeof value !== 'object' || value === null) return false;
  if (
    !('id' in value) ||
    !('romSha256' in value) ||
    !('capturedAt' in value) ||
    !('width' in value) ||
    !('height' in value) ||
    !('image' in value)
  ) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['romSha256'] === 'string' &&
    typeof value['capturedAt'] === 'string' &&
    typeof value['width'] === 'number' &&
    typeof value['height'] === 'number' &&
    (!('frameSequence' in value) ||
      (typeof value['frameSequence'] === 'number' &&
        Number.isSafeInteger(value['frameSequence']) &&
        value['frameSequence'] >= 0)) &&
    (!('sessionId' in value) ||
      (typeof value['sessionId'] === 'string' && value['sessionId'].length <= 128)) &&
    value['image'] instanceof Blob
  );
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha ao acessar a galeria local.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Gravação cancelada.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Falha ao gravar captura.'));
  });
}
