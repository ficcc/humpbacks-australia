import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

const STEPS = ['first', 'south', 'back', 'mystery', 'mix'] as const;
type Step = (typeof STEPS)[number];
/** Where the recordings were made. */
const AT = { q: [153.1, -26.5], n: [166.8, -22.5], a: [166, -69] } as const;

async function openSong(page: Page): Promise<void> {
  await page.goto('/song.html');
  await expect(page.locator('#song')).toHaveAttribute('data-step', 'first');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
const place = (page: Page, name: string) => page.locator('#places').getByRole('button', { name });
const pieces = (page: Page) => page.locator('.step.on .song button.bit');
const next = (page: Page) => page.locator('#next');
/** Next and Go back ignore a tap that comes right after the page changed. */
const PAUSE = 600;
async function goOn(page: Page, button: '#next' | '#back' = '#next'): Promise<void> {
  await page.waitForTimeout(PAUSE);
  await page.locator(button).click();
}
const sounding = (page: Page) => page.locator('.bit.now');
/** How much of a piece has been drawn as it plays, 0 to 100. */
const drawn = async (page: Page) => Number.parseFloat(await sounding(page).first().evaluate((b: HTMLElement) => b.style.getPropertyValue('--p')).catch(() => '0')) || 0;

const LISTEN: Record<Step, string[]> = { first: ['Queensland', 'New Caledonia'], south: ['Near Antarctica'], back: ['New Caledonia'], mystery: [], mix: [] };
const RIGHT: Partial<Record<Step, RegExp>> = { first: /^Different songs$/, south: /^Queensland/, back: /^Queensland/ };
const pick = (page: Page, name: RegExp) => page.locator('.step.on .picks').getByRole('button', { name });

/** Plays the story up to a step, answering rightly on the way. */
async function goTo(page: Page, to: Step): Promise<void> {
  for (const step of STEPS.slice(0, STEPS.indexOf(to))) {
    await expect(page.locator('#song')).toHaveAttribute('data-step', step);
    for (const name of LISTEN[step]) await place(page, name).click();
    if (RIGHT[step]) await pick(page, RIGHT[step]).click();
    await goOn(page);
  }
  await expect(page.locator('#song')).toHaveAttribute('data-step', to);
}

test('the first step shows two places to tap and both rows of pieces', async ({ page }) => {
  await openSong(page);
  await expect(page.locator('#places button')).toHaveCount(2);
  await expect(page.getByRole('heading', { level: 2, name: 'Two places, two groups of singing whales.' })).toBeInViewport();
  await expect(pieces(page)).toHaveCount(12);
  await expect(page.locator('.step:visible')).toHaveCount(1);
});

test('tapping a place plays it, tapping again stops it, and each piece is drawn as it sounds', async ({ page }) => {
  await openSong(page);
  await place(page, 'Listen: Queensland').click();
  await expect(sounding(page)).toHaveCount(1);
  await expect.poll(() => drawn(page)).toBeGreaterThan(2);
  const was = await drawn(page);
  await expect.poll(() => drawn(page)).toBeGreaterThan(was + 2);
  await place(page, 'Stop: Queensland').click();
  await expect(sounding(page)).toHaveCount(0);
  await expect(place(page, 'Listen: Queensland')).toBeVisible();
});

test('a single piece can be played, and stopped', async ({ page }) => {
  await openSong(page);
  const third = pieces(page).nth(2);
  await third.click();
  await expect(third).toHaveClass(/now/);
  await expect(third).toHaveAccessibleName(/^Stop: piece 3/i);
  await expect.poll(() => drawn(page)).toBeGreaterThan(2);
  await third.click();
  await expect(sounding(page)).toHaveCount(0);
  await expect(third).toHaveAccessibleName(/^Piece 3/);
  // The place it comes from can stop it too.
  await third.click();
  await expect(sounding(page)).toHaveCount(1);
  await place(page, 'Stop: Queensland').click();
  await expect(sounding(page)).toHaveCount(0);
});

test('only the last thing tapped sounds', async ({ page }) => {
  await openSong(page);
  await place(page, 'Queensland').click();
  await place(page, 'New Caledonia').click();
  await expect(place(page, 'Listen: Queensland')).toBeVisible();
  await expect(place(page, 'Stop: New Caledonia')).toBeVisible();
  await pieces(page).nth(1).click();
  await expect(place(page, 'Listen: New Caledonia')).toBeVisible();
  await expect(place(page, 'Stop: Queensland')).toBeVisible();
  await expect(sounding(page)).toHaveCount(1);
  await expect(pieces(page).nth(1)).toHaveClass(/now/);
});

test('sounds are fetched only after a tap, and pictures only for the step being shown', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await openSong(page);
  await page.waitForTimeout(400);
  expect(asked.filter((p) => p.endsWith('.mp3'))).toEqual([]);
  expect(asked.filter((p) => /\/(a|n)[A-M]-[^/]*\.png$/.test(p))).toEqual([]);
  expect(asked.filter((p) => /\/(q|o)[A-M]-[^/]*\.png$/.test(p))).toHaveLength(12);
  await pieces(page).first().click();
  await expect.poll(() => asked.filter((p) => p.endsWith('.mp3')).length).toBe(1);
});

test('every place is where the map says, with its button on it or right beside it', async ({ page }) => {
  await openSong(page);
  for (const step of STEPS) {
    await goToNext(page, step);
    await expect(page.locator('#chart')).toHaveAttribute('data-still', 'true');
    const off = await page.evaluate((at) => {
      const chart = document.querySelector<HTMLElement>('#chart')!;
      const c = JSON.parse(chart.dataset.camera!) as { lon: number; lat: number; scale: number; x: number; y: number };
      const box = chart.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('#places button')].flatMap((b) => {
        const [lon, lat] = at[b.dataset.place === 'o' ? 'n' : (b.dataset.place as 'q' | 'n' | 'a')];
        const [x, y] = [box.left + c.x + (lon - c.lon) * c.scale * 0.84, box.top + c.y - (lat - c.lat) * c.scale];
        const i = b.querySelector('i')!.getBoundingClientRect();
        const far = Math.hypot(i.left + i.width / 2 - x, i.top + i.height / 2 - y) - i.width / 2;
        return far > 20 || x < box.left || x > box.right || y < box.top || y > box.bottom ? [`${b.textContent} is ${far} away, place at ${x},${y}`] : [];
      });
    }, AT);
    expect(off, step).toEqual([]);
  }
});
/** From the step before, to this one. */
async function goToNext(page: Page, step: Step): Promise<void> {
  const before = STEPS[STEPS.indexOf(step) - 1];
  if (!before) return;
  for (const name of LISTEN[before]) await place(page, name).click();
  if (RIGHT[before]) await pick(page, RIGHT[before]).click();
  await goOn(page);
  await expect(page.locator('#song')).toHaveAttribute('data-step', step);
}

/** Whatever lies on something else, is cut off, is too small to tap, or sticks out. */
const stray = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const name = (e: Element) => e.id || `${e.tagName}.${e.className} ${(e.getAttribute('aria-label') ?? e.textContent!).trim().slice(0, 28)}`;
  const overlap = (a: Element, b: Element) => {
    const [A, B] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    return Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1;
  };
  const stage = document.querySelector('#stage')!.getBoundingClientRect();
  const places = [...document.querySelectorAll('#places i, #places span')];
  for (const [i, a] of places.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < stage.left - 1 || A.right > stage.right + 1 || A.top < stage.top - 1 || A.bottom > stage.bottom + 1) found.push(`${name(a.parentElement!)} is cut off`);
    for (const b of places.slice(i + 1)) if (overlap(a, b)) found.push(`${name(a.parentElement!)} overlaps ${name(b.parentElement!)}`);
  }
  const words = [...document.querySelectorAll('#panel :is(h1, h2, h3, p, button, summary), #progress')].filter(shown).filter((e) => !e.closest('details > div'));
  for (const [i, a] of words.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || A.right > innerWidth + 1) found.push(`${name(a)} sticks out`);
    if (a.scrollWidth > a.clientWidth + 1 && getComputedStyle(a).display !== 'inline') found.push(`${name(a)} is too wide for its box`);
    for (const b of words.slice(i + 1)) if (!a.contains(b) && !b.contains(a) && overlap(a, b)) found.push(`${name(a)} overlaps ${name(b)}`);
  }
  for (const b of document.querySelectorAll('button')) {
    const B = b.getBoundingClientRect();
    if (shown(b) && (B.width < 43.5 || B.height < 43.5)) found.push(`${name(b)} is ${B.width.toFixed(0)} by ${B.height.toFixed(0)}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  return found;
});
for (const [width, height] of [[1366, 768], [1920, 1080], [1024, 768], [768, 1024], [375, 812], [320, 568], [812, 375], [667, 375]] as const) {
  test(`at ${width} by ${height} nothing in any step overlaps, is cut off or sticks out`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openSong(page);
    for (const step of STEPS) {
      await goToNext(page, step);
      await expect(page.locator('#chart')).toHaveAttribute('data-still', 'true');
      for (const name of LISTEN[step]) await place(page, name).click();
      expect(await stray(page), step).toEqual([]);
    }
  });
}

test('on a phone the map keeps to the top of the screen, and never covers what has the focus', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'on a computer the map is beside the words');
  await openSong(page);
  await page.evaluate(() => { scrollTo({ top: 400, behavior: 'instant' }); });
  const stage = async () => (await page.locator('#stage').boundingBox())!;
  expect((await stage()).y).toBeLessThanOrEqual(1);
  expect((await stage()).height).toBeLessThanOrEqual(812 * 0.38 + 1);
  await goTo(page, 'south');
  const heading = page.locator('.step.on h2');
  await expect(heading).toBeFocused();
  const [map, words] = [await stage(), (await heading.boundingBox())!];
  expect(words.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the story can still be read', async ({ page }) => {
    await page.goto('/song.html');
    for (const words of ['Two places, two groups of singing whales.', 'Different: not one piece is the same.', 'Queensland’s: all four of these pieces match.', 'Just one, in July, still sang the old one.', 'Nobody knows for sure.', 'CC BY 2.5']) await expect(page.getByText(words).first()).toBeVisible();
    await expect(page.locator('#stage, #next, #back')).toHaveCount(3);
    for (const id of ['stage', 'next', 'back']) await expect(page.locator(`#${id}`)).toBeHidden();
  });
});

test('if the script never loads, the story unfolds by itself', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('/song.html');
  await expect(page.getByText('Nobody knows for sure.')).toBeVisible({ timeout: 8000 });
});

test('with less motion the map does not fly and nothing pulses', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSong(page);
  for (const name of LISTEN.first) await place(page, name).click();
  await pick(page, RIGHT.first!).click();
  await goOn(page);
  expect(await page.locator('#chart').getAttribute('data-still')).toBe('true');
  await place(page, 'Near Antarctica').click();
  await expect(sounding(page)).toHaveCount(1);
  await page.waitForTimeout(1200);
  expect(await page.locator('#chart').getAttribute('data-rings')).toBe('0');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('no line joins the places', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSong(page);
  const lines = () => page.locator('#chart').evaluate((chart: HTMLCanvasElement, at) => {
    const c = JSON.parse(chart.dataset.camera!) as { lon: number; lat: number; scale: number; x: number; y: number };
    const ratio = chart.width / chart.clientWidth;
    const ctx = chart.getContext('2d')!;
    const colour = (x: number, y: number) => [...ctx.getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data].slice(0, 3);
    const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 3);
    const spot = ([lon, lat]: readonly [number, number]): [number, number] => [c.x + (lon - c.lon) * c.scale * 0.84, c.y - (lat - c.lat) * c.scale];
    const pairs = Object.values(at).flatMap((a, i, all) => all.slice(i + 1).map((b) => [spot(a), spot(b)] as const));
    const found: string[] = [];
    let sea = 0;
    for (const [a, b] of pairs) for (let i = 1; i <= 10; i++) {
      const [x, y] = [a[0] + ((b[0] - a[0]) * i) / 11, a[1] + ((b[1] - a[1]) * i) / 11];
      // Each place has a small dot of its own.
      if ([a, b].some((end) => Math.hypot(end[0] - x, end[1] - y) < 8)) continue;
      if (x < 1 || y < 1 || x > chart.clientWidth - 1 || y > chart.clientHeight - 1) continue;
      const here = colour(x, y);
      // The sea has one colour at each height. Land is left out: it is much lighter.
      if (here[0]! > 150) continue;
      sea++;
      const beside = [-34, -26, 26, 34].map((d) => colour(x + d, y));
      if (!beside.some((s) => same(here, s))) found.push(`${x.toFixed()},${y.toFixed()} is ${here.join()} not ${beside[3]!.join()}`);
    }
    return { found, sea };
  }, AT);
  const first = await lines();
  expect(first.found).toEqual([]);
  expect(first.sea).toBeGreaterThan(5);
  await goTo(page, 'mystery');
  const all = await lines();
  expect(all.found).toEqual([]);
  expect(all.sea).toBeGreaterThan(10);
});

test('the whole story, with a wrong answer at every question', async ({ page }) => {
  await openSong(page);
  const story = [
    { step: 'first', wrong: /^Same song$/, hint: 'Look at the shapes. Can you find two that match?', yes: 'Different: not one piece is the same.' },
    { step: 'south', wrong: /^New Caledonia/, hint: 'Look for the sounds that swoop up, like a row of hills.', yes: 'Queensland’s: all four of these pieces match.' },
    { step: 'back', wrong: /^New Caledonia/, hint: 'That was their old song. Do any of the shapes match?', yes: 'Queensland’s. All the other whales they heard sang the new song. Just one, in July, still sang the old one.' },
  ] as const;
  const say = page.locator('#say');
  for (const { step, wrong, hint, yes } of story) {
    await expect(page.locator('#song')).toHaveAttribute('data-step', step);
    const picks = page.locator('.step.on .picks');
    for (const name of LISTEN[step]) {
      await expect(picks).toBeHidden();
      await expect(next(page)).toBeHidden();
      await place(page, name).click();
    }
    await expect(picks).toBeVisible();
    await expect(page.locator('.step.on .song .bit:is(.queensland, .caledonia)')).toHaveCount(0);
    await pick(page, wrong).click();
    await expect(say).toHaveText(hint);
    await expect(next(page)).toBeHidden();
    await pick(page, RIGHT[step]!).click();
    await expect(say).toHaveText(yes);
    const coloured = (kind: string) => page.locator(`.step.on .song button.bit.${kind}`);
    await expect(coloured('queensland')).toHaveCount({ first: 6, south: 4, back: 6 }[step]);
    await expect(coloured('caledonia')).toHaveCount(step === 'first' ? 6 : 0);
    await expect(page.locator('.step.on .song').first()).toContainText('the Queensland song');
    await goOn(page);
  }
  await expect(page.getByText('Nobody knows for sure.')).toBeVisible();
  await expect(page.locator('#places button')).toHaveCount(3);
  await goOn(page);
  await expect(page.locator('.step.on h2')).toHaveText('Mix your own whale song.');
  await expect(next(page)).toBeHidden();
  await goOn(page, '#back');
  await expect(page.locator('#song')).toHaveAttribute('data-step', 'mystery');
});

test('the question, and then its answer and the way on, come into view by themselves', async ({ page }) => {
  await openSong(page);
  for (const step of ['first', 'south', 'back'] as const) {
    await goToNext(page, step);
    for (const name of LISTEN[step]) await place(page, name).click();
    await expect(page.locator('.step.on .picks')).toBeInViewport({ ratio: 1 });
    await pick(page, RIGHT[step]!).click();
    await expect(next(page)).toBeInViewport({ ratio: 1 });
    // The answer is right under what was tapped.
    const [picks, say] = [(await page.locator('.step.on .picks').boundingBox())!, (await page.locator('#say').boundingBox())!];
    expect(say.y - picks.y - picks.height, step).toBeLessThan(30);
    await place(page, LISTEN[step][0]!).click();
  }
});

for (const [width, height] of [[375, 667], [390, 664], [812, 375], [667, 375]] as const) {
  test(`at ${width} by ${height} a double tap never skips a step or an answer`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'needs a finger');
    await page.setViewportSize({ width, height });
    await openSong(page);
    /** Two taps on the same spot of the screen, wherever the page moves in between. */
    const twice = async (what: Locator) => {
      await page.waitForTimeout(PAUSE);
      const b = (await what.boundingBox())!;
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(200);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(PAUSE);
    };
    for (const [i, step] of STEPS.slice(0, -1).entries()) {
      // The second tap on Next may have started a piece already.
      for (const name of LISTEN[step]) if (await page.locator('.step.on .picks').isHidden()) await place(page, name).click();
      if (RIGHT[step]) await twice(pick(page, RIGHT[step]));
      await expect(page.locator('#song')).toHaveAttribute('data-step', step);
      await expect(next(page)).toBeVisible();
      await twice(next(page));
      await expect(page.locator('#song')).toHaveAttribute('data-step', STEPS[i + 1]!);
    }
  });
}

test('a wrong answer after the right one does not take the answer away', async ({ page }) => {
  await openSong(page);
  for (const name of LISTEN.first) await place(page, name).click();
  await pick(page, RIGHT.first!).click();
  const answer = (await page.locator('#say').textContent())!;
  expect(answer).toContain('Different');
  await pick(page, /^The same|^Same/).click();
  await expect(page.locator('#say')).toHaveText(answer);
});

test('on the smallest phone the mix can be seen while adding to it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a finger');
  await page.setViewportSize({ width: 320, height: 568 });
  await openSong(page);
  await goTo(page, 'mix');
  await page.locator('#line').evaluate((e) => { e.scrollIntoView({ block: 'start' }); });
  for (let i = 0; i < 7; i++) await tray(page).nth(11).tap();
  await expect(page.locator('#say')).toBeInViewport({ ratio: 1 });
  await expect(line(page)).toHaveCount(6);
  for (const what of [line(page).first(), playMine(page)]) {
    expect(await what.evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + 4)); })).toBe(true);
  }
});

test('playing one piece of a song counts as listening to it', async ({ page }) => {
  await openSong(page);
  await pieces(page).nth(0).click();
  await expect(page.locator('.step.on .picks')).toBeHidden();
  await pieces(page).nth(7).click();
  await expect(page.locator('.step.on .picks')).toBeVisible();
});

test('the sound stops on Next, on Go back, when the tab is hidden and when the page is left', async ({ page }) => {
  await openSong(page);
  await goTo(page, 'south');
  await expect(sounding(page)).toHaveCount(0);
  await place(page, 'Near Antarctica').click();
  await expect(sounding(page)).toHaveCount(1);
  await goOn(page, '#back');
  await expect(sounding(page)).toHaveCount(0);
  for (const leave of ['visibilitychange', 'pagehide']) {
    await place(page, 'Listen: Queensland').click();
    await expect(sounding(page)).toHaveCount(1);
    await page.evaluate((name) => {
      if (name === 'pagehide') { dispatchEvent(new Event('pagehide')); return; }
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    }, leave);
    await expect(sounding(page), leave).toHaveCount(0);
    await expect(place(page, 'Listen: Queensland')).toBeVisible();
  }
});

test('the whole story by keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openSong(page);
  for (const step of STEPS.slice(0, -1)) {
    if (step !== 'first') await expect(page.locator('.step.on h2')).toBeFocused();
    for (const name of LISTEN[step]) { await place(page, name).focus(); await page.keyboard.press('Enter'); }
    if (RIGHT[step]) { await pick(page, RIGHT[step]).focus(); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(PAUSE);
    await next(page).focus();
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('.step.on h2')).toBeFocused();
  await expect(page.locator('#song')).toHaveAttribute('data-step', 'mix');
});

test('each step says how we know', async ({ page }) => {
  await openSong(page);
  for (const step of STEPS) {
    await goToNext(page, step);
    await page.locator('.step.on summary').click();
    await expect(page.locator('.step.on details').getByRole('link').first()).toHaveAttribute('href', 'https://doi.org/10.1371/journal.pone.0079422');
    await expect(page.locator('#credit')).toContainText('Garland and others, 2013, CC BY 2.5');
  }
});

test('the empty places in the Antarctic row say why', async ({ page }) => {
  await openSong(page);
  await goTo(page, 'south');
  await expect(pieces(page)).toHaveCount(4);
  await expect(page.locator('.step.on .song .none')).toHaveCount(2);
  await expect(page.locator('.step.on')).toContainText('One was heard just once.');
});

test('a piece that cannot be loaded says so, and the same button tries again', async ({ page }) => {
  await page.route('**/*.mp3', (route) => route.abort());
  await openSong(page);
  await place(page, 'Queensland').click();
  await expect(page.locator('#problem')).toHaveText('That sound could not be played. Check your connection, then try again.');
  await expect(page.locator('#problem')).toBeInViewport({ ratio: 1 });
  await expect(sounding(page)).toHaveCount(0);
  await page.unroute('**/*.mp3');
  await place(page, 'Listen: Queensland').click();
  await expect(page.locator('#problem')).toBeHidden();
  await expect.poll(() => drawn(page)).toBeGreaterThan(1);
});

test('without its coastlines the page still works', async ({ page }) => {
  await page.route('**/land-*.json', (route) => route.abort());
  await openSong(page);
  await goTo(page, 'south');
  await expect(place(page, 'Near Antarctica')).toBeVisible();
});

test('no serious accessibility problems at any step', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSong(page);
  for (const step of STEPS) {
    await goToNext(page, step);
    for (const name of LISTEN[step]) await place(page, name).click();
    const found = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(found.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`), step).toEqual([]);
  }
});

const tray = (page: Page) => page.locator('#tray button');
const line = (page: Page) => page.locator('#line button');
const playMine = (page: Page) => page.locator('#play-mine');

test('mixing: tapping a piece adds it and plays some of it, and six fill the song', async ({ page }) => {
  await openSong(page);
  await goTo(page, 'mix');
  await expect(tray(page)).toHaveCount(12);
  await expect(playMine(page)).toBeDisabled();
  await tray(page).nth(0).click();
  await expect(line(page)).toHaveCount(1);
  await expect(tray(page).nth(0)).toHaveClass(/now/);
  // Six seconds and more long, but only a taste of it is played.
  await expect(sounding(page)).toHaveCount(0, { timeout: 5000 });
  for (const i of [6, 1, 7, 2, 8]) await tray(page).nth(i).click();
  await expect(line(page)).toHaveCount(6);
  await expect(page.locator('#line .caledonia')).toHaveCount(3);
  await tray(page).nth(3).click();
  await expect(line(page)).toHaveCount(6);
  await expect(page.locator('#say')).toHaveText('Your song is full. Tap a piece in it to take it out.');
  await line(page).nth(5).click();
  await expect(line(page)).toHaveCount(5);
  await expect(page.locator('#say')).toBeHidden();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(line(page)).toHaveCount(0);
  await expect(playMine(page)).toBeDisabled();
});

test('mixing: the song plays each piece in turn, and can be stopped', async ({ page }) => {
  test.slow();
  await openSong(page);
  await goTo(page, 'mix');
  await tray(page).nth(0).click();
  await playMine(page).click();
  await expect(playMine(page)).toHaveText('Stop');
  await expect(line(page).nth(0)).toHaveClass(/now/);
  await playMine(page).click();
  await expect(playMine(page)).toHaveText('Play my song');
  await expect(sounding(page)).toHaveCount(0);
  await tray(page).nth(7).click();
  await playMine(page).click();
  await expect(line(page).nth(0)).toHaveClass(/now/);
  await expect(line(page).nth(1)).toHaveClass(/now/, { timeout: 7000 });
  await expect(playMine(page)).toHaveText('Play my song', { timeout: 7000 });
});

test('mixing: taking a piece out while it plays stops the sound', async ({ page }) => {
  await openSong(page);
  await goTo(page, 'mix');
  for (const i of [0, 6]) await tray(page).nth(i).click();
  await playMine(page).click();
  await expect(sounding(page)).toHaveCount(1);
  await line(page).nth(0).click();
  await expect(sounding(page)).toHaveCount(0);
  await expect(playMine(page)).toHaveText('Play my song');
  await expect(line(page)).toHaveCount(1);
});

test('mixing: all of it by keyboard, without losing your place', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openSong(page);
  await goTo(page, 'mix');
  await tray(page).nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(tray(page).nth(0)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await playMine(page).focus();
  await page.keyboard.press('Enter');
  await expect(playMine(page)).toBeFocused();
  await expect(playMine(page)).toHaveText('Stop');
  await line(page).nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveCount(1);
  await expect(line(page).nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveCount(0);
  await expect(tray(page).nth(0)).toBeFocused();
});

test('mixing: a place on the map can be played too, and Go back and Next start a new mix', async ({ page }) => {
  await openSong(page);
  await goTo(page, 'mix');
  await tray(page).nth(0).click();
  await place(page, 'Queensland').click();
  await expect(place(page, 'Stop: Queensland')).toBeVisible();
  await expect(tray(page).nth(0)).not.toHaveClass(/now/);
  await goOn(page, '#back');
  await goOn(page);
  await expect(line(page)).toHaveCount(0);
  await expect(page.locator('#mixer')).toHaveCount(1);
});
