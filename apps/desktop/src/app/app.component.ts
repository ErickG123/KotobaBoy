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
  private readonly router = inject(Router);

  protected readonly currentUrl = signal(this.router.url || '/library');

  protected readonly playNav: NavItem[] = [
    { label: 'Início', route: '/home', icon: 'home', exact: true },
    { label: 'Biblioteca', route: '/library', icon: 'library', exact: true },
    { label: 'Emulador', route: '/emulator', icon: 'gamepad' },
  ];

  protected readonly studyNav: NavItem[] = [
    { label: 'Histórico de diálogos', route: '/analysis', icon: 'history' },
    { label: 'Vocabulário', route: '/vocabulary', icon: 'book' },
  ];

  protected readonly pageTitle = computed(() => {
    const url = this.currentUrl();
    if (url.startsWith('/home')) return 'Início';
    if (url.startsWith('/emulator')) return 'Emulador';
    if (url.startsWith('/analysis')) return 'Histórico de diálogos';
    if (url.startsWith('/vocabulary')) return 'Vocabulário';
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
  }
}
