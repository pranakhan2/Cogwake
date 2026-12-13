// Trains running by themselves: goods and passengers delivered, idle trains
// never in the way, the free first train handed over once per island, gentle
// speeds, and the same run every time from the same start.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { addGoodsToPlatform, addWaitingPassengers, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import type { LoopRailway, LoopStation } from '../../src/simulation/loopRailway/loopRailwayState';
import { removeTrackStretch } from '../../src/simulation/loopRailway/trackRemoval';
import { wakeReadyTrack } from '../../src/simulation/loopRailway/waking';
import { buyLoopTrain, findLoopTrainPurchaseRefusal, refitLoopTrain, removeLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { detour, flatGround, layFinishedStretch, idIssuer, rectangleRailway, runTicks, settings, tile, tilesHeldTwice } from './loopTestGround';

const ground = flatGround(32, 22);

function railwayWithStations(): { railway: LoopRailway; a: LoopStation; b: LoopStation; c: LoopStation; issueId: ReturnType<typeof idIssuer> } {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  const place = (at: TileCoordinate) => {
    const result = placeLoopStation(railway, at, settings, issueId);
    if (!result.placed) {
      throw new Error(result.refusal);
    }
    return result.station;
  };
  return { railway, issueId, a: place(tile(10, 5)), b: place(tile(25, 10)), c: place(tile(12, 15)) };
}

describe('trains at work', () => {
  it('deliver goods and passengers where they are going', () => {
    const { railway, issueId, a, b, c } = railwayWithStations();
    addGoodsToPlatform(a, 'wood', 20, { kind: 'station', stationId: b.id }, 0, settings);
    addWaitingPassengers(c, a.id, ['worker-1', 'worker-2', 'worker-3'], 3, 0);
    const events = runTicks(railway, issueId, 1, 3000);
    const delivered = events.flatMap((event) => (event.kind === 'goodsDelivered' ? [event] : []));
    expect(delivered.reduce((total, event) => total + event.amount, 0)).toBe(20);
    expect(delivered.every((event) => event.stationId === b.id)).toBe(true);
    const setDown = events.flatMap((event) => (event.kind === 'passengersSetDown' ? [event] : []));
    expect(setDown.map((event) => event.stationId)).toEqual([a.id]);
    expect(setDown[0]?.workerIds).toEqual(['worker-1', 'worker-2', 'worker-3']);
    expect(a.goods).toEqual([]);
    expect(c.passengers).toEqual([]);
    expect(Object.values(railway.trains).every((train) => train.goods.length === 0 && train.passengers.length === 0)).toBe(true);
  });

  it('stop only where they have business', () => {
    const { railway, issueId, a, b } = railwayWithStations();
    addGoodsToPlatform(a, 'wood', 5, { kind: 'station', stationId: b.id }, 0, settings);
    const events = runTicks(railway, issueId, 1, 1500);
    const calledAt = new Set(events.flatMap((event) => (event.kind === 'trainArrived' ? [event.stationId] : [])));
    expect(calledAt.has(a.id) && calledAt.has(b.id)).toBe(true);
    const departures = events.filter((event) => event.kind === 'trainDeparted');
    expect(departures.length).toBe(2);
  });

  it('run no faster than the gentle cruising speed and never share a tile', () => {
    const { railway, issueId, a, b, c } = railwayWithStations();
    buyLoopTrain(railway, ['goodsWagon', 'goodsWagon'], settings, issueId);
    addGoodsToPlatform(a, 'wood', 30, { kind: 'station', stationId: b.id }, 0, settings);
    addGoodsToPlatform(b, 'stone', 30, { kind: 'station', stationId: c.id }, 0, settings);
    let fastest = 0;
    runTicks(railway, issueId, 1, 3000, () => {
      fastest = Math.max(fastest, ...Object.values(railway.trains).map((train) => train.speedTilesPerSecond));
      expect(tilesHeldTwice(railway)).toEqual([]);
    });
    expect(fastest).toBeGreaterThan(settings.trains.cruiseTilesPerSecond * 0.9);
    expect(fastest).toBeLessThanOrEqual(settings.trains.cruiseTilesPerSecond + 1e-9);
  });
});

describe('idle trains', () => {
  it('rest or circulate without ever holding up a train that has work', () => {
    const { railway, issueId, a, c } = railwayWithStations();
    buyLoopTrain(railway, ['goodsWagon'], settings, issueId);
    buyLoopTrain(railway, ['passengerCarriage'], settings, issueId);
    let someoneRested = false;
    runTicks(railway, issueId, 1, 600, () => {
      someoneRested ||= Object.values(railway.trains).some((train) => train.activity.kind === 'resting');
    });
    expect(someoneRested).toBe(true);
    addGoodsToPlatform(c, 'wood', 25, { kind: 'station', stationId: a.id }, 600, settings);
    const heldTicks = new Map<string, number>();
    let longestHeld = 0;
    const events = runTicks(railway, issueId, 601, 3000, () => {
      for (const train of Object.values(railway.trains)) {
        const held = train.holdReason !== null ? (heldTicks.get(train.id) ?? 0) + 1 : 0;
        heldTicks.set(train.id, held);
        longestHeld = Math.max(longestHeld, held);
      }
    });
    expect(events.filter((event) => event.kind === 'goodsDelivered').reduce((total, event) => total + (event.kind === 'goodsDelivered' ? event.amount : 0), 0)).toBe(25);
    expect(longestHeld).toBeLessThan(30 * 10);
  });
});

describe('buying and refitting trains', () => {
  it('buys trains with wagons for their cost until the network is full', () => {
    const { railway, issueId } = railwayWithStations();
    const bought = buyLoopTrain(railway, ['goodsWagon', 'passengerCarriage'], settings, issueId);
    expect(bought.bought && bought.cost).toEqual({
      ...Object.fromEntries(Object.keys({ ...settings.track.trains.locomotiveCost, ...settings.track.wagons.goodsWagon.cost, ...settings.track.wagons.passengerCarriage.cost }).map((resource) => [resource, expect.any(Number)])),
    });
    // Trains with no clear place just now come on as gaps appear; the cap counts them already.
    for (let attempt = 0; attempt < 40 && findLoopTrainPurchaseRefusal(railway, ['goodsWagon'], settings) === null; attempt += 1) {
      expect(buyLoopTrain(railway, ['goodsWagon'], settings, issueId).bought).toBe(true);
    }
    const sent = Object.keys(railway.trains).length + railway.trainsOnTheWay.length;
    runTicks(railway, issueId, 1, 3000);
    expect(railway.trainsOnTheWay).toEqual([]);
    expect(Object.keys(railway.trains)).toHaveLength(sent);
    // The 60-tile loop takes five trains: each counts its length, gap and room to brake from cruising.
    expect(sent).toBeGreaterThanOrEqual(5);
    expect(tilesHeldTwice(railway)).toEqual([]);
    const bigTrain: WagonKind[] = Array.from({ length: settings.track.trains.maximumWagons }, () => 'goodsWagon');
    expect(findLoopTrainPurchaseRefusal(railway, bigTrain, settings)).toBe('networkFull');
    expect(findLoopTrainPurchaseRefusal(railway, [...bigTrain, 'goodsWagon'], settings)).toBe('tooManyWagons');
  });

  it('sends a train bought with no clear place on its way, and sets it down at the first gap', () => {
    const { railway, issueId } = railwayWithStations();
    const [standing] = Object.values(railway.trains);
    // The standing train holds every tile for a moment (as if reserved far ahead): no place to set a train down.
    const held = new Set([...(standing?.trail.tiles ?? [])].map((at) => `${at.column},${at.row}`));
    const everyOtherTile = Object.values(railway.track).map((trackTile) => trackTile.tile).filter((at) => !held.has(`${at.column},${at.row}`));
    if (standing !== undefined) {
      standing.reservedTiles = everyOtherTile;
    }
    const bought = buyLoopTrain(railway, ['goodsWagon'], settings, issueId);
    expect(bought.bought && bought.onTheWay).toBe(true);
    expect(railway.trainsOnTheWay).toHaveLength(1);
    expect(findLoopTrainPurchaseRefusal(railway, ['goodsWagon'], settings)).toBeNull();
    if (standing !== undefined) {
      standing.reservedTiles = [];
    }
    const events = runTicks(railway, issueId, 1, 1);
    expect(events).toContainEqual({ kind: 'trainDelivered', trainId: bought.bought ? bought.train.id : '' });
    expect(railway.trainsOnTheWay).toEqual([]);
    expect(tilesHeldTwice(railway)).toEqual([]);
  });

  it('refits wagons, paying for those added and refunding those dropped', () => {
    const { railway } = railwayWithStations();
    const [train] = Object.values(railway.trains);
    const result = refitLoopTrain(railway, train?.id ?? '', ['goodsWagon', 'goodsWagon', 'passengerCarriage'], settings);
    expect(result.refitted).toBe(true);
    expect(result.refitted && result.extraCost).toEqual(settings.track.wagons.goodsWagon.cost);
    expect(result.refitted && result.refund).toEqual({});
    expect(railway.trains[train?.id ?? '']?.wagons).toEqual(['goodsWagon', 'goodsWagon', 'passengerCarriage']);
    const refused = refitLoopTrain(railway, 'loopTrain-404', ['goodsWagon'], settings);
    expect(refused.refitted === false && refused.refusal).toBe('noSuchTrain');
  });
});

describe('the free first train', () => {
  it('comes once per island, however the track changes afterwards', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const [freeTrain] = Object.values(railway.trains);
    expect(railway.firstTrainGrant?.freeTrainId).toBe(freeTrain?.id);
    expect(freeTrain?.wagons).toEqual(settings.track.trains.freeFirstTrainWagons);
    removeLoopTrain(railway, freeTrain?.id ?? '', settings);
    layFinishedStretch(ground, railway, detour(tile(12, 5), tile(18, 5), 1), issueId);
    runTicks(railway, issueId, 1, 20);
    expect(Object.keys(railway.trains)).toHaveLength(0);
    // Taking up the long way round leaves the side loop and the track it hangs from: a loop of their own, which wakes again.
    removeTrackStretch(railway, tile(15, 15), settings);
    wakeReadyTrack(railway, settings, issueId, 21);
    expect(Object.keys(railway.track).length).toBeGreaterThan(0);
    runTicks(railway, issueId, 21, 20);
    expect(Object.keys(railway.trains)).toHaveLength(0);
  });
});

describe('determinism', () => {
  it('runs the same way every time from the same start', () => {
    const run = () => {
      const { railway, issueId, a, b, c } = railwayWithStations();
      buyLoopTrain(railway, ['goodsWagon'], settings, issueId);
      addGoodsToPlatform(a, 'wood', 17, { kind: 'station', stationId: b.id }, 0, settings);
      addWaitingPassengers(b, c.id, ['worker-9'], 1, 0);
      const events = runTicks(railway, issueId, 1, 2000);
      return { railway: structuredClone(railway), events };
    };
    expect(run()).toEqual(run());
  });
});
