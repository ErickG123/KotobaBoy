import AxeBuilder from '@axe-core/playwright';
import { FIXTURE_GAMES, FIXTURE_ROM_GB, FIXTURE_VOCABULARY } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Acessibilidade automatizada (WCAG 2.2 AA)', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
      vocabulary: FIXTURE_VOCABULARY,
    },
  });

  for (const routePath of ['/home', '/library', '/emulator', '/vocabulary', '/settings']) {
    test(
      `não deve possuir violações críticas de acessibilidade em ${routePath}`,
      { tag: ['@accessibility'] },
      async ({ page, appShell }) => {
        await page.goto(routePath);
        await expect(appShell.mainContent).toBeVisible();

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();

        const blocking = results.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        expect(
          blocking,
          blocking.map((v) => `${v.id} (${v.impact}): ${v.description}`).join('\n'),
        ).toEqual([]);
      },
    );
  }
});
