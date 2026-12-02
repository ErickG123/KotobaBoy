import { Component, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { invoke, isTauri } from '@tauri-apps/api/core';

interface HealthResponse {
  appVersion: string;
  platform: string;
  services: { emulator: 'unavailable' | 'ready'; ocr: 'unavailable' | 'ready'; languageData: 'unavailable' | 'ready' };
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  protected readonly backend = signal<'checking' | 'desktop' | 'browser' | 'error'>('checking');
  protected readonly health = signal<HealthResponse | null>(null);

  async ngOnInit(): Promise<void> {
    if (!isTauri()) {
      this.backend.set('browser');
      return;
    }
    try {
      this.health.set(await invoke<HealthResponse>('health'));
      this.backend.set('desktop');
    } catch {
      this.backend.set('error');
    }
  }
}
