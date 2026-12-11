// The inspector for one building: what it stores, who works or lives there,
// how its production is going, what it reaches, and the actions it offers
// (lay track, chart a sea route, demolish).

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { seaRoutesUsingHarbour, trainLinesStoppingAt, type Building, type BuildingId, type GameState } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { element, iconImage } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingName, buildingNameWithIsland } from '../queries/names';
import { buildingPurposes, confirmationText, inspectionLabels } from '../text';
import { ProductionSection, TransportLinksSection, WorkforceSection, type BuildingSection } from './buildingSections';
import { CatchmentSection, HarbourCargoSection, PlatformNote } from './reachSections';
import { ResidentsSection } from './residentsSection';
import { inspectorActions, inspectorSection, InspectorHeading, type Inspector, type InspectorAction } from './Inspector';
import { StorageRows, type StorageRow } from './StorageRows';

export class BuildingInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading: InspectorHeading;
  private readonly storage: StorageRows;
  private readonly sections: BuildingSection[];
  /** Shown under a station's platform goods; null for other kinds. */
  private readonly platformNote: PlatformNote | null;

  constructor(
    private readonly context: InterfaceContext,
    private readonly buildingId: BuildingId,
    building: Building,
  ) {
    const data = context.session.gameData;
    this.heading = new InspectorHeading(iconImage(buildingPictureUrl(building.kind), 'inspector-heading__image'));
    this.storage = new StorageRows(data, inspectionLabels.emptyStorage);
    this.sections = this.sectionsFor(building, data);
    this.platformNote = building.kind === 'station' ? new PlatformNote(data) : null;
    this.element = element(
      'div',
      'inspector building-inspector',
      this.heading.element,
      ...this.sections.map((section) => section.element),
      inspectorSection(
        storageLabelFor(building.kind),
        this.storage.element,
        ...(this.platformNote === null ? [] : [this.platformNote.element]),
      ),
    );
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
    this.platformNote?.update(building, state);
    return true;
  }

  private sectionsFor(building: Building, data: GameData): BuildingSection[] {
    const definition = data.buildings[building.kind];
    const sections: BuildingSection[] = [];
    if (definition.production !== null) {
      sections.push(new ProductionSection(data, building));
    }
    if (definition.workerPosts > 0) {
      sections.push(new WorkforceSection(data));
    }
    if (definition.housing !== null) {
      sections.push(new ResidentsSection(data));
    }
    if (definition.housing === null) {
      sections.push(new CatchmentSection(data));
    }
    if (building.kind === 'station') {
      sections.push(this.trainLinksSection());
    }
    if (building.kind === 'harbour') {
      sections.push(new HarbourCargoSection(data), this.seaRouteLinksSection());
    }
    return sections;
  }

  private trainLinksSection(): BuildingSection {
    const { session } = this.context;
    return new TransportLinksSection(inspectionLabels.trainLines, inspectionLabels.noTrainLine, (building, state) =>
      trainLinesStoppingAt(state, building.id).map((line) => ({
        id: line.id,
        label: inspectionLabels.trainLineLink(line.stopStationIds.map((stopId) => buildingName(state, session.gameData, stopId))),
        inspect: () => session.interaction.select({ kind: 'train', trainLineId: line.id }),
      })),
    );
  }

  private seaRouteLinksSection(): BuildingSection {
    const { session } = this.context;
    const otherEnd = (state: GameState, harbourId: BuildingId, originId: BuildingId, destinationId: BuildingId) =>
      buildingNameWithIsland(state, session.gameData, harbourId === originId ? destinationId : originId);
    return new TransportLinksSection(inspectionLabels.seaRoutes, inspectionLabels.noSeaRoute, (building, state) =>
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
    if (kind === 'station') {
      actions.push({
        label: inspectionLabels.layTrack,
        glyph: 'track',
        style: 'primary',
        testId: 'lay-track',
        onPress: () => interaction.setMode({ kind: 'layingTrack', fromStationId: this.buildingId }),
      });
    }
    if (kind === 'harbour') {
      actions.push({
        label: inspectionLabels.chartSeaRoute,
        glyph: 'anchor',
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
      onPress: () => void this.confirmDemolition(kind),
    });
    return actions;
  }

  private async confirmDemolition(kind: BuildingKind): Promise<void> {
    const { session, modals } = this.context;
    const confirmed = await modals.confirm({
      title: confirmationText.demolishTitle(session.gameData.buildings[kind].displayName),
      body: confirmationText.demolishBody,
      confirmLabel: confirmationText.demolishConfirm,
      cancelLabel: confirmationText.cancel,
      isDestructive: true,
    });
    if (confirmed) {
      session.submit({ kind: 'demolishBuilding', buildingId: this.buildingId });
    }
  }
}

function storageLabelFor(kind: BuildingKind): string {
  if (kind === 'station') {
    return inspectionLabels.platform;
  }
  return kind === 'cottage' ? inspectionLabels.pantry : inspectionLabels.storage;
}

/**
 * Storehouses and stations list what they hold. Producers always list their
 * recipe's goods, even at zero, and cottages their food, so the player sees
 * what the building is waiting for.
 */
function storageRowsFor(building: Building, data: GameData): StorageRow[] {
  const definition = data.buildings[building.kind];
  const alwaysListed = new Set<ResourceKind>([
    ...(Object.keys(definition.production?.inputs ?? {}) as ResourceKind[]),
    ...(Object.keys(definition.production?.outputs ?? {}) as ResourceKind[]),
    ...(definition.housing === null ? [] : (['food'] as ResourceKind[])),
  ]);
  return data.resourceKinds
    .filter((resource) => alwaysListed.has(resource) || (building.storage[resource] ?? 0) > 0)
    .map((resource) => ({
      resource,
      amount: building.storage[resource] ?? 0,
      capacity: definition.storageCapacityPerResource,
    }));
}
