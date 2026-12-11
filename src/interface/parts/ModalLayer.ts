// Shows one modal card at a time over a dimmed backdrop that blocks the map:
// confirmations, the game menu and the completion screen. Escape or a tap
// on the backdrop closes a modal that allows it.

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

export class ModalLayer {
  readonly element = element('div', 'modal-layer');
  private currentDismiss: (() => void) | null = null;

  constructor() {
    this.element.hidden = true;
    shieldMapFromPointerEvents(this.element);
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) {
        this.dismiss();
      }
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.element.hidden) {
        event.stopPropagation();
        this.dismiss();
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
    this.element.replaceChildren(card);
    this.currentDismiss = content.onDismiss;
    this.element.hidden = false;
    card.querySelector<HTMLElement>('button.is-default, button')?.focus({ preventScroll: true });
  }

  close(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
    this.currentDismiss = null;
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
            button('action-button is-default', request.cancelLabel, () => answer(false)),
            button(confirmClass, request.confirmLabel, () => answer(true)),
          ),
        ],
        onDismiss: () => answer(false),
      });
    });
  }

  private dismiss(): void {
    const dismiss = this.currentDismiss;
    if (dismiss !== null) {
      dismiss();
    }
  }
}
