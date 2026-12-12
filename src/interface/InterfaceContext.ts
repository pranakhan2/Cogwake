// What every part of the interface shares: the running game, the
// interface-wide services for brief messages and modal questions, the goal
// guide that knows the player's next step, and the map's drawing tools.

import type { GameSession } from '../session';
import type { GoalGuide } from './GoalGuide';
import type { ModalLayer } from './parts/ModalLayer';
import type { ToastShelf } from './parts/ToastShelf';
import type { TransportToolController } from './transport/TransportToolController';

export interface InterfaceContext {
  readonly session: GameSession;
  readonly toasts: ToastShelf;
  readonly modals: ModalLayer;
  readonly guide: GoalGuide;
  readonly transport: TransportToolController;
}

/** A piece of the interface that shows live game values. */
export interface LivePart {
  readonly element: HTMLElement;
  /** Brings the shown values up to date; must touch the DOM only where a value changed. */
  refresh(): void;
}
