// The steel locomotive: it pulls eight wagons where an ordinary engine pulls
// six, only where every platform has room for so long a train; while such a
// train runs, stations and junctions keep to its length; it climbs faster;
// and removing the train gives back all that was paid.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import type { LoopRailway, LoopTrain } from '../../src/simulation/loopRailway/loopRailwayState';
import { addGoodsToPlatform, findLoopStationRefusal, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { trainStepSpeedTilesPerSecond } from '../../src/simulation/loopRailway/loopTrainPhysics';
import { stationStretchTiles } from '../../src/simulation/loopRailway/plainStretches';
import { fitSteelLocomotive } from '../../src/simulation/loopRailway/steelLocomotive';
import { planStretch } from '../../src/simulation/loopRailway/stretchPlanning';
import { heldTilesOf } from '../../src/simulation/loopRailway/trackHolding';
import { isJunction, networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { findLoopTrainPurchaseRefusal, findLoopTrainRefitRefusal, loopTrainCost, refitLoopTrain, removeLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { tileKey } from '../../src/simulation/railway/tileSteps';
import { requireValue } from '../helpers/testWorld';
import { detour, flatGround, idIssuer, layFinishedStretch, rectangleRailway, runTicks, settings, tile } from './loopTestGround';

const ground = flatGround(40, 26);
const steel = settings.track.trains.steelLocomotive;

function goodsWagons(count: number): WagonKind[] {
  return Array<WagonKind>(count).fill('goodsWagon');
}

/** A loop 30 tiles across with its free first train. */
function bigLoop() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 4, 6, 34, 22, issueId);
  return { railway, issueId, train: requireValue(Object.values(railway.trains)[0], 'the free first train') };
}

/** The train with a steel locomotive and all the wagons it pulls. */
function lengthened(railway: LoopRailway, train: LoopTrain): LoopTrain {
  fitSteelLocomotive(train);
  const result = refitLoopTrain(railway, train.id, goodsWagons(steel.maximumWagons), settings);
  if (!result.refitted) {
    throw new Error(`refit refused: ${result.refusal}`);
  }
  return result.train;
}

describe('a train with a steel locomotive', () => {
  it('pulls eight wagons, where an ordinary one pulls six', () => {
    const { railway, train } = bigLoop();
    expect(findLoopTrainRefitRefusal(railway, train.id, goodsWagons(6), settings)).toBeNull();
    expect(findLoopTrainRefitRefusal(railway, train.id, goodsWagons(7), settings)).toBe('tooManyWagons');
    expect(findLoopTrainPurchaseRefusal(railway, goodsWagons(7), settings)).toBe('tooManyWagons');
    expect(lengthened(railway, train).wagons).toHaveLength(8);
    expect(findLoopTrainRefitRefusal(railway, train.id, goodsWagons(9), settings)).toBe('tooManyWagons');
    expect(fitSteelLocomotive(requireValue(railway.trains[train.id], 'train'))).toBe(false);
  });

  it('is not made longer than a platform between junctions can hold', () => {
    const { railway, issueId, train } = bigLoop();
    // Eight plain tiles between the junctions at 10 and 19: room for six wagons, not for eight.
    layFinishedStretch(ground, railway, detour(tile(10, 6), tile(19, 6), 2), issueId);
    expect(placeLoopStation(railway, tile(14, 6), settings, issueId).placed).toBe(true);
    fitSteelLocomotive(train);
    expect(findLoopTrainRefitRefusal(railway, train.id, goodsWagons(8), settings)).toBe('platformsTooShort');
    expect(findLoopTrainRefitRefusal(railway, train.id, goodsWagons(6), settings)).toBeNull();
  });

  it('while it runs long, holds new stations and junctions to its length', () => {
    expect(stationStretchTiles(settings, [2, 8])).toBe(9);
    const { railway, issueId, train } = bigLoop();
    layFinishedStretch(ground, railway, detour(tile(10, 6), tile(19, 6), 2), issueId);
    expect(findLoopStationRefusal(railway, tile(14, 6), settings)).toBeNull();
    expect(placeLoopStation(railway, tile(30, 6), settings, issueId).placed).toBe(true);
    // Seven tiles from the corner's side of the station to a junction at 26 and one at 34,14: tried before and after.
    const crowding = detour(tile(23, 22), tile(14, 22), 24);
    expect(placeLoopStation(railway, tile(18, 22), settings, issueId).placed).toBe(true);
    expect(planStretch(ground, railway, crowding, settings).outlook).toMatchObject({ kind: 'wakes' });
    lengthened(railway, train);
    expect(findLoopStationRefusal(railway, tile(14, 6), settings)).toBe('tooCloseToJunction');
    expect(planStretch(ground, railway, crowding, settings).outlook).toMatchObject({ kind: 'cannotWake', refusal: { reason: 'junctionNotAllowedHere' } });
  });

  it('calls at platforms without ever standing on a junction, and delivers', () => {
    const { railway, issueId, train } = bigLoop();
    layFinishedStretch(ground, railway, detour(tile(10, 6), tile(20, 6), 2), issueId);
    const stations = [tile(15, 6), tile(15, 2), tile(20, 22)].flatMap((at) => {
      const result = placeLoopStation(railway, at, settings, issueId);
      return result.placed ? [result.station] : [];
    });
    lengthened(railway, train);
    const [first, second, third] = stations.map((station) => requireValue(station, 'station'));
    const from = requireValue(first, 'first station');
    const onTheSideLoop = requireValue(second, 'second station');
    const to = requireValue(third, 'third station');
    const asked =
      addGoodsToPlatform(from, 'wood', 30, { kind: 'station', stationId: to.id }, 0, settings) +
      addGoodsToPlatform(to, 'steel', 30, { kind: 'station', stationId: onTheSideLoop.id }, 0, settings);
    const network = networkOf(railway);
    const junctionKeys = new Set(network.tiles.filter((_trackTile, index) => isJunction(network, index)).map((trackTile) => tileKey(trackTile.tile)));
    let standingChecks = 0;
    const events = runTicks(railway, issueId, 1, 5000, () => {
      for (const standing of Object.values(railway.trains).filter((candidate) => candidate.activity.kind === 'atStation')) {
        standingChecks += 1;
        expect(heldTilesOf(standing, settings).filter((held) => junctionKeys.has(tileKey(held)))).toEqual([]);
      }
    });
    expect(standingChecks).toBeGreaterThan(50);
    expect(events.reduce((total, event) => total + (event.kind === 'goodsDelivered' ? event.amount : 0), 0)).toBe(asked);
  });

  it('climbs faster than an ordinary one with the same load, and runs no faster on the flat', () => {
    const { railway, train } = bigLoop();
    const [low, next] = networkOf(railway).tiles;
    const from = requireValue(low, 'track');
    const to = requireValue(next, 'track');
    const uphill = { ...to, railLevel: from.railLevel + 1 };
    const heavy = { ...train, wagons: goodsWagons(5) };
    const steelTrain = { ...heavy, hasSteelLocomotive: true };
    expect(trainStepSpeedTilesPerSecond(from, uphill, steelTrain, settings)).toBeGreaterThan(trainStepSpeedTilesPerSecond(from, uphill, heavy, settings));
    expect(trainStepSpeedTilesPerSecond(from, to, steelTrain, settings)).toBe(trainStepSpeedTilesPerSecond(from, to, heavy, settings));
  });

  it('gives back its steel with everything else when it is removed', () => {
    const { railway, train } = bigLoop();
    fitSteelLocomotive(train);
    const refund = removeLoopTrain(railway, train.id, settings)?.refund;
    expect(refund).toEqual({ ...loopTrainCost(train.wagons, settings), ...steel.extraCost });
  });
});
