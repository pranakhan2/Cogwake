// A cheap copy of where every good in the world is at one tick: each
// building's storage, each station's platform, each train's cargo (one
// holder per destination station, so a load's destination shows in the
// log, and one for the train itself), each cart's load and each ship's hold, plus the few facts needed to
// tell production, consumption and eating apart from goods moving.
// Comparing two snapshots (describeMovementsBetween) gives the movement log
// without the simulation having to report anything.
//
// New kinds of holder are added as another reader in `holdingReaders`.

import type { GameData, ProductionRecipe, ResourceAmounts } from '../../game-data';
import type { Building, GameState, IslandId, TileCoordinate } from '../../simulation';
import { buildingLabel, buildingsOf, constructionOf, isStorehouseKind, storageOf } from '../state/stateAccess';
import { cartHoldings, shipHoldings, stationHoldings, trainHoldings, worksHoldings } from './transportHoldings';

export type HolderRole =
  | 'producer'
  | 'storehouse'
  | 'station'
  | 'cottage'
  | 'constructionSite'
  | 'works'
  | 'otherBuilding'
  | 'train'
  | 'cart'
  | 'ship';

/** One end of a movement: who held the goods. */
export interface MovementEnd {
  /** Unique within a snapshot: a building, station, cart, works or sea route id, or "train-3>railwayStation-9". */
  readonly key: string;
  readonly role: HolderRole;
  /** "quarry #12", "station #9", "train #3 for station #9", "cart 2 of depot #1", "ship #5 bound for harbour #8". */
  readonly label: string;
  /** The island the holder is on; for a ship, the island of the harbour it is docked at (null at sea). */
  readonly islandId: IslandId | null;
  /** The building to select when the row is tapped, if the holder is (or stands at) one. */
  readonly buildingId: string | null;
  /** Where the holder is, for holders that are not buildings (stations, trains, carts, works); null if unknown. */
  readonly tile: TileCoordinate | null;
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
  /**
   * Keys of the holders this one hands goods to or takes them from directly:
   * a cart's home and the places its job names, the station a train stands
   * at, the harbour a ship is docked at. Lets the log pair goods correctly
   * when several carts move the same amount in one tick.
   */
  readonly partnerKeys: readonly string[];
  /**
   * What was bought for this holder, if anything: "site", "works", or a
   * train's wagons. Sites, works, trains and wagons are paid for in full when
   * bought, so a purchase that is new or changed explains a payment.
   */
  readonly purchase: string | null;
}

export interface HoldingsSnapshot {
  readonly tick: number;
  readonly holders: ReadonlyMap<string, HolderSnapshot>;
}

export type HoldingReader = (state: GameState, data: GameData) => HolderSnapshot[];

export const holdingReaders: HoldingReader[] = [buildingHoldings, stationHoldings, trainHoldings, cartHoldings, shipHoldings, worksHoldings];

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
      tile: building.tile,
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
      partnerKeys: [],
      purchase: constructionOf(building) === null ? null : 'site',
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
  if (building.housing !== null && building.housing !== undefined) {
    return 'cottage';
  }
  return data.buildings[building.kind]?.production ? 'producer' : 'otherBuilding';
}
