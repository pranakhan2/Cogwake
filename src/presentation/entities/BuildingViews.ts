// One model per building, standing on the ground at its tile and animated
// while the building is at work: producers while producing, cottages while
// someone is home, storehouses and stations always (a gentle idle bustle).

import { Group } from 'three';
import type { BuildingKind } from '../../game-data';
import type { Building, GameState, TileCoordinate, TileMap } from '../../simulation';
import { edgeNeighboursOf, tileAt } from '../../simulation';
import { createBuildingModel, type GameModel } from '../models';
import { yawFacing } from './MotionSmoother';
import { stationPose } from './stationAlignment';
import { markSelectable, synchroniseViews, disposeAll, type EntityView } from './viewSynchronisation';

/** The footprint corners sampled to sit a building on sloping ground. */
const footprintHalfWidthTiles = 0.4;

interface BuildingView extends EntityView {
  readonly model: GameModel;
}

export class BuildingViews {
  readonly object = new Group();
  private readonly views = new Map<string, BuildingView>();

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'buildings';
  }

  /** Adds and removes models; also turns stations to any track laid through them since. */
  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.buildings, (building) => this.createView(state, building), this.object);
    for (const [buildingId, view] of this.views) {
      const building = state.buildings[buildingId];
      if (building !== undefined) {
        this.placeModel(state, building, view.model);
      }
    }
  }

  animate(state: GameState, deltaSeconds: number): void {
    for (const [buildingId, view] of this.views) {
      const building = state.buildings[buildingId];
      if (building !== undefined) {
        view.model.advanceAnimation(deltaSeconds, isBuildingActive(state, building));
      }
    }
  }

  dispose(): void {
    disposeAll(this.views, this.object);
  }

  private createView(state: GameState, building: Building): BuildingView {
    const model = createBuildingModel(building.kind);
    this.placeModel(state, building, model);
    model.object.name = `${building.kind} ${building.id}`;
    markSelectable(model.object, { kind: 'building', buildingId: building.id });
    return { object: model.object, model, dispose: () => model.dispose() };
  }

  private placeModel(state: GameState, building: Building, model: GameModel): void {
    const { column, row } = building.tile;
    const pose = building.kind === 'station'
      ? stationPose(state, building.tile)
      : { yaw: buildingFacingYaw(state.map, building.kind, building.tile), offsetX: 0, offsetZ: 0 };
    model.object.position.set(column + pose.offsetX, this.lowestGroundUnderFootprint(column, row), row + pose.offsetZ);
    model.object.rotation.y = pose.yaw;
  }

  /** Buildings settle into a slope rather than float above its low side. */
  private lowestGroundUnderFootprint(column: number, row: number): number {
    const reach = footprintHalfWidthTiles;
    const heights = [[0, 0], [-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach]].map(([offsetX, offsetZ]) =>
      this.groundHeightAt(column + (offsetX ?? 0), row + (offsetZ ?? 0)),
    );
    return Math.max(Math.min(...heights), 0);
  }
}

/** Harbours turn their quay (front) to the open water; everything else faces south, towards the default view. */
export function buildingFacingYaw(map: TileMap, kind: BuildingKind, tile: TileCoordinate): number {
  if (kind !== 'harbour') {
    return 0;
  }
  const ocean = edgeNeighboursOf(map, tile).find((neighbour) => tileAt(map, neighbour)?.terrain === 'ocean');
  return ocean === undefined ? 0 : yawFacing(ocean.column - tile.column, ocean.row - tile.row);
}

export function isBuildingActive(state: GameState, building: Building): boolean {
  if (building.production !== null) {
    return building.production.stall === null;
  }
  if (building.housing !== null) {
    return building.housing.residentWorkerIds.some((workerId) => state.workers[workerId]?.activity.kind === 'atHome');
  }
  return true;
}

