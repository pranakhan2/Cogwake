// Stations close to junctions: a station goes only where the longest train
// allowed, standing at the platform, stays clear of every junction; a side
// loop that would crowd a station does not wake; a station on dormant track
// is closed until it wakes; and a train standing at a platform never holds
// a junction tile.

import { describe, expect, it } from 'vitest';
import { planStretch } from '../../src/simulation/loopRailway/stretchPlanning';
import { addGoodsToPlatform, findLoopStationRefusal, legalStationTiles, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { stationStretchTiles, stretchHoldsStation } from '../../src/simulation/loopRailway/plainStretches';
import { heldTilesOf } from '../../src/simulation/loopRailway/trackHolding';
import { isJunction, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { tileKey } from '../../src/simulation/railway/tileSteps';
import { detour, flatGround, layFinishedStretch, idIssuer, rectangleRailway, runTicks, settings, tile } from './loopTestGround';

const ground = flatGround(32, 22);

function loopWithSideLoop() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  layFinishedStretch(ground, railway, detour(tile(12, 5), tile(17, 5), 1), issueId);
  return { railway, issueId };
}

describe('stations close to junctions', () => {
  it('needs plain track for the longest train about the platform', () => {
    expect(stationStretchTiles(settings)).toBe(7);
  });

  it('refuses a station a full-length train would foul a junction from, and lists where one may go', () => {
    const { railway } = loopWithSideLoop();
    const network = networkOf(railway);
    const legal = new Set(legalStationTiles(railway, settings).map(tileKey));
    let refusedNearJunction = 0;
    network.tiles.forEach((trackTile, index) => {
      const refusal = findLoopStationRefusal(railway, trackTile.tile, settings);
      expect(legal.has(tileKey(trackTile.tile))).toBe(refusal === null);
      if (shapeOf(network, index) === 'straight' && !trackTile.isBridge && !trackTile.hasLevelCrossing) {
        expect(refusal === null).toBe(stretchHoldsStation(network, index, settings));
        refusedNearJunction += refusal === 'tooCloseToJunction' ? 1 : 0;
      }
    });
    // The side loop's own straight tiles lie between its two junctions, too short a stretch.
    expect(refusedNearJunction).toBeGreaterThan(0);
    expect(legal.size).toBeGreaterThan(20);
  });

  it('wakes no side loop whose ends crowd a station between them', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    expect(placeLoopStation(railway, tile(12, 5), settings, issueId).placed).toBe(true);
    const crowding = planStretch(ground, railway, detour(tile(10, 5), tile(15, 5), 1), settings);
    expect(crowding.outlook).toMatchObject({ kind: 'cannotWake', refusal: { reason: 'junctionNotAllowedHere' } });
    layFinishedStretch(ground, railway, detour(tile(16, 5), tile(21, 5), 1), issueId);
    const network = networkOf(railway);
    expect(shapeOf(network, network.indexByKey.get('16,5') ?? -1)).toBe('diverge');
    expect(stretchHoldsStation(network, network.indexByKey.get('12,5') ?? -1, settings)).toBe(true);
  });

  it('keeps a station on dormant track closed until the track wakes', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const line = detour(tile(8, 5), tile(22, 5), 1);
    layFinishedStretch(ground, railway, line.slice(0, 10), issueId);
    const placed = placeLoopStation(railway, tile(12, 1), settings, issueId);
    expect(placed.placed).toBe(true);
    const stationId = placed.placed ? placed.station.id : '';
    expect(railway.closedStations[stationId]).toBeDefined();
    expect(railway.stations[stationId]).toBeUndefined();
    layFinishedStretch(ground, railway, line.slice(9), issueId);
    expect(railway.stations[stationId]).toBeDefined();
    expect(railway.closedStations[stationId]).toBeUndefined();
  });

  it('keeps a train standing at a platform off every junction', () => {
    const { railway, issueId } = loopWithSideLoop();
    const network = networkOf(railway);
    // The legal station tiles nearest a junction: a full-length train there stands right up to it.
    const legal = legalStationTiles(railway, settings);
    const junctionTiles = network.tiles.filter((_trackTile, index) => isJunction(network, index)).map((trackTile) => trackTile.tile);
    const distance = (at: { column: number; row: number }) => Math.min(...junctionTiles.map((junction) => Math.abs(junction.column - at.column) + Math.abs(junction.row - at.row)));
    const [nearest, secondNearest] = [...legal].sort((first, second) => distance(first) - distance(second));
    const placed = [nearest, secondNearest].map((at) => (at === undefined ? null : placeLoopStation(railway, at, settings, issueId)));
    const [from = null, to = null] = placed.map((result) => (result?.placed ? result.station : null));
    expect(from).not.toBeNull();
    expect(to).not.toBeNull();
    buyLoopTrain(railway, Array.from({ length: settings.track.trains.maximumWagons }, () => 'goodsWagon'), settings, issueId);
    let asked = 0;
    if (from !== null && to !== null) {
      asked += addGoodsToPlatform(from, 'wood', 30, { kind: 'station', stationId: to.id }, 0, settings);
      asked += addGoodsToPlatform(to, 'stone', 30, { kind: 'station', stationId: from.id }, 0, settings);
    }
    expect(asked).toBeGreaterThan(0);
    const junctionKeys = new Set(junctionTiles.map(tileKey));
    let standingChecks = 0;
    const events = runTicks(railway, issueId, 1, 4000, () => {
      for (const train of Object.values(railway.trains).filter((candidate) => candidate.activity.kind === 'atStation')) {
        standingChecks += 1;
        expect(heldTilesOf(train, settings).filter((held) => junctionKeys.has(tileKey(held)))).toEqual([]);
      }
    });
    expect(standingChecks).toBeGreaterThan(100);
    expect(events.filter((event) => event.kind === 'goodsDelivered').reduce((total, event) => total + (event.kind === 'goodsDelivered' ? event.amount : 0), 0)).toBe(asked);
  });
});
