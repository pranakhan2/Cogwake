import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState, TrainLine } from '../../src/simulation/GameState';
import { createSeaRoute } from '../../src/simulation/transport/createSeaRoute';
import { setSeaRouteManifest } from '../../src/simulation/transport/setSeaRouteManifest';
import { setStorage } from '../helpers/testWorld';
import { buildAt, connect, createHandBuiltWorld, runTrainsUntil } from './handBuiltWorld';

const longStrip = [
  '~~~~~~~~~~~~~~~~~~~~~~~~',
  '~......................~',
  '~......................~',
  '~......................~',
  '~......................~',
  '~~~~~~~~~~~~~~~~~~~~~~~~',
];

/** A line from a west station to an east station, far enough apart that their catchments do not meet. */
function twoStopLine() {
  const state = createHandBuiltWorld(longStrip);
  const west = buildAt(state, 'station', 2, 2);
  const east = buildAt(state, 'station', 20, 2);
  const line = connect(state, west, east);
  return { state, west, east, line };
}

function arrivesAt(line: TrainLine, station: Building): () => boolean {
  return () => line.train.stoppedAt?.stationId === station.id;
}

function departsFrom(line: TrainLine, station: Building): () => boolean {
  let hasArrived = line.train.stoppedAt?.stationId === station.id;
  return () => {
    if (line.train.stoppedAt?.stationId === station.id) {
      hasArrived = true;
      return false;
    }
    return hasArrived;
  };
}

/** Runs until the train has called at `station` and left it again. */
function runUntilDepartedFrom(state: GameState, line: TrainLine, station: Building): void {
  runTrainsUntil(state, departsFrom(line, station));
}

describe('carrying producer output', () => {
  it('carries producer output from its station to a stop with a storehouse in a full shuttle cycle', () => {
    const { state, west, east, line } = twoStopLine();
    buildAt(state, 'lumberCamp', 2, 3);
    const depot = buildAt(state, 'depot', 21, 3);
    setStorage(west, { wood: 12 });
    runUntilDepartedFrom(state, line, west);
    expect(line.train.cargo).toEqual([{ resource: 'wood', amount: 12, destinationStationId: east.id }]);
    expect(west.storage).toEqual({});
    runTrainsUntil(state, arrivesAt(line, east));
    expect(depot.storage).toEqual({ wood: 12 });
    expect(line.train.cargo).toEqual([]);
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBe(12);
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ wood: 12 });
    setStorage(west, { wood: 7 });
    runTrainsUntil(state, arrivesAt(line, west));
    runTrainsUntil(state, arrivesAt(line, east));
    expect(depot.storage).toEqual({ wood: 19 });
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBe(19);
  });

  it('carries goods waiting on the platform of a stop with storehouse access into its storehouses', () => {
    const { state, west, east, line } = twoStopLine();
    const depot = buildAt(state, 'depot', 22, 4);
    setStorage(east, { stone: 8 });
    runTrainsUntil(state, arrivesAt(line, east));
    expect(east.storage).toEqual({});
    expect(depot.storage).toEqual({ stone: 8 });
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ stone: 8 });
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBe(0);
    expect(west.storage).toEqual({});
  });

  it('carries producer output to a stop whose consumer needs it, onto that platform', () => {
    const { state, west, east, line } = twoStopLine();
    buildAt(state, 'smelter', 20, 3);
    setStorage(west, { wood: 25 });
    runUntilDepartedFrom(state, line, west);
    const smelterStorageCapacity = gameData.buildings.smelter.storageCapacityPerResource;
    runTrainsUntil(state, arrivesAt(line, east));
    expect(east.storage).toEqual({ wood: smelterStorageCapacity });
    expect(west.storage).toEqual({ wood: 25 - smelterStorageCapacity });
  });

  it('leaves producer output waiting when no stop ahead accepts it', () => {
    const { state, west, line } = twoStopLine();
    setStorage(west, { stone: 9 });
    runUntilDepartedFrom(state, line, west);
    expect(line.train.cargo).toEqual([]);
    expect(west.storage).toEqual({ stone: 9 });
  });

  it('loads only for stops the train reaches before it turns round', () => {
    const state = createHandBuiltWorld(longStrip);
    const depotStop = buildAt(state, 'station', 2, 2);
    buildAt(state, 'depot', 2, 3);
    const producerStop = buildAt(state, 'station', 11, 2);
    const lastStop = buildAt(state, 'station', 20, 2);
    const line = connect(state, depotStop, producerStop);
    connect(state, producerStop, lastStop);
    runTrainsUntil(state, arrivesAt(line, producerStop));
    setStorage(producerStop, { wood: 6 });
    runUntilDepartedFrom(state, line, producerStop);
    expect(line.train.cargo).toEqual([]);
    runUntilDepartedFrom(state, line, producerStop);
    expect(line.train.cargo).toEqual([{ resource: 'wood', amount: 6, destinationStationId: depotStop.id }]);
  });
});

describe('carrying consumer supplies', () => {
  it('draws smelter inputs from a storehouse stop and carries them to the stop serving the smelter', () => {
    const { state, west, east, line } = twoStopLine();
    buildAt(state, 'smelter', 2, 4);
    const depot = buildAt(state, 'depot', 21, 3);
    setStorage(depot, { ironOre: 50, wood: 50 });
    runTrainsUntil(state, arrivesAt(line, east));
    runUntilDepartedFrom(state, line, east);
    const target = gameData.buildings.smelter.storageCapacityPerResource;
    expect(line.train.cargo).toEqual([
      { resource: 'wood', amount: target, destinationStationId: west.id },
      { resource: 'ironOre', amount: target, destinationStationId: west.id },
    ]);
    runTrainsUntil(state, arrivesAt(line, west));
    expect(west.storage).toEqual({ wood: target, ironOre: target });
    expect(depot.storage).toEqual({ wood: 50 - target, ironOre: 50 - target });
  });

  it('carries food from a storehouse stop to the stop whose cottages are within walking range', () => {
    const { state, west, east, line } = twoStopLine();
    buildAt(state, 'cottage', 8, 2);
    const depot = buildAt(state, 'depot', 21, 3);
    setStorage(depot, { food: 40 });
    runTrainsUntil(state, arrivesAt(line, east));
    runTrainsUntil(state, arrivesAt(line, west));
    expect(west.storage).toEqual({ food: gameData.buildings.cottage.storageCapacityPerResource });
  });

  it('never carries goods back away from the stop they were brought to', () => {
    const { state, west, east, line } = twoStopLine();
    buildAt(state, 'smelter', 2, 4);
    const depot = buildAt(state, 'depot', 21, 3);
    setStorage(depot, { ironOre: 50 });
    runTrainsUntil(state, arrivesAt(line, east));
    runTrainsUntil(state, arrivesAt(line, west));
    const delivered = { ...west.storage };
    for (let roundTrip = 0; roundTrip < 3; roundTrip += 1) {
      runUntilDepartedFrom(state, line, west);
      expect(line.train.cargo).toEqual([]);
      runTrainsUntil(state, arrivesAt(line, west));
    }
    expect(west.storage).toEqual(delivered);
    expect(depot.storage).toEqual({ ironOre: 50 - gameData.buildings.smelter.storageCapacityPerResource });
  });

  it("keeps a storehouse stop's own consumers' share when supplying others", () => {
    const { state, east, line } = twoStopLine();
    buildAt(state, 'smelter', 2, 4);
    buildAt(state, 'smelter', 20, 4);
    const depot = buildAt(state, 'depot', 21, 3);
    setStorage(depot, { ironOre: 14 });
    runTrainsUntil(state, arrivesAt(line, east));
    runUntilDepartedFrom(state, line, east);
    expect(line.train.cargo).toEqual([
      { resource: 'ironOre', amount: 4, destinationStationId: line.stopStationIds[0] },
    ]);
  });
});

// A long home island with its harbour at the east end, facing a small iron island.
const harbourAtTheFarEnd = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~.....................,~~~~,.~',
  '~.....................,~~~~,.~',
  '~......................~~~~...~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
];

/** A depot at the west stop, a harbour at the east stop, and a sea route from that harbour. */
function lineFromDepotToHarbour() {
  const state = createHandBuiltWorld(harbourAtTheFarEnd);
  const depot = buildAt(state, 'depot', 2, 3);
  const homeHarbour = buildAt(state, 'harbour', 22, 1);
  const ironHarbour = buildAt(state, 'harbour', 27, 1);
  const depotStation = buildAt(state, 'station', 3, 2);
  const harbourStation = buildAt(state, 'station', 19, 2);
  const line = connect(state, depotStation, harbourStation);
  const seaRoute = createSeaRoute(state, gameData, {
    kind: 'createSeaRoute',
    originHarbourId: homeHarbour.id,
    destinationHarbourId: ironHarbour.id,
  });
  const seaRouteId = seaRoute.succeeded ? (seaRoute.createdId ?? '') : '';
  return { state, depot, homeHarbour, depotStation, harbourStation, line, seaRouteId };
}

describe('supplying a harbour for its ship', () => {
  it("brings the goods the ship's manifest loads there from a storehouse on the line", () => {
    const { state, depot, homeHarbour, depotStation, harbourStation, line, seaRouteId } = lineFromDepotToHarbour();
    setSeaRouteManifest(state, gameData, {
      kind: 'setSeaRouteManifest',
      seaRouteId,
      direction: 'outbound',
      resources: ['wood'],
    });
    setStorage(depot, { wood: 50, stone: 50 });
    runUntilDepartedFrom(state, line, depotStation);
    runTrainsUntil(state, arrivesAt(line, harbourStation));
    expect(homeHarbour.storage).toEqual({ wood: gameData.vehicles.train.cargoCapacityUnits });
    expect(depot.storage).toEqual({ wood: 50 - gameData.vehicles.train.cargoCapacityUnits, stone: 50 });
  });

  it('carries the goods the ship loads across into the harbour from a depot at the same stop', () => {
    const { state, homeHarbour, depotStation, harbourStation, line, seaRouteId } = lineFromDepotToHarbour();
    const depotNextToHarbour = buildAt(state, 'depot', 20, 3);
    setSeaRouteManifest(state, gameData, {
      kind: 'setSeaRouteManifest',
      seaRouteId,
      direction: 'outbound',
      resources: ['wood'],
    });
    setStorage(depotNextToHarbour, { wood: 100, stone: 100 });
    runUntilDepartedFrom(state, line, depotStation);
    runTrainsUntil(state, arrivesAt(line, harbourStation));
    const holdLoad = gameData.vehicles.steamship.cargoCapacityUnits;
    expect(homeHarbour.storage).toEqual({ wood: holdLoad });
    expect(depotNextToHarbour.storage).toEqual({ wood: 100 - holdLoad, stone: 100 });
  });

  it('brings nothing to a harbour whose ship does not load there', () => {
    const { state, depot, homeHarbour, depotStation, harbourStation, line } = lineFromDepotToHarbour();
    setStorage(depot, { wood: 50 });
    runUntilDepartedFrom(state, line, depotStation);
    runTrainsUntil(state, arrivesAt(line, harbourStation));
    expect(homeHarbour.storage).toEqual({});
  });
});

describe('capacity limits', () => {
  it("loads no more than the train's cargo capacity", () => {
    const { state, west, line } = twoStopLine();
    buildAt(state, 'depot', 21, 3);
    setStorage(west, { wood: 30, stone: 30 });
    runUntilDepartedFrom(state, line, west);
    const aboard = line.train.cargo.reduce((total, load) => total + load.amount, 0);
    expect(aboard).toBe(gameData.vehicles.train.cargoCapacityUnits);
  });

  it('loads no more than the destination has room for', () => {
    const { state, west, line } = twoStopLine();
    const depot = buildAt(state, 'depot', 21, 3);
    const depotCapacity = gameData.buildings.depot.storageCapacityPerResource;
    setStorage(depot, { wood: depotCapacity - 5 });
    setStorage(west, { wood: 12 });
    runUntilDepartedFrom(state, line, west);
    expect(line.train.cargo).toEqual([{ resource: 'wood', amount: 5, destinationStationId: line.stopStationIds[1] }]);
    expect(west.storage).toEqual({ wood: 7 });
  });

  it('keeps aboard what does not fit at the destination and puts it down on a later call', () => {
    const { state, west, east, line } = twoStopLine();
    const depot = buildAt(state, 'depot', 21, 3);
    const depotCapacity = gameData.buildings.depot.storageCapacityPerResource;
    setStorage(west, { wood: 10 });
    runUntilDepartedFrom(state, line, west);
    setStorage(depot, { wood: depotCapacity - 4 });
    runTrainsUntil(state, arrivesAt(line, east));
    expect(line.train.cargo).toEqual([{ resource: 'wood', amount: 6, destinationStationId: east.id }]);
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBe(4);
    setStorage(depot, {});
    runTrainsUntil(state, arrivesAt(line, west));
    runTrainsUntil(state, arrivesAt(line, east));
    expect(depot.storage).toEqual({ wood: 6 });
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBe(10);
  });
});
