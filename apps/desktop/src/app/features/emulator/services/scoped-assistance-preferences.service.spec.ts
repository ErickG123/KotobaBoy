import { ScopedAssistancePreferencesService } from './scoped-assistance-preferences.service';

describe('ScopedAssistancePreferencesService', () => {
  const key = 'kotobaboy.study.scoped-assistance.v1';

  beforeEach(() => localStorage.removeItem(key));

  it('keeps the device level as fallback and isolates profile overrides', () => {
    const service = new ScopedAssistancePreferencesService();
    expect(service.levelFor('profile-a', 'game-a', 2)).toBe(2);
    service.setScope('profile');
    expect(service.saveLevel('profile-a', 'game-a', 4)).toBe(true);
    expect(service.levelFor('profile-a', 'game-a', 2)).toBe(4);
    expect(service.levelFor('profile-b', 'game-a', 2)).toBe(2);
    expect(service.levelFor('profile-a', 'game-b', 2)).toBe(4);
  });

  it('isolates game overrides and falls back when game identity is unavailable', () => {
    const service = new ScopedAssistancePreferencesService();
    service.setScope('game');
    expect(service.saveLevel('profile-a', '', 3)).toBe(false);
    expect(service.saveLevel('profile-a', 'game-a', 3)).toBe(true);
    expect(service.levelFor('profile-a', 'game-a', 1)).toBe(3);
    expect(service.levelFor('profile-a', 'game-b', 1)).toBe(1);
    expect(service.levelFor('profile-a', '', 1)).toBe(1);
  });

  it('restores valid overrides and ignores malformed local data', () => {
    const first = new ScopedAssistancePreferencesService();
    first.setScope('profile');
    first.saveLevel('profile-a', '', 1);
    const restored = new ScopedAssistancePreferencesService();
    expect(restored.levelFor('profile-a', '', 0)).toBe(1);

    localStorage.setItem(key, '{malformed');
    expect(new ScopedAssistancePreferencesService().preferences()).toEqual({
      scope: 'device',
      overrides: [],
    });
  });
});
