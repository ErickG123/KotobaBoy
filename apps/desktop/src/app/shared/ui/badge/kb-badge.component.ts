import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type KbBadgeTone =
  | 'neutral'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'gb'
  | 'gbc'
  | 'gba'
  | 'n5'
  | 'n4'
  | 'n3'
  | 'n2'
  | 'n1';

@Component({
  selector: 'kb-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kb-badge.component.html',
  styleUrl: './kb-badge.component.scss',
})
export class KbBadgeComponent {
  readonly tone = input<KbBadgeTone>('neutral');
}
