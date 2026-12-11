// Links the camera to islands: where the camera starts (the home depot) and
// which island it is looking at, which the interface uses for its storage bar.

import type { GameState, TileCoordinate } from '../simulation';
import { tileAt } from '../simulation';
import type { InteractionState } from '../session/InteractionState';

/** The tile the camera starts on: the home depot, else the first island's centre. */
export function homeTileOf(state: GameState): TileCoordinate {
  const buildings = Object.values(state.buildings);
  const homeDepot = buildings.find((building) => building.kind === 'depot') ?? buildings[0];
  const island = Object.values(state.islands)[0];
  return homeDepot?.tile ?? island?.centreTile ?? { column: 0, row: 0 };
}

const islandFocusCheckSeconds = 0.5;

/** Every half second, tells the interaction state which island lies under the camera's target. */
export class IslandFocusTracker {
  private secondsSinceCheck = 0;

  constructor(private readonly interaction: InteractionState) {}

  advance(deltaSeconds: number, state: GameState, targetColumn: number, targetRow: number): void {
    this.secondsSinceCheck += deltaSeconds;
    if (this.secondsSinceCheck < islandFocusCheckSeconds) {
      return;
    }
    this.secondsSinceCheck = 0;
    const target = { column: Math.round(targetColumn), row: Math.round(targetRow) };
    const islandId = tileAt(state.map, target)?.islandId ?? null;
    if (islandId !== null) {
      this.interaction.focusIsland(islandId);
    }
  }
}
