import { Routes } from '@angular/router';
import { desktopOnlyGuard } from './core/guards/desktop-only.guard';

export const routes: Routes = [
  {
    path: 'companion-mobile',
    loadComponent: () =>
      import('./features/companion-mobile/companion-mobile.page').then(
        (m) => m.CompanionMobilePage,
      ),
    title: 'Companion offline · KotobaBoy',
  },
  {
    path: '',
    canMatch: [desktopOnlyGuard],
    children: [
      {
        path: 'home',
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
        title: 'Início · KotobaBoy',
      },
      {
        path: 'library',
        loadComponent: () => import('./features/library/library.page').then((m) => m.LibraryPage),
        title: 'Biblioteca · KotobaBoy',
      },
      {
        path: 'emulator',
        loadComponent: () =>
          import('./features/emulator/emulator.page').then((m) => m.EmulatorPage),
        title: 'Emulador · KotobaBoy',
      },
      {
        path: 'analysis',
        loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
        title: 'Histórico de diálogos · KotobaBoy',
      },
      {
        path: 'ocr-lab',
        loadComponent: () => import('./features/ocr-lab/ocr-lab.page').then((m) => m.OcrLabPage),
        title: 'Laboratório de OCR · KotobaBoy',
      },
      {
        path: 'game-profiles',
        loadComponent: () =>
          import('./features/game-profiles/game-profile-studio.page').then(
            (m) => m.GameProfileStudioPage,
          ),
        title: 'Perfis de leitura · KotobaBoy',
      },
      {
        path: 'vocabulary',
        loadComponent: () =>
          import('./features/vocabulary/vocabulary.page').then((m) => m.VocabularyPage),
        title: 'Vocabulário · KotobaBoy',
      },
      {
        path: 'glossary',
        loadComponent: () =>
          import('./features/glossary/glossary.page').then((m) => m.GlossaryPage),
        title: 'Glossário · KotobaBoy',
      },
      {
        path: 'story-context',
        loadComponent: () =>
          import('./features/story-context/story-context.page').then((m) => m.StoryContextPage),
        title: 'Contexto da aventura · KotobaBoy',
      },
      {
        path: 'knowledge-map',
        loadComponent: () =>
          import('./features/knowledge-map/knowledge-map.page').then((m) => m.KnowledgeMapPage),
        title: 'Mapa de conhecimento · KotobaBoy',
      },
      {
        path: 'grammar',
        loadComponent: () =>
          import('./features/grammar/grammar-lab.page').then((m) => m.GrammarLabPage),
        title: 'Gramática · KotobaBoy',
      },
      {
        path: 'study',
        loadComponent: () => import('./features/study/study.page').then((m) => m.StudyPage),
        title: 'Revisão e exercícios · KotobaBoy',
      },
      {
        path: 'kanji-handwriting',
        loadComponent: () =>
          import('./features/kanji-handwriting/kanji-handwriting.page').then(
            (m) => m.KanjiHandwritingPage,
          ),
        title: 'Treino de kanji · KotobaBoy',
      },
      {
        path: 'adventure-timeline',
        loadComponent: () =>
          import('./features/adventure-timeline/adventure-timeline.page').then(
            (m) => m.AdventureTimelinePage,
          ),
        title: 'Linha do tempo · KotobaBoy',
      },
      {
        path: 'recommendations',
        loadComponent: () =>
          import('./features/recommendations/game-recommendations.page').then(
            (m) => m.GameRecommendationsPage,
          ),
        title: 'Recomendações · KotobaBoy',
      },
      {
        path: 'companion',
        loadComponent: () =>
          import('./features/companion/companion.page').then((m) => m.CompanionPage),
        title: 'Kotoba Companion · KotobaBoy',
      },
      {
        path: 'companion-window',
        loadComponent: () =>
          import('./features/companion/companion-window.page').then((m) => m.CompanionWindowPage),
        title: 'Kotoba Companion · Segunda tela',
      },
      {
        path: 'developer-studio',
        loadComponent: () =>
          import('./features/developer-studio/developer-studio.page').then(
            (m) => m.DeveloperStudioPage,
          ),
        title: 'Developer Studio · KotobaBoy',
      },
      {
        path: 'component-manager',
        loadComponent: () =>
          import('./features/component-manager/component-manager.page').then(
            (m) => m.ComponentManagerPage,
          ),
        title: 'Component Manager · KotobaBoy',
      },
      {
        path: 'extensions',
        loadComponent: () =>
          import('./features/extensions/extensions.page').then((m) => m.ExtensionsPage),
        title: 'Providers e extensões · KotobaBoy',
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./features/analytics/analytics.page').then((m) => m.AnalyticsPage),
        title: 'Estatísticas de estudo · KotobaBoy',
      },
      {
        path: 'backups',
        loadComponent: () => import('./features/backup/backup.page').then((m) => m.BackupPage),
        title: 'Backups · KotobaBoy',
      },
      {
        path: 'reading-sources',
        loadComponent: () =>
          import('./features/reading-sources/reading-sources.page').then(
            (m) => m.ReadingSourcesPage,
          ),
        title: 'Textos locais · KotobaBoy',
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings.page').then((m) => m.SettingsPage),
        title: 'Configurações · KotobaBoy',
      },
      { path: '', pathMatch: 'full', redirectTo: 'library' },
      { path: '**', redirectTo: 'library' },
    ],
  },
  { path: '**', redirectTo: 'companion-mobile' },
];
