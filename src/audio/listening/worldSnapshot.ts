// A small, plain picture of what sound cares about in the world at one tick:
// where trains, ships and carts are and what they are doing, which
// buildings and works are being built or are working, which track is live
// (in service), and who lives here.
// Two snapshots a tick apart are compared to hear what happened (see
// detectWorldEvents and worldActivity). Taking one only reads the state.

import { gameData, type BuildingKind, type VesselKind } from '../../game-data';
import { vesselKindOf, type GameState, type WorldPosition } from '../../simulation';
import { pointAtSeconds } from '../../simulation/roads';
import { readTrains, type TrainReading } from './trainReadings';

export interface ShipReading {
  readonly position: WorldPosition;
  readonly vessel: VesselKind;
  readonly dockedAtHarbourId: string | null;
}

export interface CartReading {
  readonly position: WorldPosition;
  readonly isMoving: boolean;
  readonly isLoaded: boolean;
}

export interface BuildingReading {
  readonly kind: BuildingKind;
  readonly position: WorldPosition;
  /** Builder-seconds done, while it is a construction site; null once finished. */
  readonly constructionWorkSeconds: number | null;
  readonly productionProgressSeconds: number;
  readonly completedCycles: number;
}

export interface WorksReading {
  readonly kind: 'track' | 'road' | 'station';
  /** Where the crew is working: the first tile of the step under way. */
  readonly position: WorldPosition;
  readonly stepsFinished: number;
  readonly workOnStepSeconds: number;
}

export interface WorldSnapshot {
  readonly tick: number;
  readonly trains: ReadonlyMap<string, TrainReading>;
  readonly ships: ReadonlyMap<string, ShipReading>;
  readonly carts: ReadonlyMap<string, CartReading>;
  readonly buildings: ReadonlyMap<string, BuildingReading>;
  readonly works: ReadonlyMap<string, WorksReading>;
  readonly workerIds: ReadonlySet<string>;
  /** Every tile of track in service, on every island, and the same as "column,row" keys. */
  readonly liveTrackTiles: readonly WorldPosition[];
  readonly liveTrackKeys: ReadonlySet<string>;
}

export function takeWorldSnapshot(state: GameState): WorldSnapshot {
  const liveTrackTiles = Object.values(state.railways).flatMap((railway) => Object.values(railway.track).map((trackTile) => trackTile.tile));
  return {
    tick: state.tick,
    trains: new Map(readTrains(state).map((train) => [train.id, train])),
    ships: new Map(Object.values(state.seaRoutes).map((route) => [route.id, { vessel: vesselKindOf(state, gameData, route), position: route.ship.position, dockedAtHarbourId: route.ship.dockedAt?.harbourId ?? null }])),
    carts: new Map(
      Object.values(state.carts.carts).map((cart) => [
        cart.id,
        {
          position: cart.leg === null ? cart.tile : pointAtSeconds(cart.leg.path, cart.leg.secondsAlong).position,
          isMoving: cart.leg !== null,
          isLoaded: cart.load !== null,
        },
      ]),
    ),
    buildings: new Map(
      Object.values(state.buildings).map((building) => [
        building.id,
        {
          kind: building.kind,
          position: building.tile,
          constructionWorkSeconds: building.construction?.workDoneSeconds ?? building.rebuild?.workDoneSeconds ?? null,
          productionProgressSeconds: building.production?.progressSeconds ?? 0,
          completedCycles: building.production?.completedCycles ?? 0,
        },
      ]),
    ),
    works: new Map(
      Object.values(state.works).flatMap((works) => {
        const tile = works.remainingSteps[0]?.tiles[0];
        return tile === undefined ? [] : [[works.id, { kind: works.kind, position: tile, stepsFinished: works.stepsFinished, workOnStepSeconds: works.workDoneOnStepSeconds }] as const];
      }),
    ),
    workerIds: new Set(Object.keys(state.workers)),
    liveTrackTiles,
    liveTrackKeys: new Set(liveTrackTiles.map((tile) => `${tile.column},${tile.row}`)),
  };
}
