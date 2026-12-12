// The state and tools tab: testing shortcuts. Each one changes the world
// outside the game's rules, so each is marked as such, and using any of them
// marks the session as debug-modified in the diagnostic report.

import type { ResourceKind } from '../../../game-data';
import type { DebugContext } from '../../DebugContext';
import {
  debugAddResources,
  debugAddSettlers,
  debugCompleteAllConstruction,
  debugCompleteCurrentMilestone,
  debugFinishAllWorks,
  debugSetLandStock,
} from '../../tools/developmentCheats';
import { groundHarvestedBy } from '../../state/simulationQueries';
import { buildingLabel, buildingsOf, isStorehouseKind } from '../../state/stateAccess';
import { stationLabel, stationsOf } from '../../state/transportAccess';
import { choiceField, debugButton, element, setTextIfChanged, textField, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { islandChoices } from '../islandFilter';

export function cheatsSection(context: DebugContext): DebugSection {
  const { session } = context;
  const status = element('p', 'debug-note');
  const run = (cheat: () => string) => setTextIfChanged(status, context.applyDebugChange(cheat));

  const holderChoices = () => [
    ...buildingsOf(session.state)
      .filter((building) => isStorehouseKind(session.gameData, building))
      .map((building) => ({ value: building.id, label: buildingLabel(building) })),
    ...stationsOf(session.state).map(({ station }) => ({ value: station.id, label: stationLabel(station.id) })),
  ];
  const holder = choiceField('Storehouse or platform', holderChoices(), holderChoices()[0]?.value ?? '', () => undefined);
  const resource = choiceField<ResourceKind>(
    'Resource',
    session.gameData.resourceKinds.map((kind) => ({ value: kind, label: kind })),
    session.gameData.resourceKinds[0] ?? 'wood',
    () => undefined,
  );
  const amount = textField('Amount', '50', 'number');
  const settlerIsland = choiceField('Island', islandChoices(session.state).slice(1), islandChoices(session.state)[1]?.value ?? '', () => undefined);
  const settlerCount = textField('Settlers', '4', 'number');
  const producerChoices = () =>
    buildingsOf(session.state)
      .filter((building) => groundHarvestedBy(session.gameData, building.kind) !== null)
      .map((building) => ({ value: building.id, label: buildingLabel(building) }));
  const producer = choiceField('Producer', producerChoices(), producerChoices()[0]?.value ?? '', () => undefined);
  const landPercent = textField('Land % full', '20', 'number');

  return {
    title: 'Cheats — for testing only',
    element: element(
      'div',
      'debug-cheats',
      element('p', 'debug-note is-warning', 'These bypass the game rules. Any use marks this session as debug-modified in the report.'),
      toolbar(
        holder.element,
        resource.element,
        amount.element,
        debugButton(
          'Add goods',
          () => run(() => debugAddResources(session.state, session.gameData, holder.select.value, resource.select.value as ResourceKind, Number(amount.input.value))),
          'is-cheat',
        ),
      ),
      toolbar(
        settlerIsland.element,
        settlerCount.element,
        debugButton('Add settlers', () => run(() => debugAddSettlers(session.state, session.gameData, settlerIsland.select.value, Math.max(0, Math.floor(Number(settlerCount.input.value))))), 'is-cheat'),
      ),
      toolbar(
        producer.element,
        landPercent.element,
        debugButton('Set land in reach', () => run(() => debugSetLandStock(session.state, session.gameData, producer.select.value, Number(landPercent.input.value))), 'is-cheat'),
      ),
      toolbar(
        debugButton('Complete all construction', () => run(() => debugCompleteAllConstruction(session.state, session.gameData)), 'is-cheat'),
        debugButton('Finish all works', () => run(() => debugFinishAllWorks(session.state, session.gameData)), 'is-cheat'),
        debugButton('Complete current milestone', () => run(() => debugCompleteCurrentMilestone(session.state, session.gameData)), 'is-cheat'),
      ),
      status,
    ),
    refresh() {
      holder.setChoices(holderChoices());
      settlerIsland.setChoices(islandChoices(session.state).slice(1));
      producer.setChoices(producerChoices());
    },
  };
}
