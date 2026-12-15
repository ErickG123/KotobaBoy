import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type KbIconName =
  | 'home'
  | 'library'
  | 'gamepad'
  | 'history'
  | 'book'
  | 'settings'
  | 'play'
  | 'step'
  | 'pause'
  | 'reset'
  | 'volume'
  | 'mute'
  | 'save'
  | 'load'
  | 'scan'
  | 'maximize'
  | 'minimize'
  | 'keyboard'
  | 'search'
  | 'plus'
  | 'trash'
  | 'copy'
  | 'eye'
  | 'eye-off'
  | 'check'
  | 'alert'
  | 'shield'
  | 'chevron-left'
  | 'chevron-right'
  | 'grid'
  | 'list'
  | 'sliders'
  | 'sparkles'
  | 'columns'
  | 'camera'
  | 'refresh'
  | 'chevron-down'
  | 'compass'
  | 'layers'
  | 'cpu'
  | 'bar-chart'
  | 'pen-tool'
  | 'map'
  | 'message-square'
  | 'archive';

@Component({
  selector: 'kb-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kb-icon.component.html',
  styleUrl: './kb-icon.component.scss',
})
export class KbIconComponent {
  readonly name = input.required<KbIconName>();
  readonly size = input<number>(16);
}
