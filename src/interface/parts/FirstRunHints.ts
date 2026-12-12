// A brand-new player's welcome: the guide introduces herself, full length,
// then a short sequence of hint cards points at the milestone banner, the
// island's stores, the worker count and the build button. Shown once:
// finishing or skipping it is remembered in localStorage.

import { guideFullFigureUrl } from '../art';
import { button, element } from '../dom/elements';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext } from '../InterfaceContext';
import { firstRunHints, firstRunSkip, guideText, type FirstRunHint } from '../text';

const hintsSeenStorageKey = 'cogwake.firstRunHintsSeen';

export type HintTargets = Readonly<Record<FirstRunHint['pointsAt'], HTMLElement>>;

export class FirstRunHints {
  readonly element = element('div', 'first-run-hint');
  private stepIndex = 0;

  constructor(
    private readonly context: InterfaceContext,
    private readonly targets: HintTargets,
  ) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'first-run-hint';
    this.element.hidden = true;
  }

  /** Starts the sequence if this is a fresh game and the player has not seen it before. */
  startIfNew(): void {
    const isFreshGame = this.context.session.state.progression.completedMilestoneIds.length === 0;
    if (isFreshGame && !haveHintsBeenSeen()) {
      this.welcome();
    }
  }

  /** The guide says hello; her one button leads on to the hint cards, and Skip ends it all. */
  welcome(): void {
    this.clearHighlight();
    this.element.className = 'panel first-run-hint first-run-hint--welcome';
    const figure = element('img', 'guide-welcome__figure');
    figure.src = guideFullFigureUrl;
    figure.alt = guideText.fullFigureAlt;
    figure.loading = 'lazy';
    figure.decoding = 'async';
    figure.draggable = false;
    this.element.replaceChildren(
      figure,
      element(
        'div',
        'guide-welcome__words',
        element('h2', 'first-run-hint__title', guideText.welcomeTitle),
        ...guideText.welcomeLines.map((line) => element('p', 'first-run-hint__body', line)),
        element(
          'div',
          'first-run-hint__footer',
          button('text-button', firstRunSkip, () => this.finish()),
          button('action-button is-primary', guideText.welcomeButton, () => this.show(0)),
        ),
      ),
    );
    this.element.hidden = false;
  }

  show(stepIndex: number): void {
    const hint = firstRunHints[stepIndex];
    this.clearHighlight();
    if (hint === undefined) {
      this.finish();
      return;
    }
    this.stepIndex = stepIndex;
    this.element.className = `panel first-run-hint first-run-hint--${hint.pointsAt}`;
    this.element.replaceChildren(
      element('h2', 'first-run-hint__title', hint.title),
      element('p', 'first-run-hint__body', hint.body),
      element(
        'div',
        'first-run-hint__footer',
        element('span', 'first-run-hint__steps', ...firstRunHints.map((_, index) => stepDot(index === stepIndex))),
        button('text-button', firstRunSkip, () => this.finish()),
        button('action-button is-primary', hint.button, () => this.show(this.stepIndex + 1)),
      ),
    );
    this.element.hidden = false;
    const target = this.targets[hint.pointsAt];
    target.classList.add('is-hinted');
    this.aimArrowAt(target);
  }

  /** The arrow sits under the middle of what the hint is about, wherever the layout put it. */
  private aimArrowAt(target: HTMLElement): void {
    const hintBox = this.element.getBoundingClientRect();
    const targetBox = target.getBoundingClientRect();
    const arrowLeft = targetBox.left + targetBox.width / 2 - hintBox.left;
    this.element.style.setProperty('--arrow-left', `${Math.round(arrowLeft)}px`);
  }

  /** Ends the sequence for good. */
  finish(): void {
    this.clearHighlight();
    this.element.hidden = true;
    rememberHintsSeen();
  }

  private clearHighlight(): void {
    for (const target of Object.values(this.targets)) {
      target.classList.remove('is-hinted');
    }
  }
}

function stepDot(isCurrent: boolean): HTMLElement {
  return element('span', isCurrent ? 'step-dot is-current' : 'step-dot');
}

function haveHintsBeenSeen(): boolean {
  try {
    return window.localStorage.getItem(hintsSeenStorageKey) === 'yes';
  } catch {
    return false;
  }
}

function rememberHintsSeen(): void {
  try {
    window.localStorage.setItem(hintsSeenStorageKey, 'yes');
  } catch {
    // Without storage the hints may show again next time; harmless.
  }
}
