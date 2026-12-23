// Small line glyphs for interface buttons (pause, close, build, ...), drawn
// in the text colour so they follow each button's state. Resource and
// building pictures are SVG files under public/art instead.

export type GlyphName =
  | 'pause'
  | 'play'
  | 'menu'
  | 'close'
  | 'build'
  | 'track'
  | 'anchor'
  | 'airship'
  | 'demolish'
  | 'check'
  | 'star'
  | 'lock'
  | 'arrow'
  | 'road'
  | 'train'
  | 'eraser'
  | 'loop'
  | 'soundOn'
  | 'soundOff';

const glyphPaths: Readonly<Record<GlyphName, string>> = {
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/>',
  play: '<path d="M7 4.8v14.4c0 .8.9 1.3 1.6.8l11-7.2c.6-.4.6-1.2 0-1.6l-11-7.2C7.9 3.5 7 4 7 4.8z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  build:
    '<path d="M13.5 3.5l3 3-2 2 6 6-3 3-6-6-2 2-3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 11.5L3 17l3 3 5.5-5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  track:
    '<path d="M7 3l-2 18M17 3l2 18M5.6 7h12.8M5.1 12h13.8M4.6 17h14.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  anchor:
    '<circle cx="12" cy="5" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7.2V21M8 11h8M4.5 14.5Q5 21 12 21q7 0 7.5-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  airship:
    '<path d="M2 9.5c3.5-6 14.5-7 20 0-5.5 7-16.5 6-20 0zM2.5 9.5h19M9 14.5v4h6v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  demolish:
    '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>',
  lock:
    '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  arrow: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  road: '<path d="M8 3L4 21M16 3l4 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 4v3M12 10.5v3M12 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  train:
    '<rect x="5" y="3.5" width="14" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 10h14M8 20l2-3.5M16 20l-2-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="13.3" r="1.2"/><circle cx="15" cy="13.3" r="1.2"/>',
  eraser:
    '<path d="M14.5 4.5l5 5-9 9H6l-2.5-2.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 9.5l5 5M11 19h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  loop: '<path d="M18.5 9A7 7 0 1 0 19 13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M15 9h4V5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  soundOn:
    '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};

export function glyph(name: GlyphName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `glyph glyph--${name}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'currentColor');
  svg.innerHTML = glyphPaths[name];
  return svg;
}
