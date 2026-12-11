// The top-right panel: pause, the three game speeds and the menu button.

import { gameSpeedMultipliers, type GameSpeedMultiplier } from '../../session';
import { button, element, setAttributeIfChanged } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { topBarText } from '../text';

export class TimeControls implements LivePart {
  readonly element = element('div', 'panel time-controls');
  private readonly pauseButton: HTMLButtonElement;
  private readonly speedButtons = new Map<GameSpeedMultiplier, HTMLButtonElement>();

  constructor(
    private readonly context: InterfaceContext,
    openMenu: () => void,
  ) {
    shieldMapFromPointerEvents(this.element);
    const session = context.session;
    this.pauseButton = button('round-button pause-button', [glyph('pause'), glyph('play')], () => session.togglePause());
    const speedGroup = element('div', 'speed-group');
    speedGroup.setAttribute('role', 'group');
    for (const speed of gameSpeedMultipliers) {
      const speedButton = button('speed-button', topBarText.speed(speed), () => session.setSpeed(speed));
      speedButton.setAttribute('aria-label', topBarText.speedLabel(speed));
      this.speedButtons.set(speed, speedButton);
      speedGroup.append(speedButton);
    }
    const menuButton = button('round-button menu-button', glyph('menu'), openMenu);
    menuButton.setAttribute('aria-label', topBarText.menu);
    menuButton.dataset.testid = 'menu-button';
    this.element.append(this.pauseButton, speedGroup, menuButton);
    session.speedChanged.add(() => this.refresh());
  }

  refresh(): void {
    const session = this.context.session;
    setAttributeIfChanged(this.pauseButton, 'aria-pressed', String(session.isPaused));
    setAttributeIfChanged(this.pauseButton, 'aria-label', session.isPaused ? topBarText.resume : topBarText.pause);
    for (const [speed, speedButton] of this.speedButtons) {
      setAttributeIfChanged(speedButton, 'aria-pressed', String(!session.isPaused && session.speed === speed));
    }
    this.element.classList.toggle('is-paused', session.isPaused);
  }
}
