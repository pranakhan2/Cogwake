// The home harbour is where the iron ore lands, and the smelter must stand
// within its carts' reach, and the reach of the station whose trains bring
// the wood. A harbour on a cramped shore, hemmed in by track and sea, would
// leave the smelter nowhere to go, so home harbour sites are kept to those
// with room for one.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, type GameState, type TileCoordinate } from '../../simulation';
import { acceptableSites, tileKeyOf } from './buildingSites';
import { homeIslandId } from './islandFacts';
import { keptClearTileKeys } from './keptClear';
import { rememberedInThisLook } from './oneLook';
import { isInCartReach } from './travelReach';

/** Only the best few harbour sites are tested: each test searches the carts' reach from the site. */
const harbourSitesTested = 12;
/** Smelter sites farther than this from the harbour are not worth measuring cart times to. */
const smelterSearchTiles = 8;

/**
 * The harbour sites in the same order, the best few without room for a
 * smelter that both the harbour's carts and every hub's reach left out (all
 * kept if none has room).
 */
export function withRoomForASmelter(state: GameState, data: GameData, harbourSites: readonly TileCoordinate[], hubTiles: readonly TileCoordinate[]): TileCoordinate[] {
  const smelterSites = rememberedInThisLook(state, data, 'smelterSitesAtHome', () => smelterSitesAtHome(state, data));
  const hasRoom = (harbour: TileCoordinate) =>
    smelterSites.some(
      (smelter) =>
        chebyshevDistanceTiles(harbour, smelter) <= smelterSearchTiles &&
        chebyshevDistanceTiles(harbour, smelter) > 1 &&
        isInCartReach(state, data, harbour, smelter) &&
        hubTiles.every((hub) => isInCartReach(state, data, hub, smelter)),
    );
  const tested = harbourSites.slice(0, harbourSitesTested);
  const roomy = tested.filter(hasRoom);
  return roomy.length > 0 ? [...roomy, ...harbourSites.slice(harbourSitesTested)] : [...harbourSites];
}

/** Where a smelter could stand at home, whether or not smelters are unlocked yet, off the tiles kept clear for track. */
function smelterSitesAtHome(state: GameState, data: GameData): TileCoordinate[] {
  const withSmeltersOpen: GameData = { ...data, initiallyUnlockedBuildings: [...data.initiallyUnlockedBuildings, 'smelter'] };
  const keptClear = keptClearTileKeys(state, data);
  return acceptableSites(state, withSmeltersOpen, 'smelter', homeIslandId).filter((site) => !keptClear.has(tileKeyOf(site)));
}
