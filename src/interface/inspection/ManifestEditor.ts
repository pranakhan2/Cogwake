// Lets the player choose what a ship loads in each direction of its sea
// route: one row of toggles per direction, one toggle per resource. Each
// change is submitted at once as a setSeaRouteManifest command.

import type { ResourceKind } from '../../game-data';
import type { SeaRoute, SeaRouteDirection, SeaRouteId } from '../../simulation';
import type { GameSession } from '../../session';
import { resourceIconUrl } from '../art';
import { button, element, iconImage, setAttributeIfChanged, setTextIfChanged } from '../dom/elements';
import { buildingNameWithIsland } from '../queries/names';
import { inspectionLabels } from '../text';

const directions: readonly SeaRouteDirection[] = ['outbound', 'return'];

export class ManifestEditor {
  readonly element = element('div', 'manifest-editor');
  private readonly directionLabels = new Map<SeaRouteDirection, HTMLElement>();
  private readonly toggles = new Map<string, HTMLButtonElement>();

  constructor(
    private readonly session: GameSession,
    private readonly seaRouteId: SeaRouteId,
  ) {
    for (const direction of directions) {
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
    const originName = buildingNameWithIsland(state, gameData, route.originHarbourId);
    const destinationName = buildingNameWithIsland(state, gameData, route.destinationHarbourId);
    for (const direction of directions) {
      const label = this.directionLabels.get(direction);
      if (label !== undefined) {
        setTextIfChanged(
          label,
          direction === 'outbound'
            ? inspectionLabels.manifestDirection(originName, destinationName)
            : inspectionLabels.manifestDirection(destinationName, originName),
        );
      }
      for (const resource of gameData.resourceKinds) {
        const toggle = this.toggles.get(toggleKey(direction, resource));
        if (toggle !== undefined) {
          setAttributeIfChanged(toggle, 'aria-pressed', String(route.manifests[direction].includes(resource)));
        }
      }
    }
  }

  private toggle(direction: SeaRouteDirection, resource: ResourceKind): void {
    const route = this.session.state.seaRoutes[this.seaRouteId];
    if (route === undefined) {
      return;
    }
    const current = route.manifests[direction];
    const resources = current.includes(resource)
      ? current.filter((chosen) => chosen !== resource)
      : this.session.gameData.resourceKinds.filter((kind) => kind === resource || current.includes(kind));
    this.session.submit({ kind: 'setSeaRouteManifest', seaRouteId: this.seaRouteId, direction, resources });
    this.update(this.session.state.seaRoutes[this.seaRouteId] ?? route);
  }
}

function toggleKey(direction: SeaRouteDirection, resource: ResourceKind): string {
  return `${direction}:${resource}`;
}
