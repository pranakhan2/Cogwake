// The game's title as a designed wordmark: "COGWAKE" in brass capitals with
// a turning cog for the O, between two riveted brass rules, over a burgundy
// ribbon carrying the tagline (palette from docs/ART_GUIDE.md and the
// guide's character sheet). Drawn in HTML and inline SVG so it stays sharp
// at every size and needs no image download.

import { element } from '../../dom/elements';
import { mainMenuText, menuText } from '../../text';

const svgNamespace = 'http://www.w3.org/2000/svg';
const cogTeeth = 10;
const cogOuterRadius = 46;
const cogRootRadius = 37;
const cogHoleRadius = 15;

export function createWordmark(): HTMLElement {
  const title = element('h1', 'wordmark__title');
  // The cog stands in for the O; the accessible name is still the whole word.
  title.setAttribute('aria-label', menuText.title);
  title.append(letters('C'), cogLetter(), letters('GWAKE'));
  return element(
    'header',
    'wordmark',
    element('div', 'wordmark__rule', rivet(), element('span', 'wordmark__rule-line'), rivet()),
    title,
    element('div', 'wordmark__rule', rivet(), element('span', 'wordmark__rule-line'), rivet()),
    element('p', 'wordmark__ribbon', element('span', 'wordmark__ribbon-text', mainMenuText.tagline)),
  );
}

function letters(text: string): HTMLElement {
  const span = element('span', 'wordmark__letters', text);
  span.setAttribute('aria-hidden', 'true');
  return span;
}

function rivet(): HTMLElement {
  return element('span', 'wordmark__rivet');
}

function cogLetter(): HTMLElement {
  const holder = element('span', 'wordmark__cog');
  holder.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('viewBox', '-50 -50 100 100');
  const gradient = document.createElementNS(svgNamespace, 'linearGradient');
  gradient.id = 'wordmark-brass';
  gradient.setAttribute('x1', '0');
  gradient.setAttribute('y1', '0');
  gradient.setAttribute('x2', '0');
  gradient.setAttribute('y2', '1');
  for (const [offset, colour] of [['0', '#fff1c2'], ['0.45', '#e6c878'], ['1', '#8f6d2a']] as const) {
    const stop = document.createElementNS(svgNamespace, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-color', colour);
    gradient.append(stop);
  }
  const definitions = document.createElementNS(svgNamespace, 'defs');
  definitions.append(gradient);
  const cog = document.createElementNS(svgNamespace, 'path');
  cog.setAttribute('class', 'wordmark__cog-shape');
  cog.setAttribute('d', cogOutline(cogTeeth, cogOuterRadius, cogRootRadius) + circlePath(cogHoleRadius));
  cog.setAttribute('fill', 'url(#wordmark-brass)');
  cog.setAttribute('fill-rule', 'evenodd');
  svg.append(definitions, cog);
  holder.append(svg);
  return holder;
}

/** A cog's outline: square-ish teeth between the root circle and the tips. */
function cogOutline(teeth: number, outerRadius: number, rootRadius: number): string {
  const step = (Math.PI * 2) / teeth;
  const points: string[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const middle = tooth * step;
    // Each tooth is a little narrower at its tip than at its root.
    const corners: readonly [number, number][] = [
      [middle - step * 0.3, rootRadius],
      [middle - step * 0.2, outerRadius],
      [middle + step * 0.2, outerRadius],
      [middle + step * 0.3, rootRadius],
    ];
    for (const [angle, radius] of corners) {
      points.push(`${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`);
    }
  }
  return `M ${points.join(' L ')} Z `;
}

function circlePath(radius: number): string {
  return `M ${radius} 0 A ${radius} ${radius} 0 1 0 ${-radius} 0 A ${radius} ${radius} 0 1 0 ${radius} 0 Z`;
}
