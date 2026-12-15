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
import type { NavGroup, NavGroupId } from './app.model';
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

  private readonly collapsedGroupsStorageKey = 'kotobaboy.ui.sidebar-groups.v2';

  protected readonly collapsedGroups = signal<Record<NavGroupId, boolean>>(
    this.readCollapsedGroups(),
  );

  protected readonly navGroups: NavGroup[] = [
    {
      id: 'play',
      label: 'Jogar',
      items: [
        { label: 'Início', route: '/home', icon: 'home', exact: true },
        { label: 'Biblioteca', route: '/library', icon: 'library', exact: true },
        { label: 'Emulador', route: '/emulator', icon: 'gamepad' },
        { label: 'Linha do tempo', route: '/adventure-timeline', icon: 'history' },
      ],
    },
    {
      id: 'learn',
      label: 'Aprender',
      items: [
        { label: 'Histórico de diálogos', route: '/analysis', icon: 'message-square' },
        { label: 'Vocabulário', route: '/vocabulary', icon: 'book' },
        { label: 'Glossário', route: '/glossary', icon: 'layers' },
        { label: 'Gramática', route: '/grammar', icon: 'sparkles' },
        { label: 'Revisão diária', route: '/study', icon: 'check' },
        { label: 'Treino de kanji', route: '/kanji-handwriting', icon: 'pen-tool' },
        { label: 'Mapa de conhecimento', route: '/knowledge-map', icon: 'map' },
      ],
    },
    {
      id: 'labs',
      label: 'Laboratórios',
      items: [
        { label: 'Laboratório de OCR', route: '/ocr-lab', icon: 'scan' },
        { label: 'Perfis de leitura', route: '/game-profiles', icon: 'sliders' },
        { label: 'Developer Studio', route: '/developer-studio', icon: 'cpu' },
      ],
    },
    {
      id: 'explore',
      label: 'Explorar',
      items: [
        { label: 'Contexto da aventura', route: '/story-context', icon: 'compass' },
        { label: 'Kotoba Companion', route: '/companion', icon: 'message-square' },
        { label: 'Recomendações', route: '/recommendations', icon: 'sparkles' },
        { label: 'Textos locais', route: '/reading-sources', icon: 'book' },
        { label: 'Estatísticas', route: '/analytics', icon: 'bar-chart' },
      ],
    },
    {
      id: 'system',
      label: 'Sistema',
      items: [
        { label: 'Component Manager', route: '/component-manager', icon: 'cpu' },
        { label: 'Backups', route: '/backups', icon: 'archive' },
        { label: 'Providers e extensões', route: '/extensions', icon: 'sliders' },
      ],
    },
  ];

  protected readonly currentGroupLabel = computed(() => {
    const url = this.currentUrl();
    for (const group of this.navGroups) {
      if (group.items.some((item) => url.startsWith(item.route))) {
        return group.label;
      }
    }
    if (url.startsWith('/settings')) return 'Sistema';
    return 'Jogar';
  });

  protected isGroupCollapsed(id: NavGroupId): boolean {
    return this.collapsedGroups()[id] ?? false;
  }

  protected toggleGroup(id: NavGroupId): void {
    const next = {
      ...this.collapsedGroups(),
      [id]: !this.isGroupCollapsed(id),
    };
    this.collapsedGroups.set(next);
    try {
      localStorage.setItem(this.collapsedGroupsStorageKey, JSON.stringify(next));
    } catch {
      /* Storage may be unavailable in restricted contexts. */
    }
  }

  private readCollapsedGroups(): Record<NavGroupId, boolean> {
    const defaults: Record<NavGroupId, boolean> = {
      play: false,
      learn: false,
      labs: false,
      explore: false,
      system: false,
    };
    try {
      const raw = localStorage.getItem(this.collapsedGroupsStorageKey);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<Record<NavGroupId, boolean>>;
      return {
        play: Boolean(parsed.play),
        learn: Boolean(parsed.learn),
        labs: Boolean(parsed.labs),
        explore: Boolean(parsed.explore),
        system: Boolean(parsed.system),
      };
    } catch {
      return defaults;
    }
  }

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
