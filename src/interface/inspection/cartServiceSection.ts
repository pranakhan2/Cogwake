// What hand carts do for a building. A producer or workplace hears which
// hub's carts serve it and how long their trip takes, or, beyond every hub's
// cart round, that its goods come by a slow long haul from the nearest
// storehouse (or that no storehouse has room for them), with the road that
// would bring it in (or speed the trip up) one tap away.
// A depot or harbour hears how many buildings its own carts serve.

import type { GameData } from '../../game-data';
import { suggestRoadFor, type Building, type GameState, type RoadSuggestion } from '../../simulation';
import { button, element, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingsServedByHub, collectingHubs, hubsServing, longHaulerOf } from '../queries/cartService';
import { listOfBuildingNames, placeName } from '../queries/names';
import { collectionText, inspectionLabels } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

/** A road search looks over the whole island, so once a second is plenty. */
const roadLifetimeMilliseconds = 1000;

export class CartServiceSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly status = new StatusLine();
  private readonly alsoInReach = element('p', 'inspector-footnote');
  private readonly roadNote = element('p', 'inspector-footnote');
  private readonly layRoad: HTMLButtonElement;
  private road: RoadSuggestion | null = null;
  private roadWorkedOutAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly context: InterfaceContext) {
    this.layRoad = button('action-button', [glyph('road'), collectionText.layRoad], () => this.submitRoad());
    this.layRoad.dataset.testid = 'lay-suggested-road';
    this.element = inspectorSection(inspectionLabels.carts, this.status.element, this.alsoInReach, this.roadNote, this.layRoad);
  }

  update(building: Building, state: GameState): void {
    const data = this.context.session.gameData;
    if (data.buildings[building.kind].isStorehouse) {
      this.describeHub(building, state, data);
    } else {
      this.describeService(building, state, data);
    }
  }

  private describeHub(hub: Building, state: GameState, data: GameData): void {
    const served = buildingsServedByHub(state, data, hub.id).length;
    const range = data.roads.carts.rangeSeconds;
    this.status.set(served > 0 ? collectionText.hubServes(served, range) : collectionText.hubServesNothing(range));
    this.alsoInReach.hidden = true;
    this.showRoad(null);
  }

  private describeService(building: Building, state: GameState, data: GameData): void {
    const [collector, ...others] = building.production === null ? hubsServing(state, data, building.id) : collectingHubs(state, data, building);
    if (collector === undefined) {
      this.describeBeyondRound(building, state, data);
    } else {
      this.status.set(collectionText.servedBy(placeName(state, data, collector.hub.id), Math.round(collector.tripSeconds)));
    }
    this.alsoInReach.hidden = others.length === 0;
    if (others.length > 0) {
      setTextIfChanged(this.alsoInReach, collectionText.alsoInReach(listOfBuildingNames(state, data, others.map((entry) => entry.hub))));
    }
    this.showRoad(building.production === null ? null : this.roadFor(building));
  }

  /** No hub's usual cart round reaches it: goods come by long haul, if any storehouse can take them. */
  private describeBeyondRound(building: Building, state: GameState, data: GameData): void {
    const range = data.roads.carts.rangeSeconds;
    if (building.production === null) {
      this.status.set(collectionText.outOfCartRound(range));
      return;
    }
    const hauler = longHaulerOf(state, data, building);
    if (hauler === null) {
      this.status.set(collectionText.nothingCollects(range), 'warning');
    } else {
      this.status.set(collectionText.longHaul(placeName(state, data, hauler.hub.id), Math.round(hauler.tripSeconds)));
    }
  }

  private roadFor(building: Building): RoadSuggestion | null {
    const now = performance.now();
    if (now - this.roadWorkedOutAt >= roadLifetimeMilliseconds) {
      const { state, gameData } = this.context.session;
      this.road = suggestRoadFor(state, gameData, building.id);
      this.roadWorkedOutAt = now;
    }
    return this.road;
  }

  private showRoad(road: RoadSuggestion | null): void {
    const { state, gameData } = this.context.session;
    const isWorthIt = road !== null && (road.bringsIntoRange || road.shortensTrip);
    setVisible(this.roadNote, isWorthIt);
    setVisible(this.layRoad, isWorthIt);
    if (road === null || !isWorthIt) {
      return;
    }
    const withRoad = Math.round(road.tripSecondsWithRoad);
    setTextIfChanged(
      this.roadNote,
      road.tripSecondsNow === null
        ? collectionText.roadWouldBringIn(placeName(state, gameData, road.hubId), withRoad)
        : collectionText.roadWouldShorten(Math.round(road.tripSecondsNow), withRoad),
    );
  }

  private submitRoad(): void {
    if (this.road !== null) {
      this.context.session.submit({ kind: 'layRoad', drawnTiles: this.road.routeTiles });
      this.roadWorkedOutAt = Number.NEGATIVE_INFINITY;
    }
  }
}
