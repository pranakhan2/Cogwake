// Copying text out of the debug window, and offering files to download.
// The clipboard is not available everywhere (pages served over plain http on
// a local network, some iPad settings), so when copying fails the text is
// shown selected in a box for the owner to copy by hand.

import { button, element } from './dom';

/** Resolves to how the text was handed over, for a short confirmation. */
export async function copyText(text: string, anchor: HTMLElement): Promise<'copied' | 'shown'> {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    showTextToCopyByHand(text, anchor);
    return 'shown';
  }
}

function showTextToCopyByHand(text: string, anchor: HTMLElement): void {
  const box = element('textarea', 'debug-copy-box__text');
  box.value = text;
  box.readOnly = true;
  const panel = element(
    'div',
    'debug-copy-box',
    element('p', 'debug-copy-box__hint', 'The clipboard is not available here. Select all and copy:'),
    box,
    button('debug-button', 'Close', () => panel.remove()),
  );
  anchor.append(panel);
  box.focus();
  box.select();
}

export function downloadText(fileName: string, text: string, mimeType = 'application/json'): void {
  const address = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = element('a');
  link.href = address;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked later: Safari starts the download after the click handler returns.
  window.setTimeout(() => URL.revokeObjectURL(address), 10000);
}
