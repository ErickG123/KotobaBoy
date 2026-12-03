import { Injectable, signal } from '@angular/core';
import type {
  DialogueCandidate,
  DialogueDetectionProfile,
  DialogueDetectionMetrics,
  DialogueDetectionRegion,
  DialogueDetectionState,
  DialogueFrameSample,
} from '../models/dialogue-detection.model';
import {
  dialogueFrameDifference,
  hasDialogueContrast,
  sampleDialogueRegion,
} from '../utils/dialogue-detection.util';

const PROFILE_PREFIX = 'kotobaboy.dialogue-detection.v1';
const STABLE_DIFFERENCE_LIMIT = 0.035;
const DEFAULT_PROFILE: DialogueDetectionProfile = {
  enabled: false,
  region: null,
  stabilitySamples: 4,
};
const EMPTY_METRICS: DialogueDetectionMetrics = {
  candidateCount: 0,
  ignoredCandidateCount: 0,
  deferredSampleCount: 0,
  lastDetectionLatencyMs: null,
};

@Injectable({ providedIn: 'root' })
export class DialogueDetectionService {
  readonly profile = signal<DialogueDetectionProfile>({ ...DEFAULT_PROFILE });
  readonly state = signal<DialogueDetectionState>('manual');
  readonly candidate = signal<DialogueCandidate | null>(null);
  readonly metrics = signal<DialogueDetectionMetrics>({ ...EMPTY_METRICS });

  private romSha256: string | null = null;
  private sessionId = 0;
  private previousSample: DialogueFrameSample | null = null;
  private stableSamples = 0;
  private stableStartedAt: number | null = null;
  private lastCandidateHash = '';

  load(romSha256: string): DialogueDetectionProfile {
    if (!/^[a-f\d]{64}$/i.test(romSha256)) return { ...DEFAULT_PROFILE };
    try {
      const serialized = localStorage.getItem(`${PROFILE_PREFIX}.${romSha256.toLowerCase()}`);
      if (!serialized) return { ...DEFAULT_PROFILE };
      const parsed: unknown = JSON.parse(serialized);
      if (!isProfile(parsed)) return { ...DEFAULT_PROFILE };
      return parsed;
    } catch {
      return { ...DEFAULT_PROFILE };
    }
  }

  save(romSha256: string, profile: DialogueDetectionProfile): boolean {
    if (!/^[a-f\d]{64}$/i.test(romSha256) || !isProfile(profile)) return false;
    try {
      localStorage.setItem(`${PROFILE_PREFIX}.${romSha256.toLowerCase()}`, JSON.stringify(profile));
      return true;
    } catch {
      return false;
    }
  }

  start(
    romSha256: string,
    sessionId: number,
    region: DialogueDetectionRegion,
    stabilitySamples: DialogueDetectionProfile['stabilitySamples'] = 4,
  ): boolean {
    if (!/^[a-f\d]{64}$/i.test(romSha256) || !isRegion(region)) return false;
    const profile: DialogueDetectionProfile = { enabled: true, region, stabilitySamples };
    if (!this.save(romSha256, profile)) return false;
    this.romSha256 = romSha256.toLowerCase();
    this.profile.set(profile);
    this.resetSession(sessionId);
    this.metrics.set({ ...EMPTY_METRICS });
    this.state.set('watching');
    return true;
  }

  stop(): void {
    this.profile.update((profile) => ({ ...profile, enabled: false }));
    if (this.romSha256) this.save(this.romSha256, this.profile());
    this.romSha256 = null;
    this.previousSample = null;
    this.stableSamples = 0;
    this.stableStartedAt = null;
    this.lastCandidateHash = '';
    this.candidate.set(null);
    this.metrics.set({ ...EMPTY_METRICS });
    this.state.set('manual');
  }

  ignoreCandidate(): void {
    const candidate = this.candidate();
    if (candidate) this.lastCandidateHash = candidate.frameHash;
    this.candidate.set(null);
    if (candidate) {
      this.metrics.update((metrics) => ({
        ...metrics,
        ignoredCandidateCount: metrics.ignoredCandidateCount + 1,
      }));
    }
    if (this.profile().enabled) this.state.set('watching');
  }

  recordDeferredSample(): void {
    if (!this.profile().enabled) return;
    this.metrics.update((metrics) => ({
      ...metrics,
      deferredSampleCount: metrics.deferredSampleCount + 1,
    }));
  }

  observe(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    sessionId: number,
    now = performance.now(),
  ): DialogueCandidate | null {
    const profile = this.profile();
    const region = profile.region;
    const romSha256 = this.romSha256;
    if (!profile.enabled || !region || !romSha256) return null;
    if (sessionId !== this.sessionId) {
      this.resetSession(sessionId);
      this.state.set('watching');
    }

    const sample = sampleDialogueRegion(rgba, width, height, region);
    if (!sample || !hasDialogueContrast(sample.variance)) {
      this.previousSample = sample;
      this.stableSamples = 0;
      this.stableStartedAt = null;
      this.state.set('watching');
      return null;
    }

    if (!this.previousSample) {
      this.stableSamples = 1;
      this.stableStartedAt = now;
      this.state.set('changing');
    } else {
      const difference = dialogueFrameDifference(this.previousSample.luma, sample.luma);
      if (difference <= STABLE_DIFFERENCE_LIMIT) {
        this.stableSamples += 1;
        this.state.set(this.stableSamples >= profile.stabilitySamples ? 'candidate' : 'changing');
      } else {
        this.stableSamples = 1;
        this.stableStartedAt = now;
        this.state.set('changing');
      }
    }
    this.previousSample = sample;

    if (
      this.stableSamples < profile.stabilitySamples ||
      sample.fingerprint === this.lastCandidateHash
    ) {
      return null;
    }
    this.lastCandidateHash = sample.fingerprint;
    const candidate: DialogueCandidate = {
      id: crypto.randomUUID(),
      romSha256,
      sessionId,
      detectedAt: new Date().toISOString(),
      region,
      frameHash: sample.fingerprint,
      latencyMs: Math.max(0, Math.round(now - (this.stableStartedAt ?? now))),
    };
    this.candidate.set(candidate);
    this.metrics.update((metrics) => ({
      ...metrics,
      candidateCount: metrics.candidateCount + 1,
      lastDetectionLatencyMs: candidate.latencyMs,
    }));
    return candidate;
  }

  private resetSession(sessionId: number): void {
    this.sessionId = sessionId;
    this.previousSample = null;
    this.stableSamples = 0;
    this.stableStartedAt = null;
    this.lastCandidateHash = '';
    this.candidate.set(null);
    this.metrics.set({ ...EMPTY_METRICS });
  }
}

function isProfile(value: unknown): value is DialogueDetectionProfile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  return (
    typeof profile['enabled'] === 'boolean' &&
    (profile['stabilitySamples'] === 3 ||
      profile['stabilitySamples'] === 4 ||
      profile['stabilitySamples'] === 5 ||
      profile['stabilitySamples'] === 6) &&
    (profile['region'] === null || isRegion(profile['region']))
  );
}

function isRegion(value: unknown): value is DialogueDetectionRegion {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const region = value as Record<string, unknown>;
  const left = region['left'];
  const top = region['top'];
  const width = region['width'];
  const height = region['height'];
  return (
    typeof left === 'number' &&
    Number.isFinite(left) &&
    typeof top === 'number' &&
    Number.isFinite(top) &&
    typeof width === 'number' &&
    Number.isFinite(width) &&
    typeof height === 'number' &&
    Number.isFinite(height) &&
    left >= 0 &&
    top >= 0 &&
    width > 0 &&
    height > 0 &&
    left + width <= 1 &&
    top + height <= 1
  );
}
