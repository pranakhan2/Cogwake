// One vessel per route: a steamship sailing a smooth course along the route's
// water path, or an airship flying straight between its docks. Each bobs and
// rolls gently, on the swell or on the air, and turns round at each end. Also
// draws each route as a faint dotted line, on the water or along the flight.

import { CircleGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gameData, type VesselKind } from '../../game-data';
import { vesselKindOf, type GameState, type SeaRoute } from '../../simulation';
import { createAirshipModel, createSteamshipModel, type GameModel } from '../models';
import { MotionSmoother, yawFacing } from './MotionSmoother';
import { DistanceBlender } from './tickBlending';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';
import { airCourse, seaCourse, type VesselCourse } from './vesselCourse';

/** How a vessel and its route are drawn: the sea lifts a ship quickly and rolls it; the air lets an airship drift up and down. */
interface Ride {
  readonly bobHeightTiles: number;
  readonly bobCyclesPerSecond: number;
  readonly rollRadians: number;
  /** The dots of an air route hang nearer the camera, so they are smaller. */
  readonly routeDotRadiusTiles: number;
}

const rides: Readonly<Record<VesselKind, Ride>> = {
  steamship: { bobHeightTiles: 0.025, bobCyclesPerSecond: 0.45, rollRadians: 0.04, routeDotRadiusTiles: 0.045 },
  airship: { bobHeightTiles: 0.05, bobCyclesPerSecond: 0.14, rollRadians: 0.02, routeDotRadiusTiles: 0.028 },
};
const routeDotSpacingTiles = 0.45;
/** Dots float just above the water so the sea's ripples never cover them. */
const routeDotHeight = 0.02;

interface ShipView extends EntityView {
  readonly ship: GameModel;
  readonly routeLine: Mesh;
  readonly course: VesselCourse;
  readonly ride: Ride;
  readonly distance: DistanceBlender;
  readonly smoother: MotionSmoother;
  /** Lights or puts out an airship's aether lamps; a steamship has none. */
  readonly showFuel: (isBurning: boolean) => void;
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

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'ships';
  }

  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.seaRoutes, (route) => this.createView(route, vesselKindOf(state, gameData, route)), this.object);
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

  private createView(route: SeaRoute, vessel: VesselKind): ShipView {
    const object = new Group();
    object.name = `sea route ${route.id}`;
    const course = vessel === 'airship' ? airCourse(route, this.groundHeightAt) : seaCourse(route);
    const airship = vessel === 'airship' ? createAirshipModel() : null;
    const ship = airship ?? createSteamshipModel();
    markSelectable(ship.object, { kind: 'ship', seaRouteId: route.id });
    const routeLine = new Mesh(buildRouteDots(course, rides[vessel].routeDotRadiusTiles), this.routeDotMaterial);
    routeLine.renderOrder = 2;
    object.add(ship.object, routeLine);
    return {
      object,
      ship,
      routeLine,
      course,
      ride: rides[vessel],
      distance: new DistanceBlender(),
      smoother: new MotionSmoother(),
      showFuel: (isBurning) => airship?.burnAether(isBurning),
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
    const point = view.course.pointAt(distance);
    const travelSign = ship.travelDirection === 'outbound' ? 1 : -1;
    const { bobHeightTiles, bobCyclesPerSecond, rollRadians } = view.ride;
    const swell = (this.elapsedSeconds * bobCyclesPerSecond + view.swellPhase) * Math.PI * 2;
    const target = new Vector3(point.x, view.course.heightAt(distance) + Math.sin(swell) * bobHeightTiles, point.z);
    view.ship.object.position.copy(view.smoother.smoothPosition(target, deltaSeconds));
    const yaw = view.smoother.smoothYaw(yawFacing(point.headingX * travelSign, point.headingZ * travelSign), deltaSeconds);
    view.ship.object.rotation.set(Math.sin(swell * 0.7) * rollRadians * 0.5, yaw, Math.sin(swell + 1) * rollRadians, 'YXZ');
    view.showFuel(ship.burnsFuel === true);
    view.ship.advanceAnimation(deltaSeconds, ship.dockedAt === null);
  }
}

function buildRouteDots(course: VesselCourse, routeDotRadiusTiles: number): ReturnType<typeof mergeGeometries> {
  const dots = [];
  for (let distance = routeDotSpacingTiles; distance < course.lengthTiles; distance += routeDotSpacingTiles) {
    const point = course.pointAt(distance);
    const dot = new CircleGeometry(routeDotRadiusTiles, 8);
    dot.rotateX(-Math.PI / 2);
    dot.translate(point.x, course.heightAt(distance) + routeDotHeight, point.z);
    dots.push(dot);
  }
  const merged = dots.length > 0 ? mergeGeometries(dots) : new CircleGeometry(0, 3);
  dots.forEach((dot) => dot.dispose());
  return merged;
}
