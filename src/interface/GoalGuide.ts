// The goal guidance as the interface uses it: the advice for the current
// goal, worked out about once a second (finding the best site for a building
// looks at the whole island, which is too much to do every refresh), and
// carrying out the advice when the player taps it: the camera flies to the
// place, then the build, station, train, route or question follows. Track
// and roads are never laid for the player: for track the drawing tool is
// taken up with where to draw out to and back ringed, and the player draws
// the line; a suggested road is put on the map in its drawing tool, waiting
// for "Build it", ghost and cost and all, for the player to build with one
// press or redraw their own.

import type { StrokeToolKind } from '../presentation';
import { type Building, type BuildingId, type Command, type TileCoordinate } from '../simulation';
import type { GameSession } from '../session';
import { adviseOnCurrentGoal } from './guidance/goalGuidance';
import { adviceForProducer } from './guidance/producerAdvice';
import { suggestedSites } from './guidance/siteSuggestions';
import type { Advice, GuidanceAction } from './guidance/adviceTypes';
import { confirmDemolition } from './inspection/demolition';
import type { ModalLayer } from './parts/ModalLayer';

/** Advice changes slowly; once a second keeps it current at little cost. */
const adviceLifetimeMilliseconds = 1000;

/** Moves the camera to a tile; does nothing where there is no 3D world. */
export type CameraFocus = (tile: TileCoordinate) => void;

/** Floats a marker over each of these buildings (replacing the last set); does nothing where there is no 3D world. */
export type AttentionMarkers = (buildingIds: readonly BuildingId[]) => void;

/** Puts a suggestion on the map in its drawing tool; false where the map cannot draw. */
export interface PlanShower {
  /** A route waiting for "Build it". */
  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): boolean;
  /** The track tool, with these tiles ringed as places to draw out to and back. */
  suggestTrack(tiles: readonly TileCoordinate[]): boolean;
}

export class GoalGuide {
  private remembered: Advice | null = null;
  private rememberedAt = 0;
  /** Progress when the advice was worked out: waiting advice quotes it, so it must not lag behind the bar. */
  private rememberedProgress = 0;
  /** The building with an attention marker over it, if any. */
  private markedId: BuildingId | null = null;

  constructor(
    private readonly session: GameSession,
    private readonly modals: ModalLayer,
    private readonly focusCamera: CameraFocus,
    private readonly markForAttention: AttentionMarkers,
    private readonly plans: PlanShower,
  ) {
    // Anything the player does can change the best next step, so work it out afresh.
    session.commandSucceeded.add(() => this.forget());
    session.milestoneCompleted.add(() => this.forget());
  }

  /** The one piece of advice for the current goal. */
  get advice(): Advice {
    const now = performance.now();
    const progress = Math.floor(this.session.state.progression.currentMilestoneProgress?.achieved ?? 0);
    if (this.remembered === null || now - this.rememberedAt > adviceLifetimeMilliseconds || progress !== this.rememberedProgress) {
      this.remembered = adviseOnCurrentGoal(this.session.state, this.session.gameData);
      this.rememberedAt = now;
      this.rememberedProgress = progress;
      this.markWhatBlocksTheGoal(this.remembered);
    }
    return this.remembered;
  }

  /** What keeps this producer from delivering and how to fix it, or null when it is fine. */
  adviceForBuilding(building: Building): Advice | null {
    return adviceForProducer(this.session.state, this.session.gameData, building);
  }

  /** Brings the camera to the building, if it still stands. */
  showBuilding(buildingId: string): void {
    const building = this.session.state.buildings[buildingId];
    if (building !== undefined) {
      this.focusCamera(building.tile);
    }
  }

  /** What a tap on the advice does: show its subject, then carry out its action. */
  follow(advice: Advice): void {
    const interaction = this.session.interaction;
    if (advice.subjectId !== null) {
      this.showBuilding(advice.subjectId);
    }
    if (advice.action === null) {
      if (advice.subjectId !== null) {
        interaction.select({ kind: 'building', buildingId: advice.subjectId });
      }
      return;
    }
    this.carryOut(advice.action);
    this.forget();
  }

  private carryOut(action: GuidanceAction): void {
    const { session } = this;
    const interaction = session.interaction;
    switch (action.kind) {
      case 'build': {
        const [bestSite] = suggestedSites(session.state, session.gameData, action);
        if (bestSite !== undefined) {
          this.focusCamera(bestSite);
        }
        interaction.select(null);
        interaction.setMode(
          bestSite === undefined
            ? { kind: 'placingBuilding', buildingKind: action.buildingKind }
            : { kind: 'placingBuilding', buildingKind: action.buildingKind, suggestedTile: bestSite },
        );
        return;
      }
      case 'drawTrack':
        this.focusCamera(action.from);
        this.plans.suggestTrack([action.towards, action.backTo]);
        return;
      case 'placeStation':
        this.focusCamera(action.tile);
        session.submit({ kind: 'placeStation', tile: action.tile });
        return;
      case 'layRoad':
        this.showPlanOrSubmit('drawRoad', action.drawnTiles, () => ({ kind: 'layRoad', drawnTiles: action.drawnTiles }));
        return;
      case 'buyTrain':
        this.focusCamera(action.nearTile);
        session.submit({ kind: 'buyTrain', islandId: action.islandId, wagons: action.wagons, nearTile: action.nearTile });
        return;
      case 'setTrainWagons':
        session.submit({ kind: 'setTrainWagons', trainId: action.trainId, wagons: action.wagons });
        interaction.select({ kind: 'train', trainId: action.trainId });
        return;
      case 'chartSeaRoute':
        this.showBuilding(action.fromHarbourId);
        session.submit({ kind: 'createSeaRoute', originHarbourId: action.fromHarbourId, destinationHarbourId: action.toHarbourId });
        interaction.select({ kind: 'building', buildingId: action.fromHarbourId });
        return;
      case 'loadShip':
        session.submit({
          kind: 'setSeaRouteManifest',
          seaRouteId: action.seaRouteId,
          direction: action.direction,
          resources: action.resources,
        });
        interaction.select({ kind: 'ship', seaRouteId: action.seaRouteId });
        return;
      case 'rebuild':
        this.showBuilding(action.buildingId);
        session.submit({ kind: 'rebuildBuilding', buildingId: action.buildingId, buildingKind: action.buildingKind });
        interaction.select({ kind: 'building', buildingId: action.buildingId });
        return;
      case 'inspect':
        this.showBuilding(action.buildingId);
        interaction.select({ kind: 'building', buildingId: action.buildingId });
        return;
      case 'demolish':
        this.showBuilding(action.buildingId);
        interaction.select({ kind: 'building', buildingId: action.buildingId });
        void confirmDemolition(session, this.modals, action.buildingId);
        return;
    }
  }

  /**
   * The route shown in its drawing tool, waiting for "Build it", the camera
   * over its middle. Only the stand-in world, which has no map to draw on, has the
   * command sent straight away.
   */
  private showPlanOrSubmit(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[], command: () => Command): void {
    const middle = drawnTiles[Math.floor(drawnTiles.length / 2)];
    if (middle !== undefined) {
      this.focusCamera(middle);
    }
    if (!this.plans.showPlan(tool, drawnTiles)) {
      this.session.submit(command());
    }
  }

  /** A hitch with a building to blame gets a marker over that building, so it can be found on the map. */
  private markWhatBlocksTheGoal(advice: Advice): void {
    const markedId = advice.tone === 'problem' ? advice.subjectId : null;
    if (markedId !== this.markedId) {
      this.markedId = markedId;
      this.markForAttention(markedId === null ? [] : [markedId]);
    }
  }

  private forget(): void {
    this.remembered = null;
  }
}
