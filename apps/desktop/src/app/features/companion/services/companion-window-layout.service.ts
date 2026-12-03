import { Injectable } from '@angular/core';
import {
  PhysicalPosition,
  PhysicalSize,
  availableMonitors,
  getCurrentWindow,
} from '@tauri-apps/api/window';
import type { TauriUnlisten } from '../../../core/services/tauri-bridge.service';
import type { CompanionWindowLayout } from '../models/secondary-window.model';
import {
  parseCompanionWindowLayout,
  restoreCompanionWindowLayout,
} from '../utils/companion-window-layout.util';

const LAYOUT_STORAGE_KEY = 'kotobaboy.companion-window-layout.v1';

@Injectable({ providedIn: 'root' })
export class CompanionWindowLayoutService {
  async restoreAndTrack(): Promise<TauriUnlisten> {
    const window = getCurrentWindow();
    try {
      const monitors = await availableMonitors();
      const bounds = monitors.map((monitor) => ({
        x: monitor.position.x,
        y: monitor.position.y,
        width: monitor.size.width,
        height: monitor.size.height,
      }));
      const saved = parseCompanionWindowLayout(localStorage.getItem(LAYOUT_STORAGE_KEY));
      const restored = restoreCompanionWindowLayout(saved, bounds);
      if (restored) {
        await window.setSize(new PhysicalSize(restored.width, restored.height));
        await window.setPosition(new PhysicalPosition(restored.x, restored.y));
      }
    } catch {
      // Keep Tauri's default placement when monitor APIs or local storage are unavailable.
    }

    let persistTimer: ReturnType<typeof setTimeout> | null = null;
    const schedulePersist = (): void => {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        void this.persistCurrentLayout().catch(() => undefined);
      }, 300);
    };
    const unlistenMoved = await window.onMoved(schedulePersist);
    let unlistenResized: TauriUnlisten;
    try {
      unlistenResized = await window.onResized(schedulePersist);
    } catch (error) {
      unlistenMoved();
      throw error;
    }
    return () => {
      if (persistTimer) clearTimeout(persistTimer);
      unlistenMoved();
      unlistenResized();
    };
  }

  private async persistCurrentLayout(): Promise<void> {
    const window = getCurrentWindow();
    const [position, size] = await Promise.all([window.outerPosition(), window.outerSize()]);
    const layout: CompanionWindowLayout = {
      x: position.x,
      y: position.y,
      width: size.width,
      height: size.height,
    };
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  }
}
