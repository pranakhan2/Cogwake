// Renders every synthesized sound offline in a headless browser, checks each
// is audible, never clips, is centred on zero, starts and ends in silence and
// lasts a sensible time, and writes it as a WAV file into docs/audio-preview/
// with an index.html page that lists and plays them, so the sounds can be
// auditioned without running the game. Fails if any sound has a problem.
// Run with `npm run audio-preview`.

import { mkdir, writeFile } from 'node:fs/promises';
import { launchBrowser, startDevelopmentServer } from './browserHelpers.mjs';

const previewFolder = new URL('../docs/audio-preview/', import.meta.url);

export async function renderAndCheckEverySound(browser, serverUrl) {
  const page = await browser.newPage();
  // Any page of the development server will do; this one is plain text and starts no game.
  await page.goto(`${serverUrl}src/audio/preview/offlineRendering.ts`);
  return page.evaluate(async () => {
    const rendering = await import('/src/audio/preview/offlineRendering.ts');
    const sounds = await rendering.renderEverySound();
    return sounds.map((sound) => ({ ...sound, wav: btoa(Array.from(sound.wav, (byte) => String.fromCharCode(byte)).join('')) }));
  });
}

async function writePreview(sounds) {
  await mkdir(previewFolder, { recursive: true });
  for (const sound of sounds) {
    await writeFile(new URL(`${sound.name}.wav`, previewFolder), Buffer.from(sound.wav, 'base64'));
  }
  await writeFile(new URL('index.html', previewFolder), previewPage(sounds));
}

function previewPage(sounds) {
  const rows = sounds
    .map(
      (sound) => `    <tr>
      <td><code>${sound.name}</code></td>
      <td>${sound.description}</td>
      <td><audio controls preload="none" src="${sound.name}.wav"></audio></td>
      <td>${sound.dry.audibleSeconds.toFixed(2)} s</td>
      <td>${sound.mixed.peak.toFixed(2)}</td>
    </tr>`,
    )
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Loopwright Isles sound preview</title>
  <style>
    body { font: 15px/1.4 system-ui, sans-serif; margin: 2em; background: #f6efe1; color: #3a2a16; }
    table { border-collapse: collapse; }
    td, th { padding: 0.35em 0.8em; border-bottom: 1px solid #e0d2b4; text-align: left; }
    audio { height: 2em; }
  </style>
</head>
<body>
  <h1>Loopwright Isles sound preview</h1>
  <p>Every sound in the game, synthesized in code and rendered offline through the game's mixing graph at the default volumes
  (mono, 24 kHz). Regenerate with <code>npm run audio-preview</code>. Beds are rendered as five seconds with a fade in and out.</p>
  <table>
    <tr><th>Sound</th><th>What it imitates</th><th>Listen</th><th>Length (dry)</th><th>Peak (mixed)</th></tr>
${rows}
  </table>
</body>
</html>
`;
}

async function run() {
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  let failed = false;
  try {
    const sounds = await renderAndCheckEverySound(browser, server.url);
    await writePreview(sounds);
    for (const sound of sounds) {
      const figures = `dry ${sound.dry.audibleSeconds.toFixed(2)} s, peak ${sound.dry.peak.toFixed(2)} dry / ${sound.mixed.peak.toFixed(2)} mixed, offset ${sound.mixed.directCurrentOffset.toExponential(1)}`;
      if (sound.problems.length === 0) {
        console.log(`ok   ${sound.name.padEnd(16)} ${figures}`);
      } else {
        failed = true;
        console.error(`FAIL ${sound.name.padEnd(16)} ${figures}: ${sound.problems.join('; ')}`);
      }
    }
    console.log(`wrote ${sounds.length} sounds to docs/audio-preview/`);
  } finally {
    await browser.close();
    await server.close();
  }
  if (failed) {
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await run();
}
