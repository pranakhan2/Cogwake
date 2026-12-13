// Converting a version 6 save (circuits completed by the game) to version 7
// (track drawn by hand, dormant until it is brought round; see
// docs/LOOP_RAILWAY.md, "Old saves").
//
// - Track in service and its stations stay as they are; every railway
//   gains empty dormant track and no closed stations.
// - A circuit still being built becomes a stretch being built, its tiles
//   dormant track: those its builders have laid are laid, the rest are
//   still to lay. Its works carry on as the works of that stretch, and the
//   circuit wakes, as before, when its last tile is laid.

import { tileKey, edgeTowards, type TileEdge } from '../railway/tileSteps';
import type { GameState } from '../GameState';
import type { DormantTrackTile, LoopRailway } from '../loopRailway';
import { withoutLooseLinks } from '../loopRailway/dormantJoining';
import type { Works } from '../works/worksState';
import type { TileCoordinate } from '../world/worldState';

/** A version 6 circuit still being built, as far as conversion needs it. */
interface VersionSixCircuit {
  readonly id: string;
  readonly tiles: readonly { readonly tile: TileCoordinate; readonly railLevel: number; readonly isBridge: boolean; readonly hasLevelCrossing: boolean }[];
  readonly leavesFrom: TileCoordinate | null;
  readonly rejoinsAt: TileCoordinate | null;
}

type VersionSixRailway = Omit<LoopRailway, 'dormantTrack' | 'stretchesBeingBuilt' | 'closedStations'> & {
  readonly unfinishedCircuits?: Record<string, VersionSixCircuit>;
};

type VersionSixWorks = Works & { readonly circuitId?: string };

export function convertFromVersionSix(state: GameState): GameState {
  const unbuiltKeys = new Set(
    Object.values(state.works).flatMap((works) => (works.kind === 'track' ? works.remainingSteps.flatMap((step) => step.tiles.map(tileKey)) : [])),
  );
  const railways: Record<string, LoopRailway> = {};
  for (const [islandId, old] of Object.entries(state.railways as unknown as Record<string, VersionSixRailway>)) {
    const { unfinishedCircuits, ...rest } = old;
    const railway: LoopRailway = { ...rest, dormantTrack: {}, stretchesBeingBuilt: {}, closedStations: {} };
    for (const circuit of Object.values(unfinishedCircuits ?? {})) {
      addCircuitAsStretch(railway, circuit, unbuiltKeys);
    }
    // A side loop drawn from a circuit still being built would give its tile a third link: it is left open there.
    railway.dormantTrack = withoutLooseLinks(railway);
    railways[islandId] = railway;
  }
  const works: Record<string, Works> = {};
  for (const [worksId, old] of Object.entries(state.works as Record<string, VersionSixWorks>)) {
    const { circuitId, ...rest } = old;
    works[worksId] = circuitId === undefined ? rest : { ...rest, stretchId: circuitId };
  }
  return { ...state, railways, works };
}

function addCircuitAsStretch(railway: LoopRailway, circuit: VersionSixCircuit, unbuiltKeys: ReadonlySet<string>): void {
  const tiles = circuit.tiles.map((trackTile) => trackTile.tile);
  const isFirstLoop = circuit.leavesFrom === null;
  // The tiles each joins: the one before and after it along the circuit, the track it leaves and rejoins at the ends.
  const before = (index: number) => (index === 0 ? (isFirstLoop ? tiles[tiles.length - 1] : circuit.leavesFrom) : tiles[index - 1]);
  const after = (index: number) => (index === tiles.length - 1 ? (isFirstLoop ? tiles[0] : circuit.rejoinsAt) : tiles[index + 1]);
  circuit.tiles.forEach((trackTile, index) => {
    const links = [before(index), after(index)]
      .map((neighbour) => (neighbour === undefined || neighbour === null ? null : edgeTowards(trackTile.tile, neighbour)))
      .filter((edge): edge is TileEdge => edge !== null);
    const dormant: DormantTrackTile = {
      tile: { ...trackTile.tile },
      railLevel: trackTile.railLevel,
      isBridge: trackTile.isBridge,
      hasLevelCrossing: trackTile.hasLevelCrossing,
      links,
      stretchId: unbuiltKeys.has(tileKey(trackTile.tile)) ? circuit.id : null,
    };
    railway.dormantTrack[tileKey(trackTile.tile)] = dormant;
  });
  if (tiles.some((tile) => unbuiltKeys.has(tileKey(tile)))) {
    railway.stretchesBeingBuilt[circuit.id] = { id: circuit.id, tiles };
  }
}
