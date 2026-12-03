import { inject } from '@angular/core';
import { Router, type CanMatchFn, type UrlTree } from '@angular/router';
import { TauriBridgeService } from '../services/tauri-bridge.service';

export function desktopGuardResult(isDesktop: boolean, router: Router): true | UrlTree {
  return isDesktop || router.parseUrl('/companion-mobile');
}

export const desktopOnlyGuard: CanMatchFn = () => {
  const router = inject(Router);
  return desktopGuardResult(inject(TauriBridgeService).isDesktop, router);
};
