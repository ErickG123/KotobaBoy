import { Routes } from '@angular/router';
import { AnalysisPage, EmulatorPage, LibraryPage, SettingsPage, VocabularyPage } from './pages';

export const routes: Routes = [
  { path: 'library', component: LibraryPage, title: 'Biblioteca · KotobaBoy' },
  { path: 'emulator', component: EmulatorPage, title: 'Emulador · KotobaBoy' },
  { path: 'analysis', component: AnalysisPage, title: 'Análise de diálogo · KotobaBoy' },
  { path: 'vocabulary', component: VocabularyPage, title: 'Vocabulário · KotobaBoy' },
  { path: 'settings', component: SettingsPage, title: 'Configurações · KotobaBoy' },
  { path: '', pathMatch: 'full', redirectTo: 'library' },
  { path: '**', redirectTo: 'library' },
];
