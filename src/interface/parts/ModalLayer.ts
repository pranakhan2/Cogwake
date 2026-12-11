// Shows one modal card at a time over a dimmed backdrop that blocks the map:
// confirmations, the game menu and the completion screen. Escape or a tap
// on the backdrop closes a modal that allows it (see GameInterface for Escape).
// While a card is open, keyboard focus moves into it and Tab stays inside;
// when it closes, focus returns to where it was.

import { button, element, type Child } from '../dom/elements';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';

export interface ConfirmationRequest {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** Destructive confirmations get a copper-red confirm button. */
  readonly isDestructive: boolean;
}

export interface ModalContent {
  readonly className: string;
  readonly children: Child[];
  /** Called when the player closes the modal with Escape or the backdrop; null if it must be answered. */
  readonly onDismiss: (() => void) | null;
}

const focusableSelector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

let nextTitleNumber = 1;

export class ModalLayer {
  readonly element = element('div', 'modal-layer');
  private currentDismiss: (() => void) | null = null;
  private focusBeforeOpening: HTMLElement | null = null;

  constructor() {
    this.element.hidden = true;
    shieldMapFromPointerEvents(this.element);
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) {
        this.dismiss();
      }
    });
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') {
        this.keepFocusInside(event);
      }
    });
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  open(content: ModalContent): void {
    // A modal that is replaced counts as dismissed, so a pending question is answered "no".
    this.dismiss();
    const card = element('div', `modal-card ${content.className}`, ...content.children);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    labelCardByItsTitle(card);
    // The card itself takes focus, not its first button, so a quick Enter cannot confirm by accident.
    card.tabIndex = -1;
    if (this.element.hidden) {
      this.focusBeforeOpening = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.element.replaceChildren(card);
    this.currentDismiss = content.onDismiss;
    this.element.hidden = false;
    card.focus({ preventScroll: true });
  }

  close(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
    this.currentDismiss = null;
    this.returnFocus();
  }

  /** Asks a yes-or-no question; resolves true if the player confirms. */
  confirm(request: ConfirmationRequest): Promise<boolean> {
    return new Promise((resolve) => {
      const answer = (confirmed: boolean) => {
        this.close();
        resolve(confirmed);
      };
      const confirmClass = request.isDestructive ? 'action-button is-destructive' : 'action-button is-primary';
      this.open({
        className: 'confirmation',
        children: [
          element('h2', 'modal-title', request.title),
          element('p', 'modal-body', request.body),
          element(
            'div',
            'modal-actions',
            button('action-button', request.cancelLabel, () => answer(false)),
            button(confirmClass, request.confirmLabel, () => answer(true)),
          ),
        ],
        onDismiss: () => answer(false),
      });
    });
  }

  /** Closes the modal the way Escape or a backdrop tap does, if it allows that. */
  dismiss(): void {
    const dismiss = this.currentDismiss;
    if (dismiss !== null) {
      dismiss();
    }
  }

  /** Tab from the last control wraps to the first, and Shift+Tab from the first wraps to the last. */
  private keepFocusInside(event: KeyboardEvent): void {
    const focusable = [...this.element.querySelectorAll<HTMLElement>(focusableSelector)].filter(
      (candidate) => !candidate.hidden && candidate.offsetParent !== null,
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (first === undefined || last === undefined) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    const isOutsideControls = !focusable.some((candidate) => candidate === active);
    if (event.shiftKey && (active === first || isOutsideControls)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || isOutsideControls)) {
      event.preventDefault();
      first.focus();
    }
  }

  private returnFocus(): void {
    const previous = this.focusBeforeOpening;
    this.focusBeforeOpening = null;
    if (previous !== null && previous.isConnected) {
      previous.focus({ preventScroll: true });
    }
  }
}

/** Gives the dialog its heading as its accessible name. */
function labelCardByItsTitle(card: HTMLElement): void {
  const title = card.querySelector('h1, h2');
  if (title === null) {
    return;
  }
  title.id = title.id === '' ? `modal-title-${nextTitleNumber++}` : title.id;
  card.setAttribute('aria-labelledby', title.id);
}
