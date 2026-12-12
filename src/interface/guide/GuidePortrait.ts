// The guide's portrait beside her words. Each expression is its own picture,
// stacked in one frame with only the current one showing, so a change of
// expression cross-fades (once the new picture has loaded, so she never
// blinks out). A new piece of advice gives a small bob, as if she leant in
// to say it. Pictures load lazily, only once an expression is first wanted,
// and never hold up the first paint.

import { guidePortraitUrl, type GuideExpression } from '../art';
import { element, setAttributeIfChanged } from '../dom/elements';
import { guideText } from '../text';

/** Where the portrait sits: on the goal card, beside a "how to fix it" box, or on the celebration card. */
export type GuidePortraitPlace = 'goal-card' | 'fix-box' | 'celebration';

export class GuidePortrait {
  readonly element: HTMLElement;
  private readonly pictures = new Map<GuideExpression, HTMLImageElement>();
  private shown: GuideExpression | null = null;

  constructor(place: GuidePortraitPlace, expression: GuideExpression) {
    this.element = element('div', `guide-portrait guide-portrait--${place}`);
    // The frame speaks for whichever picture shows; the pictures themselves are decoration.
    this.element.setAttribute('role', 'img');
    this.element.dataset.testid = 'guide-portrait';
    this.show(expression);
  }

  show(expression: GuideExpression): void {
    if (expression === this.shown) {
      return;
    }
    this.shown = expression;
    this.element.dataset.expression = expression;
    setAttributeIfChanged(this.element, 'aria-label', guideText.portraitAlt(expression));
    const picture = this.pictureFor(expression);
    whenLoaded(picture, () => {
      if (this.shown === expression) {
        for (const each of this.pictures.values()) {
          each.classList.toggle('is-shown', each === picture);
        }
      }
    });
  }

  /** A small bob, as she starts on something new. Played again from the start if she was mid-bob. */
  speak(): void {
    this.element.classList.remove('is-speaking');
    // Reading the width makes the browser notice the class went, so adding it back restarts the animation.
    void this.element.offsetWidth;
    this.element.classList.add('is-speaking');
  }

  private pictureFor(expression: GuideExpression): HTMLImageElement {
    const known = this.pictures.get(expression);
    if (known !== undefined) {
      return known;
    }
    const picture = element('img', 'guide-portrait__picture');
    // Lets the styles centre a round likeness on her face, which sits differently in each bust.
    picture.dataset.expression = expression;
    picture.alt = '';
    picture.loading = 'lazy';
    picture.decoding = 'async';
    picture.draggable = false;
    picture.src = guidePortraitUrl(expression);
    this.pictures.set(expression, picture);
    this.element.append(picture);
    return picture;
  }
}

/** Runs `then` once the picture can be drawn, a frame later if it already can, so the fade plays. */
function whenLoaded(picture: HTMLImageElement, then: () => void): void {
  if (picture.complete && picture.naturalWidth > 0) {
    window.requestAnimationFrame(then);
  } else {
    picture.addEventListener('load', then, { once: true });
  }
}
