// A whole number on screen that rolls smoothly to its new value and briefly
// glows green when it rises or red when it falls, so the player notices
// goods arriving and being spent.

import { element } from './elements';

const rollDurationMilliseconds = 450;
const flashDurationMilliseconds = 700;

export class AnimatedCount {
  readonly element = element('span', 'animated-count');

  private shownValue: number | null = null;
  private targetValue = 0;
  private rollStartValue = 0;
  private rollStartTime = 0;
  private animationFrameRequest = 0;
  private flashTimeout = 0;

  /** Shows `value`; rolls to it if a different value is already showing. */
  set(value: number): void {
    if (value === this.targetValue && this.shownValue !== null) {
      return;
    }
    if (this.shownValue === null || prefersReducedMotion()) {
      this.jumpTo(value);
      return;
    }
    this.flash(value > this.targetValue ? 'is-rising' : 'is-falling');
    this.rollStartValue = this.shownValue;
    this.rollStartTime = performance.now();
    this.targetValue = value;
    if (this.animationFrameRequest === 0) {
      this.animationFrameRequest = requestAnimationFrame((now) => this.roll(now));
    }
  }

  private jumpTo(value: number): void {
    this.targetValue = value;
    this.show(value);
  }

  private roll(now: number): void {
    const fraction = Math.min(1, (now - this.rollStartTime) / rollDurationMilliseconds);
    const eased = 1 - (1 - fraction) ** 3;
    this.show(Math.round(this.rollStartValue + (this.targetValue - this.rollStartValue) * eased));
    this.animationFrameRequest = fraction < 1 ? requestAnimationFrame((next) => this.roll(next)) : 0;
  }

  private show(value: number): void {
    if (value !== this.shownValue) {
      this.shownValue = value;
      this.element.textContent = String(value);
    }
  }

  private flash(className: 'is-rising' | 'is-falling'): void {
    this.element.classList.remove('is-rising', 'is-falling');
    // Reading layout restarts the CSS animation when the same class is added again.
    void this.element.offsetWidth;
    this.element.classList.add(className);
    window.clearTimeout(this.flashTimeout);
    this.flashTimeout = window.setTimeout(
      () => this.element.classList.remove(className),
      flashDurationMilliseconds,
    );
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
