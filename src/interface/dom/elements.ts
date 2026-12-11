// Small helpers for building and updating the interface's DOM by hand.
// Updates go through the `set...IfChanged` functions so that a refresh that
// finds nothing new touches nothing, and the browser never relayouts for it.

export type Child = Node | string;

/** Creates an element with a class list and children: `element('div', 'panel', title, body)`. */
export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className = '',
  ...children: Child[]
): HTMLElementTagNameMap[Tag] {
  const created = document.createElement(tag);
  if (className !== '') {
    created.className = className;
  }
  created.append(...children);
  return created;
}

/** A real <button> (keyboard and screen-reader friendly) that runs `onPress` when pressed. */
export function button(className: string, label: Child | Child[], onPress: () => void): HTMLButtonElement {
  const created = element('button', className, ...(Array.isArray(label) ? label : [label]));
  created.type = 'button';
  created.addEventListener('click', (event) => {
    event.stopPropagation();
    onPress();
  });
  return created;
}

export function iconImage(source: string, className = 'icon'): HTMLImageElement {
  const image = element('img', className);
  image.src = source;
  image.alt = '';
  image.draggable = false;
  return image;
}

export function setTextIfChanged(target: HTMLElement, text: string): void {
  if (target.textContent !== text) {
    target.textContent = text;
  }
}

export function setAttributeIfChanged(target: HTMLElement, name: string, value: string): void {
  if (target.getAttribute(name) !== value) {
    target.setAttribute(name, value);
  }
}

export function setVisible(target: HTMLElement, visible: boolean): void {
  if (target.hidden === visible) {
    target.hidden = !visible;
  }
}

/** Sets a 0–1 fraction as the CSS variable `--fraction`, which bar styles use for their fill width. */
export function setFraction(target: HTMLElement, fraction: number): void {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const value = clamped.toFixed(3);
  if (target.style.getPropertyValue('--fraction') !== value) {
    target.style.setProperty('--fraction', value);
  }
}

export function replaceChildrenIfChanged(target: HTMLElement, key: string, build: () => Child[]): void {
  if (target.dataset.contentKey !== key) {
    target.dataset.contentKey = key;
    target.replaceChildren(...build());
  }
}
