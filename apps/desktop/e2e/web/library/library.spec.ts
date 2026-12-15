import { FIXTURE_GAMES, FIXTURE_ROM_GBA } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Biblioteca vazia', () => {
  test(
    'deve exibir estado vazio quando não há ROMs cadastradas',
    { tag: ['@library', '@regression'] },
    async ({ page, libraryPage }) => {
      await libraryPage.goto();
      await expect(libraryPage.importRomButton).toBeVisible();
      await expect(page.getByText('Sua biblioteca está vazia')).toBeVisible();
    },
  );
});

test.describe('Biblioteca preenchida e fluxos de importação', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
    },
  });

  test(
    'deve filtrar por plataforma, buscar por nome e alternar visualização grade/lista',
    { tag: ['@library', '@regression'] },
    async ({ page, libraryPage }) => {
      await libraryPage.goto();

      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gb', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gba', exact: true }),
      ).toBeVisible();

      await libraryPage.platformFilterButton('GBA').click();
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gba', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gb', exact: true }),
      ).toBeHidden();

      await libraryPage.platformFilterButton('Todos').click();
      await libraryPage.searchInput.fill('homebrew.gbc');
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gbc', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gb', exact: true }),
      ).toBeHidden();

      await libraryPage.searchInput.fill('');
      await libraryPage.listViewButton.click();
      await libraryPage.gridViewButton.click();

      // Game Cards V2 ocultam metadados técnicos por padrão e os exibem sob Detalhes.
      await expect(page.getByText(/SHA-256: 11111111/)).toBeHidden();
      await page.getByRole('button', { name: 'Detalhes' }).first().click();
      await expect(page.getByText(/SHA-256: 11111111/)).toBeVisible();
      await expect(page.getByText(/Status: Sem evidência/)).toBeVisible();

      const compatSelect = page.getByRole('combobox', { name: 'Filtrar por compatibilidade' });
      await compatSelect.selectOption('verified');
      await expect(page.getByText('Nenhum jogo corresponde ao filtro')).toBeVisible();
      await compatSelect.selectOption('all');
    },
  );

  test(
    'deve importar ROM via seleção local e abrir o emulador',
    { tag: ['@library', '@regression'] },
    async ({ page, libraryPage, emulatorPage, ipc }) => {
      await libraryPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GBA);

      await libraryPage.importRomButton.click();

      await expect(page).toHaveURL(/\/emulator$/);
      await expect(emulatorPage.viewport).toBeVisible();
      const calls = await ipc.calls('select_and_load_rom');
      expect(calls).toHaveLength(1);
    },
  );

  test(
    'deve exibir erro amigável quando a importação de ROM falhar',
    { tag: ['@library', '@regression'] },
    async ({ libraryPage, ipc }) => {
      await libraryPage.goto();
      await ipc.setCommandError('select_and_load_rom', 'Arquivo de ROM inválido ou corrompido.');

      await libraryPage.importRomButton.click();

      await expect(libraryPage.errorBanner).toBeVisible();
      await expect(libraryPage.errorBanner).toContainText('Arquivo de ROM inválido');
    },
  );
});
