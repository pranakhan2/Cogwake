import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState, TileCoordinate } from '../../src/simulation/GameState';
import { connectStations } from '../../src/simulation/transport/connectStations';
import { tileAt } from '../../src/simulation/world/tileMap';
import { bendsIn, buildAt, connect, createHandBuiltWorld, isLandTile, stepsOnlyAcrossEdges } from './handBuiltWorld';

const openField = ['~~~~~~~~~~~~', '~..........~', '~..........~', '~..........~', '~..........~', '~~~~~~~~~~~~'];

function attemptConnection(state: GameState, from: Building, to: Building) {
  return connectStations(state, gameData, { kind: 'connectStations', fromStationId: from.id, toStationId: to.id });
}

function segmentTilesOf(state: GameState, lineId: string, segmentIndex = 0): readonly TileCoordinate[] {
  const segmentId = state.trainLines[lineId]?.trackSegmentIds[segmentIndex] ?? '';
  return state.trackSegments[segmentId]?.tiles ?? [];
}

describe('track routing', () => {
  it('lays track over land in edge steps from one station to the other', () => {
    const state = createHandBuiltWorld(openField);
    const from = buildAt(state, 'station', 1, 1);
    const to = buildAt(state, 'station', 8, 3);
    const tiles = segmentTilesOf(state, connect(state, from, to).id);
    expect(tiles[0]).toEqual(from.tile);
    expect(tiles[tiles.length - 1]).toEqual(to.tile);
    expect(stepsOnlyAcrossEdges(tiles)).toBe(true);
    expect(tiles.every((tile) => isLandTile(state, tile))).toBe(true);
  });

  it('prefers the gentlest path: the shortest route with the fewest bends', () => {
    const state = createHandBuiltWorld(openField);
    const tiles = segmentTilesOf(
      state,
      connect(state, buildAt(state, 'station', 1, 1), buildAt(state, 'station', 8, 3)).id,
    );
    expect(tiles).toHaveLength(7 + 2 + 1);
    expect(bendsIn(tiles)).toBe(1);
  });

  it('runs track around buildings other than the two stations', () => {
    const state = createHandBuiltWorld(openField);
    const from = buildAt(state, 'station', 1, 2);
    const to = buildAt(state, 'station', 8, 2);
    for (const row of [1, 2, 3]) {
      buildAt(state, 'cottage', 4, row);
    }
    const tiles = segmentTilesOf(state, connect(state, from, to).id);
    const tilesBetweenStations = tiles.slice(1, -1);
    expect(tilesBetweenStations.every((tile) => tileAt(state.map, tile)?.buildingId === null)).toBe(true);
    expect(tiles).toContainEqual({ column: 4, row: 4 });
  });

  it('keeps track on land, going round water', () => {
    const state = createHandBuiltWorld(['~~~~~~~~~', '~...~...~', '~...~...~', '~.......~', '~~~~~~~~~']);
    const tiles = segmentTilesOf(
      state,
      connect(state, buildAt(state, 'station', 1, 1), buildAt(state, 'station', 7, 1)).id,
    );
    expect(tiles.every((tile) => isLandTile(state, tile))).toBe(true);
    expect(tiles).toContainEqual({ column: 4, row: 3 });
  });

  it('crosses existing track only at a right angle, as a level crossing', () => {
    const state = createHandBuiltWorld(openField);
    connect(state, buildAt(state, 'station', 1, 2), buildAt(state, 'station', 10, 2));
    const crossingLine = connect(state, buildAt(state, 'station', 5, 1), buildAt(state, 'station', 5, 4));
    expect(segmentTilesOf(state, crossingLine.id)).toEqual([
      { column: 5, row: 1 },
      { column: 5, row: 2 },
      { column: 5, row: 3 },
      { column: 5, row: 4 },
    ]);
  });

  it('never bends on a tile that already has track', () => {
    const state = createHandBuiltWorld(openField);
    connect(state, buildAt(state, 'station', 1, 2), buildAt(state, 'station', 10, 2));
    // Going from row 1 to row 3 means crossing row 2, which must be done straight.
    const line = connect(state, buildAt(state, 'station', 2, 1), buildAt(state, 'station', 8, 3));
    const tiles = segmentTilesOf(state, line.id);
    const crossingIndex = tiles.findIndex((tile) => tile.row === 2);
    expect(tiles[crossingIndex - 1]?.column).toBe(tiles[crossingIndex]?.column);
    expect(tiles[crossingIndex + 1]?.column).toBe(tiles[crossingIndex]?.column);
  });

  it('never runs along existing track or over a curve', () => {
    const state = createHandBuiltWorld(['~~~~~~~', '~.....~', '~~~.~~~', '~.....~', '~~~~~~~']);
    // The only way between the halves is the one-tile neck at (3, 2).
    connect(state, buildAt(state, 'station', 3, 1), buildAt(state, 'station', 3, 3));
    const result = attemptConnection(state, buildAt(state, 'station', 1, 1), buildAt(state, 'station', 5, 3));
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'noTrackRoute' } });
  });
});

describe('connectStations refusals', () => {
  it('refuses a building that is not a station', () => {
    const state = createHandBuiltWorld(openField);
    const station = buildAt(state, 'station', 1, 1);
    const cottage = buildAt(state, 'cottage', 5, 1);
    expect(attemptConnection(state, station, cottage)).toEqual({
      succeeded: false,
      refusal: { reason: 'notAStation' },
    });
  });

  it('refuses to connect a station to itself', () => {
    const state = createHandBuiltWorld(openField);
    const station = buildAt(state, 'station', 1, 1);
    expect(attemptConnection(state, station, station)).toEqual({
      succeeded: false,
      refusal: { reason: 'sameStation' },
    });
  });

  it('refuses stations on different islands', () => {
    const state = createHandBuiltWorld(['~~~~~~~~~', '~...~...~', '~...~...~', '~~~~~~~~~']);
    const result = attemptConnection(state, buildAt(state, 'station', 1, 1), buildAt(state, 'station', 6, 1));
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'stationsOnDifferentIslands' } });
  });

  it('refuses when no land route exists', () => {
    const state = createHandBuiltWorld(openField);
    const boxedIn = buildAt(state, 'station', 1, 1);
    buildAt(state, 'cottage', 2, 1);
    buildAt(state, 'cottage', 1, 2);
    const result = attemptConnection(state, boxedIn, buildAt(state, 'station', 8, 3));
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'noTrackRoute' } });
    expect(state.trainLines).toEqual({});
    expect(state.trackSegments).toEqual({});
  });

  it('refuses two stations that are already stops of the same line', () => {
    const state = createHandBuiltWorld(openField);
    const first = buildAt(state, 'station', 1, 1);
    const second = buildAt(state, 'station', 5, 1);
    const third = buildAt(state, 'station', 9, 1);
    connect(state, first, second);
    connect(state, second, third);
    expect(attemptConnection(state, second, first)).toEqual({
      succeeded: false,
      refusal: { reason: 'stationAlreadyOnLine' },
    });
    expect(attemptConnection(state, third, first)).toEqual({
      succeeded: false,
      refusal: { reason: 'stationAlreadyOnLine' },
    });
  });
});

describe('creating and extending train lines', () => {
  it('creates a line whose train stands at the first stop, ready to depart', () => {
    const state = createHandBuiltWorld(openField);
    const from = buildAt(state, 'station', 1, 1);
    const to = buildAt(state, 'station', 8, 1);
    const line = connect(state, from, to);
    expect(line.stopStationIds).toEqual([from.id, to.id]);
    expect(line.trackSegmentIds).toHaveLength(1);
    expect(state.trackSegments[line.trackSegmentIds[0] ?? '']).toMatchObject({
      trainLineId: line.id,
      fromStationId: from.id,
      toStationId: to.id,
    });
    expect(line.train).toMatchObject({
      distanceAlongRouteTiles: 0,
      travelDirection: 'towardsLastStop',
      stoppedAt: { stationId: from.id, secondsUntilDeparture: gameData.vehicles.train.stopDurationSeconds },
      cargo: [],
      passengerWorkerIds: [],
      position: from.tile,
    });
  });

  it('extends a line when dragging from its last stop to a station on no line', () => {
    const state = createHandBuiltWorld(openField);
    const first = buildAt(state, 'station', 1, 1);
    const second = buildAt(state, 'station', 5, 1);
    const third = buildAt(state, 'station', 9, 1);
    const line = connect(state, first, second);
    expect(connect(state, second, third).id).toBe(line.id);
    expect(line.stopStationIds).toEqual([first.id, second.id, third.id]);
    expect(state.trackSegments[line.trackSegmentIds[1] ?? '']).toMatchObject({
      fromStationId: second.id,
      toStationId: third.id,
    });
    expect(Object.keys(state.trainLines)).toHaveLength(1);
  });

  it('extends a line from its first stop, keeping the train where it is', () => {
    const state = createHandBuiltWorld(openField);
    const first = buildAt(state, 'station', 5, 1);
    const second = buildAt(state, 'station', 9, 1);
    const newFirst = buildAt(state, 'station', 1, 1);
    const line = connect(state, first, second);
    connect(state, first, newFirst);
    expect(line.stopStationIds).toEqual([newFirst.id, first.id, second.id]);
    const newSegment = state.trackSegments[line.trackSegmentIds[0] ?? ''];
    expect(newSegment?.tiles[0]).toEqual(newFirst.tile);
    expect(newSegment?.tiles[newSegment.tiles.length - 1]).toEqual(first.tile);
    expect(line.train.distanceAlongRouteTiles).toBe(4);
    expect(line.train.position).toEqual(first.tile);
  });

  it('creates a new line when dragging from a stop in the middle of a line', () => {
    const state = createHandBuiltWorld(openField);
    const first = buildAt(state, 'station', 1, 1);
    const middle = buildAt(state, 'station', 5, 1);
    const last = buildAt(state, 'station', 9, 1);
    const line = connect(state, first, middle);
    connect(state, middle, last);
    const branch = connect(state, middle, buildAt(state, 'station', 5, 4));
    expect(branch.id).not.toBe(line.id);
    expect(branch.stopStationIds[0]).toBe(middle.id);
  });

  it('creates a new line when the station dragged to is already on a line', () => {
    const state = createHandBuiltWorld(openField);
    const westLine = connect(state, buildAt(state, 'station', 1, 1), buildAt(state, 'station', 4, 1));
    const eastEnd = buildAt(state, 'station', 7, 4);
    connect(state, eastEnd, buildAt(state, 'station', 10, 4));
    const joining = connect(state, buildAt(state, 'station', 4, 4), eastEnd);
    expect(joining.id).not.toBe(westLine.id);
    expect(Object.keys(state.trainLines)).toHaveLength(3);
  });
});
