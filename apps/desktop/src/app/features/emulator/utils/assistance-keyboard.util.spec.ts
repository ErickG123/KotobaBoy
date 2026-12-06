import { assistanceKeyboardAction } from './assistance-keyboard.util';

describe('assistanceKeyboardAction', () => {
  it('maps unmodified Alt+Arrow shortcuts to adjacent tokens', () => {
    expect(
      assistanceKeyboardAction({
        key: 'ArrowLeft',
        altKey: true,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBe('previous-token');
    expect(
      assistanceKeyboardAction({
        key: 'ArrowRight',
        altKey: true,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBe('next-token');
  });

  it('ignores regular navigation and modified shortcuts', () => {
    expect(
      assistanceKeyboardAction({
        key: 'ArrowLeft',
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBeNull();
    expect(
      assistanceKeyboardAction({
        key: 'ArrowRight',
        altKey: true,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBeNull();
  });
});
