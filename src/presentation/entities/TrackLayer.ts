// Keeps a 3D railway for every track segment in the GameState: builds the
// track when a line is laid or extended and removes it when a line goes.

import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import type { GameState, TrackSegment, TrackSegmentId } from '../../simulation';
import { buildTrackGeometries, type TerminusExtensions } from './trackGeometry';

/** Ground is averaged over this radius so the rails ride smoothly over bumps. */
const bedSmoothingRadiusTiles = 0.35;
/** The bed sits this far above the averaged ground, with sea level as its floor. */
const bedClearance = 0.015;
const lowestBedHeight = 0.04;
/** Crossing segments are lifted by different hairs so their ballast never flickers. */
const crossingLiftStep = 0.004;
const crossingLiftVariants = 3;

/** Height of the track bed at a point: the ground smoothed over the track's width. */
export function createTrackBedHeight(groundHeightAt: (x: number, z: number) => number): (x: number, z: number) => number {
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  return (x, z) => {
    let total = 0;
    for (const [offsetX, offsetZ] of offsets) {
      total += groundHeightAt(x + offsetX * bedSmoothingRadiusTiles, z + offsetZ * bedSmoothingRadiusTiles);
    }
    return Math.max(total / offsets.length + bedClearance, lowestBedHeight);
  };
}

/** At a line's end stops the rails run on to the far end of the platform. */
export const terminusRunOnTiles = 0.42;

interface DrawnSegment {
  /** Changes when the segment's ends become or stop being the line's end stops. */
  readonly shapeKey: string;
  readonly group: Group;
  readonly dispose: () => void;
}

export class TrackLayer {
  readonly object = new Group();
  private readonly drawn = new Map<TrackSegmentId, DrawnSegment>();
  private readonly bedMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  private readonly railMaterial = new MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.75, roughness: 0.35, side: DoubleSide });

  constructor(
    private readonly bedHeightAt: (x: number, z: number) => number,
    private readonly groundHeightAt: (x: number, z: number) => number,
  ) {
    this.object.name = 'track';
  }

  /** Adds track for new segments and removes track whose segment is gone. */
  synchronise(state: GameState): void {
    for (const [segmentId, drawnSegment] of this.drawn) {
      const segment = state.trackSegments[segmentId];
      if (segment === undefined || shapeKeyOf(terminusExtensionsOf(state, segment)) !== drawnSegment.shapeKey) {
        this.object.remove(drawnSegment.group);
        drawnSegment.dispose();
        this.drawn.delete(segmentId);
      }
    }
    Object.values(state.trackSegments).forEach((segment, index) => {
      if (!this.drawn.has(segment.id)) {
        this.drawn.set(segment.id, this.drawSegment(segment, index, terminusExtensionsOf(state, segment)));
      }
    });
  }

  dispose(): void {
    this.drawn.forEach((drawnSegment) => drawnSegment.dispose());
    this.drawn.clear();
    this.bedMaterial.dispose();
    this.railMaterial.dispose();
  }

  private drawSegment(segment: TrackSegment, index: number, extensions: TerminusExtensions): DrawnSegment {
    const lift = (index % crossingLiftVariants) * crossingLiftStep;
    const geometries = buildTrackGeometries(segment.tiles, this.bedHeightAt, this.groundHeightAt, lift, extensions);
    const bed = new Mesh(geometries.bed, this.bedMaterial);
    const rails = new Mesh(geometries.rails, this.railMaterial);
    bed.receiveShadow = true;
    bed.castShadow = true;
    rails.castShadow = true;
    rails.receiveShadow = true;
    const group = new Group();
    group.name = `track ${segment.id}`;
    group.add(bed, rails);
    this.object.add(group);
    return {
      shapeKey: shapeKeyOf(extensions),
      group,
      dispose: () => {
        geometries.bed.dispose();
        geometries.rails.dispose();
      },
    };
  }
}

function terminusExtensionsOf(state: GameState, segment: TrackSegment): TerminusExtensions {
  const stops = state.trainLines[segment.trainLineId]?.stopStationIds ?? [];
  return {
    atStartTiles: segment.fromStationId === stops[0] ? terminusRunOnTiles : 0,
    atEndTiles: segment.toStationId === stops[stops.length - 1] ? terminusRunOnTiles : 0,
  };
}

function shapeKeyOf(extensions: TerminusExtensions): string {
  return `${extensions.atStartTiles}:${extensions.atEndTiles}`;
}
