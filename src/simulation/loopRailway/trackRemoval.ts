// Taking up track. The player picks a tile; the query says what comes up
// with it, what is left dormant, what comes back, and which stations,
// trains and works are affected, so the interface can show it all before
// anything happens.
// - Dormant track comes up a whole line at a time (the stretches still
//   being laid on it too), refunded in full, with any closed stations on it.
// - Track in service comes up a stretch at a time, junction to junction
//   (trackStretches). Whatever is left off the biggest remaining circuit is
//   not taken up but goes dormant: its trains are lifted off and its
//   stations close until the player brings the line round again. Trains
//   lifted off are set down on the track still in service, or sent on
//   their way until a gap appears, and refunded in full (with what they
//   carry) beyond what the smaller network may hold.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { dormantLineThrough } from './dormantLines';
import { trackGoneDormant } from './dormantFromService';
import type { LoopRailway, LoopStation, LoopStationId, LoopTrain, LoopTrainId, TrackStretchId } from './loopRailwayState';
import { removeLoopStation } from './loopStations';
import { costOfTrackTiles } from './stretchPlanning';
import { takeUpDormantTiles } from './stretchWorks';
import { heldTilesOf, holdingOf } from './trackHolding';
import { networkOf } from './trackNetwork';
import { stretchRemovalAt } from './trackStretches';
import { wagonCountsOf } from './trainCapacity';
import { setDownOrSend } from './trainDeliveries';
import { loopTrainCost, railwayHoldsTrains } from './trainPurchase';

export interface TrackRemovalPreview {
  /** The tiles that come up: a stretch of track in service, or a whole dormant line. */
  readonly stretch: readonly TileCoordinate[];
  /** Track in service left off every circuit, which goes dormant. */
  readonly goesDormant: readonly TileCoordinate[];
  /** True when no track at all is left on the island. */
  readonly removesEverything: boolean;
  /** Stations that come up with the track, refunded. */
  readonly stationIds: readonly LoopStationId[];
  /** Stations on track that goes dormant: they close until it wakes. */
  readonly closingStationIds: readonly LoopStationId[];
  /** Trains standing on track that comes up or goes dormant: set down elsewhere, sent on their way, or refunded beyond the cap. */
  readonly trainIdsToMove: readonly LoopTrainId[];
  /** Stretches still being laid on a dormant line that comes up: their works end. */
  readonly cancelledStretchIds: readonly TrackStretchId[];
  /** Track and stations; trains refunded are only known once it is done. */
  readonly refund: ResourceAmounts;
}

export interface TrackRemovalResult extends TrackRemovalPreview {
  readonly removedStations: readonly LoopStation[];
  /** Closed stations as they stood just before closing, with what waited on them, for integration to hand back. */
  readonly closedStations: readonly LoopStation[];
  readonly movedTrainIds: readonly LoopTrainId[];
  /** Trains with no clear place just now: they come on at the first gap. */
  readonly onTheWayTrainIds: readonly LoopTrainId[];
  /** Trains taken off, with what they carried, for integration to hand back. */
  readonly refundedTrains: readonly LoopTrain[];
  /** The refund in full, trains included. */
  readonly totalRefund: ResourceAmounts;
}

/** What taking up the track through `tile` would do; null if there is no track there. */
export function previewTrackRemoval(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalPreview | null {
  return railway.dormantTrack[tileKey(tile)] !== undefined ? previewDormantRemoval(railway, tile, settings) : previewInServiceRemoval(railway, tile, settings);
}

/** Takes up the track through `tile`; null if there is no track there. */
export function removeTrackStretch(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalResult | null {
  const preview = previewTrackRemoval(railway, tile, settings);
  if (preview === null) {
    return null;
  }
  if (railway.dormantTrack[tileKey(tile)] !== undefined) {
    preview.cancelledStretchIds.forEach((stretchId) => delete railway.stretchesBeingBuilt[stretchId]);
    const removedStations = takeUpDormantTiles(railway, new Set(preview.stretch.map(tileKey)));
    return { ...preview, removedStations, closedStations: [], movedTrainIds: [], onTheWayTrainIds: [], refundedTrains: [], totalRefund: preview.refund };
  }
  const removal = stretchRemovalAt(networkOf(railway), tile);
  if (removal === null) {
    return null;
  }
  const removedStations = preview.stationIds.map((stationId) => removeLoopStation(railway, stationId, settings)?.station).filter((station) => station !== undefined);
  const closedStations = preview.closingStationIds.map((stationId) => closeStation(railway, stationId, settings)).filter((station) => station !== null);
  const before = railway.track;
  railway.track = removal.remainingTrack;
  railway.dormantTrack = trackGoneDormant(railway, before, removal.cutOff);
  railway.trackRevision += 1;
  const goingKeys = new Set([...preview.stretch, ...preview.goesDormant].map(tileKey));
  stopReservationsShortOf(railway, goingKeys);
  const { movedTrainIds, onTheWayTrainIds, refundedTrains, trainRefund } = resettleTrains(railway, preview.trainIdsToMove, settings);
  return { ...preview, removedStations, closedStations, movedTrainIds, onTheWayTrainIds, refundedTrains, totalRefund: addAmounts(preview.refund, trainRefund) };
}

function previewDormantRemoval(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalPreview | null {
  const line = dormantLineThrough(railway.dormantTrack, railway.track, tile);
  if (line === null) {
    return null;
  }
  const keys = new Set(line.tiles.map(tileKey));
  const stationIds = Object.values(railway.closedStations).filter((station) => keys.has(tileKey(station.tile))).map((station) => station.id).sort();
  const cancelledStretchIds = Object.values(railway.stretchesBeingBuilt)
    .filter((stretch) => stretch.tiles.some((stretchTile) => keys.has(tileKey(stretchTile))))
    .map((stretch) => stretch.id)
    .sort();
  const going = line.tiles.map((lineTile) => railway.dormantTrack[tileKey(lineTile)]).filter((trackTile) => trackTile !== undefined);
  return {
    stretch: line.tiles,
    goesDormant: [],
    removesEverything: Object.keys(railway.track).length === 0 && Object.keys(railway.dormantTrack).length === line.tiles.length,
    stationIds,
    closingStationIds: [],
    trainIdsToMove: [],
    cancelledStretchIds,
    refund: stationIds.reduce<ResourceAmounts>((total) => addAmounts(total, settings.track.stationCost), costOfTrackTiles(going, settings)),
  };
}

function previewInServiceRemoval(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalPreview | null {
  const removal = stretchRemovalAt(networkOf(railway), tile);
  if (removal === null) {
    return null;
  }
  const stretchKeys = new Set(removal.stretch.map(tileKey));
  const dormantKeys = new Set(removal.cutOff.map(tileKey));
  const stationsOn = (keys: ReadonlySet<string>) => Object.values(railway.stations).filter((station) => keys.has(tileKey(station.tile))).map((station) => station.id).sort();
  const stationIds = stationsOn(stretchKeys);
  const goingTiles = [...stretchKeys].map((key) => railway.track[key]).filter((trackTile) => trackTile !== undefined);
  const trainIdsToMove = Object.values(railway.trains)
    .filter((train) => heldTilesOf(train, settings).some((held) => stretchKeys.has(tileKey(held)) || dormantKeys.has(tileKey(held))))
    .map((train) => train.id)
    .sort();
  return {
    stretch: removal.stretch,
    goesDormant: removal.cutOff,
    removesEverything: Object.keys(removal.remainingTrack).length === 0 && removal.cutOff.length === 0 && Object.keys(railway.dormantTrack).length === 0,
    stationIds,
    closingStationIds: stationsOn(dormantKeys),
    trainIdsToMove,
    cancelledStretchIds: [],
    refund: stationIds.reduce<ResourceAmounts>((total) => addAmounts(total, settings.track.stationCost), costOfTrackTiles(goingTiles, settings)),
  };
}

/** The station closes: trains forget it, and it waits, empty, on the dormant track. Returns it as it stood, with what waited on it. */
function closeStation(railway: LoopRailway, stationId: LoopStationId, settings: LoopRailwaySettings): LoopStation | null {
  const removed = removeLoopStation(railway, stationId, settings);
  if (removed === null) {
    return null;
  }
  const station = removed.station;
  railway.closedStations[station.id] = { ...station, tile: { ...station.tile }, goods: [], passengers: [], wants: {}, takesForStorage: {}, storage: {} };
  return station;
}

/** Trains may not hold on to track that is gone: their reservations end short of it, and they stop. */
function stopReservationsShortOf(railway: LoopRailway, goingKeys: ReadonlySet<string>): void {
  for (const train of Object.values(railway.trains)) {
    const firstGone = train.reservedTiles.findIndex((reserved) => goingKeys.has(tileKey(reserved)));
    if (firstGone !== -1) {
      train.reservedTiles = train.reservedTiles.slice(0, firstGone);
      train.speedTilesPerSecond = 0;
    }
  }
}

/**
 * Sets the trains down again on the track left in service, nearest their
 * old place, in id order, or sends them on their way if there is no clear
 * place just now. A train is refunded when the smaller network could no
 * longer hold it without risk of jamming.
 */
function resettleTrains(railway: LoopRailway, trainIds: readonly LoopTrainId[], settings: LoopRailwaySettings) {
  const lifted = trainIds.map((trainId) => railway.trains[trainId]).filter((train) => train !== undefined);
  lifted.forEach((train) => delete railway.trains[train.id]);
  const holding = holdingOf(railway, settings);
  const wagonCounts = wagonCountsOf(railway);
  const movedTrainIds: LoopTrainId[] = [];
  const onTheWayTrainIds: LoopTrainId[] = [];
  const refundedTrains: LoopTrain[] = [];
  let trainRefund: ResourceAmounts = {};
  for (const train of lifted) {
    if (!railwayHoldsTrains(railway, [...wagonCounts, train.wagons.length], settings)) {
      refundedTrains.push(train);
      trainRefund = addAmounts(trainRefund, loopTrainCost(train.wagons, settings));
      continue;
    }
    wagonCounts.push(train.wagons.length);
    const setDown = setDownOrSend(railway, train, train.trail.tiles[0] ?? null, settings, holding);
    (setDown ? movedTrainIds : onTheWayTrainIds).push(train.id);
  }
  return { movedTrainIds, onTheWayTrainIds, refundedTrains, trainRefund };
}
