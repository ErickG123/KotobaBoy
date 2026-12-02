import { Routes } from '@angular/router';

export const routes: Routes = [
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
    loadComponent: () => import('./features/emulator/emulator.page').then((m) => m.EmulatorPage),
    title: 'Emulador · KotobaBoy',
  },
  {
    path: 'analysis',
    loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
    title: 'Histórico de diálogos · KotobaBoy',
  },
  {
    path: 'vocabulary',
    loadComponent: () =>
      import('./features/vocabulary/vocabulary.page').then((m) => m.VocabularyPage),
    title: 'Vocabulário · KotobaBoy',
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
    title: 'Configurações · KotobaBoy',
  },
  { path: '', pathMatch: 'full', redirectTo: 'library' },
  { path: '**', redirectTo: 'library' },
];
