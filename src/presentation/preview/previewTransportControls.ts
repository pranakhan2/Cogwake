// Development only. The world preview's buttons for the railway and road
// tools (a stand-in for the game interface's own), and a one-line account of
// what the active tool's preview says, so the typed interface can be seen
// working.

import type { TransportPreview, TransportTools, TransportToolKind } from '..';

const toolButtons: readonly (readonly [TransportToolKind, string])[] = [
  ['drawTrack', 'Draw track'],
  ['drawRoad', 'Draw road'],
  ['placeStation', 'Station'],
  ['pickTrain', 'Pick train'],
  ['removeTrack', 'Remove track'],
  ['removeRoad', 'Remove road'],
];

export function buildTransportControls(tools: TransportTools, showOutcome: (text: string) => void): HTMLElement[] {
  const toolRow = document.createElement('div');
  toolRow.className = 'row';
  for (const [tool, label] of toolButtons) {
    toolRow.append(button(label, () => tools.useTool(tools.tool === tool ? null : tool)));
  }
  const actionRow = document.createElement('div');
  actionRow.className = 'row';
  actionRow.append(button('Build it', () => tools.build()), button('Clear', () => tools.cancel()), button('Undo', () => tools.undo()));
  tools.commandFinished.add(({ tool, result }) => showOutcome(`${tool}: ${result.done ? 'done' : `refused (${result.reason})`}`));
  tools.trainPicked.add((trainId) => showOutcome(`picked ${trainId}`));
  return [toolRow, actionRow];
}

export function describePreview(tools: TransportTools): string {
  const preview: TransportPreview | null = tools.preview;
  if (tools.tool === null) {
    return 'no transport tool';
  }
  if (preview === null) {
    return `tool ${tools.tool}`;
  }
  switch (preview.tool) {
    case 'drawTrack':
      return preview.plan === null
        ? `track from ${preview.start.column},${preview.start.row} (${preview.stage})`
        : `track ${preview.plan.kind ?? '-'} ${preview.plan.lengthTiles} tiles, climbs ${preview.plan.slopeCount}, bridges ${preview.plan.bridges.length} (${preview.stage}): ${preview.stop?.reason ?? (preview.willBuild ? 'builds on release' : 'builds nothing')}`;
    case 'drawRoad':
      return preview.plan === null
        ? `road from ${preview.start.column},${preview.start.row} (${preview.stage})`
        : `road ${preview.plan.newTiles.length} new tiles, bridges ${preview.plan.bridges.length}, crossings ${preview.plan.levelCrossings.length} (${preview.stage}): ${preview.stop?.reason ?? (preview.willBuild ? 'builds on release' : 'builds nothing')}`;
    case 'removeTrack':
      return `remove ${preview.plan.tilesToRemove.length} track tiles: ${preview.plan.refusal?.reason ?? 'allowed'}`;
    case 'removeRoad':
      return `remove ${preview.plan.tilesToRemove.length} road tiles`;
    case 'placeStation':
      return `station at ${preview.tile.column},${preview.tile.row}: ${preview.refusal ?? 'allowed'}`;
    case 'remove':
      return `remove the ${preview.target.kind} at ${preview.finger.column},${preview.finger.row}`;
  }
}

function button(label: string, onClick: () => void): HTMLElement {
  const created = document.createElement('button');
  created.textContent = label;
  created.onclick = onClick;
  return created;
}
