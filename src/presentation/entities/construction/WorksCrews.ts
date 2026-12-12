// The builders at work on track, road and station works. The simulation
// counts a builder's work only while they are on site ('atWork'), and works
// have no scaffolding to climb, so the crew stands in pairs either side of
// the stretch being laid now (the works' first remaining step), facing it,
// and hammers at sleepers and setts. Their hammers and sparks are drawn with
// the building sites' (see ConstructionCrews.showTools).

import type { Vector3 } from 'three';
import type { GameState, TileCoordinate, Worker, WorkerId } from '../../../simulation';
import type { BuilderStation } from './builderStations';

/** Builders stand this far to either side of the middle of the tile they work on. */
const standOffTiles = 0.26;
/** Successive pairs on one tile stand this far apart along the stretch. */
const pairSpacingTiles = 0.16;

interface WorksPlace {
  tile: TileCoordinate;
  /** Along the stretch, as a unit vector on the map. */
  alongColumn: number;
  alongRow: number;
  crewIndex: number;
}

export class WorksCrews {
  private readonly placeOf = new Map<WorkerId, WorksPlace>();

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {}

  /** Works out who is at work on which works this frame. Call before placing any builder. */
  beginFrame(state: GameState): void {
    this.placeOf.clear();
    for (const works of Object.values(state.works)) {
      const step = works.remainingSteps[0];
      if (step === undefined || step.tiles.length === 0) {
        continue;
      }
      const [alongColumn, alongRow] = directionAlong(step.tiles);
      let crewIndex = 0;
      for (const workerId of works.builderWorkerIds) {
        const worker = state.workers[workerId];
        if (worker?.workplaceId === works.id && worker.activity.kind === 'atWork') {
          const tile = step.tiles[Math.floor(crewIndex / 2) % step.tiles.length] ?? step.tiles[0];
          if (tile !== undefined) {
            this.placeOf.set(workerId, { tile, alongColumn, alongRow, crewIndex });
          }
          crewIndex += 1;
        }
      }
    }
  }

  /**
   * If the worker is at work on works, where they stand (written into
   * `target`) and what they do, written into `station`; otherwise null.
   * The station's facing is on the map, not in any site's own space.
   */
  stationOf(worker: Worker, target: Vector3, station: BuilderStation): BuilderStation | null {
    const place = this.placeOf.get(worker.id);
    if (place === undefined) {
      return null;
    }
    const side = place.crewIndex % 2 === 0 ? 1 : -1;
    const pairsOnTheTile = Math.floor(place.crewIndex / 2);
    const along = (pairsOnTheTile % 2 === 0 ? 1 : -1) * pairSpacingTiles * Math.ceil(pairsOnTheTile / 2);
    // Across the stretch: the direction along it turned a quarter.
    const acrossColumn = -place.alongRow;
    const acrossRow = place.alongColumn;
    const x = place.tile.column + acrossColumn * standOffTiles * side + place.alongColumn * along;
    const z = place.tile.row + acrossRow * standOffTiles * side + place.alongRow * along;
    target.set(x, Math.max(this.groundHeightAt(x, z), 0), z);
    station.x = x;
    station.z = z;
    station.deckHeight = 0;
    station.facingX = -acrossColumn * side;
    station.facingZ = -acrossRow * side;
    station.facesWalkingDirection = false;
    station.armWork = 'hammering';
    station.hasJustSetDownLoad = false;
    return station;
  }
}

/** The way a step's tiles run, as a unit vector; across the map for a single tile. */
function directionAlong(tiles: readonly TileCoordinate[]): [number, number] {
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  if (first === undefined || last === undefined || (first.column === last.column && first.row === last.row)) {
    return [1, 0];
  }
  const length = Math.hypot(last.column - first.column, last.row - first.row);
  return [(last.column - first.column) / length, (last.row - first.row) / length];
}
