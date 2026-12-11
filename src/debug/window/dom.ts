// DOM helpers for the debug window: the interface's own element builders,
// plus the few controls the debug window uses everywhere (a labelled choice,
// a row of buttons, a figure with a name).

import { button, element, setTextIfChanged } from '../../interface/dom/elements';

export { button, element, setTextIfChanged };

export interface Choice<Value extends string> {
  readonly value: Value;
  readonly label: string;
}

/** A labelled <select>; `onChange` runs with the chosen value. */
export function choiceField<Value extends string>(
  label: string,
  choices: readonly Choice<Value>[],
  initial: Value,
  onChange: (value: Value) => void,
): { readonly element: HTMLElement; readonly select: HTMLSelectElement; setChoices(next: readonly Choice<Value>[]): void } {
  const select = element('select', 'debug-field__input');
  const fill = (next: readonly Choice<Value>[]) => {
    const current = select.value || initial;
    select.replaceChildren(...next.map((choice) => new Option(choice.label, choice.value)));
    select.value = next.some((choice) => choice.value === current) ? current : (next[0]?.value ?? '');
  };
  fill(choices);
  select.value = initial;
  select.addEventListener('change', () => onChange(select.value as Value));
  return {
    element: element('label', 'debug-field', element('span', 'debug-field__label', label), select),
    select,
    setChoices: (next) => {
      const key = next.map((choice) => `${choice.value}:${choice.label}`).join('|');
      if (select.dataset.choicesKey !== key) {
        select.dataset.choicesKey = key;
        fill(next);
      }
    },
  };
}

export function textField(label: string, initial: string, type = 'text'): { readonly element: HTMLElement; readonly input: HTMLInputElement } {
  const input = element('input', 'debug-field__input');
  input.type = type;
  input.value = initial;
  return { element: element('label', 'debug-field', element('span', 'debug-field__label', label), input), input };
}

export function debugButton(label: string, onPress: () => void, variant: '' | 'is-cheat' | 'is-primary' | 'is-testing' = ''): HTMLButtonElement {
  return button(`debug-button ${variant}`.trim(), label, onPress);
}

export function toolbar(...children: HTMLElement[]): HTMLElement {
  return element('div', 'debug-toolbar', ...children);
}

/** A name and a live value, for figure grids: `figure.set('60.0')`. */
export class Figure {
  readonly element: HTMLElement;
  private readonly valueElement = element('span', 'debug-figure__value', '—');

  /** A wide figure takes a whole row of the grid, for values that are lists. */
  constructor(name: string, width: 'normal' | 'wide' = 'normal') {
    this.element = element('div', width === 'wide' ? 'debug-figure is-wide' : 'debug-figure', element('span', 'debug-figure__name', name), this.valueElement);
  }

  set(value: string, tone: '' | 'is-warning' | 'is-problem' = ''): void {
    setTextIfChanged(this.valueElement, value);
    const className = `debug-figure__value ${tone}`.trim();
    if (this.valueElement.className !== className) {
      this.valueElement.className = className;
    }
  }
}
