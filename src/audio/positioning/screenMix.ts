// How loud a sound in the world should be, and where in the stereo field,
// from where it appears on screen and how far the camera is zoomed out.
// Things in the middle of the view are loudest; they fade towards the edges
// and fall silent a little beyond them. Zoomed in, the world is close and
// detailed; zoomed out it blends into a quieter, narrower whole. Pure maths.

export interface ScreenPlacement {
  /** Where it appears, in CSS pixels from the view's top left. */
  readonly left: number;
  readonly top: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
  /** How many tiles fit across the view's shorter side at that point: small when zoomed in. */
  readonly tilesAcrossShortSide: number;
}

export interface Mix {
  /** 0 (silent) to 1. */
  readonly gain: number;
  /** -1 (left) to 1 (right). */
  readonly pan: number;
}

/** Inside this share of the half-view from the centre, a sound is at full loudness. */
const fullLoudnessReach = 0.55;
/** At this share of the half-view (beyond the edge) it has faded to silence. */
const silentReach = 1.5;
/** Up to this many tiles across the view counts as zoomed right in: full detail. */
const closeUpTilesAcross = 8;
/** From this many tiles across, the view is as far out as it goes for sound. */
const farAwayTilesAcross = 40;
/** Even zoomed right out, nearby things can still be faintly heard. */
const farAwayGain = 0.12;
/** The widest a sound is ever panned: hard left or right is tiring on headphones. */
const widestPan = 0.75;
/** Zoomed out, sounds sit nearer the middle: the world is heard as a whole. */
const farAwayPanShare = 0.35;

export const silence: Mix = { gain: 0, pan: 0 };

export function mixForPlacement(placement: ScreenPlacement): Mix {
  const halfWidth = placement.viewWidth / 2;
  if (halfWidth <= 0 || placement.viewHeight <= 0) {
    return silence;
  }
  const across = (placement.left - halfWidth) / halfWidth;
  const onScreen = centrality(placement.left, placement.top, placement.viewWidth, placement.viewHeight);
  const detail = zoomDetail(placement.tilesAcrossShortSide);
  const gain = onScreen * (farAwayGain + (1 - farAwayGain) * detail);
  const panShare = farAwayPanShare + (1 - farAwayPanShare) * detail;
  const pan = clamp(across, -1, 1) * widestPan * panShare;
  return { gain, pan };
}

/** 1 near the middle of the view, fading to 0 a little beyond its edges. */
export function centrality(left: number, top: number, viewWidth: number, viewHeight: number): number {
  const halfWidth = viewWidth / 2;
  const halfHeight = viewHeight / 2;
  if (halfWidth <= 0 || halfHeight <= 0) {
    return 0;
  }
  const reach = Math.hypot((left - halfWidth) / halfWidth, (top - halfHeight) / halfHeight);
  return 1 - smoothStep(fullLoudnessReach, silentReach, reach);
}

/** 1 when zoomed right in, falling to 0 when zoomed right out. */
export function zoomDetail(tilesAcrossShortSide: number): number {
  // Zoom feels even on a logarithmic scale: each halving of the view is one step closer.
  const closeness = (Math.log(farAwayTilesAcross) - Math.log(Math.max(tilesAcrossShortSide, 1e-3))) / (Math.log(farAwayTilesAcross) - Math.log(closeUpTilesAcross));
  return clamp(closeness, 0, 1);
}

function smoothStep(edgeFrom: number, edgeTo: number, value: number): number {
  const share = clamp((value - edgeFrom) / (edgeTo - edgeFrom), 0, 1);
  return share * share * (3 - 2 * share);
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(highest, Math.max(lowest, value));
}
