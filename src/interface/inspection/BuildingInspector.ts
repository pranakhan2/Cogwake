// The inspector for one building: what it stores, who works or lives there,
// how its production is going, what its carts reach or which carts reach it,
// and the actions it offers (chart a sea route, rebuild a home or a clock, demolish). A producer that
// cannot deliver says what to do about it first.

import type { BuildingKind, GameData, ResourceKind, VesselKind } from '../../game-data';
import { foodKinds, groundHarvestedBy, rebuildKindFor, seaRoutesUsingHarbour, type Building, type BuildingId, type GameState } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { element, iconImage } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingName, buildingNameWithIsland } from '../queries/names';
import { buildingPurposes, inspectionLabels, rebuildText, vesselWords } from '../text';
import { confirmDemolition } from './demolition';
import { CartServiceSection } from './cartServiceSection';
import { FixSection } from './guidanceSections';
import { HarbourCargoSection } from './harbourCargoSection';
import { LandmarkSection } from './landmarkSection';
import { LandStockSection } from './landStockSection';
import { ProductionSection, TransportLinksSection, WorkforceSection, type BuildingSection } from './buildingSections';
import { RebuildSection, rebuildStageOf, type RebuildStage } from './rebuildSection';
import { ResidentsSection } from './residentsSection';
import { inspectorActions, inspectorSection, InspectorHeading, type Inspector, type InspectorAction } from './Inspector';
import { StorageRows, type StorageRow } from './StorageRows';

export class BuildingInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading: InspectorHeading;
  private readonly storage: StorageRows;
  private readonly sections: BuildingSection[];
  private readonly kind: BuildingKind;
  private readonly rebuildStage: RebuildStage;

  constructor(
    private readonly context: InterfaceContext,
    private readonly buildingId: BuildingId,
    building: Building,
  ) {
    const data = context.session.gameData;
    this.kind = building.kind;
    this.rebuildStage = rebuildStageOf(context.session.state, data, building);
    this.heading = new InspectorHeading(iconImage(buildingPictureUrl(building.kind), 'inspector-heading__image'));
    this.storage = new StorageRows(data, inspectionLabels.emptyStorage);
    this.sections = this.sectionsFor(building, data);
    this.element = element('div', 'inspector building-inspector', this.heading.element, ...this.sections.map((section) => section.element));
    if (data.buildings[building.kind].storageCapacityPerResource > 0) {
      this.element.append(inspectorSection(hasBeds(data, building.kind) ? inspectionLabels.pantry : inspectionLabels.storage, this.storage.element));
    }
    this.actions = inspectorActions(this.actionsFor(building.kind));
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const building = state.buildings[this.buildingId];
    if (building === undefined) {
      return false;
    }
    this.heading.set(buildingName(state, gameData, building.id), buildingPurposes[building.kind]);
    this.storage.update(storageRowsFor(building, gameData));
    for (const section of this.sections) {
      section.update(building, state);
    }
    return true;
  }

  /** A rebuilt home is another kind of building, and one that can be rebuilt has more to offer. */
  needsRebuilding(): boolean {
    const { state, gameData } = this.context.session;
    const building = state.buildings[this.buildingId];
    return building !== undefined && (building.kind !== this.kind || rebuildStageOf(state, gameData, building) !== this.rebuildStage);
  }

  private sectionsFor(building: Building, data: GameData): BuildingSection[] {
    const definition = data.buildings[building.kind];
    const sections: BuildingSection[] = [];
    // What to do next comes first, where the player looks.
    if (definition.production !== null) {
      sections.push(new FixSection(this.context));
    }
    if (definition.production !== null) {
      sections.push(new ProductionSection(data, building));
    }
    if (groundHarvestedBy(data, building.kind) !== null) {
      sections.push(new LandStockSection(data));
    }
    if (definition.workerPosts > 0) {
      sections.push(new WorkforceSection(data));
    }
    if (definition.housing !== null) {
      sections.push(new ResidentsSection(data));
    }
    if (this.rebuildStage !== 'none') {
      sections.push(new RebuildSection(data, building));
    }
    if (definition.landmark !== undefined) {
      sections.push(new LandmarkSection(data));
    } else if (definition.housing === null) {
      sections.push(new CartServiceSection(this.context));
    }
    if (definition.berths !== undefined) {
      sections.push(new HarbourCargoSection(data, definition.berths), this.seaRouteLinksSection(definition.berths));
    }
    return sections;
  }

  private seaRouteLinksSection(vessel: VesselKind): BuildingSection {
    const { session } = this.context;
    const otherEnd = (state: GameState, harbourId: BuildingId, originId: BuildingId, destinationId: BuildingId) =>
      buildingNameWithIsland(state, session.gameData, harbourId === originId ? destinationId : originId);
    return new TransportLinksSection(vesselWords[vessel].routes, vesselWords[vessel].noRoutes, (building, state) =>
      seaRoutesUsingHarbour(state, building.id).map((route) => ({
        id: route.id,
        label: inspectionLabels.seaRouteLink(otherEnd(state, building.id, route.originHarbourId, route.destinationHarbourId)),
        inspect: () => session.interaction.select({ kind: 'ship', seaRouteId: route.id }),
      })),
    );
  }

  private actionsFor(kind: BuildingKind): InspectorAction[] {
    const interaction = this.context.session.interaction;
    const actions: InspectorAction[] = [];
    const { gameData } = this.context.session;
    const newKind = rebuildKindFor(gameData, kind);
    if (newKind !== null && this.rebuildStage === 'offered') {
      actions.push({
        label: gameData.buildings[newKind].landmark === undefined ? rebuildText.button(gameData.buildings[newKind].displayName) : rebuildText.lamp.button,
        glyph: 'build',
        style: 'primary',
        testId: 'rebuild',
        onPress: () => this.context.session.submit({ kind: 'rebuildBuilding', buildingId: this.buildingId, buildingKind: newKind }),
      });
    }
    const { berths } = gameData.buildings[kind];
    if (berths !== undefined) {
      actions.push({
        label: vesselWords[berths].chartFromHere,
        glyph: berths === 'airship' ? 'airship' : 'anchor',
        style: 'primary',
        testId: 'chart-sea-route',
        onPress: () => interaction.setMode({ kind: 'chartingSeaRoute', fromHarbourId: this.buildingId }),
      });
    }
    actions.push({
      label: inspectionLabels.demolish,
      glyph: 'demolish',
      style: 'destructive',
      testId: 'demolish',
      onPress: () => void confirmDemolition(this.context.session, this.context.modals, this.buildingId),
    });
    return actions;
  }
}

function hasBeds(data: GameData, kind: BuildingKind): boolean {
  return data.buildings[kind].housing !== null;
}

/**
 * Storehouses list what they hold. Producers always list their
 * recipe's goods, even at zero, and cottages their farm food (other foods
 * once they hold some), so the player sees what the building is waiting for.
 */
function storageRowsFor(building: Building, data: GameData): StorageRow[] {
  const definition = data.buildings[building.kind];
  const alwaysListed = new Set<ResourceKind>([
    ...(Object.keys(definition.production?.inputs ?? {}) as ResourceKind[]),
    ...(Object.keys(definition.production?.outputs ?? {}) as ResourceKind[]),
    ...(definition.housing === null ? [] : foodKinds(data).slice(0, 1)),
  ]);
  return data.resourceKinds
    .filter((resource) => alwaysListed.has(resource) || (building.storage[resource] ?? 0) > 0)
    .map((resource) => ({
      resource,
      amount: building.storage[resource] ?? 0,
      capacity: definition.storageCapacityPerResource,
    }));
}
