// Where the debug window sits and how it looks, remembered between visits.
// On a desktop it floats, moved by its title bar and resized by its corner.
// On a tablet or phone it is a sheet docked to the left, right or bottom
// edge (resized by dragging its inner edge), which can be collapsed to a
// thin strip and made see-through so the map stays visible.

export type WindowPlacement = 'floating' | 'dockedLeft' | 'dockedRight' | 'dockedBottom';
export const windowPlacements: readonly WindowPlacement[] = ['floating', 'dockedLeft', 'dockedRight', 'dockedBottom'];

export interface FloatingRectangle {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowLayout {
  readonly placement: WindowPlacement;
  readonly floating: FloatingRectangle;
  /** Width of a side sheet, or height of a bottom sheet, in CSS pixels. */
  readonly dockedSize: number;
  readonly isCollapsed: boolean;
  readonly isSeeThrough: boolean;
  readonly isOpen: boolean;
  readonly activeTabId: string;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly isTouch: boolean;
}

const layoutStorageKey = 'cogwake.debug.window';
export const smallestWindowWidth = 300;
export const smallestWindowHeight = 200;
/** A sheet never covers more than this share of the screen, so some map always shows. */
const largestDockedShare = 0.85;

export function defaultLayout(viewport: Viewport): WindowLayout {
  const isPortrait = viewport.height > viewport.width;
  const placement: WindowPlacement = !viewport.isTouch ? 'floating' : isPortrait ? 'dockedBottom' : 'dockedRight';
  const width = Math.min(760, viewport.width - 32);
  // Below the game's top bar, so its time controls stay in reach.
  const top = 100;
  return {
    placement,
    floating: { left: Math.max(16, viewport.width - width - 16), top, width, height: Math.min(720, viewport.height - top - 16) },
    dockedSize: isPortrait ? Math.round(viewport.height * 0.45) : Math.round(Math.min(640, viewport.width * 0.5)),
    isCollapsed: false,
    isSeeThrough: false,
    isOpen: true,
    activeTabId: 'performance',
  };
}

export function readStoredLayout(viewport: Viewport): WindowLayout {
  const defaults = defaultLayout(viewport);
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(layoutStorageKey) ?? 'null');
    if (typeof stored !== 'object' || stored === null) {
      return defaults;
    }
    const merged = { ...defaults, ...(stored as Partial<WindowLayout>) };
    return windowPlacements.includes(merged.placement) ? merged : defaults;
  } catch {
    return defaults;
  }
}

export function storeLayout(layout: WindowLayout): void {
  try {
    window.localStorage.setItem(layoutStorageKey, JSON.stringify(layout));
  } catch {
    // The layout simply resets next time.
  }
}

/** Keeps a floating window on screen with its title bar reachable. */
export function clampFloating(rectangle: FloatingRectangle, viewport: Viewport): FloatingRectangle {
  const width = Math.min(Math.max(rectangle.width, smallestWindowWidth), viewport.width);
  const height = Math.min(Math.max(rectangle.height, smallestWindowHeight), viewport.height);
  return {
    width,
    height,
    left: Math.min(Math.max(rectangle.left, 0), viewport.width - width),
    top: Math.min(Math.max(rectangle.top, 0), viewport.height - 44),
  };
}

export function clampDockedSize(size: number, placement: WindowPlacement, viewport: Viewport): number {
  const screenSize = placement === 'dockedBottom' ? viewport.height : viewport.width;
  const smallest = placement === 'dockedBottom' ? smallestWindowHeight : smallestWindowWidth;
  return Math.round(Math.min(Math.max(size, Math.min(smallest, screenSize)), screenSize * largestDockedShare));
}

export function nextPlacement(placement: WindowPlacement): WindowPlacement {
  const index = windowPlacements.indexOf(placement);
  return windowPlacements[(index + 1) % windowPlacements.length] ?? 'floating';
}
