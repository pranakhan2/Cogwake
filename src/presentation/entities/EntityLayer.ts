// Everything in the GameState that the world draws as models: buildings,
// railway track, trains, ships with their sea routes, and workers. Each frame
// it moves the models to the state blended between ticks; when buildings,
// track, lines or routes are added or removed it adds and removes models.

import { Group, Vector3, type Object3D } from 'three';
import type { BuildingId, GameState } from '../../simulation';
import type { Selection } from '../../session/InteractionState';
import { AttentionMarkers } from './AttentionMarkers';
import { BuildingViews } from './BuildingViews';
import { ShipViews } from './ShipViews';
import { TrackLayer, createTrackBedHeight } from './TrackLayer';
import { TrainViews } from './TrainViews';
import { WorkerViews } from './WorkerViews';

export class EntityLayer {
  readonly object = new Group();
  readonly trackBedHeightAt: (x: number, z: number) => number;
  private readonly buildings: BuildingViews;
  private readonly track: TrackLayer;
  private readonly trains: TrainViews;
  private readonly ships = new ShipViews();
  private readonly workers: WorkerViews;
  private readonly attentionMarkers = new AttentionMarkers();
  private readonly cameraPosition = new Vector3();
  private cameraDistanceTiles = 0;
  private readonly modelOfBuilding = (buildingId: BuildingId) => this.buildings.modelObjectOf(buildingId);
  private readonly progressRingTopOf = (buildingId: BuildingId) => this.buildings.progressRingTopOf(buildingId);

  constructor(groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'entities';
    this.trackBedHeightAt = createTrackBedHeight(groundHeightAt);
    this.buildings = new BuildingViews(groundHeightAt);
    this.track = new TrackLayer(this.trackBedHeightAt, groundHeightAt);
    this.trains = new TrainViews(this.trackBedHeightAt);
    this.workers = new WorkerViews(groundHeightAt, (buildingId) => this.buildings.constructionSiteOf(buildingId));
    this.object.add(this.buildings.object, this.buildings.effects, this.track.object, this.trains.object, this.ships.object, this.workers.object, this.workers.crowdMarkers, this.attentionMarkers.object);
  }

  /** Adds and removes models to match the state. Cheap enough to call whenever the structure changes. */
  synchronise(state: GameState): void {
    this.buildings.synchronise(state);
    this.track.synchronise(state);
    this.trains.synchronise(state);
    this.ships.synchronise(state);
    this.workers.synchronise(state);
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

  update(state: GameState, tickProgress: number, deltaSeconds: number): void {
    this.buildings.animate(state, deltaSeconds);
    this.trains.update(state, tickProgress, deltaSeconds);
    this.ships.update(state, tickProgress, deltaSeconds);
    this.workers.update(state, tickProgress, deltaSeconds);
    this.attentionMarkers.update(state, this.modelOfBuilding, this.progressRingTopOf, this.cameraPosition, this.cameraDistanceTiles, deltaSeconds);
  }

  /** The model showing a selected thing, or null if it is gone or out of sight (a worker indoors). */
  objectFor(selection: Selection): Object3D | null {
    const sameThing = (object: Object3D) => isSameSelection(object.userData.selection as Selection | undefined, selection);
    switch (selection.kind) {
      case 'building':
        return this.buildings.object.children.find(sameThing) ?? null;
      case 'train':
        // The ring follows the locomotive, the first car.
        return this.trains.object.children.find(sameThing)?.children[0] ?? null;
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
    for (const train of this.trains.object.children) {
      yield* train.children;
    }
    for (const seaRoute of this.ships.object.children) {
      yield* seaRoute.children.filter((child) => child.userData.selection !== undefined);
    }
  }

  dispose(): void {
    this.buildings.dispose();
    this.track.dispose();
    this.trains.dispose();
    this.ships.dispose();
    this.workers.dispose();
    this.attentionMarkers.dispose();
  }
}

function isSameSelection(first: Selection | undefined, second: Selection): boolean {
  return first !== undefined && JSON.stringify(first) === JSON.stringify(second);
}
