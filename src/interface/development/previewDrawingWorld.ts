// Development only: the world the route-drawing check (scripts/drawingCheck.mjs)
// draws on, opened with `?preview=drawing`. Built through the real
// simulation's commands on the preview seed: an open main line with a bend,
// a finished road, and full stores, so every way of drawing can be tried in
// one place. `drawingLandmarks` names the tiles the check drags between.

import type { Simulation, TileCoordinate } from '../../simulation';
import { addStock, advanceUntilWorksAreBuilt, firstBuildingOfKind } from './previewWorldBuilding';

/** Tiles of the drawing world worth dragging from or to, all on the home island of the preview seed. */
export const drawingLandmarks = {
  /** The main line: west along row 30, bending north at its east end. */
  westLineEnd: { column: 13, row: 30 },
  eastLineEnd: { column: 22, row: 27 },
  middleOfTheLine: { column: 17, row: 30 },
  bend: { column: 22, row: 30 },
  /** The finished road along row 23. */
  roadWest: { column: 12, row: 23 },
  roadEast: { column: 19, row: 23 },
  /** Either side of the inlet that runs down column 11. */
  eastOfTheInlet: { column: 15, row: 21 },
  westOfTheInlet: { column: 8, row: 21 },
  /** Open ground south of the line, for a diagonal drag. */
  openGroundNorthWest: { column: 14, row: 32 },
  openGroundSouthEast: { column: 19, row: 35 },
  /** Out at sea east of the island, where no track can reach. */
  outAtSea: { column: 37, row: 27 },
} as const;

const mainLineTiles: readonly TileCoordinate[] = [
  ...Array.from({ length: 10 }, (_unused, index) => ({ column: 13 + index, row: 30 })),
  { column: 22, row: 29 },
  { column: 22, row: 28 },
  { column: 22, row: 27 },
];
const roadTiles: readonly TileCoordinate[] = Array.from({ length: 8 }, (_unused, index) => ({ column: 12 + index, row: 23 }));
const mostTicksToBuild = 20_000;

export function buildDrawingWorld(simulation: Simulation): void {
  const depot = firstBuildingOfKind(simulation.state, 'depot');
  addStock(depot, { wood: 200, stone: 200, food: 200 });
  simulation.submit({ kind: 'layTrack', drawnTiles: mainLineTiles });
  simulation.submit({ kind: 'layRoad', drawnTiles: roadTiles });
  advanceUntilWorksAreBuilt(simulation, mostTicksToBuild);
  // Filled to the brim (a depot holds 200 of each), so every stretch can be paid for and Undo has room for the refund.
  addStock(depot, { wood: 200, stone: 200 });
}
