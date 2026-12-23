// What happened between two snapshots of the world, as sound hears it: a
// train leaving or reaching a station or loading there, a ship sailing or
// docking, a cart loaded or emptied, a building or stretch of works
// finished, a line of track woken into a loop, iron poured, settlers
// arrived. A pure comparison; the world is
// never touched.

import type { WorldPosition } from '../../simulation';
import type { WorldSnapshot } from './worldSnapshot';

export type WorldEventKind =
  | 'trainDeparted'
  | 'trainArrived'
  | 'trainLoaded'
  | 'shipDeparted'
  | 'shipArrived'
  | 'airshipDeparted'
  | 'airshipArrived'
  | 'cartLoaded'
  | 'cartUnloaded'
  | 'buildingFinished'
  | 'worksFinished'
  | 'trackWoke'
  | 'ironPoured'
  | 'settlerArrived';

export interface WorldEvent {
  readonly kind: WorldEventKind;
  /** Where it happened; null for news that belongs to no one place (a settler arriving). */
  readonly position: WorldPosition | null;
}

/**
 * The events between `previous` and `next`. Works that disappeared because
 * the player cancelled them (`cancelledWorksIds`) were not finished, and make
 * no flourish.
 */
export function detectWorldEvents(previous: WorldSnapshot, next: WorldSnapshot, cancelledWorksIds: ReadonlySet<string>): WorldEvent[] {
  const events: WorldEvent[] = [];
  const add = (kind: WorldEventKind, position: WorldPosition | null) => events.push({ kind, position });

  for (const [id, train] of next.trains) {
    const before = previous.trains.get(id);
    if (before === undefined) {
      continue;
    }
    if (before.stationId !== null && train.stationId === null) {
      add('trainDeparted', train.front);
    } else if (before.stationId === null && train.stationId !== null) {
      add('trainArrived', train.front);
    } else if (train.stationId !== null && train.stationId === before.stationId && train.loadUnits !== before.loadUnits) {
      add('trainLoaded', train.front);
    }
  }
  for (const [id, ship] of next.ships) {
    const before = previous.ships.get(id);
    if (before !== undefined && before.dockedAtHarbourId !== null && ship.dockedAtHarbourId === null) {
      add(ship.vessel === 'airship' ? 'airshipDeparted' : 'shipDeparted', ship.position);
    } else if (before !== undefined && before.dockedAtHarbourId === null && ship.dockedAtHarbourId !== null) {
      add(ship.vessel === 'airship' ? 'airshipArrived' : 'shipArrived', ship.position);
    }
  }
  for (const [id, cart] of next.carts) {
    const before = previous.carts.get(id);
    if (before !== undefined && before.isLoaded !== cart.isLoaded) {
      add(cart.isLoaded ? 'cartLoaded' : 'cartUnloaded', cart.position);
    }
  }
  for (const [id, building] of next.buildings) {
    const before = previous.buildings.get(id);
    if (before === undefined) {
      continue;
    }
    if (before.constructionWorkSeconds !== null && building.constructionWorkSeconds === null) {
      add('buildingFinished', building.position);
    }
    if (building.kind === 'smelter' && building.completedCycles > before.completedCycles) {
      add('ironPoured', building.position);
    }
  }
  for (const [id, works] of previous.works) {
    if (!next.works.has(id) && !cancelledWorksIds.has(id)) {
      add('worksFinished', works.position);
    }
  }
  const wokenTile = next.liveTrackTiles.find((tile) => !previous.liveTrackKeys.has(`${tile.column},${tile.row}`));
  if (wokenTile !== undefined && previous.liveTrackKeys.size < next.liveTrackKeys.size) {
    add('trackWoke', wokenTile);
  }
  for (const id of next.workerIds) {
    if (!previous.workerIds.has(id)) {
      add('settlerArrived', null);
    }
  }
  return events;
}
