// The side loop the guidance suggests for "Reach farther": out from the
// home loop to within a few tiles of a stretch of shore near the railway,
// where the harbour will stand once the side loop unlocks it, and back onto
// the track by the way the game finds. A station out on the side loop then
// serves the harbour by cart. It is routed exactly as a player's drag from
// the track to that shore would be, so the goal card offers only what the
// drawing tool would; it keeps clear round the harbour site where it can.

import type { BuildingKind, GameData } from '../../game-data';
import {
  chebyshevDistanceTiles,
  findPlacementRefusal,
  routeCircuitFor,
  tileAt,
  type CircuitPlan,
  type GameState,
  type LoopRailway,
  type TileCoordinate,
} from '../../simulation';
import { tileKeyOf, tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';
import { sideLoopOffTheTrack } from './sideLoopsOffTheTrack';

export interface BranchPlan {
  readonly harbourSite: TileCoordinate;
  /** The whole side loop, from the track it leaves to the track it rejoins: the tiles to draw. */
  readonly drawnTiles: readonly TileCoordinate[];
}

/** The side loop reaches this close to the harbour site, so a station on it serves the harbour by cart. */
const reachesWithinTilesOfHarbour = 3;
/** Shore sites tried, nearest the track first. */
const shoreSitesTried = 10;

/**
 * A side loop to one of the shore sites nearest the track, keeping clear
 * round the harbour site if any allows it (its land side must stay open for
 * carts and a smelter); where the shore lies too close to the track for
 * that, a side loop out from the track anywhere, the harbour then standing
 * on the nearest shore. Null if no side loop will do.
 */
export function branchPlanFor(state: GameState, data: GameData, railway: LoopRailway, keptClearKeys: ReadonlySet<string>): BranchPlan | null {
  const trackTiles = Object.values(railway.track).map((trackTile) => trackTile.tile);
  const shore = shoreNearestTheTrack(state, data, trackTiles, keptClearKeys).slice(0, shoreSitesTried);
  for (const keepsHarbourClear of [true, false]) {
    for (const harbourSite of shore) {
      const plan = sideLoopTowards(state, data, trackTiles, harbourSite, keepsHarbourClear);
      if (plan !== null) {
        return { harbourSite, drawnTiles: plan.routeTiles };
      }
    }
  }
  // Shore hard by the track leaves no room for a side loop towards it, but the stations' carts reach it already.
  const [nearestShore] = shore;
  const anywhere = nearestShore === undefined ? null : sideLoopOffTheTrack(state, data, trackTiles, nearestShore, (tile) => !keptClearKeys.has(tileKeyOf(tile)), () => true);
  return nearestShore === undefined || anywhere === null ? null : { harbourSite: nearestShore, drawnTiles: anywhere.routeTiles };
}

/** Shore tiles where a harbour could stand once it is unlocked, nearest the track first. */
function shoreNearestTheTrack(state: GameState, data: GameData, trackTiles: readonly TileCoordinate[], keptClearKeys: ReadonlySet<string>): TileCoordinate[] {
  const withHarbourOpen: GameData = { ...data, initiallyUnlockedBuildings: [...data.initiallyUnlockedBuildings, 'harbour' as BuildingKind] };
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const shore = tilesOfIsland(state, homeIslandId).filter((tile) => {
    const refusal = findPlacementRefusal(state, withHarbourOpen, 'harbour', tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && !keptClearKeys.has(tileKeyOf(tile));
  });
  return shore.sort((first, second) => distanceToTrack(first) - distanceToTrack(second));
}

/**
 * The circuit a drag from the nearest track to a free tile near the
 * harbour site gives, if it can be laid once paid for and its new track
 * comes near enough the site (and, if asked, keeps off the tiles round it).
 */
function sideLoopTowards(state: GameState, data: GameData, trackTiles: readonly TileCoordinate[], harbourSite: TileCoordinate, keepsHarbourClear: boolean): CircuitPlan | null {
  const target = freeTileNear(state, trackTiles, harbourSite, keepsHarbourClear ? 2 : 1);
  const [from] = [...trackTiles].sort((first, second) => chebyshevDistanceTiles(first, harbourSite) - chebyshevDistanceTiles(second, harbourSite));
  if (target === null || from === undefined) {
    return null;
  }
  const { plan } = routeCircuitFor(state, data, { from, to: target });
  const newTiles = plan.pieces.map((piece) => piece.tile);
  const isLayable = plan.kind === 'sideLoop' && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
  const reachesHarbour = newTiles.some((tile) => chebyshevDistanceTiles(tile, harbourSite) <= reachesWithinTilesOfHarbour);
  const clearOfHarbour = !keepsHarbourClear || newTiles.every((tile) => chebyshevDistanceTiles(tile, harbourSite) > 1);
  return isLayable && reachesHarbour && clearOfHarbour ? plan : null;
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
