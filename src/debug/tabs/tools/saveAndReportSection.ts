// The state and tools tab: saving now, copying the save as text, continuing
// from a pasted save, and the diagnostic report to send to the developers.

import type { DebugContext } from '../../DebugContext';
import { collectDiagnosticReport } from '../../tools/collectDiagnosticReport';
import { diagnosticReportFileName } from '../../tools/diagnosticReport';
import { continueFromPastedSave, saveAsText } from '../../tools/saveTransfer';
import { summariseState } from '../../tools/stateSummary';
import { copyText, downloadText } from '../../window/copyText';
import { debugButton, element, setTextIfChanged, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';

export function saveAndReportSection(context: DebugContext): DebugSection {
  const { session } = context;
  const sectionElement = element('div', '');
  const status = element('p', 'debug-note');
  const say = (text: string) => setTextIfChanged(status, text);
  const pasteBox = element('textarea', 'debug-paste-box');
  pasteBox.placeholder = 'Paste a save here, then press "Continue from pasted save".';
  const includeSave = element('input');
  includeSave.type = 'checkbox';
  includeSave.checked = true;

  sectionElement.append(
    toolbar(
      debugButton('Save now', () => {
        session.saveNow();
        say('Saved to the autosave slot (development preview worlds are never saved).');
      }),
      debugButton('Copy save as text', () => void copyText(saveAsText(session), sectionElement).then((how) => say(how === 'copied' ? 'Save copied.' : 'Save shown below.'))),
    ),
    pasteBox,
    toolbar(
      debugButton('Continue from pasted save', () => {
        if (window.confirm('Replace this game with the pasted save? The current game is not kept.')) {
          say(continueFromPastedSave(session, pasteBox.value));
        }
      }),
    ),
    element('label', 'debug-check', includeSave, ' Include the full save in the report'),
    toolbar(
      debugButton(
        'Download report',
        () => {
          downloadText(diagnosticReportFileName(summariseState(session.state, session.gameData)), collectDiagnosticReport(context, includeSave.checked));
          say('Report downloaded.');
        },
        'is-primary',
      ),
      debugButton('Copy report', () => void copyText(collectDiagnosticReport(context, includeSave.checked), sectionElement).then((how) => say(how === 'copied' ? 'Report copied.' : 'Report shown below.'))),
    ),
    status,
  );
  return { title: 'Saves and diagnostic report', element: sectionElement, refresh: () => undefined };
}
