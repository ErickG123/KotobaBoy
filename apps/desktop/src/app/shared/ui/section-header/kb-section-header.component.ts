import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'kb-section-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kb-section-header.component.html',
  styleUrl: './kb-section-header.component.scss',
})
export class KbSectionHeaderComponent {
  readonly kicker = input<string>('');
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
}
