export interface RouteDefinition {
  path: string;
  label: string;
  inSidebar: boolean;
}

export const APP_ROUTES: readonly RouteDefinition[] = [
  { path: '/home', label: 'Início', inSidebar: true },
  { path: '/library', label: 'Biblioteca', inSidebar: true },
  { path: '/emulator', label: 'Emulador', inSidebar: true },
  { path: '/analysis', label: 'Diálogos', inSidebar: true },
  { path: '/ocr-lab', label: 'OCR Lab', inSidebar: true },
  { path: '/game-profiles', label: 'Perfis de Jogo', inSidebar: true },
  { path: '/vocabulary', label: 'Vocabulário', inSidebar: true },
  { path: '/glossary', label: 'Glossário', inSidebar: true },
  { path: '/story-context', label: 'Contexto da História', inSidebar: true },
  { path: '/knowledge-map', label: 'Mapa de Conhecimento', inSidebar: true },
  { path: '/grammar', label: 'Gramática', inSidebar: true },
  { path: '/study', label: 'Estudo', inSidebar: true },
  { path: '/kanji-handwriting', label: 'Escrita de Kanji', inSidebar: true },
  { path: '/adventure-timeline', label: 'Linha do Tempo', inSidebar: true },
  { path: '/recommendations', label: 'Recomendações', inSidebar: true },
  { path: '/companion', label: 'Kotoba Companion', inSidebar: true },
  { path: '/developer-studio', label: 'Developer Studio', inSidebar: true },
  { path: '/component-manager', label: 'Componentes', inSidebar: true },
  { path: '/extensions', label: 'Extensões', inSidebar: true },
  { path: '/analytics', label: 'Estatísticas', inSidebar: true },
  { path: '/backups', label: 'Backups', inSidebar: true },
  { path: '/reading-sources', label: 'Fontes de Leitura', inSidebar: true },
  { path: '/settings', label: 'Configurações', inSidebar: true },
  { path: '/companion-window', label: 'Segunda Tela', inSidebar: false },
  { path: '/companion-mobile', label: 'Modo Mobile', inSidebar: false },
];

export const RESPONSIVE_VIEWPORTS: ReadonlyArray<{ name: string; width: number; height: number }> = [
  { name: 'compact-1024x768', width: 1024, height: 768 },
  { name: 'hd-1280x720', width: 1280, height: 720 },
  { name: 'laptop-1366x768', width: 1366, height: 768 },
  { name: 'wxga-1440x900', width: 1440, height: 900 },
  { name: 'fhd-1920x1080', width: 1920, height: 1080 },
  { name: 'qhd-2560x1440', width: 2560, height: 1440 },
];
