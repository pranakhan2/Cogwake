// The side loop the guidance has in mind for "Reach farther": out from the
// home loop towards a stretch of shore near the railway, where the harbour
// will stand once the side loop unlocks it, and back onto the track, so that
// a station out on the side loop serves the harbour by cart. The goal card only nudges the player to draw it (the far point and
// where to come back are ringed); it is worked out exactly as a player's
// drag out and back would be, so the goal card suggests only what the
// drawing tool would build and wake, and keeps clear round the harbour site
// where it can.

import type { BuildingKind, GameData } from '../../game-data';
import { chebyshevDistanceTiles, placementRulesFor, sideLoopRouterFor, stationTilesOnceLaid, tileAt, type GameState, type LoopRailway, type StretchPlan, type TileCoordinate } from '../../simulation';
import { tileKeyOf, tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';
import type { Search } from './rememberedSearches';
import { sideLoopOffTheTrack, sideLoopThrough, type SideLoopRouter } from './sideLoopsOffTheTrack';
import { isInCartReach } from './travelReach';

export interface BranchPlan {
  readonly harbourSite: TileCoordinate;
  /** The side loop in mind, from the track it leaves to the track it rejoins. */
  readonly line: StretchPlan;
  /** The far point the player is nudged to draw out past. */
  readonly towards: TileCoordinate;
}

/** Shore sites tried, nearest the track first. */
const shoreSitesTried = 10;

/**
 * A side loop that serves the shore; where the shore lies too close to the
 * track for that, a side loop out from the track anywhere, the harbour then
 * standing on the nearest shore. Null if no side loop will do.
 */
export function* branchPlanFor(state: GameState, data: GameData, railway: LoopRailway, keptClearKeys: ReadonlySet<string>): Search<BranchPlan | null> {
  const routeOf = sideLoopRouterFor(state, data, homeIslandId);
  const towardsTheShore = yield* sideLoopServingTheShore(state, data, railway, keptClearKeys, routeOf);
  if (towardsTheShore !== null) {
    return towardsTheShore;
  }
  // Shore hard by the track leaves no room for a side loop towards it, but the stations' carts reach it already.
  const trackTiles = tilesOfTrack(railway);
  const [nearestShore] = shoreNearestTheTrack(state, data, trackTiles, keptClearKeys);
  const anywhere = nearestShore === undefined ? null : yield* sideLoopOffTheTrack(state, data, trackTiles, nearestShore, (tile) => !keptClearKeys.has(tileKeyOf(tile)), () => true, undefined, routeOf);
  return nearestShore === undefined || anywhere === null ? null : { harbourSite: nearestShore, line: anywhere.plan, towards: anywhere.towards };
}

/**
 * A side loop to one of the shore sites nearest the track, with room for a
 * station whose carts reach the site, keeping clear round the site if any
 * allows it (its land side must stay open for carts and a smelter).
 */
export function* sideLoopServingTheShore(
  state: GameState,
  data: GameData,
  railway: LoopRailway,
  keptClearKeys: ReadonlySet<string>,
  routeOf: SideLoopRouter = sideLoopRouterFor(state, data, homeIslandId),
): Search<BranchPlan | null> {
  const trackTiles = tilesOfTrack(railway);
  const shore = shoreNearestTheTrack(state, data, trackTiles, keptClearKeys).slice(0, shoreSitesTried);
  for (const keepsHarbourClear of [true, false]) {
    for (const harbourSite of shore) {
      const branch = yield* sideLoopTowards(state, data, routeOf, trackTiles, harbourSite, keepsHarbourClear);
      if (branch !== null) {
        return branch;
      }
    }
  }
  return null;
}

function tilesOfTrack(railway: LoopRailway): TileCoordinate[] {
  return Object.values(railway.track).map((trackTile) => trackTile.tile);
}

/** Shore tiles where a harbour could stand once it is unlocked, nearest the track first. */
function shoreNearestTheTrack(state: GameState, data: GameData, trackTiles: readonly TileCoordinate[], keptClearKeys: ReadonlySet<string>): TileCoordinate[] {
  const withHarbourOpen: GameData = { ...data, initiallyUnlockedBuildings: [...data.initiallyUnlockedBuildings, 'harbour' as BuildingKind] };
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const refusalOf = placementRulesFor(state, withHarbourOpen, 'harbour');
  const shore = tilesOfIsland(state, homeIslandId).filter((tile) => {
    const refusal = refusalOf(tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && !keptClearKeys.has(tileKeyOf(tile));
  });
  return shore.sort((first, second) => distanceToTrack(first) - distanceToTrack(second));
}

/**
 * A side loop out from the track through a free tile near the harbour site
 * and back, if it can be laid once paid for, would wake, and leaves a place
 * for a station whose carts reach the site: by the way carts go, as cliffs
 * and the track itself can put near ground out of reach. If asked, its new
 * track keeps off the tiles round the site.
 */
function* sideLoopTowards(
  state: GameState,
  data: GameData,
  routeOf: SideLoopRouter,
  trackTiles: readonly TileCoordinate[],
  harbourSite: TileCoordinate,
  keepsHarbourClear: boolean,
): Search<BranchPlan | null> {
  const target = freeTileNear(state, trackTiles, harbourSite, keepsHarbourClear ? 2 : 1);
  if (target === null) {
    return null;
  }
  const isWanted = (plan: StretchPlan) => {
    const newTiles = plan.newTiles.map((trackTile) => trackTile.tile);
    const clearOfHarbour = !keepsHarbourClear || newTiles.every((tile) => chebyshevDistanceTiles(tile, harbourSite) > 1);
    return clearOfHarbour && stationTilesOnceLaid(state, data, plan).some((tile) => isInCartReach(state, data, tile, harbourSite));
  };
  const line = yield* sideLoopThrough(routeOf, trackTiles, target, isWanted);
  return line === null ? null : { harbourSite, line, towards: target };
}

/** The free land tile this many tiles from the site nearest the track, where the drag ends. */
function freeTileNear(state: GameState, trackTiles: readonly TileCoordinate[], site: TileCoordinate, tilesAway: number): TileCoordinate | null {
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const ring: TileCoordinate[] = [];
  for (let row = site.row - tilesAway; row <= site.row + tilesAway; row += 1) {
    for (let column = site.column - tilesAway; column <= site.column + tilesAway; column += 1) {
      const tile = { column, row };
      const mapTile = tileAt(state.map, tile);
      const isFreeLand = mapTile !== null && mapTile.islandId === homeIslandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null;
      if (isFreeLand && chebyshevDistanceTiles(tile, site) === tilesAway) {
        ring.push(tile);
      }
    }
  }
  return ring.sort((first, second) => distanceToTrack(first) - distanceToTrack(second))[0] ?? null;
}
