import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type KbStatusTone = 'ready' | 'preview' | 'warning' | 'error' | 'checking';

@Component({
  selector: 'kb-status-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kb-status-indicator.component.html',
  styleUrl: './kb-status-indicator.component.scss',
})
export class KbStatusIndicatorComponent {
  readonly tone = input<KbStatusTone>('checking');
  readonly label = input.required<string>();
  readonly tooltip = input<string>('');
}
