// Taking up road by dragging along it: the stretch between where the finger
// went down and where it is (roadStretchBetween follows the road), shown in
// red over what would come up. Track is taken up a stretch at a time with a
// tap of the Remove tool instead (see RemoveTool), since every piece of it
// belongs to a circuit.

import type { TileCoordinate } from '../../../simulation';
import { roadStretchBetween, type RoadStretch } from '../../../simulation/roads';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { edgesTowards } from '../../entities/roads/paintedRoads';
import type { TransportCommandResult } from '../../transportWorld';
import type { TransportToolContext } from './transportToolContext';
import type { TransportPreview } from './transportTools';

/** What taking up a stretch by dragging along it needs: road is the one thing taken up this way. */
export interface EraseRules<Plan> {
  readonly tool: 'removeRoad';
  /** True where there is something to take up. */
  isOnTheLine(tile: TileCoordinate): boolean;
  stretchBetween(from: TileCoordinate, to: TileCoordinate): Plan;
  /** A stretch the game suggests, planned exactly as marked. */
  planDrawn(drawnTiles: readonly TileCoordinate[]): Plan;
  tilesOf(plan: Plan): readonly TileCoordinate[];
  canRemove(plan: Plan): boolean;
  previewOf(plan: Plan, finger: TileCoordinate | null, isWaiting: boolean): TransportPreview;
  show(plan: Plan): void;
  clear(): void;
  remove(plan: Plan): TransportCommandResult;
  dispose(): void;
}

export function roadEraseRules(context: TransportToolContext): EraseRules<RoadStretch> {
  const roads = () => context.transport.world().roads;
  const stretch = (from: TileCoordinate, to: TileCoordinate) => roadStretchBetween(roads(), from, to, context.transport.world().roadSettings);
  return {
    tool: 'removeRoad',
    isOnTheLine: (tile) => roads().tilesByKey[tileKeyOf(tile)] !== undefined,
    stretchBetween: stretch,
    planDrawn: (drawnTiles) => {
      const [first] = drawnTiles;
      const last = drawnTiles[drawnTiles.length - 1];
      return first === undefined || last === undefined ? { tilesToRemove: [], refund: {} } : stretch(first, last);
    },
    tilesOf: (plan) => plan.tilesToRemove.map((road) => road.tile),
    canRemove: (plan) => plan.tilesToRemove.length > 0,
    previewOf: (plan, finger, isWaiting) => ({ tool: 'removeRoad', plan, finger, isWaiting }),
    show: (plan) => {
      const hasRoad = (tile: TileCoordinate) => roads().tilesByKey[tileKeyOf(tile)] !== undefined;
      context.overlay.showRoadPreview(plan.tilesToRemove.map((road) => ({ tile: road.tile, edges: edgesTowards(road.tile, hasRoad), verdict: 'removal' as const })));
    },
    clear: () => context.overlay.showRoadPreview([]),
    remove: (plan) => context.transport.commands.removeRoad(plan.tilesToRemove.map((road) => road.tile)),
    dispose: () => context.overlay.showRoadPreview([]),
  };
}
