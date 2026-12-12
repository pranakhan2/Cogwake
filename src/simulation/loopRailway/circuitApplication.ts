// Putting a circuit's tiles into a track record: the new tiles go in with
// the edge each is left by, and the tile the circuit leaves from gains its
// side exit, becoming a diverge (the tile it rejoins becomes a merge simply
// by being entered from the side). Also the track as planned: in service
// plus every circuit still being built, which is what new circuits are
// drawn against.

import { tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopTrackTile } from './loopRailwayState';

export interface CircuitTiles {
  readonly tiles: readonly LoopTrackTile[];
  readonly leavesFrom: TileCoordinate | null;
  readonly leavingEdge: TileEdge | null;
}

export function addCircuitToTrack(track: Record<string, LoopTrackTile>, circuit: CircuitTiles): void {
  for (const trackTile of circuit.tiles) {
    track[tileKey(trackTile.tile)] = copyTrackTile(trackTile);
  }
  const leaving = circuit.leavesFrom === null ? undefined : track[tileKey(circuit.leavesFrom)];
  if (leaving !== undefined && circuit.leavingEdge !== null && !leaving.exitEdges.includes(circuit.leavingEdge)) {
    leaving.exitEdges = [...leaving.exitEdges, circuit.leavingEdge];
  }
}

/** A copy of the track in service with every unfinished circuit added. */
const plannedTrackCache = new WeakMap<LoopRailway, { readonly inService: object; readonly unfinishedKey: string; readonly track: Readonly<Record<string, LoopTrackTile>> }>();

/**
 * The track as it will be once every unfinished circuit is built, kept
 * until the track in service or the circuits being built change. Callers
 * must not change it: copy what they alter.
 */
export function plannedTrackOf(railway: LoopRailway): Readonly<Record<string, LoopTrackTile>> {
  const unfinishedKey = Object.keys(railway.unfinishedCircuits).sort().join('|');
  const cached = plannedTrackCache.get(railway);
  if (cached !== undefined && cached.inService === railway.track && cached.unfinishedKey === unfinishedKey) {
    return cached.track;
  }
  const track = buildPlannedTrack(railway);
  plannedTrackCache.set(railway, { inService: railway.track, unfinishedKey, track });
  return track;
}

function buildPlannedTrack(railway: LoopRailway): Record<string, LoopTrackTile> {
  const track = copyTrack(railway.track);
  const unfinished = Object.values(railway.unfinishedCircuits).sort((first, second) => first.id.localeCompare(second.id));
  for (const circuit of unfinished) {
    addCircuitToTrack(track, circuit);
  }
  return track;
}

export function copyTrack(track: Readonly<Record<string, LoopTrackTile>>): Record<string, LoopTrackTile> {
  const copy: Record<string, LoopTrackTile> = {};
  for (const [key, trackTile] of Object.entries(track)) {
    copy[key] = copyTrackTile(trackTile);
  }
  return copy;
}

function copyTrackTile(trackTile: LoopTrackTile): LoopTrackTile {
  return { ...trackTile, tile: { ...trackTile.tile }, exitEdges: [...trackTile.exitEdges] };
}
