// Where a drawn route starts and where it is aiming, after snapping the
// finger's start and end to what is there (docs/GAME_DESIGN.md section 8,
// "Drawing track and roads"):
// - on an island with no railway the route goes from where the finger began
//   (or the nearest free tile) to where it ended;
// - a drag that begins on or beside an end of the line, or the far end of a
//   branch, carries that end on;
// - a drag that begins elsewhere leaves the railway at the nearest place it
//   can (a line end, or a straight piece for a junction), the nearer the
//   better, so aiming at a curve branches off the nearest straight instead;
// - a drag drawn from open ground towards the railway is turned round;
// - a drag from one end of the open line to the other closes the loop;
// - aiming at other track the stretch may not join (it would make a second
//   loop) aims at the free tile beside it instead, and says so.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading } from '../routing/headingSearch';
import type { RouteStop } from '../routing/routeTypes';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { mainLineEnds, type RailwayLayout } from './railwayLayout';
import { arrivalHeadingsAt, attachmentsOf, type TrackAttachment } from './trackAttachments';
import type { TrackRouteGoals, TrackRouteStart } from './trackRouteProblem';
import { freeCell, indexOfTileIn } from '../routing/routeGrid';
import { type TrackRouteGrid } from './trackRouteGrid';
import { sameTile, tileKey } from './tileSteps';

export interface TrackRouteEnds {
  readonly starts: readonly TrackRouteStart[];
  readonly goals: TrackRouteGoals;
  /** The tile aimed at, after snapping. */
  readonly target: TileCoordinate;
  /** The finger's points in the order the route runs (turned round if the drag was). */
  readonly fingerFrom: TileCoordinate;
  readonly fingerThrough: readonly TileCoordinate[];
  /** Set when the drag aimed at track it may not join. */
  readonly cannotJoin: RouteStop | null;
}

/** A start further from the finger costs this much per tile, so the nearest place that can take the track wins. */
const snapHandicapPerTile = 3;

export function trackRouteEnds(
  layout: RailwayLayout | null,
  grid: TrackRouteGrid,
  from: TileCoordinate,
  through: readonly TileCoordinate[],
  to: TileCoordinate,
  settings: RailwaySettings,
): TrackRouteEnds {
  const reach = settings.routeDrawing.snapReachTiles;
  if (layout === null || layout.railway.mainLine.tiles.length === 0) {
    const start = freeTileNear(grid, from, reach);
    const starts = start === null ? [] : [{ tileIndex: start, heading: noHeading, cost: 0, firstHeadings: null }];
    return { ...aimAtFreeTile(grid, to, reach), starts, fingerFrom: from, fingerThrough: through, cannotJoin: null };
  }
  const nearTrack = (tile: TileCoordinate) => [...layout.trackTileByKey.values()].some((trackTile) => chebyshevDistanceTiles(trackTile.tile, tile) <= reach);
  const turnRound = !nearTrack(from) && nearTrack(to);
  const [start, end, points] = turnRound ? [to, from, [...through].reverse()] : [from, to, through];
  const attachments = attachmentsOf(layout);
  const ownEnd = lineEndBeside(attachments, start);
  const fingerFrom = start;
  const closing = ownEnd === null ? null : loopClosingEnd(layout, ownEnd, end, reach);
  if (ownEnd !== null && closing !== null) {
    const goalIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, closing);
    const goals = new Map(goalIndex === null ? [] : [[goalIndex, arrivalHeadingsAt(layout, closing)]]);
    return { starts: startsFrom(grid, [ownEnd], start), goals, target: closing, fingerFrom, fingerThrough: points, cannotJoin: null };
  }
  const starts = startsFrom(grid, ownEnd === null ? attachments : [ownEnd], start);
  // Drawn out in the open, the stretch comes from the nearest place on the railway and runs through where the finger began.
  const followed = nearTrack(start) ? points : [start, ...points];
  const aimsAtTrack = layout.trackTileByKey.has(tileKey(end));
  const cannotJoin: RouteStop | null = aimsAtTrack ? { reason: 'cannotJoinHere', tile: end } : null;
  return { ...aimAtFreeTile(grid, end, reach), starts, fingerFrom, fingerThrough: followed, cannotJoin };
}

/** The line end on or beside the tile, if there is one. */
function lineEndBeside(attachments: readonly TrackAttachment[], tile: TileCoordinate): TrackAttachment | null {
  return attachments.find((attachment) => attachment.kind === 'lineEnd' && chebyshevDistanceTiles(attachment.tile, tile) <= 1) ?? null;
}

/** The other end of the open main line, if the drag starts at one end and aims at the other. */
function loopClosingEnd(layout: RailwayLayout, ownEnd: TrackAttachment, aim: TileCoordinate, reach: number): TileCoordinate | null {
  const ends = mainLineEnds(layout.railway);
  if (ends.length !== 2 || !ends.some((end) => sameTile(end, ownEnd.tile))) {
    return null;
  }
  const other = ends.find((end) => !sameTile(end, ownEnd.tile));
  return other !== undefined && chebyshevDistanceTiles(other, aim) <= reach ? other : null;
}

function startsFrom(grid: TrackRouteGrid, attachments: readonly TrackAttachment[], finger: TileCoordinate): TrackRouteStart[] {
  return attachments
    .map((attachment) => {
      const tileIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, attachment.tile);
      const handicap = attachments.length === 1 ? 0 : snapHandicapPerTile * Math.hypot(attachment.tile.column - finger.column, attachment.tile.row - finger.row);
      return tileIndex === null ? null : { tileIndex, heading: attachment.heading, cost: handicap, firstHeadings: attachment.firstHeadings };
    })
    .filter((start): start is TrackRouteStart => start !== null);
}

function aimAtFreeTile(grid: TrackRouteGrid, aim: TileCoordinate, reach: number): Pick<TrackRouteEnds, 'goals' | 'target'> {
  const goal = freeTileNear(grid, aim, reach);
  const target = goal === null ? aim : { column: goal % grid.widthTiles, row: Math.floor(goal / grid.widthTiles) };
  const aimIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, aim);
  return { goals: new Map(goal === null ? (aimIndex === null ? [] : [[aimIndex, null]]) : [[goal, null]]), target };
}

/** The tile itself if new track may go there, else the nearest such tile within reach, else null. */
export function freeTileNear(grid: TrackRouteGrid, tile: TileCoordinate, reach: number): number | null {
  let best: { index: number; distance: number } | null = null;
  for (let row = tile.row - reach; row <= tile.row + reach; row += 1) {
    for (let column = tile.column - reach; column <= tile.column + reach; column += 1) {
      const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, { column, row });
      const distance = Math.hypot(column - tile.column, row - tile.row);
      if (index !== null && grid.cells[index] === freeCell && (best === null || distance < best.distance)) {
        best = { index, distance };
      }
    }
  }
  return best?.index ?? null;
}
