// The builders at work on construction sites. Each frame it works out who
// is on which site now (builders on their way are drawn walking as usual),
// gives each a place and a job (see builderStations), puts a hammer in the
// hands of those hammering and a plank in the arms of those carrying, and
// throws the odd spark where a hammer lands or a puff of sawdust where a
// load is set down. A site whose builders are all away has none of this, so
// it stands quiet. Tools and effects for every site are three draw calls in
// all, and nothing is allocated per frame.

import { Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Building, BuildingId, GameState, Worker, WorkerId } from '../../../simulation';
import { workerFigure, type WorkerModel } from '../../models';
import { ModelAssembly } from '../../models/assembly/ModelAssembly';
import { placed } from '../../models/assembly/placement';
import { matteMaterial, palette } from '../../models/materials';
import { createBevelledBoxGeometry } from '../../models/parts/bevelledBox';
import { createRodGeometry } from '../../models/parts/basicSolids';
import { chooseBuilderStation, createBuilderStation, type BuilderStation } from './builderStations';
import type { ConstructionSite } from './ConstructionSite';
import { WorkSparks } from './WorkSparks';

/** A builder this close to their site's tile centre is on site rather than arriving. */
const onSiteReachTiles = 0.9;
/** Only every so many hammer blows throws sparks, so the site twinkles rather than fizzes. */
const blowsPerSpark = 3;
const hammerLengthTiles = 0.04;
const toolCapacity = 64;
const travellingActivities: ReadonlySet<string> = new Set(['walking', 'waitingForTrain', 'ridingTrain', 'atHome']);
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
  private readonly planks = new InstancedMesh(createPlankGeometry(), matteMaterial, toolCapacity);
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
      if (building?.construction != null && this.siteOf(buildingId) !== null) {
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
      this.sparks.puffAt(target.x, target.y + 0.02, target.z);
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
      this.offset.set(0, workerFigure.shoulderHeight - 0.018, 0.04).applyQuaternion(this.turn).add(figure.position);
      this.addTool(this.planks, this.offset, this.turn);
      return;
    }
    if (station.armWork !== 'hammering') {
      return;
    }
    // The hammer carries on straight out of the raised arm, its head across the end.
    const raised = model.hammerArmRaisedRadians();
    this.armTurn.setFromAxisAngle(sideways, -raised).premultiply(this.turn);
    this.offset.set(workerFigure.shoulderSideways + 0.004, workerFigure.shoulderHeight, 0).applyQuaternion(this.turn).add(figure.position);
    this.addTool(this.hammers, this.offset, this.armTurn);
    this.throwSparkOnBlow(worker.id, model.strikesLanded());
  }

  /** Call after every builder is placed. */
  endFrame(deltaSeconds: number): void {
    for (const tools of [this.hammers, this.planks]) {
      tools.instanceMatrix.needsUpdate = true;
    }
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

/** On site: at their site's tile and not on the way anywhere. */
function isOnSite(worker: Worker, site: Building): boolean {
  if (travellingActivities.has(worker.activity.kind)) {
    return false;
  }
  return Math.hypot(worker.position.column - site.tile.column, worker.position.row - site.tile.row) <= onSiteReachTiles;
}

/**
 * A small hammer for a figure whose shoulder is at the origin with the arm
 * hanging down along -y: the grip is at the hand, the handle carries on
 * along the arm and the head lies across its end.
 */
function createHammerGeometry(): BufferGeometry {
  const hammer = new ModelAssembly({ seed: 5 });
  const gripBelowHand = workerFigure.armReach - 0.004;
  hammer.add(createRodGeometry([0, -gripBelowHand, 0], [0, -gripBelowHand - hammerLengthTiles, 0], 0.0028, 4), palette.timberLight);
  hammer.add(placed(createBevelledBoxGeometry({ width: 0.009, height: 0.009, depth: 0.024 }, 0), { at: [0, -gripBelowHand - hammerLengthTiles - 0.004, 0] }), palette.iron);
  return hammer.buildSingleMesh('hammer').geometry;
}

/** A plank carried crosswise in both arms, centred on the origin. */
function createPlankGeometry(): BufferGeometry {
  const plank = new ModelAssembly({ seed: 6 });
  plank.add(placed(createBevelledBoxGeometry({ width: 0.15, height: 0.011, depth: 0.03 }, 0), { at: [0, 0, 0], turn: [0, 0.08, 0] }), palette.timberLight);
  return plank.buildSingleMesh('carried plank').geometry;
}
