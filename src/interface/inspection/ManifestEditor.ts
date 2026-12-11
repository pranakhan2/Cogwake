// Lets the player choose what a ship loads in each direction of its sea
// route: one row of toggles per direction, labelled by the islands it sails
// between ("Home island → Iron island"), one toggle per resource. Each change
// is submitted at once as a setSeaRouteManifest command. A good switched on
// in both directions would be unloaded at one end and loaded straight back,
// so the editor warns about it with a one-tap fix: carry it one way only,
// the way it was last switched on (or, failing that, away from the island
// that holds more of it).

import type { ResourceKind } from '../../game-data';
import type { SeaRoute, SeaRouteDirection, SeaRouteId } from '../../simulation';
import type { GameSession } from '../../session';
import { resourceIconUrl } from '../art';
import { button, element, iconImage, replaceChildrenIfChanged, setAttributeIfChanged, setTextIfChanged } from '../dom/elements';
import {
  directionIslandNames,
  directionToKeep,
  goodsGoingBothWays,
  manifestWithout,
  otherDirection,
  seaRouteDirections,
} from '../queries/seaRouteManifest';
import { harbourText, inspectionLabels } from '../text';

export class ManifestEditor {
  readonly element = element('div', 'manifest-editor');
  private readonly directionLabels = new Map<SeaRouteDirection, HTMLElement>();
  private readonly toggles = new Map<string, HTMLButtonElement>();
  private readonly bothWaysWarnings = element('div', 'manifest-editor__warnings');
  /** The direction each good was last switched on for here, which is the one the player meant. */
  private readonly lastSwitchedOn = new Map<ResourceKind, SeaRouteDirection>();

  constructor(
    private readonly session: GameSession,
    private readonly seaRouteId: SeaRouteId,
  ) {
    // The warning goes first, so it is in view on a small screen without scrolling.
    this.element.append(this.bothWaysWarnings);
    for (const direction of seaRouteDirections) {
      const label = element('p', 'manifest-editor__direction');
      this.directionLabels.set(direction, label);
      const toggleRow = element('div', 'manifest-editor__toggles');
      for (const resource of session.gameData.resourceKinds) {
        const toggle = button(
          'resource-toggle',
          [iconImage(resourceIconUrl(resource), 'resource-toggle__icon'), session.gameData.resources[resource].displayName],
          () => this.toggle(direction, resource),
        );
        toggle.dataset.direction = direction;
        toggle.dataset.resource = resource;
        this.toggles.set(toggleKey(direction, resource), toggle);
        toggleRow.append(toggle);
      }
      this.element.append(element('div', 'manifest-editor__leg', label, toggleRow));
    }
  }

  update(route: SeaRoute): void {
    const { state, gameData } = this.session;
    const bothWays = goodsGoingBothWays(gameData, route);
    for (const direction of seaRouteDirections) {
      const label = this.directionLabels.get(direction);
      if (label !== undefined) {
        const { from, to } = directionIslandNames(state, route, direction);
        setTextIfChanged(label, inspectionLabels.manifestDirection(from, to));
      }
      for (const resource of gameData.resourceKinds) {
        const toggle = this.toggles.get(toggleKey(direction, resource));
        if (toggle !== undefined) {
          setAttributeIfChanged(toggle, 'aria-pressed', String(route.manifests[direction].includes(resource)));
          toggle.classList.toggle('is-both-ways', bothWays.includes(resource));
        }
      }
    }
    this.updateWarnings(route, bothWays);
  }

  private updateWarnings(route: SeaRoute, bothWays: readonly ResourceKind[]): void {
    const { state, gameData } = this.session;
    const keeps = bothWays.map((resource) => ({
      resource,
      keep: this.lastSwitchedOn.get(resource) ?? directionToKeep(state, gameData, route, resource),
    }));
    replaceChildrenIfChanged(this.bothWaysWarnings, JSON.stringify(keeps), () =>
      keeps.map(({ resource, keep }) => {
        const name = gameData.resources[resource].displayName;
        const { from, to } = directionIslandNames(state, route, keep);
        const fix = button('action-button manifest-editor__fix', harbourText.keepOneWay(name, from, to), () =>
          this.turnOff(otherDirection(keep), resource),
        );
        fix.dataset.testid = 'keep-one-way';
        return element('div', 'manifest-editor__warning', element('p', 'status-line status-line--warning', harbourText.goingBothWays(name)), fix);
      }),
    );
  }

  private toggle(direction: SeaRouteDirection, resource: ResourceKind): void {
    const route = this.session.state.seaRoutes[this.seaRouteId];
    if (route === undefined) {
      return;
    }
    const current = route.manifests[direction];
    const isSwitchingOn = !current.includes(resource);
    const resources = isSwitchingOn
      ? this.session.gameData.resourceKinds.filter((kind) => kind === resource || current.includes(kind))
      : manifestWithout(route, direction, resource);
    if (isSwitchingOn) {
      this.lastSwitchedOn.set(resource, direction);
    }
    this.submit(direction, resources, route);
  }

  private turnOff(direction: SeaRouteDirection, resource: ResourceKind): void {
    const route = this.session.state.seaRoutes[this.seaRouteId];
    if (route !== undefined) {
      this.submit(direction, manifestWithout(route, direction, resource), route);
    }
  }

  private submit(direction: SeaRouteDirection, resources: ResourceKind[], route: SeaRoute): void {
    this.session.submit({ kind: 'setSeaRouteManifest', seaRouteId: this.seaRouteId, direction, resources });
    this.update(this.session.state.seaRoutes[this.seaRouteId] ?? route);
  }
}

function toggleKey(direction: SeaRouteDirection, resource: ResourceKind): string {
  return `${direction}:${resource}`;
}
