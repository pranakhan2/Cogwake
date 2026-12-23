// Docks on two islands seldom fit on one screen, so while a route is being
// dragged and the pointer is held near the edge of the map, the view moves
// on in that direction: gently at first, quicker the nearer the edge.

import { Vector2 } from 'three';

/** The band along each edge that moves the view, as a share of the way from the middle; the bars at top and bottom lie in it. */
const bandStartsAt = 0.72;
/** At the very edge the view moves this share of its own distance from the ground in a second. */
const distancesPerSecondAtTheEdge = 0.55;

/** How far to move the view this frame, in tiles, along the screen's own right and up; zero away from the edges. */
export function edgePanStep(screenPoint: Vector2, viewDistanceTiles: number, deltaSeconds: number): Vector2 {
  const reach = viewDistanceTiles * distancesPerSecondAtTheEdge * deltaSeconds;
  return new Vector2(pushAlong(screenPoint.x) * reach, pushAlong(screenPoint.y) * reach);
}

/** -1 at one edge, 1 at the other, 0 anywhere between the bands. */
function pushAlong(coordinate: number): number {
  const depth = (Math.abs(coordinate) - bandStartsAt) / (1 - bandStartsAt);
  return Math.sign(coordinate) * Math.min(Math.max(depth, 0), 1);
}
