import type { KbIconName } from './shared/ui/icon/kb-icon.component';

export type NavGroupId = 'play' | 'learn' | 'labs' | 'explore' | 'system';

export interface NavItem {
  label: string;
  route: string;
  icon: KbIconName;
  exact?: boolean;
}

export interface NavGroup {
  id: NavGroupId;
  label: string;
  items: NavItem[];
}
