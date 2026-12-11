// Laying a train line from a station, or charting a sea route from a
// harbour. The stations (or harbours) it could connect to pulse on the
// ground; a dashed band stretches from the starting point to the pointer and
// snaps to a candidate when it comes near. Tapping a candidate, or dragging
// from the start and letting go over one, submits the command. On success the
// new train or ship is selected and the map returns to browsing.

import { Vector3, type Vector2 } from 'three';
import type { Building, BuildingId, Command, GameState } from '../../simulation';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';
import { RubberBand } from './RubberBand';

export type ConnectionKind = 'trainLine' | 'seaRoute';

/** A pointer this close to a candidate's tile centre counts as over it. */
const snapReachTiles = 0.85;

export class ConnectionMode implements InteractionModeHandler {
  private readonly band: RubberBand;
  private readonly candidateIds: ReadonlySet<BuildingId>;

  constructor(
    private readonly context: InteractionContext,
    private readonly connectionKind: ConnectionKind,
    private readonly originId: BuildingId,
  ) {
    this.band = new RubberBand(context.markerParent, context.groundHeightAt);
    const candidates = findCandidates(context.session.state, connectionKind, originId);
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
    return point !== null && origin !== undefined && isNear(point, origin);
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
    const command: Command = this.connectionKind === 'trainLine'
      ? { kind: 'connectStations', fromStationId: this.originId, toStationId: target.id }
      : { kind: 'createSeaRoute', originHarbourId: this.originId, destinationHarbourId: target.id };
    const result = this.context.session.submit(command);
    if (!result.succeeded || result.createdId === null) {
      return;
    }
    const { interaction } = this.context;
    interaction.returnToBrowsing();
    interaction.select(
      this.connectionKind === 'trainLine'
        ? { kind: 'train', trainLineId: result.createdId }
        : { kind: 'ship', seaRouteId: result.createdId },
    );
  }
}

/** Stations on the same island for a train line; harbours on other islands for a sea route. */
function findCandidates(state: GameState, connectionKind: ConnectionKind, originId: BuildingId): Building[] {
  const origin = state.buildings[originId];
  if (origin === undefined) {
    return [];
  }
  return Object.values(state.buildings).filter((building) => {
    if (building.id === originId) {
      return false;
    }
    return connectionKind === 'trainLine'
      ? building.kind === 'station' && building.islandId === origin.islandId
      : building.kind === 'harbour' && building.islandId !== origin.islandId;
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
