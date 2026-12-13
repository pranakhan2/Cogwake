// The dock's Remove button, set apart at the end of the plate so it is one
// tap away whatever tray is open: an iron button carrying the recycling
// arrows. It takes up the Remove tool, which takes away anything built
// (track, roads, buildings, stations, trains) with all of its cost back.

import { button, element } from '../dom/elements';
import { transportToolWords } from '../text';
import { cogRim, itemPicture } from './buildEmblems';

export function createRemoveButton(onPress: () => void): HTMLButtonElement {
  const words = transportToolWords.remove;
  const removeButton = button(
    'build-dock__category build-dock__remove brass-button',
    [
      element('span', 'brass-button__disc', cogRim(), element('span', 'brass-button__face', itemPicture({ kind: 'transportTool', tool: 'remove' }))),
      element('span', 'build-dock__label', words.name),
    ],
    onPress,
  );
  removeButton.dataset.testid = 'build-remove';
  removeButton.title = words.purpose;
  removeButton.setAttribute('aria-label', `${words.name}: ${words.purpose}`);
  return removeButton;
}
