// A planned road, shown as a warm ghost road painted on the ground with a
// see-through timber bridge over any water it crosses. The router only
// offers what can be built, so it is one colour throughout.

import { Group, Mesh, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { RoadNetwork, RoadTile } from '../../../simulation/roads';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { previewRoadTiles } from '../../entities/roads/paintedRoads';
import { addRoadBridgeTile } from '../../entities/roads/roadBridgeGeometry';
import type { GroundOverlay } from '../../world/GroundOverlay';

export class RoadGhost {
  private readonly bridges = new Group();

  constructor(
    parent: Object3D,
    private readonly overlay: GroundOverlay,
    private readonly groundHeightAt: (x: number, z: number) => number,
  ) {
    this.bridges.name = 'road bridge ghost';
    parent.add(this.bridges);
  }

  show(routeTiles: readonly TileCoordinate[], newTiles: readonly RoadTile[], roads: RoadNetwork): void {
    const painted = previewRoadTiles(routeTiles, roads, 'buildable');
    this.overlay.showRoadPreview(painted);
    this.clearBridges();
    const edgesByKey = new Map(painted.map((tile) => [tileKeyOf(tile.tile), tile.edges]));
    const builder = new FlatMeshBuilder();
    for (const road of newTiles) {
      const edges = edgesByKey.get(tileKeyOf(road.tile));
      if (road.isBridge && edges !== undefined) {
        addRoadBridgeTile(builder, { column: road.tile.column, row: road.tile.row, level: road.level, edges, builtFraction: 1 }, this.groundHeightAt);
      }
    }
    if (!builder.isEmpty) {
      const mesh = new Mesh(builder.build(), ghostTrackMaterials.buildable);
      mesh.renderOrder = 5;
      this.bridges.add(mesh);
    }
  }

  clear(): void {
    this.overlay.showRoadPreview([]);
    this.clearBridges();
  }

  dispose(): void {
    this.clear();
    this.bridges.removeFromParent();
  }

  private clearBridges(): void {
    for (const child of [...this.bridges.children]) {
      if (child instanceof Mesh) {
        child.geometry.dispose();
      }
      this.bridges.remove(child);
    }
  }
}
