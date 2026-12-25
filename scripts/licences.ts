import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/** What the site carries that others made. The lettering's own files say who drew it; its package does not. */
const CARRIED = [
  { what: 'Source Serif 4, the lettering of the headings', from: '@fontsource/source-serif-4', by: '© 2014 - 2021 Adobe Systems Incorporated (http://www.adobe.com/), with Reserved Font Name ‘Source’.' },
  { what: 'Source Sans 3, the lettering of the text', from: '@fontsource/source-sans-3', by: '© 2023 Adobe (http://www.adobe.com/), with Reserved Font Name ‘Source’.' },
  { what: 'three.js, which draws the 3D whale', from: 'three' },
];

/** Their licences, word for word. Each asks to go wherever the files go. */
export const licences = (): string => `${CARRIED.map(({ what, from, by }) => {
  const own = readFileSync(fileURLToPath(new URL(`../node_modules/${from}/LICENSE`, import.meta.url)), 'utf8').trim();
  // The first line of a lettering's licence names only who packed it.
  return `${what}\n\n${by ? `${by}\n${own.slice(own.indexOf('\n') + 1).trimStart()}` : own}`;
}).join(`\n\n\n${'='.repeat(60)}\n\n`)}\n`;

/** Puts the licences beside the pages, as licences.txt. */
export const licencesPlugin = (): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licences() }); },
});
