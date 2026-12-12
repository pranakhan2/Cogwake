// One of the dock's round brass category buttons: a cog rim round a domed
// face carrying the category's emblem, its name on the plate below. Open, its
// face turns to burgundy enamel and the cog turns a quarter; holding the goal
// card's next step, it glints. Screen readers hear what the category holds.

import { button, element, setAttributeIfChanged } from '../dom/elements';
import { buildCategoryWords, buildDockText } from '../text';
import type { BuildCategoryId } from './buildCatalogue';
import { categoryEmblem, cogRim } from './buildEmblems';
import type { BuildCategoryState } from './buildItemStates';
import { buildTrayId } from './BuildTray';

export function createCategoryButton(category: BuildCategoryId, onPress: () => void): HTMLButtonElement {
  const words = buildCategoryWords[category];
  const categoryButton = button(
    'build-dock__category brass-button',
    [
      element('span', 'brass-button__disc', cogRim(), element('span', 'brass-button__face', categoryEmblem(category))),
      element('span', 'build-dock__label', words.name),
    ],
    onPress,
  );
  categoryButton.dataset.category = category;
  categoryButton.dataset.testid = `build-category-${category}`;
  categoryButton.title = words.holds;
  categoryButton.setAttribute('aria-controls', buildTrayId);
  return categoryButton;
}

export function refreshCategoryButton(categoryButton: HTMLButtonElement, category: BuildCategoryState, isOpen: boolean): void {
  categoryButton.classList.toggle('is-open', isOpen);
  categoryButton.classList.toggle('is-suggested', category.holdsNextStep && !isOpen);
  setAttributeIfChanged(categoryButton, 'aria-expanded', String(isOpen));
  const words = buildCategoryWords[category.id];
  const nextStepNote = category.holdsNextStep ? `, ${buildDockText.holdsNextStep}` : '';
  setAttributeIfChanged(categoryButton, 'aria-label', `${words.name}: ${words.holds}${nextStepNote}`);
}
