// What every part of the interface shares: the running game and the
// interface-wide services for brief messages and modal questions.

import type { GameSession } from '../session';
import type { ModalLayer } from './parts/ModalLayer';
import type { ToastShelf } from './parts/ToastShelf';

export interface InterfaceContext {
  readonly session: GameSession;
  readonly toasts: ToastShelf;
  readonly modals: ModalLayer;
}

/** A piece of the interface that shows live game values. */
export interface LivePart {
  readonly element: HTMLElement;
  /** Brings the shown values up to date; must touch the DOM only where a value changed. */
  refresh(): void;
}
