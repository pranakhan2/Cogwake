// Hand-made world snapshots for the sound tests: a base with nothing in it,
// and small helpers to put one train, ship, cart, building or works in.

import type { TrainReading } from '../../src/audio/listening/trainReadings';
import type { BuildingReading, CartReading, ShipReading, WorksReading, WorldSnapshot } from '../../src/audio/listening/worldSnapshot';

export function emptySnapshot(tick: number): WorldSnapshot {
  return { tick, trains: new Map(), ships: new Map(), carts: new Map(), buildings: new Map(), works: new Map(), workerIds: new Set(), liveTrackTiles: [], liveTrackKeys: new Set() };
}

export function withTrain(snapshot: WorldSnapshot, train: Partial<TrainReading> & { readonly id: string }): WorldSnapshot {
  const reading: TrainReading = { front: { column: 5, row: 5 }, odometerTiles: 0, stationId: null, loadUnits: 0, isClimbing: false, ...train };
  return { ...snapshot, trains: new Map([...snapshot.trains, [train.id, reading]]) };
}

export function withShip(snapshot: WorldSnapshot, id: string, ship: Partial<ShipReading>): WorldSnapshot {
  return { ...snapshot, ships: new Map([...snapshot.ships, [id, { vessel: 'steamship', position: { column: 1, row: 1 }, dockedAtHarbourId: null, ...ship }]]) };
}

export function withCart(snapshot: WorldSnapshot, id: string, cart: Partial<CartReading>): WorldSnapshot {
  return { ...snapshot, carts: new Map([...snapshot.carts, [id, { position: { column: 2, row: 2 }, isMoving: false, isLoaded: false, ...cart }]]) };
}

export function withBuilding(snapshot: WorldSnapshot, id: string, building: Partial<BuildingReading>): WorldSnapshot {
  const reading: BuildingReading = { kind: 'cottage', position: { column: 3, row: 3 }, constructionWorkSeconds: null, productionProgressSeconds: 0, completedCycles: 0, ...building };
  return { ...snapshot, buildings: new Map([...snapshot.buildings, [id, reading]]) };
}

export function withWorks(snapshot: WorldSnapshot, id: string, works: Partial<WorksReading>): WorldSnapshot {
  return { ...snapshot, works: new Map([...snapshot.works, [id, { kind: 'track', position: { column: 4, row: 4 }, stepsFinished: 0, workOnStepSeconds: 0, ...works }]]) };
}

export function withWorkers(snapshot: WorldSnapshot, ...ids: string[]): WorldSnapshot {
  return { ...snapshot, workerIds: new Set([...snapshot.workerIds, ...ids]) };
}
