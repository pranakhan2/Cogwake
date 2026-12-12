// Rows for the logistics tab's railway sections: one per island with its
// railway and roads (layout, length, stations, trains, lap time, goods moved,
// road tiles), and one per station (which trains call, what is on the
// platform, what it wants waiting for trains, and what its carts reach).

import type { GameData } from '../../../game-data';
import type { CartPlace, CartView, GameState, Railway, RailwayStation } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import {
  cartViewOf,
  hasStorehouseAccess,
  hubsInReach,
  isStationOnBranch,
  lapSeconds,
  placesServedBy,
  railwayThroughput,
  roadTilesOnIsland,
  timingForTrain,
  trackSummary,
  trainCallsAt,
} from '../../state/simulationQueries';
import { islandNameOf, islandsOf, shortId } from '../../state/stateAccess';
import { cartsOf, isCartIdle, placeLabel, stationLabel, stationsOf } from '../../state/transportAccess';
import { countOf } from '../../state/wording';
import { storageText } from '../buildings/buildingRows';
import { amountsText } from './seaRouteRows';

export interface IslandTransportRow {
  readonly islandId: string;
  readonly island: string;
  readonly railway: string;
  readonly stationsAndTrains: string;
  readonly lap: string;
  readonly moved: string;
  readonly roads: string;
}

export function islandTransportRows(state: GameState, data: GameData): IslandTransportRow[] {
  return islandsOf(state).map((island) => {
    const railway = state.railways?.[island.id];
    const roadTiles = roadTilesOnIsland(state.roads, island.id);
    return {
      islandId: island.id,
      island: island.name,
      railway: railway === undefined ? 'no track' : layoutText(railway, data),
      stationsAndTrains: railway === undefined ? '—' : `${countOf(Object.keys(railway.stations).length, 'station')}, ${countOf(Object.keys(railway.trains).length, 'train')}`,
      lap: railway === undefined ? '—' : lapText(railway, data),
      moved: railway === undefined ? '—' : movedText(railway, data),
      roads: `${countOf(roadTiles.length, 'tile')} (${roadTiles.filter((road) => road.isBridge).length} on bridges)`,
    };
  });
}

/** "loop, 42 tiles (main line 36, 1 branch), 1 bridge". */
function layoutText(railway: Railway, data: GameData): string {
  const summary = trackSummary(railway, data.railway);
  const shape = summary.isLoop ? 'loop' : 'open line';
  return `${shape}, ${countOf(summary.trackLengthTiles, 'tile')} (main line ${summary.mainLineTiles}, ${countOf(summary.branchCount, 'branch', 'branches')}), ${countOf(summary.bridges.length, 'bridge')}`;
}

/** The lap of the first train, stops included: how long a good waits at most for the next call. */
function lapText(railway: Railway, data: GameData): string {
  const [firstTrain] = Object.values(railway.trains);
  if (firstTrain === undefined) {
    return 'no trains';
  }
  const seconds = lapSeconds(railway, timingForTrain(firstTrain, data.railway), data.railway);
  return seconds === null ? 'no train can run' : `${seconds.toFixed(0)} s (${shortId(firstTrain.id)})`;
}

function movedText(railway: Railway, data: GameData): string {
  const throughput = railwayThroughput(railway, data.railway);
  return `${formatAmount(Math.round(throughput.cargoUnitsPerMinute))} goods/min, ${formatAmount(Math.round(throughput.passengersPerMinute))} passengers/min, ${(100 * throughput.idleCargoCapacityShare).toFixed(0)}% wagon space empty`;
}

export interface StationRow {
  readonly stationId: string;
  readonly tile: RailwayStation['tile'];
  readonly station: string;
  readonly island: string;
  readonly trains: string;
  readonly platform: string;
  readonly waitingForTrains: string;
  readonly cartReach: string;
  readonly carts: string;
}

export function stationRows(state: GameState, data: GameData, islandFilter: string): StationRow[] {
  const view = cartViewOf(state, data);
  return stationsOf(state)
    .filter(({ railway }) => islandFilter === 'all' || railway.islandId === islandFilter)
    .map(({ railway, station }) => stationRow(state, data, view, railway, station));
}

function stationRow(state: GameState, data: GameData, view: CartView, railway: Railway, station: RailwayStation): StationRow {
  const calling = Object.values(railway.trains).filter((train) => trainCallsAt(railway, train, station.id));
  const place = view.placeById.get(station.id);
  return {
    stationId: station.id,
    tile: station.tile,
    station: `${stationLabel(station.id)}${isStationOnBranch(railway, station.id) ? ' (branch)' : ''}`,
    island: islandNameOf(state, railway.islandId),
    trains: calling.length === 0 ? 'none call here' : calling.map((train) => shortId(train.id)).join(' '),
    platform: storageText(station.storage, data.railway.stationPlatformCapacityPerResource),
    waitingForTrains: place === undefined || Object.keys(place.wants).length === 0 ? 'nothing' : amountsText(place.wants),
    cartReach: place === undefined ? '—' : cartReachText(state, view, place),
    carts: cartCountText(state, station.id),
  };
}

/** Which storehouses its goods can go on to, and how many producers and consumers its carts serve. */
function cartReachText(state: GameState, view: CartView, place: CartPlace): string {
  const storehouses = hubsInReach(view, place).filter((entry) => entry.hub.role === 'storehouse');
  const served = placesServedBy(view, place);
  const workplaces = served.filter((entry) => entry.place.role === 'workplace').length;
  const storehouseText = hasStorehouseAccess(view, place)
    ? `storehouses ${storehouses.map((entry) => `${placeLabel(state, entry.hub.id)} ${entry.tripSeconds.toFixed(0)}s`).join(', ')}`
    : 'no storehouse in reach';
  return `${storehouseText}; reaches ${countOf(workplaces, 'producer')}`;
}

/** "3 carts: 1 idle, 2 busy" for the carts kept at a hub. */
export function cartCountText(state: GameState, hubId: string): string {
  const carts = cartsOf(state).filter((cart) => cart.homePlaceId === hubId);
  const idle = carts.filter(isCartIdle).length;
  return carts.length === 0 ? 'no carts yet' : `${countOf(carts.length, 'cart')}: ${idle} idle, ${carts.length - idle} busy`;
}
