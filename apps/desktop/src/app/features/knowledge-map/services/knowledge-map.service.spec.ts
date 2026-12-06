import { Injector, runInInjectionContext, type DestroyableInjector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import { KnowledgeMapService } from './knowledge-map.service';

describe('KnowledgeMapService profile context', () => {
  const values = new Map<string, string>();
  let injector: DestroyableInjector;

  beforeEach(() => {
    values.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    });
    injector = Injector.create({
      providers: [{ provide: TauriBridgeService, useValue: { invoke: () => Promise.resolve() } }],
    });
  });

  afterEach(() => {
    injector.destroy();
    vi.unstubAllGlobals();
  });

  it('persists the active profile and reloads it for other features', () => {
    const service = runInInjectionContext(injector, () => new KnowledgeMapService());
    service.setActiveProfileId('profile-a');
    expect(service.activeProfileId()).toBe('profile-a');
    expect(values.get('kotobaboy.learning.active-profile.v1')).toBe('profile-a');

    const reloaded = runInInjectionContext(injector, () => new KnowledgeMapService());
    expect(reloaded.activeProfileId()).toBe('profile-a');
  });

  it('clears the persisted selection when there is no active profile', () => {
    const service = runInInjectionContext(injector, () => new KnowledgeMapService());
    service.setActiveProfileId('profile-a');
    service.setActiveProfileId('');
    expect(service.activeProfileId()).toBe('');
    expect(values.has('kotobaboy.learning.active-profile.v1')).toBe(false);
  });
});
