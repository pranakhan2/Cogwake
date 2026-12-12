// Every place new track may leave the island's railway, and how: from an end
// of the open main line or the far end of a branch (carrying it on), or from
// a plain straight main-line piece (a new branch, leaving to either side).
// Junctions need a straight piece because a train runs straight through the
// main line and turns off to one side; a curve, junction, station, bridge or
// level crossing cannot take one. The router snaps a drag to these.

import { noHeading } from '../routing/headingSearch';
import type { TileCoordinate } from '../world/worldState';
import { mainLineEnds, trackNeighbours, type RailwayLayout } from './railwayLayout';
import { trackPieceAt } from './trackPieces';
import { headingOf } from '../routing/routeGrid';
import { edgeTowards, sameTile, tileKey } from './tileSteps';

export interface TrackAttachment {
  readonly tile: TileCoordinate;
  readonly kind: 'lineEnd' | 'junction';
  /** The heading track carrying straight on from here would have (none for a junction). */
  readonly heading: number;
  /** The first steps allowed from here; null for any step onto new ground. */
  readonly firstHeadings: readonly number[] | null;
}

export function attachmentsOf(layout: RailwayLayout): TrackAttachment[] {
  const railway = layout.railway;
  const ends = [...mainLineEnds(railway), ...Object.values(railway.branches).flatMap((branch) => branch.tiles.slice(-1).map((trackTile) => trackTile.tile))];
  const lineEnds = ends.map((end) => lineEndAttachment(layout, end));
  const junctions = railway.mainLine.tiles
    .map((trackTile) => trackPieceAt(layout, trackTile.tile))
    .filter((piece) => piece !== null && piece.shape === 'straight' && !piece.isBridge && !piece.hasLevelCrossing && piece.stationId === null)
    .map((piece): TrackAttachment | null => {
      if (piece === null || ends.some((end) => sameTile(end, piece.tile))) {
        return null;
      }
      const alongRow = piece.connectedEdges.includes('east');
      return { tile: piece.tile, kind: 'junction', heading: noHeading, firstHeadings: alongRow ? [headingOf('north'), headingOf('south')] : [headingOf('east'), headingOf('west')] };
    })
    .filter((attachment): attachment is TrackAttachment => attachment !== null);
  return [...lineEnds, ...junctions];
}

/** Track carried on from an end: straight on through a station there, any way onto free ground otherwise. */
function lineEndAttachment(layout: RailwayLayout, end: TileCoordinate): TrackAttachment {
  const neighbour = trackNeighbours(layout, end)[0];
  const edge = neighbour === undefined ? null : edgeTowards(neighbour, end);
  const heading = edge === null ? noHeading : headingOf(edge);
  const hasStation = layout.stationByKey.has(tileKey(end));
  return { tile: end, kind: 'lineEnd', heading, firstHeadings: hasStation && heading !== noHeading ? [heading] : null };
}

/** The heading a route must arrive at a line end by to join it: straight in where a station stands there. */
export function arrivalHeadingsAt(layout: RailwayLayout, end: TileCoordinate): readonly number[] | null {
  if (!layout.stationByKey.has(tileKey(end))) {
    return null;
  }
  const neighbour = trackNeighbours(layout, end)[0];
  const edge = neighbour === undefined ? null : edgeTowards(end, neighbour);
  return edge === null ? null : [headingOf(edge)];
}
