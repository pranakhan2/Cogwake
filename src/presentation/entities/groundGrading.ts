// What the ground must be graded to under everything built on it, so the
// terrain meets the track, roads and buildings exactly: a stroke along every
// rail run at the formation height the trains ride on (an embankment where
// the line crosses a dip, a shallow cutting where it passes through a rise),
// a stroke along every road at its level, and a flat pad under every
// building at its tile's level. Water is never graded; bridges stand in it.

import type { TileCoordinate } from '../../simulation';
import { heightLevelAt, type HeightField } from '../../simulation/terrain';
import type { LoopRailway } from '../../simulation/loopRailway';
import type { RoadNetwork, RoadTile } from '../../simulation/roads';
import type { TrackWork, RoadWork } from '../transportWorld';
import type { FormationPad, FormationStroke, GroundFormations } from '../world/groundFormations';
import { heightOfLevel } from '../world/levelHeights';
import { drawnDormantPiecesOf, drawnPiecesOfRailway, drawnPiecesOfRoute, tileKeyOf, type DrawnTrackPiece } from './railway/drawnTrackPieces';
import { pointAlongRun, railRunsOf } from './railway/railRuns';
import { formationCoreHalfWidthTiles, formationShoulderWidthTiles } from './railway/trackDimensions';

/** Points per tile along a stroke: close enough that the graded strip has no gaps. */
const strokePointsPerTile = 10;
const roadCoreHalfWidthTiles = 0.22;
const roadShoulderWidthTiles = 0.32;
const buildingPadHalfSizeTiles = 0.42;
const buildingPadShoulderTiles = 0.3;

export interface GradingSources {
  readonly heights: HeightField;
  readonly railways: readonly LoopRailway[];
  readonly trackWorks: readonly TrackWork[];
  readonly roads: RoadNetwork;
  readonly roadWorks: readonly RoadWork[];
  readonly buildingTiles: readonly TileCoordinate[];
}

export function groundFormationsFor(sources: GradingSources): GroundFormations {
  const strokes: FormationStroke[] = [];
  for (const piece of trackPiecesToGrade(sources)) {
    if (!piece.isBridge) {
      strokes.push(...railStrokesOf(piece));
    }
  }
  const roadTiles = [...Object.values(sources.roads.tilesByKey), ...sources.roadWorks.flatMap((work) => work.newTiles)];
  const roadByKey = new Map(roadTiles.map((road) => [tileKeyOf(road.tile), road]));
  for (const road of roadTiles) {
    if (!road.isBridge) {
      strokes.push(...roadStrokesOf(road, roadByKey));
    }
  }
  const pads: FormationPad[] = sources.buildingTiles.map((tile) => ({
    centreX: tile.column,
    centreZ: tile.row,
    halfSizeTiles: buildingPadHalfSizeTiles,
    shoulderWidthTiles: buildingPadShoulderTiles,
    height: heightOfLevel(heightLevelAt(sources.heights, tile)),
  }));
  return { strokes, pads };
}

/** Every tile of track drawn: in service, dormant and being laid. */
function trackPiecesToGrade(sources: GradingSources): DrawnTrackPiece[] {
  const laid = sources.railways.flatMap((railway) => [...drawnPiecesOfRailway(railway), ...drawnDormantPiecesOf(railway)]);
  const levelByKey = new Map(laid.map((piece) => [tileKeyOf(piece.tile), piece.railLevel]));
  const building = sources.trackWorks.flatMap((work) =>
    drawnPiecesOfRoute({ routeTiles: work.routeTiles, newTiles: work.newTiles, levelOutsideRoute: (tile) => levelByKey.get(tileKeyOf(tile)) ?? heightLevelAt(sources.heights, tile) }),
  );
  return [...laid, ...building];
}

function railStrokesOf(piece: DrawnTrackPiece): FormationStroke[] {
  return railRunsOf(piece).map((run) => {
    const pointCount = Math.max(2, Math.ceil(run.lengthTiles * strokePointsPerTile) + 1);
    const points = Array.from({ length: pointCount }, (_unused, index) => {
      const point = pointAlongRun(run, index / (pointCount - 1));
      return { x: point.x, z: point.z, height: point.height };
    });
    return { points, coreHalfWidthTiles: formationCoreHalfWidthTiles, shoulderWidthTiles: formationShoulderWidthTiles };
  });
}

/** From the tile centre out to each edge the road leaves by, sloping to meet the next tile's level. */
function roadStrokesOf(road: RoadTile, roadByKey: ReadonlyMap<string, RoadTile>): FormationStroke[] {
  const centreHeight = heightOfLevel(road.level);
  const steps = [
    { column: 0, row: -1 },
    { column: 1, row: 0 },
    { column: 0, row: 1 },
    { column: -1, row: 0 },
  ];
  const strokes: FormationStroke[] = [];
  for (const step of steps) {
    const neighbour = roadByKey.get(tileKeyOf({ column: road.tile.column + step.column, row: road.tile.row + step.row }));
    if (neighbour === undefined) {
      continue;
    }
    const edgeHeight = (centreHeight + heightOfLevel(neighbour.level)) / 2;
    const pointCount = strokePointsPerTile / 2 + 1;
    const points = Array.from({ length: pointCount }, (_unused, index) => {
      const fraction = (index / (pointCount - 1)) * 0.5;
      return { x: road.tile.column + step.column * fraction, z: road.tile.row + step.row * fraction, height: centreHeight + (edgeHeight - centreHeight) * fraction * 2 };
    });
    strokes.push({ points, coreHalfWidthTiles: roadCoreHalfWidthTiles, shoulderWidthTiles: roadShoulderWidthTiles });
  }
  if (strokes.length === 0) {
    strokes.push({ points: [{ x: road.tile.column, z: road.tile.row, height: centreHeight }], coreHalfWidthTiles: roadCoreHalfWidthTiles, shoulderWidthTiles: roadShoulderWidthTiles });
  }
  return strokes;
}
