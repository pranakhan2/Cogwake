// The state and tools tab: switches for the drawings over the map.

import type { DebugContext } from '../../DebugContext';
import { overlayNames, type OverlayName } from '../../overlays/MapOverlays';
import { element } from '../../window/dom';
import type { DebugSection } from '../DebugSection';

const overlayDescriptions: Record<OverlayName, string> = {
  cartTrips: 'Cart trips ahead (orange loaded, blue empty)',
  journeys: 'Worker journeys (green to work, violet home)',
  labels: 'Building ids',
  stalled: 'Stalled producers (red ring and reason)',
  networkProblems: 'Breaks in the railway rule (magenta cross and kind)',
};

export function overlaysSection(context: DebugContext): DebugSection {
  const overlays = context.overlays;
  const switches = overlayNames.map((name) => {
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = overlays.isOn(name);
    checkbox.disabled = !overlays.isAvailable;
    checkbox.addEventListener('change', () => overlays.set(name, checkbox.checked));
    return element('label', 'debug-check', checkbox, ` ${overlayDescriptions[name]}`);
  });
  return {
    title: 'Map overlays',
    element: element(
      'div',
      'debug-overlay-switches',
      ...switches,
      ...(overlays.isAvailable ? [] : [element('p', 'debug-note', 'Not available: the 3D world did not start.')]),
    ),
    refresh: () => undefined,
  };
}
