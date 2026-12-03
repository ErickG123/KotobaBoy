import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import type { NavItem } from './app.model';
import { AppStateService } from './core/services/app-state.service';
import { PreferencesService } from './core/services/preferences.service';
import { TauriBridgeService } from './core/services/tauri-bridge.service';
import { KbBadgeComponent } from './shared/ui/badge/kb-badge.component';
import { KbIconComponent } from './shared/ui/icon/kb-icon.component';
import {
  KbStatusIndicatorComponent,
  type KbStatusTone,
} from './shared/ui/status-indicator/kb-status-indicator.component';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    KbIconComponent,
    KbBadgeComponent,
    KbStatusIndicatorComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly state = inject(AppStateService);
  protected readonly prefs = inject(PreferencesService);
  private readonly tauri = inject(TauriBridgeService);
  private readonly router = inject(Router);

  protected readonly currentUrl = signal(this.router.url || '/library');
  protected readonly isMobileCompanion = computed(() =>
    this.currentUrl().startsWith('/companion-mobile'),
  );

  protected readonly playNav: NavItem[] = [
    { label: 'Início', route: '/home', icon: 'home', exact: true },
    { label: 'Biblioteca', route: '/library', icon: 'library', exact: true },
    { label: 'Emulador', route: '/emulator', icon: 'gamepad' },
  ];

  protected readonly studyNav: NavItem[] = [
    { label: 'Histórico de diálogos', route: '/analysis', icon: 'history' },
    { label: 'Laboratório de OCR', route: '/ocr-lab', icon: 'scan' },
    { label: 'Perfis de leitura', route: '/game-profiles', icon: 'sliders' },
    { label: 'Vocabulário', route: '/vocabulary', icon: 'book' },
    { label: 'Glossário', route: '/glossary', icon: 'book' },
    { label: 'Contexto da aventura', route: '/story-context', icon: 'history' },
    { label: 'Mapa de conhecimento', route: '/knowledge-map', icon: 'book' },
    { label: 'Gramática', route: '/grammar', icon: 'book' },
    { label: 'Revisão diária', route: '/study', icon: 'book' },
    { label: 'Treino de kanji', route: '/kanji-handwriting', icon: 'book' },
    { label: 'Linha do tempo', route: '/adventure-timeline', icon: 'history' },
    { label: 'Recomendações', route: '/recommendations', icon: 'library' },
    { label: 'Kotoba Companion', route: '/companion', icon: 'book' },
    { label: 'Developer Studio', route: '/developer-studio', icon: 'sliders' },
    { label: 'Component Manager', route: '/component-manager', icon: 'settings' },
    { label: 'Providers e extensões', route: '/extensions', icon: 'sliders' },
    { label: 'Estatísticas', route: '/analytics', icon: 'history' },
    { label: 'Backups', route: '/backups', icon: 'settings' },
    { label: 'Textos locais', route: '/reading-sources', icon: 'book' },
  ];

  protected readonly pageTitle = computed(() => {
    const url = this.currentUrl();
    if (url.startsWith('/home')) return 'Início';
    if (url.startsWith('/emulator')) return 'Emulador';
    if (url.startsWith('/analysis')) return 'Histórico de diálogos';
    if (url.startsWith('/ocr-lab')) return 'Laboratório de OCR';
    if (url.startsWith('/game-profiles')) return 'Perfis de leitura';
    if (url.startsWith('/vocabulary')) return 'Vocabulário';
    if (url.startsWith('/glossary')) return 'Glossário';
    if (url.startsWith('/story-context')) return 'Contexto da aventura';
    if (url.startsWith('/knowledge-map')) return 'Mapa de conhecimento';
    if (url.startsWith('/grammar')) return 'Gramática';
    if (url.startsWith('/study')) return 'Revisão e exercícios';
    if (url.startsWith('/kanji-handwriting')) return 'Treino de kanji';
    if (url.startsWith('/adventure-timeline')) return 'Linha do tempo';
    if (url.startsWith('/recommendations')) return 'Recomendações';
    if (url.startsWith('/companion')) return 'Kotoba Companion';
    if (url.startsWith('/developer-studio')) return 'Developer Studio';
    if (url.startsWith('/component-manager')) return 'Component Manager';
    if (url.startsWith('/extensions')) return 'Providers e extensões';
    if (url.startsWith('/analytics')) return 'Estatísticas de estudo';
    if (url.startsWith('/backups')) return 'Backups';
    if (url.startsWith('/reading-sources')) return 'Textos locais';
    if (url.startsWith('/settings')) return 'Configurações';
    return 'Biblioteca';
  });

  protected readonly isFocusMode = computed(
    () => this.currentUrl().startsWith('/emulator') && this.prefs.emulatorViewMode() === 'focus',
  );

  protected readonly connectionTone = computed<KbStatusTone>(() => {
    switch (this.state.backend()) {
      case 'desktop':
        return 'ready';
      case 'browser':
        return 'preview';
      case 'error':
        return 'error';
      default:
        return 'checking';
    }
  });

  protected readonly connectionLabel = computed(() => {
    switch (this.state.backend()) {
      case 'desktop':
        return 'Desktop conectado';
      case 'browser':
        return 'Prévia web';
      case 'error':
        return 'Backend indisponível';
      default:
        return 'Conectando…';
    }
  });

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
  }

  async ngOnInit(): Promise<void> {
    await this.state.initialize();
    if (this.tauri.isDesktop && this.tauri.currentWindowLabel() === 'companion') {
      await this.router.navigateByUrl('/companion-window');
    }
  }
}
