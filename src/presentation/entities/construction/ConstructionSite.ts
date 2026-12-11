// A building going up, drawn around its own model: cleared and staked
// ground with piles of planks and stone that shrink as they are used,
// scaffolding that rises to the building's height, and the building itself
// revealed from the ground up behind it (see constructionTimeline for the
// order). The simulation moves the work on in ticks; the site eases its
// drawing towards the latest figure, so the building grows smoothly. When
// the work is done, the scaffolding comes down from the top and the ground
// clears, ready for the building to settle with a puff of dust.
//
// The work goes on in front of the building, where the camera sees it,
// unless its front faces the sea (a harbour's quay): then the whole site is
// laid out from behind, so the piles and builders stand on dry land.

import { Group, MathUtils, Mesh, Plane, Vector3, type Material } from 'three';
import type { GameModel } from '../../models';
import { createScaffoldGeometry } from '../../models/construction/scaffoldGeometry';
import { halfTurnedFrame, measureScaffoldFrame, type ScaffoldFrame } from '../../models/construction/scaffoldFrame';
import { createSiteGroundGeometry, type SiteGroundGeometry } from '../../models/construction/siteGroundGeometry';
import { matteMaterial } from '../../models/materials';
import { materialsLeftAt, revealedHeightAt, scaffoldHeightAt } from './constructionTimeline';
import { SiteRevealMaterials } from './SiteRevealMaterials';

/** How quickly the drawing catches up with the simulation's latest figure, per second. */
const progressCatchUpRate = 6;
/** A new site's stakes spring up out of the ground over this long. */
const appearSeconds = 0.5;
/** The scaffolding comes down over this long once the work is done. */
const dismantleSeconds = 0.7;
/** The progress ring's lower edge floats this far above the top of the scaffolding. */
const ringGapAboveScaffoldTiles = 0.1;
/** Once the work is done the reveal lifts this far past the model's top, so nothing at its very top is cut. */
const wellClearOfTheTopTiles = 0.5;
/** Above the stakes and the builders' heads, while the scaffolding is still low. */
const lowestRingTiles = 0.2;

export class ConstructionSite {
  /** The scaffold's frame in the site's own space, whose front is where the work goes on. */
  readonly frame: ScaffoldFrame;
  /** How far the site's own space is turned from the building's: a half turn when laid out from behind. */
  private readonly layoutTurn: number;
  private readonly parts = new Group();
  private readonly ground: Mesh;
  private readonly groundLayout: SiteGroundGeometry;
  private readonly scaffold: Mesh;
  private readonly scaffoldMaterial: Material;
  /** Everything of the scaffolding above this plane is not put up yet. */
  private readonly scaffoldPlane = new Plane(new Vector3(0, -1, 0), 0);
  private readonly revealMaterials: SiteRevealMaterials;
  private shownProgress: number;
  private secondsSinceAppearing: number;
  private secondsSinceCompletion: number | null = null;

  /**
   * `levelHeight` is the highest ground under the site above the model's base, where the levelled earth lies.
   * `isNewlyPlaced` springs the site out of the ground; a site loaded with the world is simply there.
   * `worksFromBehind` lays the site out behind the building, for one whose front faces the water.
   */
  constructor(private readonly model: GameModel, startingProgress: number, levelHeight: number, isNewlyPlaced: boolean, worksFromBehind: boolean) {
    const buildingFrame = measureScaffoldFrame(model.object);
    this.frame = worksFromBehind ? halfTurnedFrame(buildingFrame) : buildingFrame;
    this.layoutTurn = worksFromBehind ? Math.PI : 0;
    this.groundLayout = createSiteGroundGeometry(this.frame, levelHeight);
    this.ground = new Mesh(this.groundLayout.geometry, matteMaterial);
    this.ground.name = 'construction site ground';
    this.scaffoldMaterial = matteMaterial.clone();
    this.scaffoldMaterial.clippingPlanes = [this.scaffoldPlane];
    this.scaffoldMaterial.clipShadows = true;
    this.scaffold = new Mesh(createScaffoldGeometry(this.frame), this.scaffoldMaterial);
    this.scaffold.name = 'scaffold';
    for (const mesh of [this.ground, this.scaffold]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    // The building's own materials are swapped before the site's parts join it, which keep theirs.
    this.revealMaterials = new SiteRevealMaterials(model.object);
    this.parts.name = 'construction site';
    this.parts.rotation.y = this.layoutTurn;
    this.parts.add(this.ground, this.scaffold);
    model.object.add(this.parts);
    this.shownProgress = startingProgress;
    this.secondsSinceAppearing = isNewlyPlaced ? 0 : appearSeconds;
  }

  /** The progress drawn now, eased between the simulation's ticks; 1 once the work is done. */
  get progress(): number {
    return this.shownProgress;
  }

  get isCompleting(): boolean {
    return this.secondsSinceCompletion !== null;
  }

  /** True once the scaffolding is down and the site can be removed, leaving the finished building. */
  get isFinished(): boolean {
    return this.secondsSinceCompletion !== null && this.secondsSinceCompletion >= dismantleSeconds;
  }

  /** How visible the progress ring is: fully until the work is done, then fading as the scaffolding comes down. */
  get ringOpacity(): number {
    return this.secondsSinceCompletion === null ? 1 : 1 - MathUtils.clamp(this.secondsSinceCompletion / dismantleSeconds, 0, 1);
  }

  /**
   * Height of the progress ring's lower edge above the ground the building
   * stands on. The ring rides up with the scaffolding, so it stays close to
   * the work, but never low enough to hide the builders on a bare site.
   */
  get ringHeight(): number {
    return Math.max(this.scaffoldHeightNow, lowestRingTiles) + ringGapAboveScaffoldTiles;
  }

  /**
   * How high the scaffolding stands now, above the building's base: rising
   * with the work, then coming down from the top once it is done.
   */
  get scaffoldHeightNow(): number {
    const standing = scaffoldHeightAt(this.shownProgress, this.frame.height);
    if (this.secondsSinceCompletion === null) {
      return standing;
    }
    const dismantled = MathUtils.clamp(this.secondsSinceCompletion / dismantleSeconds, 0, 1);
    return standing * (1 - dismantled * dismantled);
  }

  /** Turns a point in the site's own space (see ScaffoldFrame) into the world, into `out`. */
  siteToWorld(x: number, y: number, z: number, out: Vector3): Vector3 {
    const { position, rotation } = this.model.object;
    const cosine = Math.cos(rotation.y + this.layoutTurn);
    const sine = Math.sin(rotation.y + this.layoutTurn);
    return out.set(position.x + x * cosine + z * sine, position.y + y, position.z - x * sine + z * cosine);
  }

  /** The world yaw (see yawFacing) of a direction in the site's own space. */
  worldYawOf(directionX: number, directionZ: number): number {
    return Math.atan2(directionX, directionZ) + this.model.object.rotation.y + this.layoutTurn;
  }

  /** The work is done: the scaffolding comes down. */
  beginCompletion(): void {
    this.secondsSinceCompletion ??= 0;
  }

  /** `workDone` is the simulation's latest figure, 0 to 1. */
  update(workDone: number, deltaSeconds: number): void {
    const baseHeight = this.model.object.position.y;
    this.secondsSinceAppearing += deltaSeconds;
    if (this.secondsSinceCompletion !== null) {
      this.secondsSinceCompletion += deltaSeconds;
      this.shownProgress = 1;
    } else {
      this.shownProgress = MathUtils.damp(this.shownProgress, workDone, progressCatchUpRate, deltaSeconds);
    }
    const revealedHeight = this.isCompleting ? this.frame.buildingHeight + wellClearOfTheTopTiles : revealedHeightAt(this.shownProgress, this.frame.buildingHeight);
    this.revealMaterials.revealUpTo(baseHeight + revealedHeight);
    this.scaffoldPlane.constant = baseHeight + this.scaffoldHeightNow;
    this.showMaterialsLeft(materialsLeftAt(this.shownProgress));
    this.ground.scale.set(1, this.groundRise(), 1);
  }

  dispose(): void {
    this.parts.removeFromParent();
    this.revealMaterials.dispose();
    this.ground.geometry.dispose();
    this.scaffold.geometry.dispose();
    this.scaffoldMaterial.dispose();
  }

  /** The stakes spring up when the site is placed, and the cleared ground sinks back once it is done. */
  private groundRise(): number {
    if (this.secondsSinceCompletion !== null) {
      return Math.max(1 - this.secondsSinceCompletion / dismantleSeconds, 0.001);
    }
    return springUp(Math.min(this.secondsSinceAppearing / appearSeconds, 1));
  }

  private showMaterialsLeft(shareLeft: number): void {
    const ends = this.groundLayout.pileItemVertexEnds;
    const itemsLeft = Math.ceil(shareLeft * ends.length);
    const lastVertex = itemsLeft === 0 ? this.groundLayout.groundworksVertexCount : (ends[itemsLeft - 1] ?? 0);
    this.ground.geometry.setDrawRange(0, lastVertex);
  }
}

/** Rises from nothing with a small overshoot, as if pushed up out of the earth. */
function springUp(progress: number): number {
  const overshoot = 1.8;
  const fromEnd = progress - 1;
  return Math.max(0.001, 1 + (overshoot + 1) * fromEnd ** 3 + overshoot * fromEnd ** 2);
}
