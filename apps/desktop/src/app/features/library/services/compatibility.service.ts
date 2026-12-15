import { Injectable, signal } from '@angular/core';
import type {
  CapabilityObservation,
  CompatibilitySummary,
} from '../models/compatibility.model';
import {
  exportCompatibilityManifest,
  mergeObservationsIdempotently,
  parseAndValidateCompatibilityManifest,
  summarizeCompatibility,
} from '../utils/compatibility.util';

const STORAGE_KEY = 'kotobaboy.compatibility.observations.v1';

@Injectable({ providedIn: 'root' })
export class CompatibilityService {
  readonly observations = signal<CapabilityObservation[]>(this.loadFromStorage());

  summaryFor(romSha256: string): CompatibilitySummary {
    return summarizeCompatibility(romSha256, this.observations());
  }

  recordObservation(observation: CapabilityObservation): void {
    const next = mergeObservationsIdempotently(this.observations(), [observation]);
    this.observations.set(next);
    this.saveToStorage(next);
  }

  importManifestJson(rawJson: string): number {
    const manifest = parseAndValidateCompatibilityManifest(rawJson);
    const next = mergeObservationsIdempotently(this.observations(), manifest.observations);
    this.observations.set(next);
    this.saveToStorage(next);
    return manifest.observations.length;
  }

  exportManifestJson(): string {
    return JSON.stringify(exportCompatibilityManifest(this.observations()), null, 2);
  }

  private loadFromStorage(): CapabilityObservation[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as CapabilityObservation[]) : [];
    } catch {
      return [];
    }
  }

  private saveToStorage(items: CapabilityObservation[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* Local storage may be unavailable in restricted contexts. */
    }
  }
}
