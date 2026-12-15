import type { Locator, Page } from '@playwright/test';

export class LibraryPage {
  readonly importRomButton: Locator;
  readonly searchInput: Locator;
  readonly sortSelect: Locator;
  readonly gridViewButton: Locator;
  readonly listViewButton: Locator;
  readonly errorBanner: Locator;

  constructor(private readonly page: Page) {
    this.importRomButton = page.getByRole('button', { name: /Importar ROM local/i });
    this.searchInput = page.getByRole('searchbox', { name: 'Buscar jogos na biblioteca' });
    this.sortSelect = page.getByRole('combobox', { name: 'Ordenar biblioteca' });
    this.gridViewButton = page.getByRole('button', { name: 'Visualização em grade' });
    this.listViewButton = page.getByRole('button', { name: 'Visualização em lista' });
    this.errorBanner = page.getByRole('alert');
  }

  platformFilterButton(label: 'Todos' | 'GB' | 'GBC' | 'GBA'): Locator {
    return this.page.getByRole('button', { name: label, exact: true });
  }

  async goto(): Promise<void> {
    await this.page.goto('/library');
  }
}
