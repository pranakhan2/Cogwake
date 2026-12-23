// Two finger-sized steppers for a train's make-up: how many goods wagons and
// how many passenger carriages the locomotive pulls, never more than it may.
// The railway panel uses it to buy a train; the train inspector to refit one.

import type { GameData, WagonKind } from '../../../game-data';
import { button, element, setTextIfChanged } from '../../dom/elements';
import { railwayPanelText } from '../../text';

export interface WagonCounts {
  readonly goodsWagons: number;
  readonly carriages: number;
}

export class WagonChooser {
  readonly element: HTMLElement;
  private counts: WagonCounts;
  private mostWagons: number;
  private readonly goodsCount = element('span', 'stepper__count');
  private readonly carriageCount = element('span', 'stepper__count');
  private readonly capacity = element('p', 'inspector-footnote');

  constructor(
    private readonly data: GameData,
    initial: WagonCounts,
    private readonly onChange: () => void,
  ) {
    this.counts = initial;
    this.mostWagons = data.railway.track.trains.maximumWagons;
    this.element = element(
      'div',
      'wagon-chooser',
      this.stepper(railwayPanelText.goodsWagons, this.goodsCount, 'goodsWagons'),
      this.stepper(railwayPanelText.carriages, this.carriageCount, 'carriages'),
      this.capacity,
    );
    this.show();
  }

  /** The wagons in the order they are coupled: goods wagons first, carriages behind. */
  get wagons(): WagonKind[] {
    return [...Array<WagonKind>(this.counts.goodsWagons).fill('goodsWagon'), ...Array<WagonKind>(this.counts.carriages).fill('passengerCarriage')];
  }

  /** How many wagons the locomotive may pull: an ordinary one's limit until told otherwise. */
  setMostWagons(count: number): void {
    this.mostWagons = count;
  }

  /** Puts the steppers back to a train's current make-up. */
  reset(counts: WagonCounts): void {
    this.counts = counts;
    this.show();
  }

  private stepper(label: string, count: HTMLElement, which: keyof WagonCounts): HTMLElement {
    const fewer = button('round-button stepper__button', '−', () => this.change(which, -1));
    const more = button('round-button stepper__button', '+', () => this.change(which, 1));
    fewer.setAttribute('aria-label', `${label} −`);
    more.setAttribute('aria-label', `${label} +`);
    fewer.dataset.testid = `fewer-${which}`;
    more.dataset.testid = `more-${which}`;
    return element('div', 'stepper', element('span', 'stepper__label', label), fewer, count, more);
  }

  private change(which: keyof WagonCounts, step: number): void {
    const next = { ...this.counts, [which]: Math.max(0, this.counts[which] + step) };
    if (next.goodsWagons + next.carriages > this.mostWagons) {
      return;
    }
    this.counts = next;
    this.show();
    this.onChange();
  }

  private show(): void {
    const wagons = this.data.railway.track.wagons;
    setTextIfChanged(this.goodsCount, String(this.counts.goodsWagons));
    setTextIfChanged(this.carriageCount, String(this.counts.carriages));
    setTextIfChanged(
      this.capacity,
      railwayPanelText.wagonCapacity(
        this.counts.goodsWagons * wagons.goodsWagon.cargoCapacityUnits,
        this.counts.carriages * wagons.passengerCarriage.passengerCapacity,
      ),
    );
  }
}

/** How many of each wagon a train pulls. */
export function countWagons(wagons: readonly WagonKind[]): WagonCounts {
  return {
    goodsWagons: wagons.filter((wagon) => wagon === 'goodsWagon').length,
    carriages: wagons.filter((wagon) => wagon === 'passengerCarriage').length,
  };
}
