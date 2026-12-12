// Hand-drawn ground and small helpers for the loop railway tests. Each
// character of a row is one tile: a digit is land of the home island at that
// height level, '~' is water, 'B' is home-island land (level 0) with a
// building on it, '=' is a road running along the row and '|' one running
// along the column (both level 0), and 'i' is land of another island.

import { loopRailwaySettings } from '../../src/game-data/loopRailway';
import type { Tile, TileCoordinate } from '../../src/simulation/GameState';
import type { IssueLoopRailwayId, LoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import type { RoadAlignment, TrackGround } from '../../src/simulation/railway/trackGround';
import type { RouteRequest } from '../../src/simulation/routing/routeTypes';
import type { CircuitPlan } from '../../src/simulation/loopRailway/circuitPlan';
import type { CircuitRouteInput } from '../../src/simulation/loopRailway/circuitPlanning';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { finishCircuitStep, inputOfPlan, layCircuit } from '../../src/simulation/loopRailway/circuitWorks';
import type { LoopRailwayEvent } from '../../src/simulation/loopRailway/loopRailwayEvents';
import type { HeightField } from '../../src/simulation/terrain/heightField';
import { advanceLoopRailway } from '../../src/simulation/loopRailway/loopRailwayTick';
import { heldTilesOf } from '../../src/simulation/loopRailway/trackHolding';
import { tileKey } from '../../src/simulation/railway/tileSteps';

export const settings = loopRailwaySettings;
export const homeIslandId = 'island-home';
export const otherIslandId = 'island-other';

export function groundFromRows(rows: readonly string[]): TrackGround {
  const heightTiles = rows.length;
  const widthTiles = Math.max(...rows.map((row) => row.length));
  const tiles: Tile[] = [];
  const levels: number[] = [];
  const roads = new Map<string, RoadAlignment>();
  for (let row = 0; row < heightTiles; row += 1) {
    for (let column = 0; column < widthTiles; column += 1) {
      const character = rows[row]?.[column] ?? '~';
      tiles.push(tileFor(character, column, row));
      levels.push(/[0-9]/.test(character) ? Number(character) : 0);
      if (character === '=' || character === '|') {
        roads.set(`${column},${row}`, character === '=' ? 'straightAlongRow' : 'straightAlongColumn');
      }
    }
  }
  const heights: HeightField = { widthTiles, heightTiles, levels };
  return { map: { widthTiles, heightTiles, tiles }, heights, roadAt: (tile) => roads.get(`${tile.column},${tile.row}`) ?? null };
}

function tileFor(character: string, column: number, row: number): Tile {
  if (character === '~') {
    return { terrain: 'ocean', islandId: null, buildingId: null };
  }
  if (character === 'i') {
    return { terrain: 'grass', islandId: otherIslandId, buildingId: null };
  }
  if (character === 'B') {
    return { terrain: 'grass', islandId: homeIslandId, buildingId: `building-${column}-${row}` };
  }
  return { terrain: 'grass', islandId: homeIslandId, buildingId: null };
}

/** A flat home island of the given size, all level 0, ringed by a tile of sea. */
export function flatGround(widthTiles: number, heightTiles: number): TrackGround {
  const sea = '~'.repeat(widthTiles + 2);
  return groundFromRows([sea, ...Array.from({ length: heightTiles }, () => `~${'0'.repeat(widthTiles)}~`), sea]);
}

export function emptyHomeRailway(): LoopRailway {
  return createEmptyLoopRailway(homeIslandId);
}

/** Issues ids "loopTrain-1", "loopStation-2" and so on, counting from 1. */
export function idIssuer(): IssueLoopRailwayId {
  let next = 0;
  return (category) => {
    next += 1;
    return `${category}-${next}`;
  };
}

export function tile(column: number, row: number): TileCoordinate {
  return { column, row };
}

/** Plans the route as a circuit, lays it and finishes every build step at once; fails the test if it is refused. */
export function layFinishedCircuit(
  ground: TrackGround,
  railway: LoopRailway,
  input: CircuitRouteInput,
  issueId: IssueLoopRailwayId,
  tick = 0,
): LoopRailwayEvent[] {
  const result = layCircuit(ground, railway, input, settings, issueId);
  if (!result.laid) {
    throw new Error(`Test circuit was refused: ${JSON.stringify(result.refusal)}`);
  }
  const events: LoopRailwayEvent[] = [];
  for (let step = 0; step < result.circuit.stepCount; step += 1) {
    events.push(...finishCircuitStep(railway, result.circuit.id, settings, issueId, tick));
  }
  return events;
}

/** Routes the drag and lays the circuit offered, finished; fails the test if the route cannot be built. */
export function drawFinishedCircuit(ground: TrackGround, railway: LoopRailway, request: RouteRequest, issueId: IssueLoopRailwayId): CircuitPlan {
  const route = routeCircuit(ground, railway, request, settings);
  if (!route.plan.isBuildable) {
    throw new Error(`Test drag could not be built: ${JSON.stringify(route.stop)} ${JSON.stringify(route.plan.refusals)}`);
  }
  layFinishedCircuit(ground, railway, inputOfPlan(route.plan), issueId);
  return route.plan;
}

/** A rectangle of tiles round from its top-left corner, clockwise: for laying a first loop directly. */
export function rectangleRing(left: number, top: number, right: number, bottom: number): TileCoordinate[] {
  const ring: TileCoordinate[] = [];
  for (let column = left; column < right; column += 1) {
    ring.push({ column, row: top });
  }
  for (let row = top; row < bottom; row += 1) {
    ring.push({ column: right, row });
  }
  for (let column = right; column > left; column -= 1) {
    ring.push({ column, row: bottom });
  }
  for (let row = bottom; row > top; row -= 1) {
    ring.push({ column: left, row });
  }
  return ring;
}

/** The same pseudo-random numbers in [0, 1) for the same seed, so randomized tests repeat exactly. */
export function seededRandom(seed: number): () => number {
  let value = (seed * 7919 + 17) % 2147483648;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

/** Tile keys held by more than one train: must always be empty. */
export function tilesHeldTwice(railway: LoopRailway): string[] {
  const holders = new Map<string, string>();
  const twice: string[] = [];
  for (const train of Object.values(railway.trains)) {
    for (const held of heldTilesOf(train, settings)) {
      const key = tileKey(held);
      const holder = holders.get(key);
      if (holder !== undefined && holder !== train.id) {
        twice.push(key);
      }
      holders.set(key, train.id);
    }
  }
  return twice;
}

/** Runs the railway for `ticks` ticks from `firstTick`, collecting its events. */
export function runTicks(railway: LoopRailway, issueId: IssueLoopRailwayId, firstTick: number, ticks: number, eachTick: (tick: number) => void = () => {}): LoopRailwayEvent[] {
  const events: LoopRailwayEvent[] = [];
  for (let tick = firstTick; tick < firstTick + ticks; tick += 1) {
    events.push(...advanceLoopRailway(railway, settings, tick, issueId));
    eachTick(tick);
  }
  return events;
}

/** A plain rectangle first loop on flat ground, laid and finished (its free first train arrives). */
export function rectangleRailway(ground: TrackGround, left: number, top: number, right: number, bottom: number, issueId: IssueLoopRailwayId): LoopRailway {
  const railway = emptyHomeRailway();
  layFinishedCircuit(ground, railway, { kind: 'firstLoop', routeTiles: rectangleRing(left, top, right, bottom), returnLegTileKeys: new Set() }, issueId);
  return railway;
}

/** Rolling ground: gentle hills one level up or down, a lake near the middle, ringed by sea. */
export function rollingIsland(sideTiles: number): TrackGround {
  const rows: string[] = ['~'.repeat(sideTiles + 2)];
  for (let row = 0; row < sideTiles; row += 1) {
    let line = '~';
    for (let column = 0; column < sideTiles; column += 1) {
      const inLake = Math.hypot(column - 30, row - 22) < 4;
      const level = Math.round(1 + Math.sin(column / 7) * Math.cos(row / 9));
      line += inLake ? '~' : String(level);
    }
    rows.push(`${line}~`);
  }
  rows.push('~'.repeat(sideTiles + 2));
  return groundFromRows(rows);
}
