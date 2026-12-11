// Development only: the script of world-preview.html, a page for looking at
// and testing the 3D world on its own, before and apart from the game's
// interface. It opens either the showcase (every kind of thing, animated by
// ShowcaseDriver) or a real new game, and offers buttons for the quality
// tiers and the interaction modes.
//
// Address options: ?scenario=game|showcase|railway &seed=N &quality=automatic|low|medium|high
//                  &focus=column,row,distance &panel=0 (hide this panel, for screenshots)
//                  &attention=farm,smelter (float attention markers over every building of those kinds)
//                  &construction=0.5|stages|run (showcase only: every building but the depot is a
//                  construction site, held at that share of the work, at 0, 25, 50, 75 and 100% in turn,
//                  or run from 0 to 100% again and again)
//                  &sites=N (only the first N buildings after the depot become sites)
//                  &sight=station|junction|bridge|levelCrossing|roadBridge|carts|slope|depot,distance
//                  (railway only: look at one of the scenario's sights)
//                  &tool=drawTrack|drawRoad|placeStation|pickTrain|removeTrack|removeRoad

import { buildingKinds, gameData, type BuildingKind } from '../../game-data';
import { createNewGame, Simulation } from '../../simulation';
import { GameSession } from '../../session/GameSession';
import { InteractionState } from '../../session/InteractionState';
import type { WorldDriver } from '../../session/WorldDriver';
import { createWorldView, qualityTiers, type QualityPreference, type WorldView } from '..';
import { buildTransportControls, describePreview } from './previewTransportControls';
import { createRailwayScenario, railwayScenarioData } from './railwayScenario';
import { RailwayScenarioDriver } from './RailwayScenarioDriver';
import { ShowcaseDriver } from './ShowcaseDriver';
import { ShowcaseConstruction } from './showcaseConstruction';
import { createShowcase } from './showcaseState';

const defaultSeed = 7;
const parameters = new URLSearchParams(window.location.search);
const scenarioNames = ['game', 'showcase', 'railway'] as const;
const scenario = scenarioNames.find((name) => name === parameters.get('scenario')) ?? 'showcase';
const seed = Number(parameters.get('seed') ?? defaultSeed);

/** Seconds a construction run takes from nothing to finished. */
const constructionRunSeconds = 24;
const constructionStages = [0, 0.25, 0.5, 0.75, 1];

const showcaseDriver = scenario === 'showcase' ? new ShowcaseDriver(createShowcase(seed, gameData), gameData) : null;
const railwayScenario = scenario === 'railway' ? createRailwayScenario(seed, railwayScenarioData(gameData)) : null;
const driver: WorldDriver = showcaseDriver
  ?? (railwayScenario === null ? new Simulation(createNewGame(seed, gameData), gameData) : new RailwayScenarioDriver(railwayScenario, railwayScenarioData(gameData)));
const construction = startShowcaseConstruction();
const session = new GameSession(driver, false);
const interaction = new InteractionState();
const container = document.getElementById('world');
if (container === null) {
  throw new Error('world-preview.html needs a #world element');
}
const view = createWorldView(container, session, interaction);
applyAddressOptions(view);
buildPanel(view);
Object.assign(window, { cogwakePreview: { view, session, interaction, gameData, construction, sights: railwayScenario?.sights ?? {}, railwayScenario, driver } });

/** Turns the showcase's buildings into construction sites when the address asks for it. */
function startShowcaseConstruction(): ShowcaseConstruction | null {
  const asked = parameters.get('construction');
  if (showcaseDriver === null || asked === null) {
    return null;
  }
  const siteCount = Number(parameters.get('sites') ?? Infinity);
  const sites = new ShowcaseConstruction(showcaseDriver.state, siteCount);
  showcaseDriver.onTick = (tickSeconds) => sites.tick(tickSeconds);
  if (asked === 'run') {
    sites.run(constructionRunSeconds);
  } else if (asked === 'stages') {
    sites.holdStaggered(constructionStages);
  } else {
    sites.hold(Number(asked));
  }
  return sites;
}

function applyAddressOptions(worldView: WorldView): void {
  const quality = parameters.get('quality');
  if (quality === 'automatic' || qualityTiers.some((tier) => tier === quality)) {
    worldView.setQualityPreference(quality as QualityPreference);
  }
  const attentionKinds = parameters.get('attention')?.split(',') ?? [];
  if (attentionKinds.length > 0) {
    const marked = Object.values(session.state.buildings).filter((building) => attentionKinds.includes(building.kind));
    worldView.setAttentionMarkers(marked.map((building) => building.id));
  }
  const tool = parameters.get('tool');
  const tools = ['drawTrack', 'drawRoad', 'placeStation', 'pickTrain', 'removeTrack', 'removeRoad'] as const;
  worldView.transportTools.useTool(tools.find((name) => name === tool) ?? null);
  const [sightName, sightDistance] = parameters.get('sight')?.split(',') ?? [];
  const sight = sightName === undefined ? undefined : railwayScenario?.sights[sightName];
  if (sight !== undefined) {
    worldView.focusOnTile(sight, sightDistance === undefined ? undefined : Number(sightDistance));
  }
  const focus = parameters.get('focus')?.split(',').map(Number);
  if (focus !== undefined && focus.length >= 2) {
    worldView.focusOnTile({ column: focus[0] ?? 0, row: focus[1] ?? 0 }, focus[2]);
  }
}

function buildPanel(worldView: WorldView): void {
  const panel = document.getElementById('preview-panel');
  if (panel === null) {
    return;
  }
  if (parameters.get('panel') === '0') {
    panel.remove();
    return;
  }
  const status = element('div', { id: 'preview-status' });
  const qualitySelect = element('select') as HTMLSelectElement;
  for (const option of ['automatic', ...qualityTiers]) {
    qualitySelect.append(new Option(option, option, false, option === worldView.qualityPreference));
  }
  qualitySelect.onchange = () => worldView.setQualityPreference(qualitySelect.value as QualityPreference);
  const kindSelect = element('select') as HTMLSelectElement;
  buildingKinds.forEach((kind) => kindSelect.append(new Option(kind, kind)));

  panel.append(
    row(element('b', {}, `World preview — ${scenario}, seed ${seed}`)),
    row(link('Showcase', `?scenario=showcase&seed=${seed}`), link('Railway', `?scenario=railway&seed=${seed}`), link('New game', `?scenario=game&seed=${seed}`), element('span', {}, 'Quality'), qualitySelect),
    row(kindSelect, button('Place', () => interaction.setMode({ kind: 'placingBuilding', buildingKind: kindSelect.value as BuildingKind }))),
    row(
      button('Chart route from selected harbour', startChartingSeaRoute),
      button('Browse', () => {
        interaction.returnToBrowsing();
        worldView.transportTools.useTool(null);
      }),
    ),
    ...buildTransportControls(worldView.transportTools, (text) => (lastOutcome = text)),
    row(button('Toggle attention marker on selected building', toggleAttentionOnSelected)),
    ...constructionControls(),
    status,
  );
  let lastOutcome = '';
  session.commandSucceeded.add(({ command }) => (lastOutcome = `${command.kind}: done`));
  session.commandRefused.add(({ command, refusal }) => (lastOutcome = `${command.kind}: refused (${refusal.reason})`));
  worldView.frameDrawn.add(() => {
    status.textContent = [
      `tier ${worldView.qualityTier}, frame ${worldView.diagnostics.averageFrameMilliseconds.toFixed(1)} ms, script ${worldView.diagnostics.averageScriptMilliseconds.toFixed(1)} ms`,
      `${worldView.diagnostics.drawCalls} draw calls, ${Math.round(worldView.diagnostics.triangles / 1000)}k triangles`,
      `mode ${interaction.mode.kind}`,
      `selected ${JSON.stringify(interaction.selection)}`,
      describePreview(worldView.transportTools),
      lastOutcome,
    ].join('\n');
  });
}

/** A slider holding every site at a share of its work, and a button to run them from 0 to 100%. */
function constructionControls(): HTMLElement[] {
  if (construction === null) {
    return showcaseDriver === null ? [] : [row(link('Show construction sites', `?scenario=showcase&seed=${seed}&construction=run`))];
  }
  const slider = element('input', { type: 'range', min: '0', max: '100', value: '50' }) as HTMLInputElement;
  slider.oninput = () => construction.hold(Number(slider.value) / 100);
  return [
    row(element('span', {}, 'Construction'), slider),
    row(button('Stages side by side', () => construction.holdStaggered(constructionStages)), button('Run 0→100%', () => construction.run(constructionRunSeconds))),
  ];
}

const markedForAttention = new Set<string>();

function toggleAttentionOnSelected(): void {
  const selection = interaction.selection;
  if (selection?.kind !== 'building') {
    return;
  }
  if (!markedForAttention.delete(selection.buildingId)) {
    markedForAttention.add(selection.buildingId);
  }
  view.setAttentionMarkers([...markedForAttention]);
}

function startChartingSeaRoute(): void {
  const selection = interaction.selection;
  if (selection?.kind === 'building') {
    interaction.setMode({ kind: 'chartingSeaRoute', fromHarbourId: selection.buildingId });
  }
}

function element(tag: string, attributes: Record<string, string> = {}, text = ''): HTMLElement {
  const created = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => created.setAttribute(name, value));
  created.textContent = text;
  return created;
}

function row(...children: HTMLElement[]): HTMLElement {
  const container = element('div', { class: 'row' });
  container.append(...children);
  return container;
}

function button(label: string, onClick: () => void): HTMLElement {
  const created = element('button', {}, label);
  created.onclick = onClick;
  return created;
}

function link(label: string, href: string): HTMLElement {
  return element('a', { href }, label);
}
