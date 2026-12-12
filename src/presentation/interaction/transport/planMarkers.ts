// The signs drawn over a planned stretch of track or road: a brass chevron
// at every change of level pointing uphill (two chevrons for a climb of two
// levels), and an amber cross on a post where the route stops short of the
// finger (the tag beside the finger says why). They show through hills and
// buildings, so the player never loses them.

import { Color, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { heightOfLevel } from '../../world/levelHeights';

const chevronColour = new Color('#ffd23a');
const chevronShadeColour = new Color('#f0a81e');
const stopColour = new Color('#ffb02e');
const stopPostColour = new Color('#5e3b22');
const chevronAboveRails = 0.4;
const chevronArmLength = 0.24;
const chevronArmWidth = 0.075;
const chevronSpacing = 0.16;
const crossAboveGround = 0.55;
const crossArmLength = 0.34;

export interface LevelChange {
  /** The edge between two tiles of the route, where the chevron stands. */
  readonly from: TileCoordinate;
  readonly to: TileCoordinate;
  readonly fromLevel: number;
  readonly toLevel: number;
}

export class PlanMarkers {
  private readonly material = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  private mesh: Mesh | null = null;

  constructor(private readonly parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {}

  show(levelChanges: readonly LevelChange[], stopTile: TileCoordinate | null): void {
    this.clear();
    const builder = new FlatMeshBuilder();
    for (const change of levelChanges) {
      addChevrons(builder, change);
    }
    if (stopTile !== null) {
      this.addStopCross(builder, stopTile);
    }
    if (builder.isEmpty) {
      return;
    }
    this.mesh = new Mesh(builder.build(), this.material);
    this.mesh.name = 'plan markers';
    this.mesh.renderOrder = 12;
    this.mesh.frustumCulled = false;
    this.parent.add(this.mesh);
  }

  clear(): void {
    if (this.mesh !== null) {
      this.parent.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
  }

  dispose(): void {
    this.clear();
    this.material.dispose();
  }

  private addStopCross(builder: FlatMeshBuilder, tile: TileCoordinate): void {
    const ground = Math.max(this.groundHeightAt(tile.column, tile.row), 0);
    const centre = new Vector3(tile.column, ground + crossAboveGround, tile.row);
    builder.addBeam(new Vector3(tile.column, ground, tile.row), centre.clone().setY(centre.y - 0.12), 0.035, stopPostColour);
    const half = crossArmLength / 2;
    for (const sign of [-1, 1]) {
      builder.addBeam(centre.clone().add(new Vector3(-half, sign * half, 0)), centre.clone().add(new Vector3(half, -sign * half, 0)), 0.07, stopColour);
      builder.addBeam(centre.clone().add(new Vector3(0, sign * half, -half)), centre.clone().add(new Vector3(0, -sign * half, half)), 0.07, stopColour);
    }
  }
}

/** Chevrons lying over the edge between two tiles, pointing from the lower tile to the higher. */
function addChevrons(builder: FlatMeshBuilder, change: LevelChange): void {
  const climb = change.toLevel - change.fromLevel;
  if (climb === 0) {
    return;
  }
  const uphill = new Vector3(change.to.column - change.from.column, 0, change.to.row - change.from.row).normalize().multiplyScalar(Math.sign(climb));
  const sideways = new Vector3(-uphill.z, 0, uphill.x);
  const height = (heightOfLevel(change.fromLevel) + heightOfLevel(change.toLevel)) / 2 + chevronAboveRails;
  const middle = new Vector3((change.from.column + change.to.column) / 2, height, (change.from.row + change.to.row) / 2);
  const count = Math.min(Math.abs(climb), 2);
  for (let chevron = 0; chevron < count; chevron += 1) {
    const tip = middle.clone().addScaledVector(uphill, (chevron - (count - 1) / 2) * chevronSpacing + chevronArmLength * 0.35);
    for (const side of [-1, 1]) {
      const end = tip.clone().addScaledVector(uphill, -chevronArmLength * 0.7).addScaledVector(sideways, side * chevronArmLength * 0.7);
      addFlatArm(builder, tip, end, side > 0 ? chevronColour : chevronShadeColour);
    }
  }
}

/** A flat strip from one point to another, lying level, seen from above. */
function addFlatArm(builder: FlatMeshBuilder, from: Vector3, to: Vector3, colour: Color): void {
  const along = to.clone().sub(from).normalize();
  const across = new Vector3(-along.z, 0, along.x).multiplyScalar(chevronArmWidth / 2);
  builder.addQuad(from.clone().sub(across), to.clone().sub(across), to.clone().add(across), from.clone().add(across), colour);
  builder.addQuad(from.clone().add(across), to.clone().add(across), to.clone().sub(across), from.clone().sub(across), colour);
}
