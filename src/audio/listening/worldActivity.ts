// What is busy making a sound right now, from two snapshots a tick or more
// apart: trains running (and how fast, and whether climbing), carts rolling,
// producers actually working (their progress grew), building sites and works
// whose crews are at it, ships and airships under way, and the town clock. Things that stand idle make no
// sound. A pure comparison; the rhythms (see ActivityRhythms) play it.

import type { BuildingKind } from '../../game-data';
import type { WorldPosition } from '../../simulation';
import type { WorldSnapshot } from './worldSnapshot';

export type ActivityKind = 'train' | 'cart' | 'lumberCamp' | 'quarry' | 'ironMine' | 'smelter' | 'farm' | 'fishery' | 'coalMine' | 'steelworks' | 'clayPit' | 'copperMine' | 'crystalMine' | 'brickworks' | 'brassworks' | 'clockTower' | 'construction' | 'ship' | 'airship';

export interface Activity {
  /** Stable from tick to tick, so each source keeps its own rhythm. */
  readonly key: string;
  readonly kind: ActivityKind;
  readonly position: WorldPosition;
  /** How hard it is going, 0 to 1: a train's share of full speed; 1 for steady work. */
  readonly intensity: number;
  /** A climbing train, a loaded cart: the heavier variant of its sound. */
  readonly heavy: boolean;
}

const clockKinds: readonly BuildingKind[] = ['clockTower', 'aetherClock'];

const producerActivityKinds: Partial<Record<BuildingKind, ActivityKind>> = {
  lumberCamp: 'lumberCamp',
  quarry: 'quarry',
  ironMine: 'ironMine',
  smelter: 'smelter',
  farm: 'farm',
  fishery: 'fishery',
  coalMine: 'coalMine',
  steelworks: 'steelworks',
  clayPit: 'clayPit',
  copperMine: 'copperMine',
  crystalMine: 'crystalMine',
  brickworks: 'brickworks',
  brassworks: 'brassworks',
};

/**
 * Everything audibly busy in `next`, judged against `previous`.
 * `fullSpeedTilesPerTick` is a train's flat-out speed, which makes intensity 1.
 */
export function describeActivity(previous: WorldSnapshot, next: WorldSnapshot, fullSpeedTilesPerTick: number): Activity[] {
  const ticks = Math.max(1, next.tick - previous.tick);
  const activities: Activity[] = [];
  for (const [id, train] of next.trains) {
    const before = previous.trains.get(id);
    const tilesPerTick = before === undefined ? 0 : (train.odometerTiles - before.odometerTiles) / ticks;
    if (tilesPerTick > 0) {
      activities.push({ key: id, kind: 'train', position: train.front, intensity: Math.min(1, tilesPerTick / fullSpeedTilesPerTick), heavy: train.isClimbing });
    }
  }
  for (const [id, cart] of next.carts) {
    if (cart.isMoving) {
      activities.push({ key: id, kind: 'cart', position: cart.position, intensity: 1, heavy: cart.isLoaded });
    }
  }
  for (const [id, building] of next.buildings) {
    const before = previous.buildings.get(id);
    if (before === undefined) {
      continue;
    }
    if (building.constructionWorkSeconds !== null && before.constructionWorkSeconds !== null && building.constructionWorkSeconds > before.constructionWorkSeconds) {
      activities.push({ key: id, kind: 'construction', position: building.position, intensity: 1, heavy: false });
    }
    if (clockKinds.includes(building.kind) && building.constructionWorkSeconds === null) {
      activities.push({ key: id, kind: 'clockTower', position: building.position, intensity: 1, heavy: false });
    }
    const producerKind = producerActivityKinds[building.kind];
    const progressed = building.productionProgressSeconds > before.productionProgressSeconds || building.completedCycles > before.completedCycles;
    if (producerKind !== undefined && progressed) {
      activities.push({ key: id, kind: producerKind, position: building.position, intensity: 1, heavy: false });
    }
  }
  for (const [id, works] of next.works) {
    const before = previous.works.get(id);
    if (before !== undefined && (works.stepsFinished > before.stepsFinished || works.workOnStepSeconds > before.workOnStepSeconds)) {
      activities.push({ key: id, kind: 'construction', position: works.position, intensity: 1, heavy: false });
    }
  }
  for (const [id, ship] of next.ships) {
    if (ship.dockedAtHarbourId === null) {
      activities.push({ key: id, kind: ship.vessel === 'airship' ? 'airship' : 'ship', position: ship.position, intensity: 1, heavy: false });
    }
  }
  return activities;
}
