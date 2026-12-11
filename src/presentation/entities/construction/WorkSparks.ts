// The little signs of work on a building site: a spray of bright sparks
// where a hammer lands, and a soft puff of sawdust where a plank is set down.
// Every spark and mote is an instance of one tiny faceted ball from a fixed
// pool, so all of them together are one draw call and nothing is allocated
// while they fly.

import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { palette } from '../../models/materials';

const poolSize = 96;
const sparksPerStrike = 5;
const motesPerPuff = 6;
const sparkLifeSeconds = 0.35;
const moteLifeSeconds = 0.9;
const sparkRadiusTiles = 0.006;
const moteRadiusTiles = 0.014;
const gravityTilesPerSecondSquared = 1.6;
const sparkColour = palette.gaslight.clone().multiplyScalar(1.6);
const moteColour = new Color('#d9c9a3');

interface Particle {
  readonly position: Vector3;
  readonly velocity: Vector3;
  ageSeconds: number;
  lifeSeconds: number;
  isSpark: boolean;
}

export class WorkSparks {
  readonly mesh: InstancedMesh;
  private readonly geometry = new IcosahedronGeometry(1, 0);
  private readonly material = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  private readonly particles: Particle[] = [];
  private nextParticle = 0;
  /** Varies each burst without Math.random, so screenshots repeat exactly. */
  private burstNumber = 0;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly noTurn = new Quaternion();

  constructor() {
    this.mesh = new InstancedMesh(this.geometry, this.material, poolSize);
    this.mesh.name = 'work sparks';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    for (let index = 0; index < poolSize; index += 1) {
      this.particles.push({ position: new Vector3(), velocity: new Vector3(), ageSeconds: 1, lifeSeconds: 0, isSpark: true });
      this.mesh.setColorAt(index, sparkColour);
    }
  }

  /** Sparks fly up and out from where a hammer struck. */
  strikeAt(x: number, y: number, z: number): void {
    this.burstNumber += 1;
    for (let spark = 0; spark < sparksPerStrike; spark += 1) {
      const angle = (spark / sparksPerStrike + this.burstNumber * 0.37) * Math.PI * 2;
      const speed = 0.25 + 0.15 * wobble(this.burstNumber, spark);
      this.launch(x, y, z, Math.cos(angle) * speed, 0.35 + 0.2 * wobble(spark, this.burstNumber), Math.sin(angle) * speed, sparkLifeSeconds, true);
    }
  }

  /** A soft puff of sawdust where something was set down on the ground. */
  puffAt(x: number, y: number, z: number): void {
    this.burstNumber += 1;
    for (let mote = 0; mote < motesPerPuff; mote += 1) {
      const angle = (mote / motesPerPuff + this.burstNumber * 0.21) * Math.PI * 2;
      this.launch(x, y, z, Math.cos(angle) * 0.09, 0.05 + 0.03 * wobble(mote, this.burstNumber), Math.sin(angle) * 0.09, moteLifeSeconds, false);
    }
  }

  advance(deltaSeconds: number): void {
    let shown = 0;
    for (const particle of this.particles) {
      particle.ageSeconds += deltaSeconds;
      if (particle.ageSeconds >= particle.lifeSeconds) {
        continue;
      }
      const life = particle.ageSeconds / particle.lifeSeconds;
      if (particle.isSpark) {
        particle.velocity.y -= gravityTilesPerSecondSquared * deltaSeconds;
      } else {
        particle.velocity.multiplyScalar(1 - Math.min(deltaSeconds * 2.5, 1));
      }
      particle.position.addScaledVector(particle.velocity, deltaSeconds);
      const size = particle.isSpark ? sparkRadiusTiles * (1 - life) : moteRadiusTiles * Math.sin(Math.PI * Math.sqrt(life));
      this.matrix.compose(particle.position, this.noTurn, this.scale.setScalar(size));
      this.mesh.setMatrixAt(shown, this.matrix);
      this.mesh.setColorAt(shown, particle.isSpark ? sparkColour : moteColour);
      shown += 1;
    }
    this.mesh.count = shown;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  private launch(x: number, y: number, z: number, velocityX: number, velocityY: number, velocityZ: number, lifeSeconds: number, isSpark: boolean): void {
    const particle = this.particles[this.nextParticle];
    this.nextParticle = (this.nextParticle + 1) % poolSize;
    if (particle === undefined) {
      return;
    }
    particle.position.set(x, y, z);
    particle.velocity.set(velocityX, velocityY, velocityZ);
    particle.ageSeconds = 0;
    particle.lifeSeconds = lifeSeconds;
    particle.isSpark = isSpark;
  }
}

/** A repeatable fraction in [0, 1) from two whole numbers. */
function wobble(first: number, second: number): number {
  const mixed = Math.sin(first * 12.9898 + second * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
}
