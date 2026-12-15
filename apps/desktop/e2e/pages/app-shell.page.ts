import type { Locator, Page } from '@playwright/test';

export class AppShellPage {
  readonly sidebar: Locator;
  readonly mainContent: Locator;

  constructor(private readonly page: Page) {
    this.sidebar = page.locator('aside');
    this.mainContent = page.locator('main.main-content');
  }

  navLink(label: string): Locator {
    return this.sidebar.getByRole('link', { name: new RegExp(`^${label}`) });
  }

  navLinkByPath(routePath: string): Locator {
    return this.sidebar.locator(`a[href="${routePath}"]`).first();
  }

  async navigateBySidebar(label: string): Promise<void> {
    await this.navLink(label).click();
  }

  async navigateToRoute(routePath: string): Promise<void> {
    await this.navLinkByPath(routePath).click();
  }
}
