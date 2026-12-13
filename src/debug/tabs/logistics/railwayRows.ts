// Rows for the logistics tab's railway sections: one per island with its
// railway and roads (length, circuits, stations, trains, average wait, goods
// moved, road tiles), and one per station (trains standing or bound there,
// what is on the platform and in the yard, what it wants, and what its carts
// reach).

import type { GameData } from '../../../game-data';
import { goodsAtStation, loopRailwayFigures, type CartPlace, type CartView, type GameState, type LoopRailway, type LoopStation } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import {
  cartViewOf,
  hasStorehouseAccess,
  hubsInReach,
  placesServedBy,
  roadTilesOnIsland,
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
  readonly wait: string;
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
      railway: railway === undefined ? 'no track' : layoutText(railway, data, state.tick),
      stationsAndTrains: railway === undefined ? '—' : `${countOf(Object.keys(railway.stations).length, 'station')}, ${countOf(Object.keys(railway.trains).length, 'train')}`,
      wait: railway === undefined ? '—' : waitText(railway, data, state.tick),
      moved: railway === undefined ? '—' : movedText(railway, data, state.tick),
      roads: `${countOf(roadTiles.length, 'tile')} (${roadTiles.filter((road) => road.isBridge).length} on bridges)`,
    };
  });
}

/** "42 tiles in 2 circuits, 1 bridge". */
function layoutText(railway: LoopRailway, data: GameData, tick: number): string {
  const figures = loopRailwayFigures(railway, data.railway, tick);
  const bridges = Object.values(railway.track).filter((trackTile) => trackTile.isBridge).length;
  return `${countOf(figures.trackLengthTiles, 'tile')} in ${countOf(figures.circuitCount, 'circuit')}, ${countOf(bridges, 'bridge tile')}`;
}

/** How long goods and passengers waited for a train, on average. */
function waitText(railway: LoopRailway, data: GameData, tick: number): string {
  const seconds = loopRailwayFigures(railway, data.railway, tick).averageWaitSeconds;
  return seconds === null ? 'nothing picked up yet' : `${seconds.toFixed(0)} s average wait`;
}

function movedText(railway: LoopRailway, data: GameData, tick: number): string {
  const figures = loopRailwayFigures(railway, data.railway, tick);
  const empty = figures.emptyGoodsSpaceShare === null ? '' : `, ${(100 * figures.emptyGoodsSpaceShare).toFixed(0)}% wagon space empty`;
  return `${formatAmount(Math.round(figures.goodsPerMinute))} goods/min, ${formatAmount(Math.round(figures.passengersPerMinute))} passengers/min${empty}`;
}

export interface StationRow {
  readonly stationId: string;
  readonly tile: LoopStation['tile'];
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

function stationRow(state: GameState, data: GameData, view: CartView, railway: LoopRailway, station: LoopStation): StationRow {
  const calling = Object.values(railway.trains).filter((train) => train.plan.some((call) => call.stationId === station.id));
  const place = view.placeById.get(station.id);
  return {
    stationId: station.id,
    tile: station.tile,
    station: stationLabel(station.id),
    island: islandNameOf(state, railway.islandId),
    trains: calling.length === 0 ? 'none bound here' : calling.map((train) => shortId(train.id)).join(' '),
    platform: storageText(goodsAtStation(station), data.railway.track.stationPlatformCapacityPerResource),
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
