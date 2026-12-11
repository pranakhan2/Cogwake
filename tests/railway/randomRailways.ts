// Builds random railways for the safety tests: a rolling island, a loop or
// an open line of random shape, random branches and stations, and as many
// trains of random length and random orders as the railway will take.
// Everything goes through the real planning and buying rules.

import type { WagonKind } from '../../src/game-data/railway';
import type { IssueRailwayId, Railway } from '../../src/simulation/railway/railwayState';
import { layTrack } from '../../src/simulation/railway/layTrack';
import { describeLayout } from '../../src/simulation/railway/railwayLayout';
import { placeStation } from '../../src/simulation/railway/stations';
import { trackPieceAt } from '../../src/simulation/railway/trackPieces';
import type { TrackGround } from '../../src/simulation/railway/trackGround';
import { buyTrain } from '../../src/simulation/railway/trainPurchase';
import { SeededRandom } from '../../src/simulation/world/SeededRandom';
import type { TileCoordinate } from '../../src/simulation/GameState';
import { groundFromRows, homeIslandId, idIssuer, path, settings } from './railwayTestGround';

export interface RandomRailway {
  readonly ground: TrackGround;
  readonly railways: Record<string, Railway>;
  readonly railway: Railway;
  readonly issueId: IssueRailwayId;
  readonly random: SeededRandom;
}

const mapSize = 34;

/** Rolling land: levels rise and fall by one every couple of tiles, so every route has slopes but none too steep. */
export function rollingGround(random: SeededRandom): TrackGround {
  const columnPhase = random.nextIntegerBelow(8);
  const rowPhase = random.nextIntegerBelow(8);
  const wave = (position: number) => [0, 0, 1, 1, 2, 2, 1, 1][position % 8] ?? 0;
  const rows = Array.from({ length: mapSize }, (_unused, row) =>
    Array.from({ length: mapSize }, (_alsoUnused, column) => String(Math.min(wave(column + columnPhase), wave(row + rowPhase) + 1))).join(''),
  );
  return groundFromRows(rows);
}

export function randomRailway(seed: number, shape: 'loop' | 'openLine'): RandomRailway {
  const random = new SeededRandom(seed);
  const ground = rollingGround(random);
  const railways: Record<string, Railway> = {};
  const issueId = idIssuer();
  const left = 3 + random.nextIntegerBelow(5);
  const top = 3 + random.nextIntegerBelow(5);
  const right = left + 10 + random.nextIntegerBelow(12);
  const bottom = top + 8 + random.nextIntegerBelow(10);
  const notchColumn = left + 3 + random.nextIntegerBelow(right - left - 6);
  const outline = path([left, top], [notchColumn, top], [notchColumn, top + 3], [right, top + 3], [right, bottom], [left, bottom]);
  const route = shape === 'loop' ? [...outline, ...path([left, bottom], [left, top]).slice(1)] : outline;
  const result = layTrack(ground, railways, route, settings, issueId);
  if (!result.laid) {
    throw new Error(`random main line refused: ${JSON.stringify(result.plan.refusals)}`);
  }
  const built: RandomRailway = { ground, railways, railway: result.railway, issueId, random };
  const branchCount = random.nextIntegerBelow(3) + (shape === 'loop' ? 1 : 0);
  for (let attempt = 0; attempt < 20 && Object.keys(built.railway.branches).length < branchCount; attempt += 1) {
    tryRandomBranch(built);
  }
  addRandomStations(built, 2 + random.nextIntegerBelow(4));
  addRandomTrains(built, 12);
  return built;
}

/** Tries to lay a branch from a random straight main-line tile out to the side; returns whether it was laid. */
export function tryRandomBranch(built: RandomRailway): boolean {
  const { railway, random } = built;
  const layout = describeLayout(railway);
  const mainTiles = railway.mainLine.tiles;
  const start = mainTiles[random.nextIntegerBelow(mainTiles.length)]?.tile;
  const piece = start === undefined ? null : trackPieceAt(layout, start);
  if (start === undefined || piece === null || piece.shape !== 'straight') {
    return false;
  }
  const sideways = piece.connectedEdges.includes('east') ? [{ column: 0, row: 1 }, { column: 0, row: -1 }] : [{ column: 1, row: 0 }, { column: -1, row: 0 }];
  const step = random.pickFrom(sideways);
  const length = 3 + random.nextIntegerBelow(8);
  const end: [number, number] = [start.column + step.column * length, start.row + step.row * length];
  const result = layTrack(built.ground, built.railways, path([start.column, start.row], end), settings, built.issueId);
  if (result.laid && random.nextFraction() < 0.8) {
    placeStation(railway, { column: end[0], row: end[1] }, settings, built.issueId);
  }
  return result.laid;
}

export function addRandomStations(built: RandomRailway, count: number): void {
  for (let attempt = 0; attempt < count * 4 && Object.keys(built.railway.stations).length < count; attempt += 1) {
    const tiles = built.railway.mainLine.tiles;
    const tile = tiles[built.random.nextIntegerBelow(tiles.length)]?.tile;
    if (tile !== undefined) {
      placeStation(built.railway, tile, settings, built.issueId);
    }
  }
}

export function addRandomTrains(built: RandomRailway, most: number): void {
  const wagonKinds: WagonKind[] = ['goodsWagon', 'passengerCarriage'];
  for (let attempt = 0; attempt < most; attempt += 1) {
    const wagons = Array.from({ length: built.random.nextIntegerBelow(settings.trains.maximumWagons + 1) }, () => built.random.pickFrom(wagonKinds));
    const result = buyTrain(built.railway, wagons, settings, built.issueId, randomMainTile(built));
    if (result.bought) {
      result.train.overrides.servesBranches = built.random.nextFraction() < 0.75;
      const stationIds = Object.keys(built.railway.stations);
      if (stationIds.length > 0 && built.random.nextFraction() < 0.3) {
        result.train.overrides.skippedStationIds.push(built.random.pickFrom(stationIds));
      }
      result.train.cargo.push({ resource: 'stone', amount: built.random.nextIntegerBelow(11), destinationStationId: 'nowhere' });
    }
  }
}

export function randomMainTile(built: RandomRailway): TileCoordinate | null {
  const tiles = built.railway.mainLine.tiles;
  return tiles[built.random.nextIntegerBelow(tiles.length)]?.tile ?? null;
}

export { homeIslandId };
