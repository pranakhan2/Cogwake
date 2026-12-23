// Turns raw pointer events on the map into the player's intent. One finger or
// the left button drags to pan (the ground stays under the finger), two
// fingers pinch to zoom and twist to turn, the right button drags to turn,
// the middle button (or Shift with the right button) always pans and the
// wheel zooms towards the cursor. A press that barely moves and lifts soon is
// a tap. The current interaction mode or tool may claim a one-finger or
// left-button drag instead of panning: drawing track or roads claims every
// one, so the map is then panned with two fingers or the middle button.

import { Vector2 } from 'three';
import type { CameraRig } from './CameraRig';
import { edgePanStep } from './edgePanning';

/** What the interaction modes hear from the map, in normalised device coordinates. */
export interface MapGestureListener {
  tap(screenPoint: Vector2): void;
  /** The pointer moved with no button pressed (mouse only). */
  hover(screenPoint: Vector2): void;
  /** Return true to take this drag (it will not pan); then dragMove and dragEnd follow. */
  claimDrag(startScreenPoint: Vector2): boolean;
  dragMove(screenPoint: Vector2): void;
  /** True while the drag it took may need to go farther than the screen shows: the view then moves on at the edges. */
  readonly dragsPastTheEdge?: boolean;
  /** `cancelled` when a second finger turned the drag into a pinch. */
  dragEnd(screenPoint: Vector2, cancelled: boolean): void;
}

/** Movement within this many CSS pixels still counts as a tap; fingers wobble more than mice. */
const tapSlopTouchPixels = 12;
const tapSlopMousePixels = 5;
/** Generous, as there is no long-press action; movement is what tells a tap from a drag. */
const longestTapMilliseconds = 1000;
const turnRadiansPerPixel = 0.008;
const wheelZoomPerPixel = 0.0015;
/** A drag released after resting still this long does not glide on. */
const restBeforeReleaseMilliseconds = 90;
/** Smooths the release velocity over the last few moves. */
const velocitySmoothing = 0.35;

type Gesture = 'none' | 'pending' | 'pan' | 'turn' | 'pinch' | 'claimedDrag';

interface TrackedPointer {
  readonly id: number;
  readonly startClient: Vector2;
  readonly client: Vector2;
}

export class MapGestures {
  private readonly pointers = new Map<number, TrackedPointer>();
  private gesture: Gesture = 'none';
  /** When the first finger went down, by the events' own clock, so a busy frame between down and up does not make a tap look slow. */
  private gestureStartTime = 0;
  private gestureUsedTwoFingers = false;
  private isTurnButton = false;
  private isPanButton = false;
  private lastMoveTime = 0;
  private readonly panVelocity = new Vector2();
  private readonly element: HTMLElement;
  private readonly removeListeners: () => void;

  constructor(element: HTMLElement, private readonly rig: CameraRig, private readonly listener: MapGestureListener) {
    this.element = element;
    element.style.touchAction = 'none';
    const handlers: [keyof HTMLElementEventMap, (event: never) => void][] = [
      ['pointerdown', (event: PointerEvent) => this.onPointerDown(event)],
      ['pointermove', (event: PointerEvent) => this.onPointerMove(event)],
      ['pointerup', (event: PointerEvent) => this.onPointerUp(event, false)],
      ['pointercancel', (event: PointerEvent) => this.onPointerUp(event, true)],
      ['wheel', (event: WheelEvent) => this.onWheel(event)],
      ['contextmenu', (event: Event) => event.preventDefault()],
    ];
    for (const [type, handler] of handlers) {
      element.addEventListener(type, handler as EventListener, { passive: false });
    }
    this.removeListeners = () => handlers.forEach(([type, handler]) => element.removeEventListener(type, handler as EventListener));
  }

  dispose(): void {
    this.removeListeners();
  }

  /** Each frame: moves the view on while a drag that may go past the edge is held there. */
  advance(deltaSeconds: number): void {
    const [pointer] = this.pointers.values();
    if (this.gesture !== 'claimedDrag' || pointer === undefined || this.listener.dragsPastTheEdge !== true) {
      return;
    }
    const screenPoint = this.toScreenPoint(pointer.client);
    const step = edgePanStep(screenPoint, this.rig.distanceTiles, deltaSeconds);
    if (step.lengthSq() > 0) {
      this.rig.panAcrossScreen(step.x, step.y);
      this.listener.dragMove(screenPoint);
    }
  }

  private onPointerDown(event: PointerEvent): void {
    event.preventDefault();
    this.element.setPointerCapture(event.pointerId);
    const client = new Vector2(event.clientX, event.clientY);
    this.pointers.set(event.pointerId, { id: event.pointerId, startClient: client.clone(), client });
    this.rig.stopGliding();
    if (this.pointers.size === 1) {
      this.gesture = 'pending';
      this.gestureStartTime = event.timeStamp;
      this.gestureUsedTwoFingers = false;
      this.isPanButton = event.button === 1 || (event.button === 2 && event.shiftKey);
      this.isTurnButton = !this.isPanButton && (event.button === 2 || (event.pointerType === 'mouse' && event.ctrlKey));
    } else if (this.pointers.size === 2) {
      if (this.gesture === 'claimedDrag') {
        this.listener.dragEnd(this.toScreenPoint(client), true);
      }
      this.gesture = 'pinch';
      this.gestureUsedTwoFingers = true;
    }
  }

  private onPointerMove(event: PointerEvent): void {
    const pointer = this.pointers.get(event.pointerId);
    const client = new Vector2(event.clientX, event.clientY);
    if (pointer === undefined) {
      if (event.pointerType === 'mouse') {
        this.listener.hover(this.toScreenPoint(client));
      }
      return;
    }
    const previousClient = pointer.client.clone();
    pointer.client.copy(client);
    if (this.gesture === 'pending' && this.hasMovedBeyondTapSlop(pointer, event.pointerType)) {
      this.beginDrag(pointer, previousClient);
    }
    switch (this.gesture) {
      case 'pan':
        this.panBetween(previousClient, client);
        break;
      case 'turn':
        this.rig.turnBy(-(client.x - previousClient.x) * turnRadiansPerPixel, 0);
        break;
      case 'pinch':
        this.pinchWith(pointer, previousClient);
        break;
      case 'claimedDrag':
        this.listener.dragMove(this.toScreenPoint(client));
        break;
      case 'pending':
      case 'none':
        break;
    }
  }

  private onPointerUp(event: PointerEvent, cancelled: boolean): void {
    const pointer = this.pointers.get(event.pointerId);
    if (pointer === undefined) {
      return;
    }
    this.pointers.delete(event.pointerId);
    const screenPoint = this.toScreenPoint(pointer.client);
    const wasQuick = event.timeStamp - this.gestureStartTime <= longestTapMilliseconds;
    if (this.gesture === 'pending' && !cancelled && !this.gestureUsedTwoFingers && wasQuick) {
      this.listener.tap(screenPoint);
    } else if (this.gesture === 'claimedDrag') {
      this.listener.dragEnd(screenPoint, cancelled);
    } else if (this.gesture === 'pan') {
      this.releasePan();
    }
    // After a pinch, the finger left behind waits to be lifted rather than suddenly panning.
    this.gesture = this.pointers.size === 0 ? 'none' : this.gesture === 'pinch' ? 'none' : this.gesture;
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * wheelZoomPerPixel);
    this.rig.zoomBy(factor, this.toScreenPoint(new Vector2(event.clientX, event.clientY)), true);
  }

  /** Decides what the drag is; a pan first catches up on the movement made within the tap allowance. */
  private beginDrag(pointer: TrackedPointer, previousClient: Vector2): void {
    this.panVelocity.set(0, 0);
    if (this.isTurnButton) {
      this.gesture = 'turn';
    } else if (this.isPanButton) {
      this.gesture = 'pan';
      this.panBetween(pointer.startClient, previousClient);
    } else if (this.listener.claimDrag(this.toScreenPoint(pointer.startClient))) {
      this.gesture = 'claimedDrag';
    } else {
      this.gesture = 'pan';
      this.panBetween(pointer.startClient, previousClient);
    }
  }

  /** Moves the view so the ground point under the finger follows the finger. */
  private panBetween(previousClient: Vector2, client: Vector2): void {
    const before = this.rig.groundPointAtScreen(this.toScreenPoint(previousClient));
    const after = this.rig.groundPointAtScreen(this.toScreenPoint(client));
    if (before === null || after === null) {
      return;
    }
    const now = performance.now();
    const elapsedSeconds = Math.max((now - this.lastMoveTime) / 1000, 1 / 240);
    this.lastMoveTime = now;
    const deltaX = before.x - after.x;
    const deltaZ = before.z - after.z;
    this.panVelocity.lerp(new Vector2(deltaX / elapsedSeconds, deltaZ / elapsedSeconds), 1 - velocitySmoothing);
    this.rig.panBy(deltaX, deltaZ, 0, 0);
  }

  private releasePan(): void {
    const restedMilliseconds = performance.now() - this.lastMoveTime;
    if (restedMilliseconds < restBeforeReleaseMilliseconds) {
      this.rig.panBy(0, 0, this.panVelocity.x, this.panVelocity.y);
    }
  }

  /** Zoom by the change in finger spread, turn by its change in angle, pan by the midpoint's travel. */
  private pinchWith(movedPointer: TrackedPointer, previousClient: Vector2): void {
    const other = [...this.pointers.values()].find((pointer) => pointer.id !== movedPointer.id);
    if (other === undefined) {
      return;
    }
    const spreadBefore = previousClient.clone().sub(other.client);
    const spreadAfter = movedPointer.client.clone().sub(other.client);
    const midpointBefore = previousClient.clone().add(other.client).multiplyScalar(0.5);
    const midpointAfter = movedPointer.client.clone().add(other.client).multiplyScalar(0.5);
    if (spreadBefore.length() > 1 && spreadAfter.length() > 1) {
      this.rig.zoomBy(spreadAfter.length() / spreadBefore.length(), this.toScreenPoint(midpointAfter), true);
      const turnRadians = Math.atan2(spreadAfter.y, spreadAfter.x) - Math.atan2(spreadBefore.y, spreadBefore.x);
      this.rig.turnBy(wrapAngle(turnRadians), 0);
    }
    this.panBetween(midpointBefore, midpointAfter);
  }

  private hasMovedBeyondTapSlop(pointer: TrackedPointer, pointerType: string): boolean {
    const slop = pointerType === 'mouse' ? tapSlopMousePixels : tapSlopTouchPixels;
    return pointer.client.distanceTo(pointer.startClient) > slop;
  }

  private toScreenPoint(client: Vector2): Vector2 {
    const bounds = this.element.getBoundingClientRect();
    return new Vector2(((client.x - bounds.left) / bounds.width) * 2 - 1, -((client.y - bounds.top) / bounds.height) * 2 + 1);
  }
}

function wrapAngle(radians: number): number {
  return Math.atan2(Math.sin(radians), Math.cos(radians));
}
