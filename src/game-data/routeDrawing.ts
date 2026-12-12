// How the game picks a route when the player draws track or a road from one
// place to another (GAME_DESIGN.md section 8, "Drawing track and roads").
// The router looks for the cheapest legal route; these weights say what
// "cheap" means, in tiles of plain route: a weight of 3 means "as bad as
// three more tiles of length". They shape the route, not what it costs to
// build.

export interface RouteDrawingSettings {
  /** Each quarter turn: high for track, so it runs in long straights and never staircases. */
  readonly bendPenaltyTiles: number;
  /** Each step of one level up or down, so routes keep to the flat where it costs little. */
  readonly slopePenaltyTiles: number;
  /** Each tile of bridge on top of its length, so water is bridged only where it saves going round. */
  readonly bridgeTilePenaltyTiles: number;
  /** Each level crossing of a road over track, or track over a road. */
  readonly levelCrossingPenaltyTiles: number;
  /**
   * Following the finger: each tile of route costs this much more per tile
   * it lies from the line through the points the finger passed, so the
   * player steers the route by where they drag.
   */
  readonly fingerPullPerTileAway: number;
  /** Beyond this distance from the finger's line a tile costs no more, so the pull never forces a silly detour. */
  readonly fingerPullFarthestTiles: number;
  /** A drag that starts or ends this close to existing track (or a building, for a road) snaps onto it. */
  readonly snapReachTiles: number;
}

export const trackRouteDrawing: RouteDrawingSettings = {
  bendPenaltyTiles: 4,
  slopePenaltyTiles: 0.5,
  bridgeTilePenaltyTiles: 3,
  levelCrossingPenaltyTiles: 1,
  fingerPullPerTileAway: 0.3,
  fingerPullFarthestTiles: 4,
  snapReachTiles: 2,
};

export const roadRouteDrawing: RouteDrawingSettings = {
  bendPenaltyTiles: 0.4,
  slopePenaltyTiles: 0.3,
  bridgeTilePenaltyTiles: 2,
  levelCrossingPenaltyTiles: 1,
  fingerPullPerTileAway: 0.3,
  fingerPullFarthestTiles: 4,
  snapReachTiles: 1,
};
