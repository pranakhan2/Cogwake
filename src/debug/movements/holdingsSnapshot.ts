// A cheap copy of where every good in the world is at one tick: each
// building's storage, each train's cargo (one holder per destination stop,
// so a load's destination shows in the log) and each ship's hold, plus the
// few facts needed to tell production, consumption and eating apart from
// goods moving. Comparing two snapshots (describeMovementsBetween) gives the
// movement log without the simulation having to report anything.
//
// New kinds of holder (the hand-drawn railway's trains, road carts) are added
// as another reader in `holdingReaders`.

import type { GameData, ProductionRecipe, ResourceAmounts } from '../../game-data';
import type { Building, GameState, IslandId } from '../../simulation';
import {
  buildingLabel,
  buildingWithId,
  buildingsOf,
  constructionOf,
  isStorehouseKind,
  seaRoutesOf,
  shortId,
  storageOf,
  trainLinesOf,
} from '../state/stateAccess';

export type HolderRole =
  | 'producer'
  | 'storehouse'
  | 'station'
  | 'cottage'
  | 'constructionSite'
  | 'otherBuilding'
  | 'train'
  | 'ship';

/** One end of a movement: who held the goods. */
export interface MovementEnd {
  /** Unique within a snapshot: a building id, "trainLine-3>building-9", or a sea route id. */
  readonly key: string;
  readonly role: HolderRole;
  /** "quarry #12", "train #3 for station #9", "ship #5 to harbour #8". */
  readonly label: string;
  /** The island the holder is on; for a ship, the island of the harbour it is docked at (null at sea). */
  readonly islandId: IslandId | null;
  /** The building to select when the row is tapped, if the holder is (or stands at) one. */
  readonly buildingId: string | null;
}

export interface ProductionFacts {
  readonly completedCycles: number;
  readonly inputsTakenForCurrentCycle: boolean;
  readonly recipe: ProductionRecipe;
}

export interface HolderSnapshot extends MovementEnd {
  readonly amounts: ResourceAmounts;
  readonly production: ProductionFacts | null;
  /** Cottages only: rises when the cottage eats a unit of food. */
  readonly fedSecondsRemaining: number | null;
}

export interface HoldingsSnapshot {
  readonly tick: number;
  readonly holders: ReadonlyMap<string, HolderSnapshot>;
}

export type HoldingReader = (state: GameState, data: GameData) => HolderSnapshot[];

export const holdingReaders: HoldingReader[] = [buildingHoldings, trainHoldings, shipHoldings];

export function takeHoldingsSnapshot(state: GameState, data: GameData): HoldingsSnapshot {
  const holders = new Map<string, HolderSnapshot>();
  for (const reader of holdingReaders) {
    for (const holder of reader(state, data)) {
      holders.set(holder.key, holder);
    }
  }
  return { tick: state.tick, holders };
}

function buildingHoldings(state: GameState, data: GameData): HolderSnapshot[] {
  return buildingsOf(state).map((building) => {
    const recipe = data.buildings[building.kind]?.production ?? null;
    const production = building.production ?? null;
    return {
      key: building.id,
      role: roleOfBuilding(data, building),
      label: buildingLabel(building),
      islandId: building.islandId,
      buildingId: building.id,
      amounts: { ...storageOf(building) },
      production:
        production === null || recipe === null
          ? null
          : {
              completedCycles: production.completedCycles,
              inputsTakenForCurrentCycle: production.inputsTakenForCurrentCycle,
              recipe,
            },
      fedSecondsRemaining: building.housing?.fedSecondsRemaining ?? null,
    };
  });
}

export function roleOfBuilding(data: GameData, building: Building): HolderRole {
  if (constructionOf(building) !== null) {
    return 'constructionSite';
  }
  if (isStorehouseKind(data, building)) {
    return 'storehouse';
  }
  if (building.kind === 'station') {
    return 'station';
  }
  if (building.housing !== null && building.housing !== undefined) {
    return 'cottage';
  }
  return data.buildings[building.kind]?.production ? 'producer' : 'otherBuilding';
}

function trainHoldings(state: GameState): HolderSnapshot[] {
  return trainLinesOf(state).flatMap((line) => {
    const firstStop = buildingWithId(state, line.stopStationIds[0]);
    const amountsByDestination = new Map<string, ResourceAmounts>();
    for (const load of line.train?.cargo ?? []) {
      const amounts = amountsByDestination.get(load.destinationStationId) ?? {};
      amounts[load.resource] = (amounts[load.resource] ?? 0) + load.amount;
      amountsByDestination.set(load.destinationStationId, amounts);
    }
    return [...amountsByDestination].map(([destinationId, amounts]) => ({
      key: `${line.id}>${destinationId}`,
      role: 'train' as const,
      label: `train ${shortId(line.id)} for station ${shortId(destinationId)}`,
      islandId: firstStop?.islandId ?? null,
      buildingId: line.train?.stoppedAt?.stationId ?? null,
      amounts,
      production: null,
      fedSecondsRemaining: null,
    }));
  });
}

function shipHoldings(state: GameState): HolderSnapshot[] {
  return seaRoutesOf(state).map((route) => {
    const ship = route.ship;
    const dockedHarbour = buildingWithId(state, ship?.dockedAt?.harbourId);
    const sailingTowardsId = ship?.travelDirection === 'return' ? route.originHarbourId : route.destinationHarbourId;
    return {
      key: route.id,
      role: 'ship' as const,
      label: `ship ${shortId(route.id)} bound for harbour ${shortId(sailingTowardsId)}`,
      islandId: dockedHarbour?.islandId ?? null,
      buildingId: dockedHarbour?.id ?? null,
      amounts: { ...(ship?.cargo ?? {}) },
      production: null,
      fedSecondsRemaining: null,
    };
  });
}
