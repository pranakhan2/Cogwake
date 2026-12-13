// Development only: the railway and road part of `window.cogwakeDevelopment`.
// The smoke test and the drawing check drag with a real pointer, so they need
// to know where tiles appear on screen and what the drawing tool and the
// railway say afterwards; the screenshot script opens the railway panel and
// inspectors directly.

import type { TransportPreview, WorldView } from '../../presentation';
import { islandIdFor, islandStorageTotals, suggestRoadFor, worksSiteTile, type GameState, type TileCoordinate } from '../../simulation';
import { allTrackTiles, type Railway } from '../../simulation/railway';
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
   * A stretch on the home island: 'buildable' follows the loop the goal card
   * suggests (its start, or on from the end of the track already down);
   * 'pastTheDepot' runs from a line end straight over the depot.
   */
  stretchToDraw(kind: 'buildable' | 'pastTheDepot'): TileCoordinate[];
  /** Glides the camera to centre on the tile, close enough to draw a short stretch (or this many tiles away). */
  lookAtTile(tile: TileCoordinate, zoomTiles?: number): void;
  /** Where a tile's centre appears, in CSS pixels from the page's top left; null without a 3D view. */
  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null;
  /** What the map's drawing tool is showing, in plain values for scripts. */
  transportPreview(): DrawingPreviewSummary | null;
  /** The home island's railway as it stands: main line, branches and level crossings. */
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
  readonly planKind: string | null;
  readonly routeTiles: readonly TileCoordinate[];
  readonly lengthTiles: number;
  readonly bridges: number;
  readonly levelCrossings: number;
}

export interface HomeRailwaySummary {
  readonly mainLine: readonly TileCoordinate[];
  readonly isLoop: boolean;
  readonly branches: readonly (readonly TileCoordinate[])[];
  readonly levelCrossings: readonly TileCoordinate[];
}

/** How many tiles of the suggested loop the smoke test draws: a stretch that fits on a phone screen. */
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
    homeTrackTileCount: () => homeRailway()?.mainLine.tiles.length ?? 0,
    worksCount: () => Object.keys(session.state.works).length,
  };
}

function summaryOf(preview: TransportPreview): DrawingPreviewSummary {
  const blank = { stage: null, finger: null, willBuild: false, stop: null, refusal: null, notes: [], planKind: null, routeTiles: [], lengthTiles: 0, bridges: 0, levelCrossings: 0 };
  switch (preview.tool) {
    case 'drawTrack':
    case 'drawRoad': {
      const plan = preview.plan;
      return {
        ...blank,
        tool: preview.tool,
        stage: preview.stage,
        finger: preview.finger,
        willBuild: preview.willBuild,
        stop: preview.stop?.reason ?? null,
        refusal: plan?.refusals[0]?.reason ?? null,
        notes: preview.notes.map((note) => note.kind),
        planKind: plan !== null && 'kind' in plan ? plan.kind : null,
        routeTiles: plan?.routeTiles ?? [],
        lengthTiles: plan?.newTiles.length ?? 0,
        bridges: plan?.bridges.length ?? 0,
        levelCrossings: preview.notes.filter((note) => note.kind === 'levelCrossing').length,
      };
    }
    case 'removeTrack':
      return { ...blank, tool: preview.tool, stage: preview.isWaiting ? 'waiting' : 'marking', finger: preview.finger, willBuild: preview.plan.refusal === null, refusal: preview.plan.refusal?.reason ?? null, routeTiles: preview.plan.tilesToRemove, lengthTiles: preview.plan.tilesToRemove.length };
    case 'removeRoad':
      return { ...blank, tool: preview.tool, stage: preview.isWaiting ? 'waiting' : 'marking', finger: preview.finger, willBuild: true, routeTiles: preview.plan.tilesToRemove.map((road) => road.tile), lengthTiles: preview.plan.tilesToRemove.length };
    case 'placeStation':
      return { ...blank, tool: preview.tool, routeTiles: [preview.tile], refusal: preview.refusal };
    case 'remove':
      // The kind of thing picked (building, station or train) stands in for a plan kind.
      return { ...blank, tool: preview.tool, stage: 'waiting', finger: preview.finger, planKind: preview.target.kind, routeTiles: [preview.finger] };
  }
}

function homeRailwaySummary(railway: Railway | null): HomeRailwaySummary {
  if (railway === null) {
    return { mainLine: [], isLoop: false, branches: [], levelCrossings: [] };
  }
  return {
    mainLine: railway.mainLine.tiles.map((trackTile) => trackTile.tile),
    isLoop: railway.mainLine.isLoop,
    branches: Object.values(railway.branches).map((branch) => branch.tiles.map((trackTile) => trackTile.tile)),
    levelCrossings: allTrackTiles(railway).filter((trackTile) => trackTile.hasLevelCrossing).map((trackTile) => trackTile.tile),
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

/** The start of the suggested loop; once track is down, the next few tiles on from its end. */
function buildableStretch(session: GameSession): TileCoordinate[] {
  const plan = homeLoopPlanOf(session.state, session.gameData);
  const hasTrack = (session.state.railways[islandIdFor('home')]?.mainLine.tiles.length ?? 0) > 0;
  const stretch = hasTrack ? plan?.closingStretch : plan?.firstStretch;
  return stretch?.slice(0, drawnStretchTiles) ?? [];
}

/**
 * From the end of the main line nearest the depot (one no works carries on
 * from, where there is one), straight over the depot and a few tiles beyond,
 * so the finger crosses the depot as a careless player's would.
 */
function stretchPastTheDepot(state: GameState): TileCoordinate[] {
  const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
  const mainLine = state.railways[islandIdFor('home')]?.mainLine.tiles.map((trackTile) => trackTile.tile) ?? [];
  const firstEnd = mainLine[0];
  const lastEnd = mainLine[mainLine.length - 1];
  if (depot === undefined || firstEnd === undefined || lastEnd === undefined) {
    return [];
  }
  const worksTiles = Object.values(state.works).flatMap((works) => works.remainingSteps.flatMap((step) => step.tiles));
  const isFree = (end: TileCoordinate) => !worksTiles.some((tile) => Math.max(Math.abs(tile.column - end.column), Math.abs(tile.row - end.row)) <= 1);
  const distanceToDepot = (end: TileCoordinate) => Math.hypot(end.column - depot.tile.column, end.row - depot.tile.row);
  const freeEnds = [firstEnd, lastEnd].filter(isFree);
  const start = (freeEnds.length > 0 ? freeEnds : [firstEnd, lastEnd]).reduce((nearest, end) => (distanceToDepot(end) < distanceToDepot(nearest) ? end : nearest));
  const distance = Math.max(1, distanceToDepot(start));
  const beyond = {
    column: Math.round(depot.tile.column + ((depot.tile.column - start.column) / distance) * tilesBeyondTheDepot),
    row: Math.round(depot.tile.row + ((depot.tile.row - start.row) / distance) * tilesBeyondTheDepot),
  };
  return [start, depot.tile, beyond];
}
