import { Injectable } from '@angular/core';
import { invoke, isTauri, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';

@Injectable({ providedIn: 'root' })
export class TauriBridgeService {
  readonly isDesktop = isTauri();

  invoke<T>(cmd: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
    return invoke<T>(cmd, args, options);
  }
}
