// Development only: `window.cogwakeDevelopment`, a handle the smoke test and
// screenshot script use to put the interface into each of its states
// (open a panel, select something, show a dialog) without tapping the map.
// The railway and road part is in developmentRailwayHooks.ts.

import type { BuildingKind, IslandRole } from '../../game-data';
import type { CartAnimationReadout, WorldView } from '../../presentation';
import { findPlacementRefusal, islandIdFor, isUnderConstruction, type Refusal, type TileCoordinate } from '../../simulation';
import type { GameSession, Selection } from '../../session';
import { refusalMessage } from '../commandFeedback';
import type { BuildCategoryId } from '../build/buildCatalogue';
import type { GameInterface } from '../GameInterface';
import { suggestedSites } from '../guidance/siteSuggestions';
import { railwayHooks, type DevelopmentRailwayHandle } from './developmentRailwayHooks';

export interface DevelopmentHandle extends DevelopmentRailwayHandle {
  readonly session: GameSession;
  readonly worldViewKind: 'real' | 'standIn';
  buildingCount(): number;
  select(kind: Selection['kind'], buildingKind?: BuildingKind): boolean;
  /** Inspects the oldest (or newest) building of that kind on the island. */
  inspectBuilding(buildingKind: BuildingKind, islandRole?: IslandRole, which?: 'oldest' | 'newest'): boolean;
  /** Inspects the first building still under construction. */
  inspectConstructionSite(): boolean;
  /** Opens the build dock's tray: the category asked for, else the one holding the next step. */
  openBuildMenu(category?: BuildCategoryId): void;
  openGameMenu(): void;
  openPopulationOverview(): void;
  askNewGame(): void;
  askDemolish(): void;
  showRefusal(refusal: Refusal): void;
  celebrateMilestone(index: number): void;
  showCompletionScreen(): void;
  showFirstRunHint(step: number): void;
  /** The guide's first-run welcome, with her full-length figure. */
  showWelcome(): void;
  /** Moves the camera to the island's centre; the storage bar and build menu follow it. */
  lookAtIsland(islandRole: IslandRole): void;
  /** Moves the camera to the newest building of that kind. */
  lookAtBuilding(buildingKind: BuildingKind): void;
  /** What the goal card says now, and the kind of its action. */
  /** The goal card's advice; for track, where it suggests starting, the far point it rings and where to bring the line back. */
  goalAdvice(): { readonly id: string; readonly text: string; readonly tone: string; readonly action: string | null; readonly drawTrack: { readonly from: TileCoordinate; readonly towards: TileCoordinate; readonly backTo: TileCoordinate } | null };
  /**
   * While placing a building the goal card suggested, does what a tap on the
   * suggested site (where the camera flew to) would: builds there and inspects it.
   */
  tapSuggestedSite(): boolean;
  /** How each hand cart in sight is animated: stride, lean and wheel turn. */
  cartAnimations(): readonly CartAnimationReadout[];
  closeEverything(): void;
}

declare global {
  interface Window {
    cogwakeDevelopment?: DevelopmentHandle;
  }
}

/** `worldView` is null for the stand-in world, which has no camera to move. */
export function installDevelopmentHooks(gameInterface: GameInterface, worldViewKind: 'real' | 'standIn', worldView: WorldView | null): void {
  const session = gameInterface.session;
  const focusCameraOn = (tile: TileCoordinate) => worldView?.focusOnTile(tile);
  const { state, gameData, interaction } = session;
  const firstOf = <Item>(items: Item[]) => items[0];

  window.cogwakeDevelopment = {
    ...railwayHooks(session, gameInterface.context.transport, worldView),
    session,
    worldViewKind,
    buildingCount: () => Object.keys(session.state.buildings).length,
    select(kind, buildingKind) {
      const selection = selectionOfKind(session, kind, buildingKind);
      interaction.select(selection);
      return selection !== null;
    },
    inspectBuilding(buildingKind, islandRole = 'home', which = 'oldest') {
      const candidates = Object.values(state.buildings).filter(
        (candidate) => candidate.kind === buildingKind && state.islands[candidate.islandId]?.role === islandRole,
      );
      const building = which === 'oldest' ? firstOf(candidates) : candidates[candidates.length - 1];
      interaction.select(building === undefined ? null : { kind: 'building', buildingId: building.id });
      return building !== undefined;
    },
    inspectConstructionSite() {
      const site = Object.values(session.state.buildings).find((candidate) => isUnderConstruction(candidate));
      interaction.select(site === undefined ? null : { kind: 'building', buildingId: site.id });
      return site !== undefined;
    },
    openBuildMenu: (category) => gameInterface.buildDock.open(category),
    openGameMenu: () => gameInterface.gameMenu.open(),
    openPopulationOverview: () => gameInterface.populationOverview.open(),
    askNewGame: () => document.querySelector<HTMLButtonElement>('.game-menu .menu-actions button:nth-child(2)')?.click(),
    askDemolish: () => document.querySelector<HTMLButtonElement>('[data-testid="demolish"]')?.click(),
    showRefusal: (refusal) => gameInterface.context.toasts.show(refusalMessage(gameInterface.context, refusal), 'refusal'),
    celebrateMilestone: (index) => {
      const milestone = gameData.milestones[index];
      if (milestone !== undefined) {
        // As the session announces a reached goal, so the goal card's guide laughs along with the celebration card.
        session.milestoneCompleted.emit(milestone);
      }
    },
    showCompletionScreen: () => gameInterface.celebration.showChapterEnding('firstPour'),
    showFirstRunHint: (step) => gameInterface.firstRunHints.show(step),
    showWelcome: () => gameInterface.firstRunHints.welcome(),
    lookAtIsland: (islandRole) => {
      const islandId = islandIdFor(islandRole);
      const centre = state.islands[islandId]?.centreTile;
      if (centre !== undefined) {
        focusCameraOn(centre);
      }
      // The world view notices the new island within half a second; tell the interface at once.
      interaction.focusIsland(islandId);
    },
    lookAtBuilding: (buildingKind) => {
      const building = Object.values(session.state.buildings).filter((candidate) => candidate.kind === buildingKind).pop();
      if (building !== undefined) {
        focusCameraOn(building.tile);
      }
    },
    cartAnimations: () => worldView?.cartAnimations() ?? [],
    goalAdvice: () => {
      const advice = gameInterface.context.guide.advice;
      const drawTrack = advice.action?.kind === 'drawTrack' ? { from: advice.action.from, towards: advice.action.towards, backTo: advice.action.backTo } : null;
      return { id: advice.id, text: advice.text, tone: advice.tone, action: advice.action?.kind ?? null, drawTrack };
    },
    tapSuggestedSite: () => {
      const action = gameInterface.context.guide.advice.action;
      const mode = interaction.mode;
      if (action === null || action.kind !== 'build' || mode.kind !== 'placingBuilding' || mode.buildingKind !== action.buildingKind) {
        return false;
      }
      const [site] = suggestedSites(session.state, gameData, action);
      const result = site === undefined ? null : session.submit({ kind: 'placeBuilding', buildingKind: action.buildingKind, tile: site });
      if (result === null || !result.succeeded || result.createdId === null) {
        return false;
      }
      interaction.returnToBrowsing();
      interaction.select({ kind: 'building', buildingId: result.createdId });
      return true;
    },
    closeEverything: () => {
      gameInterface.context.modals.close();
      gameInterface.context.toasts.clear();
      gameInterface.celebration.dismissCard();
      gameInterface.buildDock.close();
      gameInterface.firstRunHints.finish();
      gameInterface.context.transport.putAway();
      interaction.returnToBrowsing();
      interaction.select(null);
    },
  };
}

function selectionOfKind(session: GameSession, kind: Selection['kind'], buildingKind?: BuildingKind): Selection | null {
  const state = session.state;
  const building = Object.values(state.buildings).find((candidate) => buildingKind === undefined || candidate.kind === buildingKind);
  const train = Object.values(state.railways).flatMap((railway) => Object.values(railway.trains))[0];
  const route = Object.values(state.seaRoutes)[0];
  const workers = Object.values(state.workers);
  const worker = workers.find((candidate) => candidate.workplaceId !== null) ?? workers[0];
  const selections: Record<Selection['kind'], Selection | null> = {
    building: building === undefined ? null : { kind: 'building', buildingId: building.id },
    train: train === undefined ? null : { kind: 'train', trainId: train.id },
    ship: route === undefined ? null : { kind: 'ship', seaRouteId: route.id },
    worker: worker === undefined ? null : { kind: 'worker', workerId: worker.id },
    tile: { kind: 'tile', tile: nearestEmptyLandTile(session) },
  };
  return selections[kind];
}

/** A tile near the home island's centre where a cottage could stand, for previewing the tile inspector. */
function nearestEmptyLandTile(session: GameSession): TileCoordinate {
  const { state, gameData } = session;
  const centre = state.islands[islandIdFor('home')]?.centreTile ?? { column: 0, row: 0 };
  for (let radius = 1; radius < 12; radius += 1) {
    for (const candidate of [
      { column: centre.column + radius, row: centre.row },
      { column: centre.column - radius, row: centre.row },
      { column: centre.column, row: centre.row + radius },
      { column: centre.column, row: centre.row - radius },
    ]) {
      if (findPlacementRefusal(state, gameData, 'cottage', candidate) === null) {
        return candidate;
      }
    }
  }
  return centre;
}
