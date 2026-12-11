// Smoke and steam rising from chimneys, stacks and funnels. Every puff of a
// plume is one instance of a single faceted ball, so a whole plume is one
// draw call. Puffs swell as they rise, drift with the wind and shrink away.
// While the model works, each vent keeps puffing; when it stops, the puffs
// already in the air finish rising and the plume dies out.

import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3, MathUtils } from 'three';
import type { Vec3 } from '../assembly/placement';
import { sharedGeometryFlag } from '../assembly/createGameModel';
import { smokeMaterial } from '../materials';
import type { Animator } from './Animator';

export interface SmokePlumeOptions {
  /** Chimney tops, in model space. */
  readonly vents: readonly Vec3[];
  readonly puffRadius: number;
  readonly riseHeight: number;
  readonly lifetimeSeconds: number;
  /** Colour of a fresh puff at the vent. */
  readonly colour: Color;
  /** Colour a puff pales to as it thins out. */
  readonly fadeColour: Color;
  readonly puffsPerVent?: number;
  /** A moving vehicle leaves its smoke behind it, along model -z, by up to this distance. */
  readonly trailBehindDistance?: number;
}

/** The prevailing wind, in world space, so every plume in the world leans the same way. */
const windDriftDirection = new Vector3(0.75, 0, -0.45).normalize();
const windDriftDistancePerRise = 0.45;
const defaultPuffsPerVent = 7;

/** One shared puff shape for every plume in the world. */
const puffGeometry = new IcosahedronGeometry(1, 1);

// Scratch objects, reused every frame so animation allocates nothing.
const puffMatrix = new Matrix4();
const puffPosition = new Vector3();
const puffScale = new Vector3();
const puffRotation = new Quaternion();
const puffColour = new Color();
const modelWorldRotation = new Quaternion();
const windInModelSpace = new Vector3();

export class SmokePlume implements Animator {
  readonly mesh: InstancedMesh;
  private readonly options: SmokePlumeOptions;
  private readonly puffsPerVent: number;
  private readonly puffCount: number;
  private readonly isPuffAlive: Uint8Array;
  private readonly puffCycle: Float64Array;
  private readonly puffWobblePhase: Float32Array;
  private readonly puffSideways: Float32Array;
  private readonly puffSize: Float32Array;
  private elapsedSeconds = 0;
  private trailFraction = 0;
  /** How briskly puffs come and rise: a locomotive working hard puffs faster than one idling along. */
  pace = 1;

  constructor(options: SmokePlumeOptions) {
    this.options = options;
    this.puffsPerVent = options.puffsPerVent ?? defaultPuffsPerVent;
    this.puffCount = this.puffsPerVent * options.vents.length;
    this.mesh = new InstancedMesh(puffGeometry, smokeMaterial, this.puffCount);
    this.mesh.name = 'smoke';
    this.mesh.userData[sharedGeometryFlag] = true;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.boundingSphere = this.boundingSphereAroundPlume();

    this.isPuffAlive = new Uint8Array(this.puffCount);
    this.puffCycle = new Float64Array(this.puffCount).fill(-1);
    this.puffWobblePhase = new Float32Array(this.puffCount);
    this.puffSideways = new Float32Array(this.puffCount * 2);
    this.puffSize = new Float32Array(this.puffCount);
    this.giveEachPuffItsOwnCharacter();
    this.hideAllPuffs();
  }

  advance(deltaSeconds: number, activity: number, isActive: boolean): void {
    this.elapsedSeconds += deltaSeconds * this.pace;
    this.trailFraction = activity;
    this.findWindInModelSpace();

    let anyPuffAlive = false;
    for (let puff = 0; puff < this.puffCount; puff += 1) {
      const lifeFraction = this.lifeFractionOf(puff);
      const cycle = Math.floor(this.elapsedSeconds / this.options.lifetimeSeconds + this.startOffsetOf(puff));
      if (cycle !== this.puffCycle[puff]) {
        // A puff is reborn at the vent only while the model is working.
        this.puffCycle[puff] = cycle;
        this.isPuffAlive[puff] = isActive ? 1 : 0;
      }
      if (this.isPuffAlive[puff] === 1) {
        anyPuffAlive = true;
        this.placePuff(puff, lifeFraction);
      } else {
        this.mesh.setMatrixAt(puff, puffMatrix.makeScale(0, 0, 0));
      }
    }
    this.mesh.visible = anyPuffAlive;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
  }

  private placePuff(puff: number, lifeFraction: number): void {
    const vent = this.options.vents[Math.floor(puff / this.puffsPerVent)] ?? [0, 0, 0];
    const radius = this.options.puffRadius * (this.puffSize[puff] ?? 1);
    const risen = 1 - Math.pow(1 - lifeFraction, 1.7);
    const drift = lifeFraction * lifeFraction;
    const wobble = Math.sin(this.elapsedSeconds * 1.3 + (this.puffWobblePhase[puff] ?? 0)) * radius * 0.6 * lifeFraction;
    const windDistance = this.options.riseHeight * windDriftDistancePerRise * drift;
    const trailDistance = (this.options.trailBehindDistance ?? 0) * this.trailFraction * lifeFraction;

    puffPosition.set(
      vent[0] + windInModelSpace.x * windDistance + (this.puffSideways[puff * 2] ?? 0) * radius * lifeFraction + wobble,
      vent[1] + this.options.riseHeight * risen,
      vent[2] + windInModelSpace.z * windDistance + (this.puffSideways[puff * 2 + 1] ?? 0) * radius * lifeFraction - trailDistance,
    );
    const swell = 0.55 + 0.85 * lifeFraction;
    const fadeIn = MathUtils.smoothstep(lifeFraction, 0, 0.06);
    const fadeOut = 1 - MathUtils.smoothstep(lifeFraction, 0.55, 1);
    const size = radius * swell * fadeIn * fadeOut;
    puffRotation.identity();
    this.mesh.setMatrixAt(puff, puffMatrix.compose(puffPosition, puffRotation, puffScale.set(size, size * 0.9, size)));
    this.mesh.setColorAt(puff, puffColour.copy(this.options.colour).lerp(this.options.fadeColour, lifeFraction));
  }

  private lifeFractionOf(puff: number): number {
    const cycles = this.elapsedSeconds / this.options.lifetimeSeconds + this.startOffsetOf(puff);
    return cycles - Math.floor(cycles);
  }

  /** Puffs of one vent are spaced evenly through the lifetime, so the column stays continuous. */
  private startOffsetOf(puff: number): number {
    return (puff % this.puffsPerVent) / this.puffsPerVent + Math.floor(puff / this.puffsPerVent) * 0.37;
  }

  /** The wind blows the same way in the world however the model is turned. */
  private findWindInModelSpace(): void {
    const model = this.mesh.parent;
    if (model === null) {
      windInModelSpace.copy(windDriftDirection);
      return;
    }
    model.getWorldQuaternion(modelWorldRotation);
    windInModelSpace.copy(windDriftDirection).applyQuaternion(modelWorldRotation.invert());
  }

  private giveEachPuffItsOwnCharacter(): void {
    for (let puff = 0; puff < this.puffCount; puff += 1) {
      // Golden-ratio steps spread values evenly without a random source.
      const spread = (puff * 0.618034) % 1;
      this.puffWobblePhase[puff] = spread * Math.PI * 2;
      this.puffSideways[puff * 2] = Math.cos(spread * 11) * 0.9;
      this.puffSideways[puff * 2 + 1] = Math.sin(spread * 11) * 0.9;
      this.puffSize[puff] = 0.8 + 0.4 * ((puff * 0.414214) % 1);
    }
  }

  private hideAllPuffs(): void {
    puffMatrix.makeScale(0, 0, 0);
    for (let puff = 0; puff < this.puffCount; puff += 1) {
      this.mesh.setMatrixAt(puff, puffMatrix);
      this.mesh.setColorAt(puff, this.options.colour);
    }
    this.mesh.visible = false;
  }

  private boundingSphereAroundPlume(): Sphere {
    const centre = new Vector3();
    for (const [x, y, z] of this.options.vents) centre.add(new Vector3(x, y, z));
    centre.divideScalar(Math.max(1, this.options.vents.length));
    centre.y += this.options.riseHeight / 2;
    const reach = this.options.riseHeight + (this.options.trailBehindDistance ?? 0) + this.options.puffRadius * 2 + 0.5;
    return new Sphere(centre, reach);
  }
}
