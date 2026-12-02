import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { KbIconComponent, type KbIconName } from '../icon/kb-icon.component';

@Component({
  selector: 'kb-empty-state',
  imports: [KbIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kb-empty-state.component.html',
  styleUrl: './kb-empty-state.component.scss',
})
export class KbEmptyStateComponent {
  readonly icon = input<KbIconName>('library');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly compact = input<boolean>(false);
}
