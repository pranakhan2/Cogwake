// Balance numbers for the loop railway (docs/LOOP_RAILWAY.md): every piece
// of track lies on a one-way circuit, and trains route themselves by supply
// and demand. What track, bridges, stations and wagons cost, how steep track
// may be and how bridges span still come from the hand-drawn railway's
// settings (`track`); the numbers here are the ones the loop rules add.

import { railwaySettings, type RailwaySettings } from './railway';

/** How the game shapes the circuits it completes for the player. */
export interface CircuitShapeSettings {
  /** The island's first loop is never shorter than this, so it holds a train with room to move. */
  readonly shortestFirstLoopTiles: number;
  /** A side loop lays at least this many new tiles between leaving the track and rejoining it. */
  readonly shortestBranchTiles: number;
  /**
   * The automatically found way back keeps this share of the drawn leg's
   * length away from it (within the bounds below), so the circuit comes out
   * round-ish rather than as two lines side by side.
   */
  readonly returnLegApartShare: number;
  readonly returnLegApartLeastTiles: number;
  readonly returnLegApartMostTiles: number;
  /**
   * Rejoining costs this much (in tiles of route) per tile a train would run
   * along the existing track between the two ends of the side loop, so the
   * game rejoins a little further along rather than far round the island.
   */
  readonly rejoinTrackDistancePenaltyPerTile: number;
}

/** How trains move: unhurried, with gentle starts and stops. */
export interface LoopTrainSettings {
  /** Speed on the flat; uphill and on bridges a share of it (see track.trains). */
  readonly cruiseTilesPerSecond: number;
  readonly accelerationTilesPerSecondSquared: number;
  readonly brakingTilesPerSecondSquared: number;
  /** Clear track a train keeps between its nose and the track held by the train ahead. */
  readonly followingGapTiles: number;
  /** A train with business at a station stands at least this long: a relaxed stop. */
  readonly shortestStopSeconds: number;
  /** Goods move between wagons and platform in rounds of at most loadingRoundUnits of each good, each round taking this long. */
  readonly loadingRoundSeconds: number;
  readonly loadingRoundUnits: number;
  /** Passengers board or alight this many per loading round. */
  readonly passengersPerLoadingRound: number;
  /** A train with nothing to do may rest at a station only while no other train is this close behind it. */
  readonly idleRestClearBehindTiles: number;
  /**
   * A train kept waiting this long at a junction takes any free way on, not
   * only the one towards its call; this is what keeps trains from ever
   * holding each other up for good.
   */
  readonly detourAfterWaitingSeconds: number;
}

/** How the dispatcher weighs work against work when it gives a free train something to do. */
export interface DispatchSettings {
  /** Each second goods or passengers have waited adds this to their urgency. */
  readonly urgencyPerSecondWaiting: number;
  /** Each second a train would run to reach a pickup takes this off its urgency for that train. */
  readonly urgencyLostPerSecondAway: number;
  /** A second job joins a train's round only if it adds no more than this to the round's running time. */
  readonly combineDetourAllowanceSeconds: number;
  readonly mostCallsPerRound: number;
  /** Trains with nothing to do look for work this often. */
  readonly idleRecheckTicks: number;
}

/** When the railway's figures name something as slowing things down. */
export interface RailwayFiguresSettings {
  /** Seconds a minute trains spend crawling up one stretch before it is called a steep climb. */
  readonly steepClimbSecondsPerMinute: number;
  /** Seconds a minute trains spend queueing for one junction before it is called a queue. */
  readonly mergeQueueSecondsPerMinute: number;
  /** Goods or passengers waiting longer than this, with every train busy, means too few trains. */
  readonly longWaitSeconds: number;
  /** A station with something waiting that no train has called at for this long is unserved. */
  readonly unservedStationSeconds: number;
}

export interface PassengerTravelSettings {
  /** Stations this close (straight-line tiles) to where a journey starts or ends are offered. */
  readonly stationReachTiles: number;
}

export interface LoopRailwaySettings {
  /** Costs, climbs, bridges, wagons, refunds and build times shared with the hand-drawn railway. */
  readonly track: RailwaySettings;
  readonly circuits: CircuitShapeSettings;
  readonly trains: LoopTrainSettings;
  readonly dispatch: DispatchSettings;
  readonly figures: RailwayFiguresSettings;
  readonly passengerTravel: PassengerTravelSettings;
}

export const loopRailwaySettings: LoopRailwaySettings = {
  track: railwaySettings,
  circuits: {
    shortestFirstLoopTiles: 12,
    shortestBranchTiles: 3,
    returnLegApartShare: 0.35,
    returnLegApartLeastTiles: 3,
    returnLegApartMostTiles: 6,
    rejoinTrackDistancePenaltyPerTile: 0.15,
  },
  trains: {
    cruiseTilesPerSecond: 2.6,
    accelerationTilesPerSecondSquared: 0.4,
    brakingTilesPerSecondSquared: 0.6,
    followingGapTiles: 1,
    shortestStopSeconds: 5,
    loadingRoundSeconds: 2,
    loadingRoundUnits: 5,
    passengersPerLoadingRound: 4,
    idleRestClearBehindTiles: 8,
    detourAfterWaitingSeconds: 6,
  },
  dispatch: {
    urgencyPerSecondWaiting: 1,
    urgencyLostPerSecondAway: 0.5,
    combineDetourAllowanceSeconds: 15,
    mostCallsPerRound: 6,
    idleRecheckTicks: 10,
  },
  figures: {
    steepClimbSecondsPerMinute: 20,
    mergeQueueSecondsPerMinute: 10,
    longWaitSeconds: 90,
    unservedStationSeconds: 120,
  },
  passengerTravel: { stationReachTiles: 6 },
};
