// The game's title as a designed wordmark: the lead word in large brass
// capitals whose double O is a closed loop of track (the game is about
// one-way loops), the second word smaller beneath on a burgundy ribbon,
// between riveted brass rules (palette from docs/ART_GUIDE.md and the
// guide's character sheet). The name comes from the text catalogue, and
// the loop takes the place of its first "oo" if it has one. Drawn in HTML
// and inline SVG so it stays sharp at every size and needs no download.

import { element } from '../../dom/elements';
import { gameName, gameNameLead, gameNameTail, mainMenuText } from '../../text';

const svgNamespace = 'http://www.w3.org/2000/svg';
/** The loop of track, drawn in a box twice as wide as it is tall: two O's side by side. */
const loopWidth = 100;
const loopHeight = 50;
const sleeperCount = 22;

export function createWordmark(): HTMLElement {
  const title = element('h1', 'wordmark__title');
  // The loop stands in for letters; the accessible name is still the whole name.
  title.setAttribute('aria-label', gameName);
  title.append(element('span', 'wordmark__lead', ...leadWithLoop(gameNameLead.toUpperCase())), element('span', 'wordmark__tail', gameNameTail));
  for (const part of title.children) {
    part.setAttribute('aria-hidden', 'true');
  }
  return element(
    'header',
    'wordmark',
    rule(),
    title,
    rule(),
    element('p', 'wordmark__ribbon', element('span', 'wordmark__ribbon-text', mainMenuText.tagline)),
  );
}

function leadWithLoop(lead: string): Node[] {
  const loopAt = lead.indexOf('OO');
  if (loopAt < 0) {
    return [letters(lead)];
  }
  return [letters(lead.slice(0, loopAt)), trackLoop(), letters(lead.slice(loopAt + 2))];
}

function letters(text: string): HTMLElement {
  return element('span', 'wordmark__letters', text);
}

function rule(): HTMLElement {
  return element('div', 'wordmark__rule', element('span', 'wordmark__rivet'), element('span', 'wordmark__rule-line'), element('span', 'wordmark__rivet'));
}

function svgElement(name: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const created = document.createElementNS(svgNamespace, name);
  for (const [attribute, value] of Object.entries(attributes)) {
    created.setAttribute(attribute, value);
  }
  return created;
}

/** A closed oval of track: timber sleepers under two brass rails. */
function trackLoop(): HTMLElement {
  const holder = element('span', 'wordmark__loop');
  const svg = svgElement('svg', { viewBox: `0 0 ${loopWidth} ${loopHeight}` });
  const gradient = svgElement('linearGradient', { id: 'wordmark-brass', x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [offset, colour] of [['0', '#fff1c2'], ['0.45', '#e6c878'], ['1', '#8f6d2a']] as const) {
    gradient.append(svgElement('stop', { offset, 'stop-color': colour }));
  }
  const definitions = svgElement('defs', {});
  definitions.append(gradient);
  svg.append(definitions);

  const centreX = loopWidth / 2;
  const centreY = loopHeight / 2;
  // The track's centre line: a stadium-like oval, round at the ends like a pair of O's.
  const radiusX = loopWidth / 2 - 6;
  const radiusY = loopHeight / 2 - 6;
  const railGauge = 4.2;
  for (let sleeper = 0; sleeper < sleeperCount; sleeper += 1) {
    const angle = (sleeper / sleeperCount) * Math.PI * 2;
    const x = centreX + Math.cos(angle) * radiusX;
    const y = centreY + Math.sin(angle) * radiusY;
    const normalX = Math.cos(angle) / radiusX;
    const normalY = Math.sin(angle) / radiusY;
    const length = Math.hypot(normalX, normalY);
    const reach = railGauge + 1.6;
    svg.append(
      svgElement('line', {
        class: 'wordmark__sleeper',
        x1: (x - (normalX / length) * reach).toFixed(2),
        y1: (y - (normalY / length) * reach).toFixed(2),
        x2: (x + (normalX / length) * reach).toFixed(2),
        y2: (y + (normalY / length) * reach).toFixed(2),
      }),
    );
  }
  for (const offset of [-railGauge, railGauge]) {
    svg.append(
      svgElement('ellipse', {
        class: 'wordmark__rail',
        cx: String(centreX),
        cy: String(centreY),
        rx: String(radiusX + offset),
        ry: String(radiusY + offset),
        stroke: 'url(#wordmark-brass)',
      }),
    );
  }
  holder.append(svg);
  return holder;
}
