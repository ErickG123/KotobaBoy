import type { Locator, Page } from '@playwright/test';

export class EmulatorPage {
  readonly viewport: Locator;
  readonly openRomButton: Locator;
  readonly pauseButton: Locator;
  readonly resumeButton: Locator;
  readonly stepButton: Locator;
  readonly resetButton: Locator;
  readonly saveStateButton: Locator;
  readonly loadStateButton: Locator;
  readonly muteButton: Locator;
  readonly unmuteButton: Locator;
  readonly volumeSlider: Locator;
  readonly speedSelect: Locator;
  readonly filterSelect: Locator;
  readonly ocrReadButton: Locator;
  readonly ocrCancelButton: Locator;
  readonly learningPanel: Locator;

  constructor(private readonly page: Page) {
    this.viewport = page.getByLabel('Tela do jogo');
    this.openRomButton = page.getByRole('button', { name: /Abrir ROM/i });
    this.pauseButton = page.getByRole('button', { name: 'Pausar jogo' });
    this.resumeButton = page.getByRole('button', { name: 'Continuar jogo' });
    this.stepButton = page.getByRole('button', { name: 'Avançar um quadro' });
    this.resetButton = page.getByRole('button', { name: 'Reiniciar emulador' });
    this.saveStateButton = page.getByRole('button', { name: 'Salvar estado rápido' });
    this.loadStateButton = page.getByRole('button', { name: 'Carregar estado rápido' });
    this.muteButton = page.getByRole('button', { name: 'Silenciar áudio' });
    this.unmuteButton = page.getByRole('button', { name: 'Ativar áudio' });
    this.volumeSlider = page.getByRole('slider', { name: 'Volume do jogo' });
    this.speedSelect = page.getByRole('combobox', { name: 'Velocidade da emulação' });
    this.filterSelect = page.getByRole('combobox', { name: 'Filtro visual do emulador' });
    this.ocrReadButton = page.getByRole('button', { name: /Ler região/i });
    this.ocrCancelButton = page.getByRole('button', { name: 'Cancelar OCR' });
    this.learningPanel = page.locator('kb-japanese-learning-panel');
  }

  async goto(): Promise<void> {
    await this.page.goto('/emulator');
  }

  async selectCropRegion(): Promise<void> {
    const box = await this.viewport.boundingBox();
    if (!box) {
      throw new Error('Emulator viewport bounding box is unavailable');
    }
    const startX = box.x + box.width * 0.1;
    const startY = box.y + box.height * 0.65;
    const endX = box.x + box.width * 0.9;
    const endY = box.y + box.height * 0.9;

    await this.page.mouse.move(startX, startY);
    await this.page.mouse.down();
    await this.page.mouse.move(endX, endY, { steps: 4 });
    await this.page.mouse.up();
  }
}
