// Railway stations as the world draws them: a stone platform beside the
// track with a cream coping edge, long enough for the trains that call (a
// train stops with its front at the station tile's centre, so the platform
// reaches back the way trains come from), and on the station tile a small
// shelter: iron columns under a copper roof, a timber back wall with a
// bench, a brass gas lamp and a name board.

import { Vector3 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { describeLayout, type Railway } from '../../../simulation/railway';
import { tileKeyOf, type DrawnTrackPiece } from './drawnTrackPieces';
import { pointAlongRun, railRunsOf, type RailPoint, type RailRun } from './railRuns';
import type { TrackBuilders } from './trackBedGeometry';
import { trackColours } from './trackDimensions';

export interface StationPlatform {
  /** The tiles the platform runs along, the station tile among them. */
  readonly tiles: readonly TileCoordinate[];
  readonly stationTile: TileCoordinate;
  /** Horizontal unit vector pointing from the track to the platform. */
  readonly sideX: number;
  readonly sideZ: number;
}

/** A platform reaches at most this many tiles back from the station tile, about a locomotive and two wagons. */
const tilesBackForTrains = 2;
const platformEdgeOffset = 0.17;
const platformBackOffset = 0.43;
const platformTopAboveFormation = 0.13;
const shelterRoofHeight = 0.3;

/** Where each station's platform runs and which side of the track it stands. */
export function stationPlatformsOf(railway: Railway, pieces: readonly DrawnTrackPiece[]): StationPlatform[] {
  const layout = describeLayout(railway);
  const pieceByKey = new Map(pieces.map((piece) => [tileKeyOf(piece.tile), piece]));
  const canCarryPlatform = (tile: TileCoordinate) => {
    const piece = pieceByKey.get(tileKeyOf(tile));
    return piece !== undefined && (piece.shape === 'straight' || piece.shape === 'bufferStop') && !piece.isBridge && !piece.hasLevelCrossing && !piece.isStation;
  };
  return Object.values(railway.stations).map((station) => {
    const place = layout.placeByKey.get(tileKeyOf(station.tile));
    const lineTiles = place?.line === 'branch'
      ? [railway.branches[place.branchId]?.junctionTile, ...(railway.branches[place.branchId]?.tiles.map((track) => track.tile) ?? [])]
      : railway.mainLine.tiles.map((track) => track.tile);
    const index = place?.index ?? 0;
    const tiles = platformTiles(lineTiles.filter((tile): tile is TileCoordinate => tile !== undefined), place?.line === 'branch' ? index + 1 : index, railway, place?.line === 'main', canCarryPlatform);
    const side = platformSide(station.tile, tiles, (tile) => layout.trackTileByKey.has(tileKeyOf(tile)));
    return { tiles, stationTile: station.tile, sideX: side.x, sideZ: side.z };
  });
}

/**
 * On a loop trains always come from one way, so the platform reaches back
 * that way; on an open line or a branch they come from both, so it reaches
 * one tile each way.
 */
function platformTiles(
  lineTiles: readonly TileCoordinate[],
  stationIndex: number,
  railway: Railway,
  isMainLine: boolean,
  canCarryPlatform: (tile: TileCoordinate) => boolean,
): TileCoordinate[] {
  const station = lineTiles[stationIndex];
  if (station === undefined) {
    return [];
  }
  const isLoop = isMainLine && railway.mainLine.isLoop;
  const tileAt = (index: number) => lineTiles[isLoop ? (index + lineTiles.length) % lineTiles.length : index];
  const reachBack = (step: number, most: number) => {
    const reached: TileCoordinate[] = [];
    for (let distance = 1; distance <= most; distance += 1) {
      const tile = tileAt(stationIndex + step * distance);
      if (tile === undefined || !canCarryPlatform(tile)) {
        break;
      }
      reached.push(tile);
    }
    return reached;
  };
  if (isLoop) {
    const upstreamStep = railway.mainLineDirection === 'alongTileOrder' ? -1 : 1;
    return [station, ...reachBack(upstreamStep, tilesBackForTrains)];
  }
  return [...reachBack(-1, 1).reverse(), station, ...reachBack(1, 1)];
}

/** The side with no other track beside the platform, preferring south and east so shelters face the usual view. */
function platformSide(stationTile: TileCoordinate, tiles: readonly TileCoordinate[], hasTrack: (tile: TileCoordinate) => boolean): { x: number; z: number } {
  const first = tiles[0] ?? stationTile;
  const last = tiles[tiles.length - 1] ?? stationTile;
  const runsAlongColumns = first.column === last.column && first.row !== last.row;
  const candidates = runsAlongColumns ? [{ x: 1, z: 0 }, { x: -1, z: 0 }] : [{ x: 0, z: 1 }, { x: 0, z: -1 }];
  const isClear = (side: { x: number; z: number }) => tiles.every((tile) => !hasTrack({ column: tile.column + side.x, row: tile.row + side.z }));
  return candidates.find(isClear) ?? candidates[0] ?? { x: 0, z: 1 };
}

export function addStationPlatform(
  builders: TrackBuilders,
  platform: StationPlatform,
  pieceAt: (tile: TileCoordinate) => DrawnTrackPiece | undefined,
  groundHeightAt: (x: number, z: number) => number,
): void {
  platform.tiles.forEach((tile, index) => {
    const piece = pieceAt(tile);
    const run = piece === undefined ? undefined : railRunsOf(piece)[0];
    if (run === undefined) {
      return;
    }
    const isFirst = index === 0;
    const isLast = index === platform.tiles.length - 1;
    addPlatformStretch(builders, run, platform, isFirst, isLast, groundHeightAt);
  });
  const stationPiece = pieceAt(platform.stationTile);
  const stationRun = stationPiece === undefined ? undefined : railRunsOf(stationPiece)[0];
  if (stationRun !== undefined) {
    addShelter(builders, pointAlongRun(stationRun, 0.5), platform);
  }
}

function besideTrack(point: RailPoint, platform: StationPlatform, offset: number, height: number, along = 0): Vector3 {
  return new Vector3(
    point.x + platform.sideX * offset + point.headingX * along,
    point.height + height,
    point.z + platform.sideZ * offset + point.headingZ * along,
  );
}

function addPlatformStretch(
  builders: TrackBuilders,
  run: RailRun,
  platform: StationPlatform,
  isFirstTile: boolean,
  isLastTile: boolean,
  groundHeightAt: (x: number, z: number) => number,
): void {
  // Platform ends taper off a little short of the tile edge.
  const startFraction = isFirstTile && platform.tiles.length > 1 ? 0.08 : 0;
  const endFraction = isLastTile && platform.tiles.length > 1 ? 0.92 : 1;
  const start = pointAlongRun(run, startFraction);
  const end = pointAlongRun(run, endFraction);
  const corner = (point: RailPoint, offset: number, height: number) => besideTrack(point, platform, offset, height);
  const footHeight = (point: RailPoint, offset: number) => {
    const at = corner(point, offset, 0);
    return Math.min(groundHeightAt(at.x, at.z), point.height) - 0.06 - point.height;
  };
  const top = platformTopAboveFormation;
  const bottom = [corner(start, platformEdgeOffset, footHeight(start, platformEdgeOffset)), corner(end, platformEdgeOffset, footHeight(end, platformEdgeOffset)), corner(end, platformBackOffset, footHeight(end, platformBackOffset)), corner(start, platformBackOffset, footHeight(start, platformBackOffset))] as const;
  const upper = [corner(start, platformEdgeOffset, top), corner(end, platformEdgeOffset, top), corner(end, platformBackOffset, top), corner(start, platformBackOffset, top)] as const;
  builders.matte.addCuboid(bottom, upper, trackColours.stone);
  const coping = [corner(start, platformEdgeOffset - 0.012, top), corner(end, platformEdgeOffset - 0.012, top), corner(end, platformEdgeOffset + 0.035, top), corner(start, platformEdgeOffset + 0.035, top)] as const;
  const copingTop = [corner(start, platformEdgeOffset - 0.012, top + 0.008), corner(end, platformEdgeOffset - 0.012, top + 0.008), corner(end, platformEdgeOffset + 0.035, top + 0.008), corner(start, platformEdgeOffset + 0.035, top + 0.008)] as const;
  builders.matte.addCuboid(coping, copingTop, trackColours.cream);
}

function addShelter(builders: TrackBuilders, middle: RailPoint, platform: StationPlatform): void {
  const floor = platformTopAboveFormation;
  const front = 0.25;
  const back = 0.41;
  const halfLength = 0.17;
  const heading = new Vector3(middle.headingX, 0, middle.headingZ);
  for (const along of [-halfLength + 0.02, halfLength - 0.02]) {
    builders.metal.addBeam(besideTrack(middle, platform, front, floor, along), besideTrack(middle, platform, front, shelterRoofHeight, along), 0.016, trackColours.patina);
  }
  // Back wall of boards, with a bench in front of it.
  const wallMiddle = besideTrack(middle, platform, back, (floor + shelterRoofHeight) / 2);
  builders.matte.addBox(wallMiddle.clone().add(new Vector3(0, -(shelterRoofHeight - floor) / 2, 0)), heading, halfLength * 2, 0.025, shelterRoofHeight - floor, trackColours.deck);
  builders.matte.addBox(besideTrack(middle, platform, back - 0.05, floor + 0.035), heading, halfLength * 1.4, 0.06, 0.015, trackColours.sleeper);
  // A copper roof pitched down towards the track.
  const eaves = shelterRoofHeight;
  const ridge = shelterRoofHeight + 0.06;
  const roofCorner = (along: number, offset: number, height: number) => besideTrack(middle, platform, offset, height, along);
  const overhang = 0.04;
  builders.metal.addQuad(roofCorner(-halfLength - overhang, front - overhang, eaves), roofCorner(halfLength + overhang, front - overhang, eaves), roofCorner(halfLength + overhang, back + 0.02, ridge), roofCorner(-halfLength - overhang, back + 0.02, ridge), trackColours.copper);
  builders.metal.addBox(roofCorner(0, back + 0.02, ridge), heading, halfLength * 2 + overhang * 2, 0.025, 0.02, trackColours.brass);
  // A brass gas lamp at the far end and a name board at the near end.
  const lampFoot = besideTrack(middle, platform, 0.33, floor, halfLength + 0.13);
  builders.metal.addBeam(lampFoot, lampFoot.clone().add(new Vector3(0, 0.26, 0)), 0.012, trackColours.brass);
  builders.matte.addBox(lampFoot.clone().add(new Vector3(0, 0.25, 0)), heading, 0.035, 0.035, 0.04, trackColours.cream);
  for (const along of [-halfLength - 0.2, -halfLength - 0.08]) {
    builders.metal.addBeam(besideTrack(middle, platform, 0.36, floor, along), besideTrack(middle, platform, 0.36, floor + 0.17, along), 0.01, trackColours.girder);
  }
  builders.matte.addBox(besideTrack(middle, platform, 0.36, floor + 0.13, -halfLength - 0.14), heading, 0.16, 0.012, 0.06, trackColours.patina);
  builders.matte.addBox(besideTrack(middle, platform, 0.355, floor + 0.135, -halfLength - 0.14), heading, 0.13, 0.012, 0.035, trackColours.cream);
}
