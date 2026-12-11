// One model per building, standing on the ground at its tile and animated
// while the building is at work: producers while producing, cottages while
// someone is home, storehouses and stations always (a gentle idle bustle).
// A building still under construction is drawn as its construction site,
// with a brass progress ring over it; a site placed during play springs up
// with a puff of dust, and when the work is done the scaffolding comes down
// and the finished building settles with another. Buildings placed already
// finished drop onto their plot; those standing when the world loads simply appear.

import { Group, type Object3D } from 'three';
import type { BuildingKind } from '../../game-data';
import type { Building, GameState, TileCoordinate, TileMap } from '../../simulation';
import { constructionProgress, edgeNeighboursOf, tileAt } from '../../simulation';
import { createBuildingModel, type GameModel } from '../models';
import { ConstructionSite } from './construction/ConstructionSite';
import { ProgressRings } from './construction/ProgressRings';
import { yawFacing } from './MotionSmoother';
import { DustPuffs } from './DustPuffs';
import { PlacementSettle } from './PlacementSettle';
import { stationPose } from './stationAlignment';
import { markSelectable, synchroniseViews, disposeAll, type EntityView } from './viewSynchronisation';

/** The footprint corners sampled to sit a building on sloping ground. */
const footprintHalfWidthTiles = 0.4;
/** A construction site's earth is levelled to the highest ground under it, but never raised more than this. */
const highestLevelledGroundTiles = 0.08;

interface BuildingView extends EntityView {
  readonly model: GameModel;
  /** Where the model stands once settled. */
  restingHeight: number;
  settle: PlacementSettle | null;
  /** Present while the building is under construction, and while its scaffolding comes down. */
  site: ConstructionSite | null;
}

export class BuildingViews {
  readonly object = new Group();
  /** Dust and other passing effects, kept apart from the models so taps never pick them. */
  readonly effects = new Group();
  private readonly views = new Map<string, BuildingView>();
  private readonly dust = new DustPuffs();
  private readonly progressRings = new ProgressRings();
  private hasLoadedWorld = false;

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'buildings';
    this.effects.name = 'building effects';
    this.effects.add(this.dust.mesh, this.progressRings.mesh);
  }

  /** Adds and removes models; also turns stations to any track laid through them since. */
  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.buildings, (building) => this.createView(state, building), this.object);
    for (const [buildingId, view] of this.views) {
      const building = state.buildings[buildingId];
      if (building !== undefined) {
        view.restingHeight = this.placeModel(state, building, view.model);
      }
    }
    this.progressRings.ensureCapacity(this.views.size);
    this.hasLoadedWorld = true;
  }

  /** Rings over construction sites grow as the camera pulls back, to stay readable. */
  setCameraDistance(distanceTiles: number): void {
    this.progressRings.setCameraDistance(distanceTiles);
  }

  animate(state: GameState, deltaSeconds: number): void {
    this.progressRings.clear();
    for (const [buildingId, view] of this.views) {
      const building = state.buildings[buildingId];
      if (building !== undefined && view.site === null && building.construction !== null) {
        // Only the development preview starts building work again on a finished building.
        view.site = this.createSite(building, view.model, view.restingHeight, true);
      }
      if (building !== undefined && view.site !== null) {
        this.advanceSite(building, view, view.site, deltaSeconds);
      } else if (building !== undefined) {
        view.model.advanceAnimation(deltaSeconds, isBuildingActive(state, building));
      }
      if (view.settle !== null) {
        view.settle.apply(view.model.object, view.restingHeight, deltaSeconds);
        view.settle = view.settle.isFinished ? null : view.settle;
      }
    }
    this.progressRings.finish();
    this.dust.advance(deltaSeconds);
  }

  /** The model standing for a building, or null if there is none (yet). */
  modelObjectOf(buildingId: string): Object3D | null {
    return this.views.get(buildingId)?.object ?? null;
  }

  /**
   * How high above a building's base anything floating over it must stay to
   * clear its progress ring; 0 for a building that has none.
   */
  progressRingTopOf(buildingId: string): number {
    const site = this.views.get(buildingId)?.site ?? null;
    return site === null ? 0 : site.ringHeight + this.progressRings.diameterTiles;
  }

  /** The construction site of a building still being built, or null. */
  constructionSiteOf(buildingId: string): ConstructionSite | null {
    return this.views.get(buildingId)?.site ?? null;
  }

  dispose(): void {
    disposeAll(this.views, this.object);
    this.dust.dispose();
    this.progressRings.dispose();
  }

  private createView(state: GameState, building: Building): BuildingView {
    const model = createBuildingModel(building.kind);
    const restingHeight = this.placeModel(state, building, model);
    model.object.name = `${building.kind} ${building.id}`;
    markSelectable(model.object, { kind: 'building', buildingId: building.id });
    const { x, z } = model.object.position;
    const raiseDust = () => this.dust.burstAt(x, restingHeight, z);
    const isUnderConstruction = building.construction !== null;
    const site = isUnderConstruction ? this.createSite(building, model, restingHeight, this.hasLoadedWorld) : null;
    if (this.hasLoadedWorld && isUnderConstruction) {
      raiseDust();
    }
    const settle = this.hasLoadedWorld && !isUnderConstruction ? new PlacementSettle(raiseDust) : null;
    const view: BuildingView = {
      object: model.object,
      model,
      restingHeight,
      settle,
      site,
      // A site demolished before it is finished takes its scaffolding with it.
      dispose: () => {
        view.site?.dispose();
        model.dispose();
      },
    };
    return view;
  }

  private createSite(building: Building, model: GameModel, restingHeight: number, isNewlyPlaced: boolean): ConstructionSite {
    const { column, row } = building.tile;
    const highestGround = Math.max(...this.groundHeightsUnderFootprint(column, row));
    const levelHeight = Math.min(Math.max(highestGround - restingHeight, 0), highestLevelledGroundTiles);
    // A harbour's front is its quay, out over the water; its builders work from the land behind.
    const worksFromBehind = building.kind === 'harbour';
    return new ConstructionSite(model, constructionProgress(building), levelHeight, isNewlyPlaced, worksFromBehind);
  }

  /** Moves the site on; once the work is done, takes the scaffolding down and settles the finished building. */
  private advanceSite(building: Building, view: BuildingView, site: ConstructionSite, deltaSeconds: number): void {
    if (building.construction === null) {
      site.beginCompletion();
    }
    site.update(constructionProgress(building), deltaSeconds);
    const { x, y, z } = view.model.object.position;
    this.progressRings.add(x, y + site.ringHeight, z, site.progress, site.ringOpacity);
    if (site.isFinished) {
      site.dispose();
      view.site = null;
      view.settle = new PlacementSettle(() => this.dust.burstAt(x, view.restingHeight, z), true);
    }
  }

  /** Stands the model on its tile, turned the right way; returns the height it stands at. */
  private placeModel(state: GameState, building: Building, model: GameModel): number {
    const { column, row } = building.tile;
    const pose = building.kind === 'station'
      ? stationPose(state, building.tile)
      : { yaw: buildingFacingYaw(state.map, building.kind, building.tile), offsetX: 0, offsetZ: 0 };
    const height = this.lowestGroundUnderFootprint(column, row);
    model.object.position.set(column + pose.offsetX, height, row + pose.offsetZ);
    model.object.rotation.y = pose.yaw;
    return height;
  }

  /** Buildings settle into a slope rather than float above its low side. */
  private lowestGroundUnderFootprint(column: number, row: number): number {
    return Math.max(Math.min(...this.groundHeightsUnderFootprint(column, row)), 0);
  }

  private groundHeightsUnderFootprint(column: number, row: number): number[] {
    const reach = footprintHalfWidthTiles;
    return [[0, 0], [-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach]].map(([offsetX, offsetZ]) =>
      this.groundHeightAt(column + (offsetX ?? 0), row + (offsetZ ?? 0)),
    );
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

