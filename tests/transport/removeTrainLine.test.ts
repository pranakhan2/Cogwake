import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { GameState, Journey } from '../../src/simulation/GameState';
import { removeTrainLine } from '../../src/simulation/transport/removeTrainLine';
import { isTileUnderTrack } from '../../src/simulation/transport/transportQueries';
import { requireValue, setStorage } from '../helpers/testWorld';
import { buildAt, connect, createHandBuiltWorld, runTrainsFor } from './handBuiltWorld';

const strip = ['~~~~~~~~~~~~~~', '~............~', '~............~', '~............~', '~~~~~~~~~~~~~~'];

function worldWithLine() {
  const state = createHandBuiltWorld(strip);
  const cottage = buildAt(state, 'cottage', 6, 3);
  const depot = buildAt(state, 'depot', 12, 3);
  const west = buildAt(state, 'station', 1, 1);
  const east = buildAt(state, 'station', 11, 1);
  const line = connect(state, west, east);
  return { state, cottage, depot, west, east, line };
}

function remove(state: GameState, trainLineId: string) {
  return removeTrainLine(state, gameData, { kind: 'removeTrainLine', trainLineId });
}

function rideJourney(lineId: string, boardingId: string, alightingId: string, destinationId: string): Journey {
  return {
    purpose: 'toWork',
    destinationBuildingId: destinationId,
    legs: [
      {
        kind: 'walk',
        path: [
          { column: 6, row: 3 },
          { column: 6, row: 2 },
        ],
      },
      { kind: 'ride', trainLineId: lineId, boardingStationId: boardingId, alightingStationId: alightingId },
    ],
    currentLegIndex: 0,
  };
}

describe('removeTrainLine', () => {
  it('removes the line, its track and its train', () => {
    const { state, line, west } = worldWithLine();
    expect(remove(state, line.id)).toEqual({ succeeded: true, createdId: null });
    expect(state.trainLines).toEqual({});
    expect(state.trackSegments).toEqual({});
    expect(isTileUnderTrack(state, { column: 5, row: 1 })).toBe(false);
    expect(isTileUnderTrack(state, west.tile)).toBe(false);
  });

  it('refuses an unknown train line', () => {
    const { state } = worldWithLine();
    expect(remove(state, 'trainLine-999')).toEqual({ succeeded: false, refusal: { reason: 'trainLineNotFound' } });
  });

  it("puts cargo aboard into the island's storehouses, losing what does not fit", () => {
    const { state, line, depot, east } = worldWithLine();
    setStorage(depot, { wood: gameData.buildings.depot.storageCapacityPerResource - 3 });
    line.train.cargo = [
      { resource: 'wood', amount: 8, destinationStationId: east.id },
      { resource: 'stone', amount: 5, destinationStationId: east.id },
    ];
    remove(state, line.id);
    expect(depot.storage).toEqual({ wood: gameData.buildings.depot.storageCapacityPerResource, stone: 5 });
  });

  it('sets passengers down idle at the stop nearest the train', () => {
    const { state, line, cottage, west, east } = worldWithLine();
    const passenger = requireValue(state.workers[cottage.housing?.residentWorkerIds[0] ?? ''], 'passenger');
    const journey = { ...rideJourney(line.id, west.id, east.id, east.id), currentLegIndex: 1 };
    passenger.activity = { kind: 'ridingTrain', journey };
    line.train.passengerWorkerIds = [passenger.id];
    // 3 s at the first stop, then 2 s at 4 tiles a second: 8 of the 10 tiles to the east stop.
    runTrainsFor(state, gameData.vehicles.train.stopDurationSeconds + 2);
    remove(state, line.id);
    expect(passenger.activity).toEqual({ kind: 'idle' });
    expect(passenger.position).toEqual(east.tile);
  });

  it('sets workers waiting for the line or walking to it idle where they stand', () => {
    const { state, line, cottage, west, east } = worldWithLine();
    const [walkerId, waiterId, homeBodyId] = cottage.housing?.residentWorkerIds ?? [];
    const walker = requireValue(state.workers[walkerId ?? ''], 'walker');
    const waiter = requireValue(state.workers[waiterId ?? ''], 'waiter');
    const homeBody = requireValue(state.workers[homeBodyId ?? ''], 'home body');
    walker.activity = {
      kind: 'walking',
      journey: rideJourney(line.id, west.id, east.id, east.id),
      distanceAlongLegTiles: 0.5,
    };
    walker.position = { column: 6, row: 2.5 };
    waiter.activity = {
      kind: 'waitingForTrain',
      journey: { ...rideJourney(line.id, west.id, east.id, east.id), currentLegIndex: 1 },
    };
    remove(state, line.id);
    expect(walker.activity).toEqual({ kind: 'idle' });
    expect(walker.position).toEqual({ column: 6, row: 2.5 });
    expect(waiter.activity).toEqual({ kind: 'idle' });
    expect(homeBody.activity.kind).toBe('atHome');
  });
});
