// Drawing track: every new tile of the stroke is planned by the railway
// rules (planTrack), with the island's storage, and shown as a ghost lying
// at the rail levels the track would have, bridge piers and all, with
// chevrons up every slope and a red cross where the first refusal is.

import type { TileCoordinate } from '../../../simulation';
import { allTrackTiles, planTrack, type TrackPlan, type TrackTile } from '../../../simulation/railway';
import { roadAlignmentLookup } from '../../../simulation/roads';
import { heightLevelAt } from '../../../simulation/terrain';
import { tileAt } from '../../../simulation';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { TransportWorld } from '../../transportWorld';
import { PlanMarkers, type LevelChange } from './planMarkers';
import type { StrokeRules } from './StrokeTool';
import { TrackGhost } from './TrackGhost';
import type { TransportToolContext } from './transportToolContext';

export function trackDrawingRules(context: TransportToolContext): StrokeRules<TrackPlan> {
  const ghost = new TrackGhost(context.markerParent, context.groundHeightAt);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  return {
    tool: 'drawTrack',
    fewestTiles: 2,
    plan: (drawnTiles) => {
      const world = context.transport.world();
      const islandId = drawnTiles.map((tile) => tileAt(world.map, tile)?.islandId ?? null).find((island) => island !== null) ?? null;
      const availableResources = islandId === null ? null : world.availableResourcesOn(islandId);
      const ground = { map: world.map, heights: world.heights, roadAt: roadAlignmentLookup(world.roads), reservedTileKeys: world.reservedTileKeys };
      return planTrack(ground, world.railways, drawnTiles, world.railwaySettings, availableResources === null ? {} : { availableResources });
    },
    show: (plan, drawnTiles) => {
      const world = context.transport.world();
      const levelOutsideRoute = levelOutsideRouteIn(world);
      const routeTiles = plan.routeTiles.length > 0 ? plan.routeTiles : drawnTiles;
      const newTiles = plan.newTiles.length > 0 ? plan.newTiles : unplannedTiles(world, routeTiles, levelOutsideRoute);
      const [refusal] = plan.refusals;
      const refusedTile = refusal !== undefined && 'tile' in refusal ? refusal.tile : null;
      const refusedIndex = refusedTile === null ? -1 : routeTiles.findIndex((tile) => tile.column === refusedTile.column && tile.row === refusedTile.row);
      const firstRefusedIndex = plan.isBuildable ? routeTiles.length : refusedIndex >= 0 ? refusedIndex : 0;
      ghost.show({ routeTiles, newTiles, levelOutsideRoute, firstRefusedIndex });
      markers.show(levelChangesAlong(routeTiles, newTiles, levelOutsideRoute), refusedTile);
    },
    clear: () => {
      ghost.clear();
      markers.clear();
    },
    previewOf: (plan, isPending) => ({ tool: 'drawTrack', plan, firstRefusal: plan.refusals[0] ?? null, isPending }),
    canSubmit: (plan) => plan.isBuildable,
    submit: (drawnTiles) => context.transport.commands.layTrack(drawnTiles),
    dispose: () => {
      ghost.dispose();
      markers.dispose();
    },
  };
}

/** Laid track's rail level where the route joins it, or the lie of the land. */
export function levelOutsideRouteIn(world: TransportWorld): (tile: TileCoordinate) => number {
  const laidLevelByKey = new Map<string, number>();
  for (const railway of Object.values(world.railways)) {
    for (const trackTile of allTrackTiles(railway)) {
      laidLevelByKey.set(tileKeyOf(trackTile.tile), trackTile.railLevel);
    }
  }
  return (tile) => laidLevelByKey.get(tileKeyOf(tile)) ?? heightLevelAt(world.heights, tile);
}

/** Tiles the rules could not plan (off the island, say), drawn on the lie of the land so the refusal shows where it is. */
function unplannedTiles(world: TransportWorld, routeTiles: readonly TileCoordinate[], levelAt: (tile: TileCoordinate) => number): TrackTile[] {
  return routeTiles
    .filter((tile) => tileAt(world.map, tile) !== null)
    .map((tile) => ({ tile, railLevel: levelAt(tile), isBridge: tileAt(world.map, tile)?.terrain === 'ocean', hasLevelCrossing: false }));
}

export function levelChangesAlong(
  routeTiles: readonly TileCoordinate[],
  newTiles: readonly { readonly tile: TileCoordinate; readonly railLevel: number }[],
  levelOutsideRoute: (tile: TileCoordinate) => number,
): LevelChange[] {
  const newLevelByKey = new Map(newTiles.map((trackTile) => [tileKeyOf(trackTile.tile), trackTile.railLevel]));
  const levelAt = (tile: TileCoordinate) => newLevelByKey.get(tileKeyOf(tile)) ?? levelOutsideRoute(tile);
  const changes: LevelChange[] = [];
  for (let index = 1; index < routeTiles.length; index += 1) {
    const from = routeTiles[index - 1];
    const to = routeTiles[index];
    if (from === undefined || to === undefined || (!newLevelByKey.has(tileKeyOf(from)) && !newLevelByKey.has(tileKeyOf(to)))) {
      continue;
    }
    const fromLevel = levelAt(from);
    const toLevel = levelAt(to);
    if (fromLevel !== toLevel) {
      changes.push({ from, to, fromLevel, toLevel });
    }
  }
  return changes;
}
