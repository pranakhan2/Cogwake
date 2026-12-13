// Development only: the railway and road part of `window.cogwakeDevelopment`.
// The smoke test and the drawing check drag with a real pointer, so they need
// to know where tiles appear on screen and what the drawing tool and the
// railway say afterwards; the screenshot script opens the railway panel and
// inspectors directly.

import type { TransportPreview, WorldView } from '../../presentation';
import {
  everyTrackTile,
  islandIdFor,
  islandStorageTotals,
  loopTrackPiecesOf,
  routeStretchFor,
  stepFrom,
  suggestRoadFor,
  tileAt,
  worksSiteTile,
  type GameState,
  type LoopRailway,
  type RouteRequest,
  type TileCoordinate,
  type TileEdge,
} from '../../simulation';
import type { GameSession } from '../../session';
import { homeLoopPlanOf } from '../guidance/homeLoopPlan';
import { railwayPanelTile } from '../queries/railwayFigures';
import type { DrawingToolKind, TransportToolController } from '../transport/TransportToolController';
import { drawingLandmarks } from './previewDrawingWorld';

export interface DevelopmentRailwayHandle {
  /** Opens the home island's railway panel; false if the island has no track yet. */
  openRailwayPanel(): boolean;
  /** Inspects the home railway's first (or last) station. */
  inspectStation(which?: 'first' | 'last'): boolean;
  inspectTrain(): boolean;
  /** Inspects the first track, road or station still being built. */
  inspectWorks(): boolean;
  /** Lays the longest road the game would suggest for a home island building, so there are works to inspect. */
  startARoad(): boolean;
  useTransportTool(tool: DrawingToolKind): void;
  /**
   * A drag on the home island: 'buildable' is the start of the loop the goal
   * card suggests while the island has no track, and once it has, a few
   * tiles straight out from the side of a plain straight piece (a line left
   * unfinished); 'pastTheDepot' runs from the track straight over the depot.
   */
  stretchToDraw(kind: 'buildable' | 'pastTheDepot'): TileCoordinate[];
  /** The line of track a drag through these points would lay, for a script to drag along as a player follows the ghost. */
  lineOfDrag(request: RouteRequest): readonly TileCoordinate[];
  /** Glides the camera to centre on the tile, close enough to draw a short stretch (or this many tiles away). */
  lookAtTile(tile: TileCoordinate, zoomTiles?: number): void;
  /** Where a tile's centre appears, in CSS pixels from the page's top left; null without a 3D view. */
  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null;
  /** What the map's drawing tool is showing, in plain values for scripts. */
  transportPreview(): DrawingPreviewSummary | null;
  /** The home island's railway as it stands: its track and level crossings. */
  homeRailway(): HomeRailwaySummary;
  /** Every works under way: what it builds and the tiles it covers. */
  worksUnderWay(): readonly { readonly id: string; readonly kind: string; readonly tiles: readonly TileCoordinate[] }[];
  /** What the home island's stores hold. */
  homeStores(): Readonly<Record<string, number>>;
  /** Named tiles of `?preview=drawing`, for the drawing check. */
  readonly drawingLandmarks: typeof drawingLandmarks;
  /** Track tiles laid on the home island, works still under way excluded. */
  homeTrackTileCount(): number;
  worksCount(): number;
}

export interface DrawingPreviewSummary {
  readonly tool: string;
  /** dragging, choosingEnd or waitingToBuild for routes; waiting or marking for removals; null for a station. */
  readonly stage: string | null;
  /** The tile under the finger (or tapped), where the cost tag floats. */
  readonly finger: TileCoordinate | null;
  readonly willBuild: boolean;
  readonly stop: string | null;
  readonly refusal: string | null;
  readonly notes: readonly string[];
  /**
   * For track, what its line will do once built: wakesFirstLoop,
   * wakesSideLoop, staysDormant or cannotWake (null when it cannot be
   * built); for the Remove tool, the kind of thing picked.
   */
  readonly planKind: string | null;
  readonly routeTiles: readonly TileCoordinate[];
  /** For track, why its closed line cannot wake. */
  readonly wakingRefusal: string | null;
  readonly lengthTiles: number;
  readonly bridges: number;
  readonly levelCrossings: number;
}

export interface HomeRailwaySummary {
  /** Track in service and being built. */
  readonly track: readonly TileCoordinate[];
  readonly levelCrossings: readonly TileCoordinate[];
}

/** How many tiles the smoke test draws: a stretch that fits on a phone screen. */
const drawnStretchTiles = 6;
const tilesBeyondTheDepot = 3;
/** How far away the camera ends up when looking at a tile, in tiles. */
const closeUpZoomTiles = 14;

export function railwayHooks(session: GameSession, transport: TransportToolController, worldView: WorldView | null): DevelopmentRailwayHandle {
  const { interaction } = session;
  const homeRailway = () => session.state.railways[islandIdFor('home')] ?? null;
  const selectTile = (tile: TileCoordinate | null | undefined) => {
    interaction.select(tile === null || tile === undefined ? null : { kind: 'tile', tile });
    return tile !== null && tile !== undefined;
  };
  return {
    openRailwayPanel: () => {
      const railway = homeRailway();
      return selectTile(railway === null ? null : railwayPanelTile(railway));
    },
    inspectStation: (which = 'first') => {
      const stations = Object.values(homeRailway()?.stations ?? {});
      return selectTile((which === 'first' ? stations[0] : stations[stations.length - 1])?.tile);
    },
    inspectTrain: () => {
      const train = Object.values(homeRailway()?.trains ?? {})[0];
      interaction.select(train === undefined ? null : { kind: 'train', trainId: train.id });
      return train !== undefined;
    },
    inspectWorks: () => {
      const works = Object.values(session.state.works)[0];
      return selectTile(works === undefined ? null : worksSiteTile(session.state, works));
    },
    startARoad: () => {
      const road = longestSuggestedRoad(session);
      return road !== null && session.submit({ kind: 'layRoad', drawnTiles: road }).succeeded;
    },
    useTransportTool: (tool) => transport.use(tool),
    stretchToDraw: (kind) => (kind === 'buildable' ? buildableStretch(session) : stretchPastTheDepot(session.state)),
    lineOfDrag: (request) => routeStretchFor(session.state, session.gameData, request, false).plan.lineTiles,
    lookAtTile: (tile, zoomTiles = closeUpZoomTiles) => worldView?.focusOnTile(tile, zoomTiles),
    tileOnScreen: (tile) => {
      if (worldView === null) {
        return null;
      }
      return worldView.screenPositionOf(tile.column, worldView.groundHeightAt(tile.column, tile.row), tile.row);
    },
    transportPreview: () => (transport.preview === null ? null : summaryOf(transport.preview)),
    homeRailway: () => homeRailwaySummary(homeRailway()),
    worksUnderWay: () => Object.values(session.state.works).map((works) => ({ id: works.id, kind: works.kind, tiles: works.remainingSteps.flatMap((step) => step.tiles) })),
    homeStores: () => ({ ...islandStorageTotals(session.state, session.gameData, islandIdFor('home')) }),
    drawingLandmarks,
    homeTrackTileCount: () => Object.keys(homeRailway()?.track ?? {}).length,
    worksCount: () => Object.keys(session.state.works).length,
  };
}

function summaryOf(preview: TransportPreview): DrawingPreviewSummary {
  const blank = { stage: null, finger: null, willBuild: false, stop: null, refusal: null, notes: [], planKind: null, routeTiles: [], wakingRefusal: null, lengthTiles: 0, bridges: 0, levelCrossings: 0 };
  switch (preview.tool) {
    case 'drawTrack':
    case 'drawRoad': {
      const plan = preview.plan;
      const common = {
        ...blank,
        tool: preview.tool,
        stage: preview.stage,
        finger: preview.finger,
        willBuild: preview.willBuild,
        stop: preview.stop?.reason ?? null,
        refusal: plan?.refusals[0]?.reason ?? null,
        notes: preview.notes.map((note) => note.kind),
        lengthTiles: plan?.newTiles.length ?? 0,
        bridges: plan?.bridges.length ?? 0,
        levelCrossings: preview.notes.filter((note) => note.kind === 'levelCrossing').length,
      };
      if (preview.tool === 'drawRoad') {
        return { ...common, routeTiles: preview.plan?.routeTiles ?? [] };
      }
      const outlook = preview.plan?.outlook ?? null;
      return {
        ...common,
        planKind: outlook === null ? null : outlook.kind === 'wakes' ? (outlook.isFirstLoop ? 'wakesFirstLoop' : 'wakesSideLoop') : outlook.kind,
        routeTiles: preview.plan?.lineTiles ?? [],
        wakingRefusal: outlook?.kind === 'cannotWake' ? outlook.refusal.reason : null,
      };
    }
    case 'removeRoad':
      return { ...blank, tool: preview.tool, stage: preview.isWaiting ? 'waiting' : 'marking', finger: preview.finger, willBuild: true, routeTiles: preview.plan.tilesToRemove.map((road) => road.tile), lengthTiles: preview.plan.tilesToRemove.length };
    case 'placeStation':
      return { ...blank, tool: preview.tool, routeTiles: [preview.tile], refusal: preview.refusal };
    case 'remove':
      // The kind of thing picked (building, station, train or track) stands in for a plan kind.
      return { ...blank, tool: preview.tool, stage: 'waiting', finger: preview.finger, planKind: preview.target.kind, routeTiles: [preview.finger] };
  }
}

function homeRailwaySummary(railway: LoopRailway | null): HomeRailwaySummary {
  const trackTiles = railway === null ? [] : everyTrackTile(railway);
  return {
    track: trackTiles.map((trackTile) => trackTile.tile),
    levelCrossings: trackTiles.filter((trackTile) => trackTile.hasLevelCrossing).map((trackTile) => trackTile.tile),
  };
}

function longestSuggestedRoad(session: GameSession): TileCoordinate[] | null {
  const homeId = islandIdFor('home');
  const roads = Object.values(session.state.buildings)
    .filter((building) => building.islandId === homeId)
    .map((building) => suggestRoadFor(session.state, session.gameData, building.id))
    .filter((road) => road !== null)
    .sort((first, second) => second.newRoadTiles.length - first.newRoadTiles.length);
  return roads[0]?.routeTiles.slice() ?? null;
}

/** The start of the suggested loop; once track is down, a few tiles out from the side of a plain straight piece. */
function buildableStretch(session: GameSession): TileCoordinate[] {
  const railway = session.state.railways[islandIdFor('home')];
  if (railway === undefined || everyTrackTile(railway).length === 0) {
    return homeLoopPlanOf(session.state, session.gameData)?.tiles.slice(0, drawnStretchTiles) ?? [];
  }
  const trackKeys = new Set(everyTrackTile(railway).map((trackTile) => `${trackTile.tile.column},${trackTile.tile.row}`));
  const isFreeLand = (tile: TileCoordinate) => {
    const mapTile = tileAt(session.state.map, tile);
    return mapTile !== null && mapTile.islandId === railway.islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(`${tile.column},${tile.row}`);
  };
  const straights = loopTrackPiecesOf(railway).filter((piece) => piece.inService && piece.shape === 'straight' && piece.stationId === null && !piece.isBridge);
  for (const piece of straights) {
    for (const side of sidesOf(piece.exitEdges[0] ?? 'north')) {
      const outwards = [piece.tile];
      while (outwards.length <= drawnStretchTiles) {
        const next = stepFrom(outwards[outwards.length - 1] ?? piece.tile, side);
        if (!isFreeLand(next)) {
          break;
        }
        outwards.push(next);
      }
      if (outwards.length > drawnStretchTiles) {
        return outwards;
      }
    }
  }
  return [];
}

/** The two edges square to a straight piece's travel. */
function sidesOf(travel: TileEdge): readonly TileEdge[] {
  return travel === 'north' || travel === 'south' ? ['east', 'west'] : ['north', 'south'];
}

/**
 * From the track tile nearest the depot, clear of works, straight over the
 * depot and a few tiles beyond, so the finger crosses the depot as a
 * careless player's would.
 */
function stretchPastTheDepot(state: GameState): TileCoordinate[] {
  const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
  const railway = state.railways[islandIdFor('home')];
  const trackTiles = railway === undefined ? [] : Object.values(railway.track).map((trackTile) => trackTile.tile);
  if (depot === undefined || trackTiles.length === 0) {
    return [];
  }
  const worksTiles = Object.values(state.works).flatMap((works) => works.remainingSteps.flatMap((step) => step.tiles));
  const isFree = (tile: TileCoordinate) => !worksTiles.some((other) => Math.max(Math.abs(other.column - tile.column), Math.abs(other.row - tile.row)) <= 1);
  const distanceToDepot = (tile: TileCoordinate) => Math.hypot(tile.column - depot.tile.column, tile.row - depot.tile.row);
  const freeTiles = trackTiles.filter(isFree);
  const start = (freeTiles.length > 0 ? freeTiles : trackTiles).reduce((nearest, tile) => (distanceToDepot(tile) < distanceToDepot(nearest) ? tile : nearest));
  const distance = Math.max(1, distanceToDepot(start));
  const beyond = {
    column: Math.round(depot.tile.column + ((depot.tile.column - start.column) / distance) * tilesBeyondTheDepot),
    row: Math.round(depot.tile.row + ((depot.tile.row - start.row) / distance) * tilesBeyondTheDepot),
  };
  return [start, depot.tile, beyond];
}
