// One steamship per sea route, sailing a smooth course along the route's
// water path, bobbing and rolling gently on the swell, and turning round at
// each harbour. Also draws each route as a faint dotted line on the water.

import { CircleGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameState, SeaRoute } from '../../simulation';
import { createSteamshipModel, type GameModel } from '../models';
import { MotionSmoother, yawFacing } from './MotionSmoother';
import { SmoothedPath } from './SmoothedPath';
import { DistanceBlender } from './tickBlending';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';

const bobHeightTiles = 0.025;
const bobCyclesPerSecond = 0.45;
const rollRadians = 0.04;
const routeDotSpacingTiles = 0.45;
const routeDotRadiusTiles = 0.045;
/** Dots float just above the water so the sea's ripples never cover them. */
const routeDotHeight = 0.02;

interface ShipView extends EntityView {
  readonly ship: GameModel;
  readonly routeLine: Mesh;
  readonly path: SmoothedPath;
  readonly distance: DistanceBlender;
  readonly smoother: MotionSmoother;
  /** Each ship bobs to its own rhythm. */
  readonly swellPhase: number;
}

export class ShipViews {
  readonly object = new Group();
  private readonly views = new Map<string, ShipView>();
  private readonly routeDotMaterial = new MeshBasicMaterial({
    color: 0xfff6e0,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  private elapsedSeconds = 0;

  constructor() {
    this.object.name = 'ships';
  }

  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.seaRoutes, (route) => this.createView(route), this.object);
  }

  update(state: GameState, tickProgress: number, deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    for (const [routeId, view] of this.views) {
      const route = state.seaRoutes[routeId];
      if (route !== undefined) {
        this.placeShip(state, route, view, tickProgress, deltaSeconds);
      }
    }
  }

  dispose(): void {
    disposeAll(this.views, this.object);
    this.routeDotMaterial.dispose();
  }

  private createView(route: SeaRoute): ShipView {
    const object = new Group();
    object.name = `sea route ${route.id}`;
    const path = new SmoothedPath(route.waterPath);
    const ship = createSteamshipModel();
    markSelectable(ship.object, { kind: 'ship', seaRouteId: route.id });
    const routeLine = new Mesh(buildRouteDots(path), this.routeDotMaterial);
    routeLine.renderOrder = 2;
    object.add(ship.object, routeLine);
    return {
      object,
      ship,
      routeLine,
      path,
      distance: new DistanceBlender(),
      smoother: new MotionSmoother(),
      swellPhase: route.waterPath.length * 1.7,
      dispose: () => {
        ship.dispose();
        routeLine.geometry.dispose();
      },
    };
  }

  private placeShip(state: GameState, route: SeaRoute, view: ShipView, tickProgress: number, deltaSeconds: number): void {
    const ship = route.ship;
    const distance = view.distance.blend(ship.distanceAlongPathTiles, state.tick, tickProgress);
    const point = view.path.pointAt(distance);
    const travelSign = ship.travelDirection === 'outbound' ? 1 : -1;
    const swell = (this.elapsedSeconds * bobCyclesPerSecond + view.swellPhase) * Math.PI * 2;
    const target = new Vector3(point.x, Math.sin(swell) * bobHeightTiles, point.z);
    view.ship.object.position.copy(view.smoother.smoothPosition(target, deltaSeconds));
    const yaw = view.smoother.smoothYaw(yawFacing(point.headingX * travelSign, point.headingZ * travelSign), deltaSeconds);
    view.ship.object.rotation.set(Math.sin(swell * 0.7) * rollRadians * 0.5, yaw, Math.sin(swell + 1) * rollRadians, 'YXZ');
    view.ship.advanceAnimation(deltaSeconds, ship.dockedAt === null);
  }
}

function buildRouteDots(path: SmoothedPath): ReturnType<typeof mergeGeometries> {
  const dots = [];
  for (let distance = routeDotSpacingTiles; distance < path.lengthTiles; distance += routeDotSpacingTiles) {
    const point = path.pointAt(distance);
    const dot = new CircleGeometry(routeDotRadiusTiles, 8);
    dot.rotateX(-Math.PI / 2);
    dot.translate(point.x, routeDotHeight, point.z);
    dots.push(dot);
  }
  const merged = dots.length > 0 ? mergeGeometries(dots) : new CircleGeometry(0, 3);
  dots.forEach((dot) => dot.dispose());
  return merged;
}
