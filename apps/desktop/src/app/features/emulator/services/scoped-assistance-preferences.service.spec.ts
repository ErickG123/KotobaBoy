import { ScopedAssistancePreferencesService } from './scoped-assistance-preferences.service';

describe('ScopedAssistancePreferencesService', () => {
  const key = 'kotobaboy.study.scoped-assistance.v1';

  beforeEach(() => localStorage.removeItem(key));

  it('keeps the device level as fallback and isolates profile overrides', () => {
    const service = new ScopedAssistancePreferencesService();
    expect(service.levelFor('profile-a', 'game-a', 2)).toBe(2);
    service.setScope('profile');
    expect(
      service.saveLevel('profile-a', 'game-a', 4, {
        level: 2,
        mode: 'manual',
        jlptTarget: 'N5',
      }),
    ).toBe(true);
    expect(service.levelFor('profile-a', 'game-a', 2)).toBe(4);
    expect(service.levelFor('profile-b', 'game-a', 2)).toBe(2);
    expect(service.levelFor('profile-a', 'game-b', 2)).toBe(4);
  });

  it('isolates game overrides and falls back when game identity is unavailable', () => {
    const service = new ScopedAssistancePreferencesService();
    service.setScope('game');
    const fallback = { level: 1, mode: 'manual', jlptTarget: 'N5' } as const;
    expect(service.saveLevel('profile-a', '', 3, fallback)).toBe(false);
    expect(service.saveLevel('profile-a', 'game-a', 3, fallback)).toBe(true);
    expect(service.levelFor('profile-a', 'game-a', 1)).toBe(3);
    expect(service.levelFor('profile-a', 'game-b', 1)).toBe(1);
    expect(service.levelFor('profile-a', '', 1)).toBe(1);
  });

  it('restores valid overrides and ignores malformed local data', () => {
    const first = new ScopedAssistancePreferencesService();
    first.setScope('profile');
    first.saveLevel('profile-a', '', 1, {
      level: 0,
      mode: 'manual',
      jlptTarget: 'N5',
    });
    const restored = new ScopedAssistancePreferencesService();
    expect(restored.levelFor('profile-a', '', 0)).toBe(1);

    localStorage.setItem(key, '{malformed');
    expect(new ScopedAssistancePreferencesService().preferences()).toEqual({
      scope: 'device',
      overrides: [],
    });
  });

  it('persists modes and JLPT target per profile without changing fallback fields', () => {
    const service = new ScopedAssistancePreferencesService();
    service.setScope('profile');
    const fallback = { level: 3, mode: 'study', jlptTarget: 'N4' } as const;

    expect(service.saveMode('profile-a', '', 'assisted', fallback)).toBe(true);
    expect(service.saveJlptTarget('profile-a', '', 'N2', fallback)).toBe(true);
    expect(service.modeFor('profile-a', '', 'manual')).toBe('assisted');
    expect(service.jlptTargetFor('profile-a', '', 'N5')).toBe('N2');
    expect(service.levelFor('profile-a', '', 0)).toBe(3);
    expect(service.modeFor('profile-b', '', 'manual')).toBe('manual');
  });

  it('loads legacy overrides with safe defaults for the new fields', () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        scope: 'profile',
        overrides: [{ profileId: 'profile-a', gameSha256: null, level: 2 }],
      }),
    );

    const restored = new ScopedAssistancePreferencesService();
    expect(restored.modeFor('profile-a', '', 'study')).toBe('manual');
    expect(restored.jlptTargetFor('profile-a', '', 'N1')).toBe('N5');
  });
});
