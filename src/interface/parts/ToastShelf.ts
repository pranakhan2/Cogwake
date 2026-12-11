// Brief messages that slide in at the top of the screen and fade on their
// own: refusals, confirmations and small news. They never take taps, so a
// toast over the map does not get in the player's way.

import { element } from '../dom/elements';

export type ToastTone = 'refusal' | 'success' | 'information';

const toastLifetimeMilliseconds = 3400;
const leavingAnimationMilliseconds = 260;
const mostToastsShownAtOnce = 3;

interface ShownToast {
  readonly element: HTMLElement;
  hideTimeout: number;
}

export class ToastShelf {
  readonly element = element('div', 'toast-shelf');
  private readonly shownByMessage = new Map<string, ShownToast>();

  constructor() {
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', 'polite');
  }

  show(message: string, tone: ToastTone): void {
    const alreadyShown = this.shownByMessage.get(message);
    if (alreadyShown !== undefined) {
      this.restartTimer(message, alreadyShown);
      alreadyShown.element.classList.remove('is-bumped');
      void alreadyShown.element.offsetWidth;
      alreadyShown.element.classList.add('is-bumped');
      return;
    }
    const toast: ShownToast = { element: element('div', `toast toast--${tone}`, message), hideTimeout: 0 };
    this.shownByMessage.set(message, toast);
    this.element.append(toast.element);
    this.restartTimer(message, toast);
    this.dropOldestBeyondLimit();
  }

  /** Removes every toast at once. */
  clear(): void {
    for (const message of [...this.shownByMessage.keys()]) {
      this.hide(message);
    }
  }

  private restartTimer(message: string, toast: ShownToast): void {
    window.clearTimeout(toast.hideTimeout);
    toast.hideTimeout = window.setTimeout(() => this.hide(message), toastLifetimeMilliseconds);
  }

  private hide(message: string): void {
    const toast = this.shownByMessage.get(message);
    if (toast === undefined) {
      return;
    }
    this.shownByMessage.delete(message);
    window.clearTimeout(toast.hideTimeout);
    toast.element.classList.add('is-leaving');
    window.setTimeout(() => toast.element.remove(), leavingAnimationMilliseconds);
  }

  private dropOldestBeyondLimit(): void {
    const messagesOldestFirst = [...this.shownByMessage.keys()];
    for (const message of messagesOldestFirst.slice(0, Math.max(0, messagesOldestFirst.length - mostToastsShownAtOnce))) {
      this.hide(message);
    }
  }
}
