// Taking up track. The player picks a stretch; the query says what else
// must come up with it and why, what comes back, and which stations,
// trains and unfinished circuits are affected, so the interface can show
// it all before anything happens. Taking it up then refunds the track
// (bridges included), removes stations on it, cancels circuits being built
// from it, and lifts trains off it onto the nearest track left, refunding
// any that no longer fit.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import { scaledDown } from '../railway/trainPurchase';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { circuitsCancelledWith, circuitsEndingOn, circuitsRefund } from './circuitWorks';
import { costOfPieces } from './circuitPlanning';
import type { CircuitWorksId, LoopRailway, LoopStation, LoopStationId, LoopTrain, LoopTrainId } from './loopRailwayState';
import { removeLoopStation } from './loopStations';
import { heldTilesOf, holdingOf, markHeld } from './trackHolding';
import { networkOf } from './trackNetwork';
import { stretchRemovalAt } from './trackStretches';
import { freePlacesOnNetwork } from './trainPlacement';
import { loopTrainCost, railwayHoldsTrains } from './trainPurchase';

export interface TrackRemovalPreview {
  readonly stretch: readonly TileCoordinate[];
  /** Tiles that must come up too because nothing could reach them or leave them afterwards. */
  readonly cutOff: readonly TileCoordinate[];
  /** True when nothing is left: the island's railway is taken up altogether. */
  readonly removesEverything: boolean;
  readonly stationIds: readonly LoopStationId[];
  /** Trains standing on track that comes up: they are set down elsewhere, or refunded if there is no room. */
  readonly trainIdsToMove: readonly LoopTrainId[];
  readonly cancelledCircuitIds: readonly CircuitWorksId[];
  /** Track, stations and cancelled circuits; trains refunded are only known once it is done. */
  readonly refund: ResourceAmounts;
}

export interface TrackRemovalResult extends TrackRemovalPreview {
  readonly removedStations: readonly LoopStation[];
  readonly movedTrainIds: readonly LoopTrainId[];
  /** Trains taken off, with what they carried, for integration to hand back. */
  readonly refundedTrains: readonly LoopTrain[];
  /** The refund in full, trains included. */
  readonly totalRefund: ResourceAmounts;
}

/** What taking up the stretch through `tile` would do; null if there is no track there. */
export function previewTrackRemoval(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalPreview | null {
  const removal = stretchRemovalAt(networkOf(railway), tile);
  if (removal === null) {
    return null;
  }
  const goingKeys = new Set([...removal.stretch, ...removal.cutOff].map(tileKey));
  const goingTiles = [...goingKeys].map((key) => railway.track[key]).filter((trackTile) => trackTile !== undefined);
  const stationIds = Object.values(railway.stations).filter((station) => goingKeys.has(tileKey(station.tile))).map((station) => station.id).sort();
  const trainIdsToMove = Object.values(railway.trains)
    .filter((train) => heldTilesOf(train, settings).some((held) => goingKeys.has(tileKey(held))))
    .map((train) => train.id)
    .sort();
  const cancelledCircuitIds = circuitsCancelledWith(railway, circuitsEndingOn(railway, goingKeys));
  const trackRefund = scaledDown(costOfPieces(goingTiles, settings), settings.track.trackRefundFraction);
  const stationRefund = stationIds.reduce<ResourceAmounts>((total) => addAmounts(total, scaledDown(settings.track.stationCost, settings.track.stationRefundFraction)), {});
  return {
    stretch: removal.stretch,
    cutOff: removal.cutOff,
    removesEverything: Object.keys(removal.remainingTrack).length === 0,
    stationIds,
    trainIdsToMove,
    cancelledCircuitIds,
    refund: addAmounts(addAmounts(trackRefund, stationRefund), circuitsRefund(railway, cancelledCircuitIds, settings)),
  };
}

/** Takes up the stretch through `tile` and everything cut off by it; null if there is no track there. */
export function removeTrackStretch(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): TrackRemovalResult | null {
  const preview = previewTrackRemoval(railway, tile, settings);
  const removal = stretchRemovalAt(networkOf(railway), tile);
  if (preview === null || removal === null) {
    return null;
  }
  preview.cancelledCircuitIds.forEach((circuitId) => delete railway.unfinishedCircuits[circuitId]);
  const removedStations = preview.stationIds.map((stationId) => removeLoopStation(railway, stationId, settings)?.station).filter((station) => station !== undefined);
  railway.track = removal.remainingTrack;
  railway.trackRevision += 1;
  const goingKeys = new Set([...preview.stretch, ...preview.cutOff].map(tileKey));
  stopReservationsShortOf(railway, goingKeys);
  const { movedTrainIds, refundedTrains, trainRefund } = resettleTrains(railway, preview.trainIdsToMove, settings);
  return { ...preview, removedStations, movedTrainIds, refundedTrains, totalRefund: addAmounts(preview.refund, trainRefund) };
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
 * Sets the trains down again on the track left, nearest their old place,
 * in id order. A train is refunded when no room is left for it or the
 * smaller network could no longer hold it without risk of jamming.
 */
function resettleTrains(railway: LoopRailway, trainIds: readonly LoopTrainId[], settings: LoopRailwaySettings): { movedTrainIds: LoopTrainId[]; refundedTrains: LoopTrain[]; trainRefund: ResourceAmounts } {
  const network = networkOf(railway);
  const lifted = trainIds.map((trainId) => railway.trains[trainId]).filter((train) => train !== undefined);
  lifted.forEach((train) => delete railway.trains[train.id]);
  const holding = holdingOf(railway, settings);
  const wagonCounts = Object.values(railway.trains).map((train) => train.wagons.length);
  const movedTrainIds: LoopTrainId[] = [];
  const refundedTrains: LoopTrain[] = [];
  let trainRefund: ResourceAmounts = {};
  for (const train of lifted) {
    const fits = railwayHoldsTrains(railway, [...wagonCounts, train.wagons.length], settings);
    const [trail] = fits ? freePlacesOnNetwork(network, train.wagons.length, holding, settings, train.trail.tiles[0] ?? null) : [];
    if (trail === undefined) {
      refundedTrains.push(train);
      trainRefund = addAmounts(trainRefund, scaledDown(loopTrainCost(train.wagons, settings), settings.track.trainRefundFraction));
      continue;
    }
    railway.trains[train.id] = train;
    Object.assign(train, { trail, reservedTiles: [], speedTilesPerSecond: 0, activity: { kind: 'running' }, plan: [], waitingSinceTick: null, holdReason: null });
    markHeld(holding, train, settings);
    wagonCounts.push(train.wagons.length);
    movedTrainIds.push(train.id);
  }
  return { movedTrainIds, refundedTrains, trainRefund };
}
