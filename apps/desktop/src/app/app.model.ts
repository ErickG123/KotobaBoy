import type { KbIconName } from './shared/ui/icon/kb-icon.component';

export interface NavItem {
  label: string;
  route: string;
  icon: KbIconName;
  exact?: boolean;
}
