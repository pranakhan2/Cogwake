// Public entry point of the interface: the HTML/CSS overlay drawn over the
// world view (top bar, milestone banner, build menu, inspection panel,
// hints, toasts and menus).

import type { GameSession } from '../session';
import { GameInterface, type InterfaceOptions } from './GameInterface';
import './styles/index.css';

export type { GameInterface, InterfaceOptions } from './GameInterface';

/** Builds the interface inside `container`, which should cover the world view. */
export function mountInterface(container: HTMLElement, session: GameSession, options: InterfaceOptions): GameInterface {
  const gameInterface = new GameInterface(session, options);
  container.append(gameInterface.element);
  gameInterface.firstRunHints.startIfNew();
  return gameInterface;
}
