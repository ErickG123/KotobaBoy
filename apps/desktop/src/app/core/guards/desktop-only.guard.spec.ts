import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { desktopGuardResult } from './desktop-only.guard';

describe('desktopOnlyGuard', () => {
  it('allows desktop routes only when the Tauri runtime exists', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    expect(desktopGuardResult(true, TestBed.inject(Router))).toBe(true);
  });

  it('redirects browser routes to the offline companion before loading desktop features', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);
    const result = desktopGuardResult(false, router);
    if (result === true) throw new Error('A browser route was incorrectly allowed.');
    expect(router.serializeUrl(result)).toBe('/companion-mobile');
  });
});
