// The player's view: a perspective camera circling a point on the ground.
// It looks down at about 45 degrees, tilting flatter as it zooms in so close
// views show the world from a more natural angle. Panning, turning and zooming
// carry on gliding briefly after the finger lifts, and the point it looks at
// is kept over the map.

import { MathUtils, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';

const fieldOfViewDegrees = 38;
export const closestDistanceTiles = 4.5;
/** Far enough out to see the whole home island (about 52 tiles across) on a tablet held either way. */
export const farthestDistanceTiles = 85;
/** Close enough that buildings, trains and workers read clearly; closer still on a phone's small screen. */
export const startingDistanceTiles = 10;
const startingDistanceOnSmallScreensTiles = 8.5;
/** Screens whose shorter side is below this many CSS pixels are phones held sideways. */
const smallScreenShortSidePixels = 520;
/** The first view looks across the land a little from the south-east, a three-quarter view that shows buildings' fronts and sides. */
const startingYawRadians = 0.38;
/** Tilt below the horizon when zoomed fully in and fully out. */
const closeUpPitchDegrees = 30;
const farAwayPitchDegrees = 56;
/** How quickly a glide dies away after release: the fraction of speed kept per second. */
const glideSpeedKeptPerSecond = 0.02;
/** Zoom and fly-to moves ease towards their goal at this rate per second. */
const easingRate = 10;
const flyToEasingRate = 4;

export class CameraRig {
  readonly camera = new PerspectiveCamera(fieldOfViewDegrees, 1, 0.1, 3000);
  /** The point on the ground the camera circles, in world x and z. */
  readonly target = new Vector2();
  private distance = startingDistanceTiles;
  private goalDistance = startingDistanceTiles;
  private yawRadians = 0;
  private readonly panVelocity = new Vector2();
  private yawVelocity = 0;
  private flyToGoal: Vector2 | null = null;
  private targetHeight = 0;
  private readonly raycaster = new Raycaster();

  constructor(
    private readonly mapWidthTiles: number,
    private readonly mapHeightTiles: number,
    private readonly groundHeightAt: (x: number, z: number) => number,
  ) {}

  get distanceTiles(): number {
    return this.distance;
  }

  get yaw(): number {
    return this.yawRadians;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  lookAt(x: number, z: number): void {
    this.target.set(x, z);
    this.flyToGoal = null;
    this.clampTarget();
  }

  /** Frames the opening view on a point: from the three-quarter angle, at a distance suited to the screen size. */
  frameStartingView(x: number, z: number, screenShortSidePixels: number): void {
    this.lookAt(x, z);
    this.yawRadians = startingYawRadians;
    this.distance = screenShortSidePixels < smallScreenShortSidePixels ? startingDistanceOnSmallScreensTiles : startingDistanceTiles;
    this.goalDistance = this.distance;
  }

  /** Glides the view to centre on a point, zooming to `distance` if given. */
  flyTo(x: number, z: number, distance?: number): void {
    this.flyToGoal = new Vector2(x, z);
    this.panVelocity.set(0, 0);
    if (distance !== undefined) {
      this.goalDistance = MathUtils.clamp(distance, closestDistanceTiles, farthestDistanceTiles);
    }
  }

  /** Moves the target directly, as a finger drag does; `velocity` keeps the glide going after release. */
  panBy(deltaX: number, deltaZ: number, velocityX: number, velocityZ: number): void {
    this.flyToGoal = null;
    this.target.x += deltaX;
    this.target.y += deltaZ;
    this.panVelocity.set(velocityX, velocityZ);
    this.clampTarget();
  }

  /** Moves the target along the screen's own right and up, over the ground. */
  panAcrossScreen(right: number, up: number): void {
    const [sine, cosine] = [Math.sin(this.yawRadians), Math.cos(this.yawRadians)];
    this.panBy(right * cosine - up * sine, -right * sine - up * cosine, 0, 0);
  }

  stopGliding(): void {
    this.panVelocity.set(0, 0);
    this.yawVelocity = 0;
  }

  turnBy(deltaRadians: number, velocityRadiansPerSecond: number): void {
    this.yawRadians += deltaRadians;
    this.yawVelocity = velocityRadiansPerSecond;
  }

  /**
   * Zooms by a factor (above 1 moves closer), keeping the ground point under
   * `screenPoint` (normalised device coordinates) where it is on screen.
   */
  zoomBy(factor: number, screenPoint: Vector2 | null, immediately: boolean): void {
    const anchorBefore = screenPoint === null ? null : this.groundPointAtScreen(screenPoint);
    this.goalDistance = MathUtils.clamp(this.goalDistance / factor, closestDistanceTiles, farthestDistanceTiles);
    if (!immediately || anchorBefore === null || screenPoint === null) {
      return;
    }
    this.distance = this.goalDistance;
    this.update(0);
    const anchorAfter = this.groundPointAtScreen(screenPoint);
    if (anchorAfter !== null) {
      this.target.x += anchorBefore.x - anchorAfter.x;
      this.target.y += anchorBefore.z - anchorAfter.z;
      this.clampTarget();
    }
  }

  /** Where a ray through a screen point meets the ground plane at the target's height. */
  groundPointAtScreen(screenPoint: Vector2): Vector3 | null {
    this.raycaster.setFromCamera(screenPoint, this.camera);
    const plane = new Plane(new Vector3(0, 1, 0), -this.targetHeight);
    return this.raycaster.ray.intersectPlane(plane, new Vector3());
  }

  update(deltaSeconds: number): void {
    this.glide(deltaSeconds);
    const easing = 1 - Math.exp(-easingRate * deltaSeconds);
    this.distance += (this.goalDistance - this.distance) * (deltaSeconds === 0 ? 1 : easing);
    const groundBelow = Math.max(this.groundHeightAt(this.target.x, this.target.y), 0);
    this.targetHeight += (groundBelow - this.targetHeight) * (deltaSeconds === 0 ? 1 : easing);
    this.placeCamera();
  }

  private glide(deltaSeconds: number): void {
    if (this.flyToGoal !== null) {
      const step = 1 - Math.exp(-flyToEasingRate * deltaSeconds);
      this.target.lerp(this.flyToGoal, step);
      if (this.target.distanceTo(this.flyToGoal) < 0.01) {
        this.flyToGoal = null;
      }
      return;
    }
    const kept = Math.pow(glideSpeedKeptPerSecond, deltaSeconds);
    this.target.addScaledVector(this.panVelocity, deltaSeconds);
    this.panVelocity.multiplyScalar(kept);
    this.yawRadians += this.yawVelocity * deltaSeconds;
    this.yawVelocity *= kept;
    this.clampTarget();
  }

  private placeCamera(): void {
    const zoomFraction = MathUtils.clamp(
      Math.log(this.distance / closestDistanceTiles) / Math.log(farthestDistanceTiles / closestDistanceTiles),
      0,
      1,
    );
    const pitch = MathUtils.degToRad(MathUtils.lerp(closeUpPitchDegrees, farAwayPitchDegrees, zoomFraction));
    const horizontal = Math.cos(pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yawRadians) * horizontal,
      this.targetHeight + Math.sin(pitch) * this.distance,
      this.target.y + Math.cos(this.yawRadians) * horizontal,
    );
    this.camera.lookAt(this.target.x, this.targetHeight, this.target.y);
    this.camera.updateMatrixWorld();
  }

  private clampTarget(): void {
    this.target.x = MathUtils.clamp(this.target.x, 0, this.mapWidthTiles - 1);
    this.target.y = MathUtils.clamp(this.target.y, 0, this.mapHeightTiles - 1);
  }
}
