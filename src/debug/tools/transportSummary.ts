// The transport part of the diagnostic report's state summary: each island's
// railway and roads, every station and train, the carts at each hub, works
// under way, and the likely problems the logistics tab flags. Made from the
// same rows the logistics tab shows, so the report reads like the tab.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { cartHubRows, cartRows } from '../tabs/logistics/cartRows';
import { findLogisticsProblems } from '../tabs/logistics/problems/logisticsProblems';
import { islandTransportRows, stationRows } from '../tabs/logistics/railwayRows';
import { trainRows } from '../tabs/logistics/trainRows';
import { worksRows } from '../tabs/logistics/worksRows';

export interface TransportSummary {
  /** Per island: "Home island: loop, 42 tiles (…); 3 stations, 2 trains; lap 95 s; …; roads 12 tiles (0 bridge)". */
  readonly railwaysAndRoads: readonly string[];
  readonly stations: readonly string[];
  readonly trains: readonly string[];
  readonly cartHubs: readonly string[];
  /** Only the carts that are busy; idle ones are counted in `cartHubs`. */
  readonly busyCarts: readonly string[];
  readonly works: readonly string[];
  readonly likelyProblems: readonly string[];
}

export function summariseTransport(state: GameState, data: GameData): TransportSummary {
  const everywhere = 'all';
  return {
    railwaysAndRoads: islandTransportRows(state, data).map(
      (row) => `${row.island}: ${row.railway}; ${row.stationsAndTrains}; lap ${row.lap}; ${row.moved}; roads ${row.roads}`,
    ),
    stations: stationRows(state, data, everywhere).map(
      (row) => `${row.station} (${row.island}): trains ${row.trains}; platform ${row.platform}; wanted ${row.waitingForTrains}; ${row.cartReach}; ${row.carts}`,
    ),
    trains: trainRows(state, data, everywhere).map(
      (row) => `${row.train} (${row.island}): ${row.wagons}; ${row.position}; ${row.state}; cargo ${row.cargo}; next ${row.nextLoad}`,
    ),
    cartHubs: cartHubRows(state, data, everywhere).map((row) => `${row.hub} (${row.island}): ${row.carts}; ${row.reach}; waiting ${row.outputWaiting}`),
    busyCarts: cartRows(state, everywhere)
      .filter((row) => row.job !== 'none' || row.load !== 'empty')
      .map((row) => `${row.cart}: ${row.job}; ${row.load}; ${row.route}; ${row.state}`),
    works: worksRows(state, data, everywhere).map((row) => `${row.works} (${row.island}): ${row.what}; ${row.progress}; ${row.builders}; waiting for ${row.waitingFor}`),
    likelyProblems: findLogisticsProblems(state, data).map((problem) => `${problem.subject}: ${problem.problem}`),
  };
}
