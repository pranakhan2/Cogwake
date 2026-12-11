// The builders at work on construction sites. Each frame it works out who
// is on which site now (builders on their way are drawn walking as usual),
// gives each a place and a job (see builderStations), puts a hammer in the
// hands of those hammering and a plank in the arms of those carrying, and
// throws the odd spark where a hammer lands or a puff of sawdust where a
// load is set down. A site whose builders are all away has none of this, so
// it stands quiet. Tools and effects for every site are three draw calls in
// all, and nothing is allocated per frame.

import { Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Building, BuildingId, GameState, Worker, WorkerId } from '../../../simulation';
import { workerFigure, type WorkerModel } from '../../models';
import { createCarriedPlankGeometry, createHammerGeometry, hammerLengthTiles } from '../../models/construction/builderTools';
import { matteMaterial } from '../../models/materials';
import { chooseBuilderStation, createBuilderStation, type BuilderStation } from './builderStations';
import type { ConstructionSite } from './ConstructionSite';
import { WorkSparks } from './WorkSparks';

/** Only every so many hammer blows throws sparks, so the site twinkles rather than fizzes. */
const blowsPerSpark = 3;
/** A carried plank rests in both hands, a little below the shoulders and out in front. */
const carriedPlankBelowShouldersTiles = 0.018;
const carriedPlankReachTiles = 0.04;
/** The hammering hand hangs just outside the shoulder (see the worker model's arm). */
const handOutsideShoulderTiles = 0.004;
/** Sawdust puffs up from just above the ground where a load is set down. */
const sawdustHeightTiles = 0.02;
const toolCapacity = 64;
const upwards = new Vector3(0, 1, 0);
const sideways = new Vector3(1, 0, 0);

interface CrewPlace {
  siteId: BuildingId;
  crewIndex: number;
}

export class ConstructionCrews {
  readonly object = new Group();
  private readonly sparks = new WorkSparks();
  private readonly hammers = new InstancedMesh(createHammerGeometry(), matteMaterial, toolCapacity);
  private readonly planks = new InstancedMesh(createCarriedPlankGeometry(), matteMaterial, toolCapacity);
  private readonly placeOf = new Map<WorkerId, CrewPlace>();
  private readonly placePool: CrewPlace[] = [];
  private readonly strikesSeen = new Map<WorkerId, number>();
  private readonly station: BuilderStation = createBuilderStation();
  private elapsedSeconds = 0;
  private previousElapsedSeconds = 0;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly armTurn = new Quaternion();
  private readonly offset = new Vector3();
  private readonly unitScale = new Vector3(1, 1, 1);
  private readonly sparkPoint = new Vector3();

  constructor(
    private readonly siteOf: (buildingId: BuildingId) => ConstructionSite | null,
    private readonly groundHeightAt: (x: number, z: number) => number,
  ) {
    this.object.name = 'construction crews';
    for (const tools of [this.hammers, this.planks]) {
      tools.castShadow = true;
      tools.frustumCulled = false;
      tools.count = 0;
    }
    this.object.add(this.hammers, this.planks, this.sparks.mesh);
  }

  /** Works out who is on which site this frame. Call before placing any builder. */
  beginFrame(state: GameState, deltaSeconds: number): void {
    this.previousElapsedSeconds = this.elapsedSeconds;
    this.elapsedSeconds += deltaSeconds;
    for (const place of this.placeOf.values()) {
      this.placePool.push(place);
    }
    this.placeOf.clear();
    for (const buildingId in state.buildings) {
      const building = state.buildings[buildingId];
      if (building !== undefined && building.construction !== null && this.siteOf(buildingId) !== null) {
        this.gatherCrew(state, building, building.construction.builderWorkerIds);
      }
    }
    this.hammers.count = 0;
    this.planks.count = 0;
  }

  /**
   * If the worker is at work on a site, where they should stand (written into
   * `target`, in the world) and what they are doing; otherwise null.
   */
  stationOf(worker: Worker, target: Vector3): BuilderStation | null {
    const place = this.placeOf.get(worker.id);
    const site = place === undefined ? null : this.siteOf(place.siteId);
    if (place === undefined || site === null) {
      return null;
    }
    const station = this.station;
    chooseBuilderStation(station, site.frame, place.crewIndex, site.scaffoldHeightNow, this.elapsedSeconds, this.previousElapsedSeconds);
    site.siteToWorld(station.x, station.deckHeight, station.z, target);
    if (station.deckHeight === 0) {
      target.y = Math.max(this.groundHeightAt(target.x, target.z), 0);
    }
    if (station.hasJustSetDownLoad) {
      this.sparks.puffAt(target.x, target.y + sawdustHeightTiles, target.z);
    }
    return station;
  }

  /** The world yaw a builder at this station faces while standing. */
  standingYawOf(worker: Worker, station: BuilderStation): number {
    const place = this.placeOf.get(worker.id);
    const site = place === undefined ? null : this.siteOf(place.siteId);
    return site === null ? 0 : site.worldYawOf(station.facingX, station.facingZ);
  }

  /** Puts the hammer or plank in a placed builder's hands, and throws a spark when a blow lands. */
  showTools(worker: Worker, model: WorkerModel, station: BuilderStation): void {
    const figure = model.object;
    this.turn.setFromAxisAngle(upwards, figure.rotation.y);
    if (station.armWork === 'carrying') {
      this.offset.set(0, workerFigure.shoulderHeight - carriedPlankBelowShouldersTiles, carriedPlankReachTiles).applyQuaternion(this.turn).add(figure.position);
      this.addTool(this.planks, this.offset, this.turn);
      return;
    }
    if (station.armWork !== 'hammering') {
      return;
    }
    // The hammer carries on straight out of the raised arm, its head across the end.
    const raised = model.hammerArmRaisedRadians();
    this.armTurn.setFromAxisAngle(sideways, -raised).premultiply(this.turn);
    this.offset.set(workerFigure.shoulderSideways + handOutsideShoulderTiles, workerFigure.shoulderHeight, 0).applyQuaternion(this.turn).add(figure.position);
    this.addTool(this.hammers, this.offset, this.armTurn);
    this.throwSparkOnBlow(worker.id, model.strikesLanded());
  }

  /** Call after every builder is placed. */
  endFrame(deltaSeconds: number): void {
    this.hammers.instanceMatrix.needsUpdate = true;
    this.planks.instanceMatrix.needsUpdate = true;
    this.sparks.advance(deltaSeconds);
  }

  dispose(): void {
    for (const tools of [this.hammers, this.planks]) {
      tools.geometry.dispose();
      tools.dispose();
    }
    this.sparks.dispose();
  }

  private gatherCrew(state: GameState, site: Building, builderIds: readonly WorkerId[]): void {
    let crewIndex = 0;
    for (const workerId of builderIds) {
      const worker = state.workers[workerId];
      if (worker !== undefined && isOnSite(worker, site)) {
        const place = this.placePool.pop() ?? { siteId: site.id, crewIndex };
        place.siteId = site.id;
        place.crewIndex = crewIndex;
        this.placeOf.set(workerId, place);
        crewIndex += 1;
      }
    }
  }

  private addTool(tools: InstancedMesh, position: Vector3, turn: Quaternion): void {
    if (tools.count >= toolCapacity) {
      return;
    }
    this.matrix.compose(position, turn, this.unitScale);
    tools.setMatrixAt(tools.count, this.matrix);
    tools.count += 1;
  }

  /** `this.offset` is the shoulder and `this.armTurn` the arm's turn, as just used to place the hammer. */
  private throwSparkOnBlow(workerId: WorkerId, strikesLanded: number): void {
    const strikesBefore = this.strikesSeen.get(workerId) ?? strikesLanded;
    this.strikesSeen.set(workerId, strikesLanded);
    if (strikesLanded === strikesBefore || strikesLanded % blowsPerSpark !== 0) {
      return;
    }
    const reach = workerFigure.armReach + hammerLengthTiles;
    this.sparkPoint.set(0, -reach, 0).applyQuaternion(this.armTurn).add(this.offset);
    this.sparks.strikeAt(this.sparkPoint.x, this.sparkPoint.y, this.sparkPoint.z);
  }
}

/** On site: the simulation counts a builder's work only while they are at work at the site. */
function isOnSite(worker: Worker, site: Building): boolean {
  return worker.workplaceId === site.id && worker.activity.kind === 'atWork';
}
