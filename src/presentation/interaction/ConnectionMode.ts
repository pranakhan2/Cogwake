// Charting a sea route from a harbour, or an air route from an airship dock. The docks on other islands it
// could connect to pulse on the ground; a dashed band stretches from the
// starting harbour to the pointer and snaps to a candidate when it comes
// near. Tapping a candidate, or dragging from the start and letting go over
// one, submits the command; held at the edge of the screen, a drag moves the
// view on towards an island out of sight. On success the new ship is selected and the map
// returns to browsing. (Railways are drawn with the transport tools.)

import { Vector3, type Vector2 } from 'three';
import type { GameData } from '../../game-data';
import { berthOf, type Building, type BuildingId, type GameState } from '../../simulation';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';
import { RubberBand } from './RubberBand';

/** A pointer this close to a candidate's tile centre counts as over it: generous, for from far out a tile is smaller than a fingertip. */
const snapReachTiles = 2.5;
/** A drag that starts this close to the origin draws the band. */
const originReachTiles = 1.5;

export class ConnectionMode implements InteractionModeHandler {
  readonly dragsPastTheEdge = true;
  private readonly band: RubberBand;
  private readonly candidateIds: ReadonlySet<BuildingId>;

  constructor(
    private readonly context: InteractionContext,
    private readonly originId: BuildingId,
  ) {
    this.band = new RubberBand(context.markerParent, context.groundHeightAt);
    const candidates = findCandidates(context.session.state, context.session.gameData, originId);
    this.candidateIds = new Set(candidates.map((candidate) => candidate.id));
    context.overlay.showTiles([], candidates.map((candidate) => candidate.tile));
  }

  tap(screenPoint: Vector2): void {
    const target = this.candidateUnder(screenPoint);
    if (target !== null) {
      this.connectTo(target);
    } else {
      this.stretchBandTo(screenPoint);
    }
  }

  hover(screenPoint: Vector2): void {
    this.stretchBandTo(screenPoint);
  }

  /** Only a drag that starts on the origin draws the band; any other drag pans the map. */
  claimDrag(startScreenPoint: Vector2): boolean {
    const point = this.context.picker.groundPointAt(startScreenPoint);
    const origin = this.origin();
    return point !== null && origin !== undefined && distanceTo(point, origin) <= originReachTiles;
  }

  dragMove(screenPoint: Vector2): void {
    this.stretchBandTo(screenPoint);
  }

  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    const target = cancelled ? null : this.candidateUnder(screenPoint);
    if (target !== null) {
      this.connectTo(target);
    }
  }

  advance(): void {}

  dispose(): void {
    this.band.dispose();
    this.context.overlay.hideTiles();
  }

  private origin(): Building | undefined {
    return this.context.session.state.buildings[this.originId];
  }

  private stretchBandTo(screenPoint: Vector2): void {
    const origin = this.origin();
    const pointer = this.context.picker.groundPointAt(screenPoint);
    if (origin === undefined || pointer === null) {
      this.band.hide();
      return;
    }
    const target = this.candidateUnder(screenPoint);
    const end = target === null ? pointer : tileCentre(target);
    this.band.show(tileCentre(origin), end, target !== null);
  }

  /** The candidate building whose model or tile is under the pointer, if any. */
  private candidateUnder(screenPoint: Vector2): Building | null {
    const { picker, session } = this.context;
    const picked = picker.pick(screenPoint);
    if (picked?.kind === 'building' && this.candidateIds.has(picked.buildingId)) {
      return session.state.buildings[picked.buildingId] ?? null;
    }
    const point = picker.groundPointAt(screenPoint);
    if (point === null) {
      return null;
    }
    let nearest: Building | null = null;
    for (const candidateId of this.candidateIds) {
      const candidate = session.state.buildings[candidateId];
      if (candidate !== undefined && isNear(point, candidate) && (nearest === null || distanceTo(point, candidate) < distanceTo(point, nearest))) {
        nearest = candidate;
      }
    }
    return nearest;
  }

  private connectTo(target: Building): void {
    const result = this.context.session.submit({ kind: 'createSeaRoute', originHarbourId: this.originId, destinationHarbourId: target.id });
    if (!result.succeeded || result.createdId === null) {
      return;
    }
    const { interaction } = this.context;
    interaction.returnToBrowsing();
    interaction.select({ kind: 'ship', seaRouteId: result.createdId });
  }
}

/** Docks for the same kind of vessel on other islands. */
function findCandidates(state: GameState, data: GameData, originId: BuildingId): Building[] {
  const origin = state.buildings[originId];
  if (origin === undefined) {
    return [];
  }
  return Object.values(state.buildings).filter((building) => {
    if (building.id === originId) {
      return false;
    }
    return berthOf(data, building) === berthOf(data, origin) && building.islandId !== origin.islandId;
  });
}

function tileCentre(building: Building): Vector3 {
  return new Vector3(building.tile.column, 0, building.tile.row);
}

function distanceTo(point: Vector3, building: Building): number {
  return Math.hypot(point.x - building.tile.column, point.z - building.tile.row);
}

function isNear(point: Vector3, building: Building): boolean {
  return distanceTo(point, building) <= snapReachTiles;
}
