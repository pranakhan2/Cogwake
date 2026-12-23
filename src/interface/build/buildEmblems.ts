// The build dock's drawings, in code like the rest of the game's art: an
// emblem for each category, one for each railway and road tool and for the
// sea and air routes (buildings use their pictures in public/art), and the brass cog
// that rims each category button. Line drawings in the text colour on a
// 32-unit grid, so they stay crisp at any size and follow each button's state.

import type { VesselKind } from '../../game-data';
import { buildingPictureUrl } from '../art';
import { iconImage } from '../dom/elements';
import type { OfferedTransportTool } from '../text';
import { buildItemKey, type BuildCategoryId, type BuildItem } from './buildCatalogue';

const line = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';

/** Rails: a little tank engine on its rail. Roads: a cart wheel. Harvest: an ear of grain. Mines: a pick over a heap. Works: a works with a smoking stack. Town: two gabled houses. Sea: a steamship on the waves. */
const categoryDrawings: Readonly<Record<BuildCategoryId, string>> = {
  rails: `<path ${line} d="M4 22V14h13v8M17 22V8h9v14M15.5 8h12M7.5 14V9h4v5M2 28h28M3 22h25"/><circle cx="9" cy="24.5" r="2.6" fill="currentColor"/><circle cx="21.5" cy="24.5" r="2.6" fill="currentColor"/><rect x="20" y="11" width="4" height="4" rx="0.8" fill="currentColor"/>`,
  roads: `<circle ${line} cx="16" cy="16" r="11.5"/><circle cx="16" cy="16" r="3" fill="currentColor"/><path ${line} d="M16 4.5v8M16 19.5v8M4.5 16h8M19.5 16h8M7.9 7.9l5.6 5.6M18.5 18.5l5.6 5.6M24.1 7.9l-5.6 5.6M13.5 18.5l-5.6 5.6"/>`,
  harvest: `<path ${line} d="M16 29V9"/><path d="M16 2c2.6 2.2 2.6 5.3 0 7.5-2.6-2.2-2.6-5.3 0-7.5zM17.2 15.5c.2-3.2 2.5-5.2 5.8-5.2-.1 3.4-2.3 5.3-5.8 5.2zM14.8 15.5c-.2-3.2-2.5-5.2-5.8-5.2.1 3.4 2.3 5.3 5.8 5.2zM17.2 22.5c.2-3.2 2.5-5.2 5.8-5.2-.1 3.4-2.3 5.3-5.8 5.2zM14.8 22.5c-.2-3.2-2.5-5.2-5.8-5.2.1 3.4 2.3 5.3 5.8 5.2z" fill="currentColor"/><path ${line} d="M8 29h16"/>`,
  mines: `<path ${line} d="M4 11.5C9.5 4.5 21 3 28.5 9.5M17.5 7 8 24"/><path d="M3 29l4-6 4 2.5 4.5-5.5 5 4 3.5-2.5 5.5 7.5z" fill="currentColor"/>`,
  works: `<path ${line} d="M3 28V17l6-4v4l6-4v4l6-4v15zM21 28V6h5v22M2 28h28"/><path ${line} d="M7 22h3M13 22h3"/><circle cx="25" cy="3.2" r="1.6" fill="currentColor"/>`,
  town: `<path ${line} d="M2.5 27.5V17L8.5 11l6 6v10.5M13 27.5V14.5L20.5 7l8 7.5v13M1.5 27.5h29M18.5 27.5v-5h4v5"/><rect x="6.6" y="19" width="3.8" height="3.8" rx="0.6" fill="currentColor"/><rect x="18.6" y="15" width="3.8" height="3.8" rx="0.6" fill="currentColor"/>`,
  sea: `<path ${line} d="M4 19h24l-4 6H8zM12 19v-5h9v5M14.5 14V8h4v6M2 29.5c2.3-1.8 4.7-1.8 7 0s4.7 1.8 7 0 4.7-1.8 7 0 4.7 1.8 7 0"/><circle cx="19" cy="4" r="1.6" fill="currentColor"/>`,
};

/** A distinct drawing for every tool, so the station and the train no longer share a picture. */
const toolDrawings: Readonly<Record<OfferedTransportTool, string>> = {
  drawTrack: `<path ${line} d="M11 3.5 7 28.5M21 3.5l4 25M9.6 9h12.8M8.7 15.5h14.6M7.8 22h16.4"/>`,
  placeStation: `<path ${line} d="M3 12.5 16 5l13 7.5M7 12.5V22M25 12.5V22M2.5 22h27v4.5h-27z"/><circle ${line} cx="16" cy="14.5" r="3"/>`,
  buyTrain: `<rect ${line} x="8" y="4" width="16" height="19" rx="3.5"/><path ${line} d="M11.5 8h9v5.5h-9zM5 21h3M24 21h3M10 23l-2.5 5M22 23l2.5 5M6 28h20"/><circle cx="16" cy="18.5" r="1.8" fill="currentColor"/>`,
  drawRoad: `<path ${line} d="M11 3.5 5.5 28.5M21 3.5l5.5 25"/><path ${line} d="M16 5v3.5M16 13v3.5M16 21v4"/>`,
  removeRoad: `<path ${line} d="M11 3.5 8.2 16M21 3.5l2.8 12.5M16 5v3"/><path ${line} d="M6 28.5 24.5 10c1.6-1.6 4-1 4.5.8"/><path ${line} d="M4 22.5l5.5 5.5"/>`,
  // Two arrows chasing each other round: what is taken away comes back.
  remove: `<path ${line} d="M26.5 13.5A11 11 0 0 0 7 9.5M5.5 18.5A11 11 0 0 0 25 22.5"/><path ${line} d="M6 3.5v6.5h6.5M26 28.5V22h-6.5"/>`,
};

/** The sea route: a compass rose, for charting a course. */
const seaRouteDrawing = `<circle ${line} cx="16" cy="16" r="12"/><path d="M16 5.5 19 16h-6z" fill="currentColor"/><path ${line} d="M16 26.5 19 16h-6zM16 2v2M16 28v2M2 16h2M28 16h2"/>`;

/** The air route: an airship, nose to the right, over a dotted line. */
const airRouteDrawing = `<path ${line} d="M3 12c4-6.5 17-8 25.5 0-8.5 8-21.5 6.5-25.5 0zM3.5 12h24.5M10 6.8c2.5 3 2.5 7.4 0 10.4M20 6.3c2 3.3 2 8.1 0 11.4M11.5 18v4h8v-4"/><path ${line} stroke-dasharray="0.1 5" d="M4 28h25"/>`;

const routeDrawings: Readonly<Record<VesselKind, string>> = { steamship: seaRouteDrawing, airship: airRouteDrawing };

export function categoryEmblem(category: BuildCategoryId): SVGSVGElement {
  return drawing(categoryDrawings[category], `build-emblem build-emblem--${category}`);
}

/** An item's picture: a building's own picture from public/art, or a tool's or the sea route's emblem. */
export function itemPicture(item: BuildItem): Element {
  switch (item.kind) {
    case 'building':
      return iconImage(buildingPictureUrl(item.buildingKind), 'build-item-picture');
    case 'transportTool':
      return drawing(toolDrawings[item.tool], `build-emblem build-emblem--${item.tool}`);
    case 'seaRoute':
      return drawing(routeDrawings[item.vessel], `build-emblem build-emblem--${buildItemKey(item)}`);
  }
}

/** Teeth on the brass rim: enough to read as a cog at finger size, few enough to stay crisp. */
const cogTeeth = 16;

/** The cog that rims a category button; it turns a quarter when its tray opens. */
export function cogRim(): SVGSVGElement {
  return drawing(`<path d="${cogOutline(cogTeeth, 16, 14.2)}" fill="currentColor"/>`, 'brass-button__cog');
}

/** A closed outline of `teeth` flat-topped teeth round the centre of a 32-unit square. */
function cogOutline(teeth: number, tipRadius: number, rootRadius: number): string {
  const step = (Math.PI * 2) / teeth;
  const point = (angle: number, radius: number) => `${(16 + radius * Math.cos(angle)).toFixed(2)} ${(16 + radius * Math.sin(angle)).toFixed(2)}`;
  const corners: string[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const start = tooth * step;
    corners.push(point(start, rootRadius), point(start + step * 0.15, tipRadius), point(start + step * 0.45, tipRadius), point(start + step * 0.6, rootRadius));
  }
  return `M${corners.join('L')}Z`;
}

function drawing(markup: string, className: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = markup;
  return svg;
}
