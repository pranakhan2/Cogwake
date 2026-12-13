// Each command the player gives is answered by a fitting interface sound.

import { describe, expect, it } from 'vitest';
import { cueForRefusal, cueForSuccess } from '../../src/audio/interface/commandSounds';
import type { GameState } from '../../src/simulation';

/** Only the works are read; a state holding just them is enough for these rules. */
const stateWithWorks = {
  works: { 'works-1': { remainingSteps: [{ tiles: [{ column: 0, row: 0 }, { column: 1, row: 0 }] }, { tiles: [{ column: 2, row: 0 }] }] } },
} as unknown as GameState;

const drawn = [0, 1, 2, 3, 4].map((column) => ({ column, row: 0 }));

describe('interface sounds for commands', () => {
  it('track laid thunks once per tile the works will build', () => {
    expect(cueForSuccess({ kind: 'layCircuit', circuitKind: 'firstLoop', routeTiles: drawn, returnLegTiles: [] }, 'works-1', stateWithWorks)).toEqual({ sound: 'trackLaid', count: 3 });
  });

  it('falls back to the drawn length when the works are already gone', () => {
    expect(cueForSuccess({ kind: 'layRoad', drawnTiles: drawn }, 'works-9', stateWithWorks)).toEqual({ sound: 'roadLaid', count: 5 });
  });

  it('placing sets down, taking away whooshes back, panel settings stay quiet', () => {
    expect(cueForSuccess({ kind: 'placeBuilding', buildingKind: 'cottage', tile: { column: 1, row: 1 } }, 'building-1', stateWithWorks)?.sound).toBe('buildPlaced');
    expect(cueForSuccess({ kind: 'cancelWorks', worksId: 'works-1' }, null, stateWithWorks)?.sound).toBe('undo');
    expect(cueForSuccess({ kind: 'setTrainWagons', trainId: 'loopTrain-1', wagons: ['goodsWagon'] }, null, stateWithWorks)).toBeNull();
  });

  it('not enough goods knocks on an empty crate; any other refusal is two soft notes', () => {
    expect(cueForRefusal({ reason: 'cannotAfford', missingResources: { wood: 3 } }).sound).toBe('notEnough');
    expect(cueForRefusal({ reason: 'tileOccupied' }).sound).toBe('refusal');
  });
});
