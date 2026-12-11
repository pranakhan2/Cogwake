// The size of the scaffolding around a building, measured from the
// building's own model, so one generic scaffold fits every kind: it wraps the
// model's footprint (kept within its tile) and climbs to the height of its
// walls and roof, though not up the full length of a tall smokestack.

import { Box3, InstancedMesh, Matrix4, Mesh, type Object3D } from 'three';

export interface ScaffoldFrame {
  /** The scaffold's poles stand on this rectangle, in model space. */
  readonly left: number;
  readonly right: number;
  readonly back: number;
  readonly front: number;
  /** Height of the top guard rail. */
  readonly height: number;
  /** Heights of the plank decks builders stand on, lowest first. */
  readonly deckHeights: readonly number[];
  /** Height of the whole model, chimneys included: how far the reveal must climb. */
  readonly buildingHeight: number;
}

/** Poles stand just clear of the model's walls. */
const clearanceTiles = 0.035;
/** Scaffolding stays inside the building's tile. */
const halfTileReach = 0.47;
const headroomAboveRoofTiles = 0.04;
/** Smokestacks and chimneys climb past this on their own; the scaffold stops here. */
const tallestScaffoldTiles = 1.0;
const lowestScaffoldTiles = 0.22;
/** About how far apart the decks are; a worker is 0.15 tall. */
const deckSpacingTiles = 0.22;

const relativeMatrix = new Matrix4();
const inverseRootMatrix = new Matrix4();
const partBox = new Box3();

export function measureScaffoldFrame(model: Object3D): ScaffoldFrame {
  const bounds = boundsInModelSpace(model);
  const height = Math.min(Math.max(bounds.max.y + headroomAboveRoofTiles, lowestScaffoldTiles), tallestScaffoldTiles);
  const keepInTile = (value: number) => Math.min(Math.max(value, -halfTileReach), halfTileReach);
  return {
    left: keepInTile(bounds.min.x - clearanceTiles),
    right: keepInTile(bounds.max.x + clearanceTiles),
    back: keepInTile(bounds.min.z - clearanceTiles),
    front: keepInTile(bounds.max.z + clearanceTiles),
    height,
    deckHeights: deckHeightsFor(height),
    buildingHeight: Math.max(bounds.max.y, 0),
  };
}

/** Evenly spaced decks, the top one a guard rail's height below the top. */
function deckHeightsFor(height: number): number[] {
  const topDeck = height - headroomAboveRoofTiles;
  const deckCount = Math.max(1, Math.round(topDeck / deckSpacingTiles));
  return Array.from({ length: deckCount }, (_, index) => (topDeck * (index + 1)) / deckCount);
}

/**
 * The box around the model's solid parts. Smoke plumes and other instanced
 * effects are left out: their puffs drift far beyond the building.
 */
function boundsInModelSpace(model: Object3D): Box3 {
  model.updateMatrixWorld(true);
  inverseRootMatrix.copy(model.matrixWorld).invert();
  const bounds = new Box3();
  model.traverse((part) => {
    if (!(part instanceof Mesh) || part instanceof InstancedMesh) {
      return;
    }
    if (part.geometry.boundingBox === null) {
      part.geometry.computeBoundingBox();
    }
    const geometryBox = part.geometry.boundingBox;
    if (geometryBox !== null) {
      relativeMatrix.multiplyMatrices(inverseRootMatrix, part.matrixWorld);
      bounds.union(partBox.copy(geometryBox).applyMatrix4(relativeMatrix));
    }
  });
  return bounds;
}

/** The same frame seen from the other side, for a site laid out from behind the building. */
export function halfTurnedFrame(frame: ScaffoldFrame): ScaffoldFrame {
  return { ...frame, left: -frame.right, right: -frame.left, back: -frame.front, front: -frame.back };
}
