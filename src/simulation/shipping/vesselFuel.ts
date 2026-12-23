// The fuel some vessels go quicker for (an airship's aether lamps). Each time
// a vessel sets out from the dock its route was opened from, it takes the
// fuel for the whole round trip from that island's stores, if they hold
// enough, and goes quicker until it is home again. Without fuel it goes at
// its usual speed; it never waits for any. A trip broken off by closing
// the route gives its fuel back, as everything else (removeSeaRoute).

import type { GameData, ResourceAmounts } from '../../game-data';
import { islandStorageTotals, takeFromIslandStorage } from '../economy/islandStorage';
import { covers } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import type { SeaRoute } from './seaRouteState';
import { vesselOf } from './vessels';

/** Fuels the vessel for the trip out and back, if the origin's island can spare it. */
export function takeFuelForRoundTrip(state: GameState, data: GameData, seaRoute: SeaRoute): void {
  const fuel = vesselOf(state, data, seaRoute).quickeningFuel;
  const origin = state.buildings[seaRoute.originHarbourId];
  if (fuel === undefined || origin === undefined || !covers(islandStorageTotals(state, data, origin.islandId), fuel.perRoundTrip)) {
    return;
  }
  takeFromIslandStorage(state, data, origin.islandId, fuel.perRoundTrip);
  seaRoute.ship.burnsFuel = true;
}

/** Home again: this trip's fuel is spent. */
export function spendFuel(seaRoute: SeaRoute): void {
  delete seaRoute.ship.burnsFuel;
}

/** What the vessel is burning on this trip; nothing if it goes without. */
export function fuelAboard(state: GameState, data: GameData, seaRoute: SeaRoute): ResourceAmounts {
  return seaRoute.ship.burnsFuel === true ? (vesselOf(state, data, seaRoute).quickeningFuel?.perRoundTrip ?? {}) : {};
}

export function vesselSpeedTilesPerSecond(state: GameState, data: GameData, seaRoute: SeaRoute): number {
  const vessel = vesselOf(state, data, seaRoute);
  const hurry = seaRoute.ship.burnsFuel === true ? (vessel.quickeningFuel?.hurry ?? 0) : 0;
  return vessel.speedTilesPerSecond * (1 + hurry);
}
