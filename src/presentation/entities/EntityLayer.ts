// Everything the world draws as models: buildings, ships with their sea
// routes and workers from the GameState, and railways, roads, trains and
// hand carts from the TransportWorld. Each frame it moves the models to the
// state blended between ticks; when buildings or routes are added or removed
// it adds and removes models.

import { Group, Vector3, type Object3D } from 'three';
import type { GameData } from '../../game-data';
import type { BuildingId, GameState } from '../../simulation';
import type { Selection } from '../../session/InteractionState';
import { AttentionMarkers } from './AttentionMarkers';
import { BuildingViews } from './BuildingViews';
import { FishShoals } from './FishShoals';
import { ShipViews } from './ShipViews';
import { ThinLandMarkers } from './ThinLandMarkers';
import type { TransportWorld } from '../transportWorld';
import { TransportLayer, type TransportLayerGround } from './TransportLayer';
import { WorkerViews } from './WorkerViews';

export class EntityLayer {
  readonly object = new Group();
  private readonly buildings: BuildingViews;
  readonly transport: TransportLayer;
  private readonly ships: ShipViews;
  private readonly workers: WorkerViews;
  private readonly attentionMarkers = new AttentionMarkers();
  private readonly thinLandMarkers = new ThinLandMarkers();
  private readonly fishShoals = new FishShoals();
  private readonly cameraPosition = new Vector3();
  private cameraDistanceTiles = 0;
  private readonly modelOfBuilding = (buildingId: BuildingId) => this.buildings.modelObjectOf(buildingId);
  private readonly progressRingTopOf = (buildingId: BuildingId) => this.buildings.progressRingTopOf(buildingId);

  constructor(ground: TransportLayerGround) {
    const groundHeightAt = ground.groundHeightAt;
    this.object.name = 'entities';
    this.buildings = new BuildingViews(groundHeightAt);
    this.transport = new TransportLayer(ground);
    this.ships = new ShipViews(groundHeightAt);
    this.workers = new WorkerViews(groundHeightAt, (buildingId) => this.buildings.constructionSiteOf(buildingId));
    this.object.add(this.buildings.object, this.buildings.effects, this.transport.object, this.ships.object, this.workers.object, this.workers.crowdMarkers, this.attentionMarkers.object, this.thinLandMarkers.object, this.fishShoals.object);
  }

  /** Adds and removes models to match the state. Cheap enough to call whenever the structure changes. */
  synchronise(state: GameState): void {
    this.buildings.synchronise(state);
    this.ships.synchronise(state);
    this.workers.synchronise(state);
  }

  /**
   * Brings railways and roads up to date (call every frame, before
   * `synchronise`). Returns true when their layout changed and the ground
   * was regraded, so buildings must be stood on it again.
   */
  synchroniseTransport(world: TransportWorld): boolean {
    return this.transport.synchronise(world);
  }

  /** Where the camera is, for markers that face it or only show from far away. */
  setViewpoint(cameraPosition: Vector3, cameraDistanceTiles: number): void {
    this.cameraPosition.copy(cameraPosition);
    this.cameraDistanceTiles = cameraDistanceTiles;
    this.workers.setCameraDistance(cameraDistanceTiles);
    this.buildings.setCameraDistance(cameraDistanceTiles);
  }

  /** Floats a brass emblem over each of these buildings, and over no others. */
  setAttentionMarkers(buildingIds: readonly BuildingId[]): void {
    this.attentionMarkers.setBuildings(buildingIds);
  }

  update(state: GameState, data: GameData, world: TransportWorld, tickProgress: number, deltaSeconds: number): void {
    this.buildings.animate(state, deltaSeconds);
    this.transport.update(world, tickProgress, deltaSeconds);
    this.ships.update(state, tickProgress, deltaSeconds);
    this.workers.update(state, tickProgress, deltaSeconds);
    this.attentionMarkers.update(state, this.modelOfBuilding, this.progressRingTopOf, this.cameraPosition, this.cameraDistanceTiles, deltaSeconds);
    this.thinLandMarkers.update(state, this.modelOfBuilding, this.cameraPosition, deltaSeconds);
    this.fishShoals.update(state, data, deltaSeconds);
  }

  /** The model showing a selected thing, or null if it is gone or out of sight (a worker indoors). */
  objectFor(selection: Selection): Object3D | null {
    const sameThing = (object: Object3D) => isSameSelection(object.userData.selection as Selection | undefined, selection);
    switch (selection.kind) {
      case 'building':
        return this.buildings.object.children.find(sameThing) ?? null;
      case 'train':
        // The ring follows the locomotive.
        return this.transport.locomotiveOf(selection.trainId);
      case 'ship':
        return this.ships.object.children.flatMap((route) => route.children).find(sameThing) ?? null;
      case 'worker':
        return this.workers.object.children.find((object) => object.visible && sameThing(object)) ?? null;
      case 'tile':
        return null;
    }
  }

  /** Building models, for picking by shape. */
  get buildingObjects(): Object3D {
    return this.buildings.object;
  }

  /** Workers, train cars and ships: small things picked by distance on screen. */
  *smallMovingObjects(): Iterable<Object3D> {
    yield* this.workers.object.children;
    yield* this.transport.trainCars();
    for (const seaRoute of this.ships.object.children) {
      yield* seaRoute.children.filter((child) => child.userData.selection !== undefined);
    }
  }

  dispose(): void {
    this.buildings.dispose();
    this.transport.dispose();
    this.ships.dispose();
    this.workers.dispose();
    this.attentionMarkers.dispose();
    this.thinLandMarkers.dispose();
    this.fishShoals.dispose();
  }
}

function isSameSelection(first: Selection | undefined, second: Selection): boolean {
  return first !== undefined && JSON.stringify(first) === JSON.stringify(second);
}
