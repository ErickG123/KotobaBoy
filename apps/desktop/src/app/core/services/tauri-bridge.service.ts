import { Injectable } from '@angular/core';
import { listen, type Event, type UnlistenFn } from '@tauri-apps/api/event';
import { invoke, isTauri, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

export type TauriUnlisten = UnlistenFn;

@Injectable({ providedIn: 'root' })
export class TauriBridgeService {
  readonly isDesktop = isTauri();

  invoke<T>(cmd: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
    return invoke<T>(cmd, args, options);
  }

  listen<T>(event: string, handler: (payload: T) => void): Promise<UnlistenFn> {
    return listen<T>(event, (eventPayload: Event<T>) => handler(eventPayload.payload));
  }

  currentWindowLabel(): string {
    return this.isDesktop ? getCurrentWindow().label : 'browser';
  }
}
