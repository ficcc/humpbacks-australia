/** Photographs the 3D whale for the front page's cards and its still picture. Run by hand after the whale changes: npx tsx scripts/card-pictures.ts
 * For only some of them, add their names: npx tsx scripts/card-pictures.ts travel */
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import type { View } from '../site/src/front/scene.ts';

const TO = 'site/src/front/cards';
/** Turn, tilt and distance of the camera, then the point it looks at. */
const CARDS: Record<string, { view: View; open?: 1; bubbles?: true }> = {
  size: { view: [0.06, 0.04, 17, -0.2, -0.5, 0] },
  breath: { view: [0.9, 0.42, 14, 1.7, 1.2, 0], bubbles: true },
  lunch: { view: [1.05, 0.02, 9.6, 4.1, -0.4, 0], open: 1 },
  tails: { view: [-1.1, -0.95, 7, -4.6, 0.1, 0.1] },
  song: { view: [0.6, -0.3, 12.5, 0.7, -0.5, 0] },
  forecast: { view: [0.35, 0.1, 13, 0.4, 0.2, 0] },
  travel: { view: [2.5, 0.45, 15.5, 0, -0.2, 0] },
};
const only = process.argv.slice(2);
const wanted = (name: string) => only.length === 0 || only.includes(name);
const photo = (page: Page, where: string, name: string, quality: number) => page.locator(where).screenshot({ path: `${TO}/${name}.jpg`, type: 'jpeg', quality });

const server = await createServer({ configFile: 'site/vite.config.ts', server: { port: 4176, strictPort: true }, logLevel: 'error' });
await server.listen();
const site = 'http://localhost:4176';
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu'] });

// The first view, with nothing moving, so the change from picture to 3D hardly shows.
for (const [name, width, height] of [['computer', 1280, 800], ['phone', 375, 812]] as const) {
  if (!wanted(`whale-${name}`)) continue;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: name === 'phone' ? 2 : 1, reducedMotion: 'reduce' });
  await page.goto(`${site}/index.html`);
  await page.locator('#meet[data-whale="ready"]').waitFor();
  await page.addStyleTag({ content: '#whale-stage > :not(#whale-sea) { visibility: hidden; }' });
  await page.waitForTimeout(500);
  await photo(page, '#whale-stage', `whale-${name}`, name === 'phone' ? 62 : 78);
  await page.close();
}

const page = await browser.newPage({ viewport: { width: 720, height: 450 } });
await page.goto(`${site}/index.html`);
await page.evaluate(() => { document.body.innerHTML = '<div id="photo" style="position: fixed; inset: 0; background: linear-gradient(#1b6c7c, #125a69 45%, #0a4354)"></div>'; });
for (const [name, { view, open = 0, bubbles = false }] of Object.entries(CARDS)) {
  if (!wanted(name)) continue;
  await page.evaluate(async (want) => {
    const { mountScene } = await import(/* @vite-ignore */ want.code);
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width: 100%; height: 100%; display: block';
    document.querySelector('#photo')!.replaceChildren(canvas);
    const scene = mountScene(canvas, canvas.getContext('webgl2', { antialias: true, alpha: true }), { calm: false, onLost() {} });
    scene.pose(want.view, want.open);
    if (want.bubbles) scene.act('blowholes');
  }, { code: '/src/front/scene.ts', view, open, bubbles });
  await page.waitForTimeout(1900);
  await photo(page, '#photo', name, 80);
}

// Two chapters have the real map on their card: the open sea, and the empty circle where the signal stopped.
const MAPS = { path: { part: 'ocean', p: 0.75, x: 480, y: 90 }, silence: { part: 'silence', p: 0.5, x: 560, y: 180 } };
for (const [name, { part, p, x, y }] of Object.entries(MAPS)) {
  if (!wanted(name)) continue;
  const map = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.2 });
  await map.goto(`${site}/journey.html`);
  await map.locator('#path[data-story="ready"]').waitFor();
  await map.addStyleTag({ content: 'body * { visibility: hidden !important; } #path { visibility: visible !important; }' });
  await map.evaluate(([part, p]) => { const s = document.querySelector<HTMLElement>(`[data-part="${part}"]`)!; scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * Number(p), behavior: 'instant' }); }, [part, p] as const);
  await map.waitForTimeout(500);
  await map.screenshot({ path: `${TO}/${name}.jpg`, type: 'jpeg', quality: 82, clip: { x, y, width: 600, height: 375 } });
  await map.close();
}

await browser.close();
await server.close();
