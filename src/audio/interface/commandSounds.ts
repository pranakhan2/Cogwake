// Which interface sound answers each command the player gave: a set-down for
// anything placed, a run of sleeper thunks for track (one per tile), gravel
// for a road, a reverse whoosh for anything taken away, and for a refusal
// either the empty-crate knock (not enough goods) or two soft falling notes.

import type { Command, GameState, Refusal } from '../../simulation';
import type { SoundName } from '../soundCatalogue';

export interface InterfaceCue {
  readonly sound: SoundName;
  /** For runs: how many tiles were drawn. */
  readonly count: number;
}

/** The cue for a command that succeeded, or null when the panel's own tap says enough. */
export function cueForSuccess(command: Command, createdId: string | null, state: GameState): InterfaceCue | null {
  switch (command.kind) {
    case 'placeBuilding':
    case 'rebuildBuilding':
    case 'placeStation':
    case 'buyTrain':
    case 'fitSteelLocomotive':
    case 'createSeaRoute':
      return { sound: 'buildPlaced', count: 1 };
    case 'layStretch':
      return { sound: 'trackLaid', count: tilesOfWorks(state, createdId, command.lineTiles.length) };
    case 'layRoad':
      return { sound: 'roadLaid', count: tilesOfWorks(state, createdId, command.drawnTiles.length) };
    case 'cancelWorks':
    case 'demolishBuilding':
    case 'removeTrack':
    case 'removeRoad':
    case 'removeStation':
    case 'removeTrain':
    case 'removeSeaRoute':
      return { sound: 'undo', count: 1 };
    case 'setTrainWagons':
    case 'setSeaRouteManifest':
      return null;
  }
}

export function cueForRefusal(refusal: Refusal): InterfaceCue {
  return { sound: refusal.reason === 'cannotAfford' ? 'notEnough' : 'refusal', count: 1 };
}

/** Tiles the new works will build (the route as laid, not as drawn); the drawn length if they are already gone. */
function tilesOfWorks(state: GameState, worksId: string | null, drawnTiles: number): number {
  const works = worksId === null ? undefined : state.works[worksId];
  if (works === undefined) {
    return drawnTiles;
  }
  return works.remainingSteps.reduce((total, step) => total + step.tiles.length, 0);
}
