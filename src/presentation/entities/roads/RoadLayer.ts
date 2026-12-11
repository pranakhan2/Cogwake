// Draws every road: the roads themselves are painted into the ground (packed
// earth with cobbled crowns and soft verges, see roadPaintShader), so a
// whole network costs no draw calls of its own; only road bridges are
// models, all merged into one mesh. Roads being built are painted at their
// stage, from survey stakes to finished cobbles.

import { Group } from 'three';
import type { RoadNetwork } from '../../../simulation/roads';
import type { GroundOverlay } from '../../world/GroundOverlay';
import type { RoadWork } from '../../transportWorld';
import { FlatMeshBuilder } from '../FlatMeshBuilder';
import { tileKeyOf } from '../railway/drawnTrackPieces';
import { disposeMeshes, replaceMeshes } from '../railway/TrackLayer';
import { paintedRoadTiles } from './paintedRoads';
import { addRoadBridgeTile } from './roadBridgeGeometry';

export class RoadLayer {
  readonly object = new Group();

  constructor(private readonly overlay: GroundOverlay, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'road bridges';
  }

  /** Repaints every road and rebuilds the bridges. Call after the ground under the roads has been graded. */
  showRoads(roads: RoadNetwork, works: readonly RoadWork[]): void {
    const painted = paintedRoadTiles(roads, works);
    this.overlay.paintRoads(painted);
    const levelByKey = new Map<string, number>(Object.entries(roads.tilesByKey).map(([key, road]) => [key, road.level]));
    for (const work of works) {
      for (const road of work.newTiles) {
        levelByKey.set(tileKeyOf(road.tile), road.level);
      }
    }
    const builders = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
    for (const road of painted) {
      if (road.isBridge) {
        const level = levelByKey.get(tileKeyOf(road.tile)) ?? 0;
        addRoadBridgeTile(builders.matte, { column: road.tile.column, row: road.tile.row, level, edges: road.edges, builtFraction: road.builtFraction }, this.groundHeightAt);
      }
    }
    replaceMeshes(this.object, builders, 'road bridges');
  }

  dispose(): void {
    this.overlay.paintRoads([]);
    disposeMeshes(this.object);
  }
}

/** The stage of every road tile being built, as one string: when it changes, the roads are repainted. */
export function roadWorksKey(works: readonly RoadWork[]): string {
  const stepsPerTile = 20;
  return works
    .map((work) => work.newTiles.map((road) => `${tileKeyOf(road.tile)}:${Math.floor((work.builtFractionByTileKey[tileKeyOf(road.tile)] ?? 0) * stepsPerTile)}`).join(';'))
    .join('|');
}
