// The shape of the rails inside a tile, for placing cars on curved track.
// Rails run from the middle of the edge a train enters by to the middle of
// the edge it leaves by: a straight line across the tile, or on a curve a
// quarter circle of radius half a tile around the corner between those two
// edges. A position inside a tile is given as `along`, from −0.5 at the entry
// edge through 0 (the middle of the piece) to +0.5 at the exit edge.

import type { WorldPosition } from '../world/worldState';
import type { TileCoordinate } from '../world/worldState';

/** A point on the rails and the direction of travel there, as a unit vector on the map. */
export interface RailPoint {
  readonly position: WorldPosition;
  readonly heading: { readonly column: number; readonly row: number };
}

/**
 * `entryFrom` and `exitTo` are the neighbouring tiles the rails come from and
 * lead to; either may be null at the end of the track, where the rails run
 * straight.
 */
export function railPointInTile(
  tile: TileCoordinate,
  entryFrom: TileCoordinate | null,
  exitTo: TileCoordinate | null,
  along: number,
): RailPoint {
  const exitStep = stepTowards(tile, exitTo) ?? reversed(stepTowards(tile, entryFrom)) ?? { column: 0, row: 1 };
  const entryStep = stepTowards(tile, entryFrom) ?? { column: 0 - exitStep.column, row: 0 - exitStep.row };
  const isStraight = entryStep.column === -exitStep.column && entryStep.row === -exitStep.row;
  if (isStraight) {
    return {
      position: { column: tile.column + exitStep.column * along, row: tile.row + exitStep.row * along },
      heading: { column: exitStep.column, row: exitStep.row },
    };
  }
  return pointOnQuarterCircle(tile, entryStep, exitStep, along);
}

function pointOnQuarterCircle(
  tile: TileCoordinate,
  entryStep: TileCoordinate,
  exitStep: TileCoordinate,
  along: number,
): RailPoint {
  const radius = 0.5;
  const corner = { column: tile.column + (entryStep.column + exitStep.column) * radius, row: tile.row + (entryStep.row + exitStep.row) * radius };
  const entryAngle = Math.atan2(entryStep.row * radius + tile.row - corner.row, entryStep.column * radius + tile.column - corner.column);
  const exitAngle = Math.atan2(exitStep.row * radius + tile.row - corner.row, exitStep.column * radius + tile.column - corner.column);
  const turn = Math.atan2(Math.sin(exitAngle - entryAngle), Math.cos(exitAngle - entryAngle));
  const angle = entryAngle + turn * (along + 0.5);
  const turnSign = Math.sign(turn);
  return {
    position: { column: corner.column + radius * Math.cos(angle), row: corner.row + radius * Math.sin(angle) },
    heading: { column: -Math.sin(angle) * turnSign, row: Math.cos(angle) * turnSign },
  };
}

function stepTowards(tile: TileCoordinate, neighbour: TileCoordinate | null): TileCoordinate | null {
  return neighbour === null ? null : { column: neighbour.column - tile.column, row: neighbour.row - tile.row };
}

function reversed(step: TileCoordinate | null): TileCoordinate | null {
  return step === null ? null : { column: 0 - step.column, row: 0 - step.row };
}
