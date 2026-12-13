// Putting a drawn stretch into the dormant track: its new tiles go in, and
// every step of the line between two tiles of dormant track becomes a link
// on both, so the dormant tile it starts or ends on (an open end) gains the
// link to it. A step onto track in service is a link on the dormant side
// only: track in service never points at dormant track. Also the record of
// every tile of existing track, in service or dormant, that new track keeps
// off.

import { edgeTowards, stepFrom, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { DormantTrackTile, LoopRailway, TrackStretchId } from './loopRailwayState';
import type { PlannedTrackTile } from './stretchPlan';
import type { ExistingTrack } from './trackLineChecks';

/** Adds the stretch to a dormant track record the caller owns (a copy), copying every tile it changes. */
export function addStretchTiles(
  dormant: Record<string, DormantTrackTile>,
  lineTiles: readonly TileCoordinate[],
  newTiles: readonly PlannedTrackTile[],
  stretchId: TrackStretchId | null,
): void {
  for (const planned of newTiles) {
    dormant[tileKey(planned.tile)] = { ...planned, tile: { ...planned.tile }, links: [], stretchId };
  }
  const copied = new Set(newTiles.map((planned) => tileKey(planned.tile)));
  const linkFrom = (from: TileCoordinate, to: TileCoordinate) => {
    const trackTile = dormant[tileKey(from)];
    const edge = edgeTowards(from, to);
    if (trackTile === undefined || edge === null) {
      return;
    }
    const owned = copied.has(tileKey(from)) ? trackTile : { ...trackTile, links: [...trackTile.links] };
    copied.add(tileKey(from));
    dormant[tileKey(from)] = owned;
    if (!owned.links.includes(edge)) {
      owned.links.push(edge);
    }
  };
  for (let index = 1; index < lineTiles.length; index += 1) {
    const before = lineTiles[index - 1];
    const here = lineTiles[index];
    if (before !== undefined && here !== undefined) {
      linkFrom(before, here);
      linkFrom(here, before);
    }
  }
}

/** Every tile of existing track, in service or dormant (laid or being laid), with its rail level. */
export function existingTrackOf(railway: LoopRailway): ExistingTrack {
  const existing = new Map<string, { readonly railLevel: number }>();
  for (const [key, trackTile] of Object.entries(railway.track)) {
    existing.set(key, trackTile);
  }
  for (const [key, trackTile] of Object.entries(railway.dormantTrack)) {
    existing.set(key, trackTile);
  }
  return existing;
}

/** Drops the links of dormant tiles to tiles that are no longer track, and dormant links the other side does not return. */
export function withoutLooseLinks(railway: LoopRailway): Record<string, DormantTrackTile> {
  const dormant = railway.dormantTrack;
  const tidied: Record<string, DormantTrackTile> = {};
  for (const [key, trackTile] of Object.entries(dormant)) {
    const links = trackTile.links.filter((edge) => {
      const acrossKey = tileKey(stepFrom(trackTile.tile, edge));
      const across = dormant[acrossKey];
      if (across !== undefined) {
        const back = edgeTowards(across.tile, trackTile.tile);
        return back !== null && across.links.includes(back);
      }
      return railway.track[acrossKey] !== undefined;
    });
    tidied[key] = links.length === trackTile.links.length ? trackTile : { ...trackTile, links };
  }
  return tidied;
}
