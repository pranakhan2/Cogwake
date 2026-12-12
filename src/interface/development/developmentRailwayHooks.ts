// Development only: the railway and road part of `window.cogwakeDevelopment`.
// The smoke test drags along `stretchToDraw` with a real pointer, so it needs
// to know where tiles appear on screen; the screenshot script opens the
// railway panel and inspectors directly.

import type { WorldView } from '../../presentation';
import { islandIdFor, suggestRoadFor, worksSiteTile, type GameState, type TileCoordinate } from '../../simulation';
import type { GameSession } from '../../session';
import { homeLoopPlanOf } from '../guidance/homeLoopPlan';
import { railwayPanelTile } from '../queries/railwayFigures';
import type { DrawingToolKind, TransportToolController } from '../transport/TransportToolController';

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
   * 'refused' runs through the depot.
   */
  stretchToDraw(kind: 'buildable' | 'refused'): TileCoordinate[];
  /** Glides the camera to centre on the tile, close enough to draw a short stretch. */
  lookAtTile(tile: TileCoordinate): void;
  /** Where a tile's centre appears, in CSS pixels from the page's top left; null without a 3D view. */
  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null;
  /** What the drawing bar is showing: the tool, whether the stretch waits for Confirm, and its refusal. */
  transportPreview(): { readonly tool: string; readonly isPending: boolean; readonly refusal: string | null } | null;
  /** Track tiles laid on the home island, works still under way excluded. */
  homeTrackTileCount(): number;
  worksCount(): number;
}

/** How many tiles of the suggested loop the smoke test draws: a stretch that fits on a phone screen. */
const drawnStretchTiles = 6;
const refusedStretchHalfTiles = 3;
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
    stretchToDraw: (kind) => (kind === 'buildable' ? buildableStretch(session) : stretchThroughTheDepot(session.state)),
    lookAtTile: (tile) => worldView?.focusOnTile(tile, closeUpZoomTiles),
    tileOnScreen: (tile) => {
      if (worldView === null) {
        return null;
      }
      return worldView.screenPositionOf(tile.column, worldView.groundHeightAt(tile.column, tile.row), tile.row);
    },
    transportPreview: () => {
      const preview = transport.preview;
      if (preview === null) {
        return null;
      }
      const isPending = 'isPending' in preview ? preview.isPending : false;
      const refusal = 'firstRefusal' in preview ? (preview.firstRefusal?.reason ?? null) : 'refusal' in preview ? preview.refusal : null;
      return { tool: preview.tool, isPending, refusal: typeof refusal === 'string' ? refusal : null };
    },
    homeTrackTileCount: () => homeRailway()?.mainLine.tiles.length ?? 0,
    worksCount: () => Object.keys(session.state.works).length,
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

function stretchThroughTheDepot(state: GameState): TileCoordinate[] {
  const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
  if (depot === undefined) {
    return [];
  }
  return Array.from({ length: refusedStretchHalfTiles * 2 + 1 }, (_unused, index) => ({
    column: depot.tile.column - refusedStretchHalfTiles + index,
    row: depot.tile.row,
  }));
}
