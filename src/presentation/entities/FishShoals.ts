// The fish off every fishery: silver backs circling just under the surface
// of the water its nets reach. How many swim on a tile follows what the tile
// still holds, so an overfished bay is seen to empty and to fill again. One
// instanced mesh draws them all.

import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { GameData } from '../../game-data';
import { groundHarvestedBy, isUnderConstruction, shareOfFullOnTile, workedTilesOf, type GameState } from '../../simulation';
import { palette } from '../models/materials';
import { createFishGeometry } from '../models/parts/fish';
import { hashToFraction } from '../world/seededNoise';

const mostFishPerTile = 3;
/** Enough for a dozen fisheries with every tile full. */
const mostFishDrawn = 900;
const fishLength = 0.17;
/** Their backs just break the surface, where the sea's own shading still shows them. */
const swimmingHeight = 0.004;
/** Tiles are looked over again this often; fish swim every frame. */
const secondsBetweenCounts = 0.5;
const circlingRadiansPerSecond = 0.55;
const shoalColour = palette.seaDeep.clone().lerp(palette.fishSilver, 0.3);

interface SwimmingFish {
  readonly centreX: number;
  readonly centreZ: number;
  readonly radius: number;
  readonly startAngle: number;
  /** Some circle one way, some the other. */
  readonly direction: 1 | -1;
}

export class FishShoals {
  readonly object: InstancedMesh;
  private readonly material = new MeshStandardMaterial({ color: shoalColour, roughness: 0.35, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.75, depthWrite: false });
  private fish: SwimmingFish[] = [];
  private secondsUntilCount = 0;
  private elapsedSeconds = 0;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly heading = new Quaternion();
  private readonly turn = new Euler();
  private readonly size = new Vector3(1, 1, 1);

  constructor() {
    this.object = new InstancedMesh(createFishGeometry(fishLength), this.material, mostFishDrawn);
    this.object.name = 'fish shoals';
    this.object.instanceMatrix.setUsage(DynamicDrawUsage);
    this.object.count = 0;
    this.object.frustumCulled = false;
    // Drawn over the sea, whose surface would otherwise hide them.
    this.object.renderOrder = 2;
  }

  update(state: GameState, data: GameData, deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    this.secondsUntilCount -= deltaSeconds;
    if (this.secondsUntilCount <= 0) {
      this.secondsUntilCount = secondsBetweenCounts;
      this.fish = fishInReachOfNets(state, data);
    }
    this.fish.forEach((fish, index) => this.placeFish(fish, index));
    this.object.count = this.fish.length;
    this.object.instanceMatrix.needsUpdate = this.fish.length > 0;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.material.dispose();
    this.object.dispose();
  }

  private placeFish(fish: SwimmingFish, index: number): void {
    const angle = fish.startAngle + this.elapsedSeconds * circlingRadiansPerSecond * fish.direction;
    this.position.set(fish.centreX + Math.cos(angle) * fish.radius, swimmingHeight, fish.centreZ + Math.sin(angle) * fish.radius);
    // Nose along the way it swims: the circle's tangent.
    this.turn.set(0, -angle + (fish.direction === 1 ? 0 : Math.PI), 0);
    this.object.setMatrixAt(index, this.matrix.compose(this.position, this.heading.setFromEuler(this.turn), this.size));
  }
}

/** The fish to draw now, each tile once however many fisheries share it. */
function fishInReachOfNets(state: GameState, data: GameData): SwimmingFish[] {
  const shareByTile = new Map<number, number>();
  for (const building of Object.values(state.buildings)) {
    const ground = groundHarvestedBy(data, building.kind);
    if (ground === null || data.terrain[ground.terrain].isLand || isUnderConstruction(building)) {
      continue;
    }
    for (const { tileIndex } of workedTilesOf(state, ground, building)) {
      shareByTile.set(tileIndex, shareOfFullOnTile(state, ground, tileIndex));
    }
  }
  const fish = [...shareByTile].flatMap(([tileIndex, share]) =>
    Array.from({ length: Math.round(share * mostFishPerTile) }, (_, slot) => fishOnTile(state.map.widthTiles, tileIndex, slot)),
  );
  return fish.slice(0, mostFishDrawn);
}

/** Always the same fish for a tile and slot, so shoals do not jump about when they are counted again. */
function fishOnTile(mapWidthTiles: number, tileIndex: number, slot: number): SwimmingFish {
  const column = tileIndex % mapWidthTiles;
  const row = Math.floor(tileIndex / mapWidthTiles);
  const fraction = (draw: number) => hashToFraction(slot * 17 + 7001, column, row, draw);
  return {
    centreX: column + (fraction(1) - 0.5) * 0.5,
    centreZ: row + (fraction(2) - 0.5) * 0.5,
    radius: 0.12 + fraction(3) * 0.2,
    startAngle: fraction(4) * Math.PI * 2,
    direction: fraction(5) < 0.5 ? 1 : -1,
  };
}
