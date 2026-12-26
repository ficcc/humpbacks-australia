import { expect, test, type Locator, type Page } from '@playwright/test';
import { onDay, openWhale } from './helpers.ts';

const PARTS = ['blowholes', 'bumps', 'mouth', 'eye', 'throat', 'flippers', 'hump', 'tail'] as const;
const CHAPTERS = [
  ['tag', 'The tag', 'size', 'Measure a whale'], ['south', 'Heading south', 'breath', 'Breathe with it'], ['eden', 'A place to eat', 'lunch', 'Trap some krill'], ['ocean', 'Only sea', 'race', 'Race the whale'],
  ['ice', 'The far south', 'song', 'Hear the song'], ['silence', 'Silence', null, null], ['back', 'Will it come back?', 'tails', 'Match the tails'],
] as const;

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

for (const [width, height] of [[1280, 800], [375, 812], [375, 667]] as const) {
  test(`at ${width} by ${height} the first screen shows a whale, what to do, and the way into the story`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#whale-still img')).toBeInViewport();
    expect(await page.locator('#whale-still img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(300);
    await expect(page.getByRole('link', { name: 'Follow the whale' })).toBeInViewport({ ratio: 1 });
  });
}

test('the whale leads into the story, from its beginning', async ({ page, baseURL }) => {
  await page.goto('/index.html');
  await expect(page.locator('#intro')).toContainText('Meet the humpback whale.');
  await expect(page.locator('#intro')).toContainText('One spring, scientists gave a whale like this one a tag, and followed it for 106 days.');
  await page.getByRole('link', { name: 'Follow the whale' }).click();
  await expect(page).toHaveURL(`${baseURL}/journey.html`);
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-part="tag"] .beat.on h3')).toHaveText('15 October 2010');
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('seven numbered chapters in order, six with a game, and nothing left of the old cards', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#games > h2')).toHaveText(['One whale’s journey, in seven chapters', 'More to play']);
  await expect(page.locator('#chapter-cards h3')).toHaveText(CHAPTERS.map(([, name], i) => `${i + 1}. ${name}`));
  await expect(page.locator('#chapter-cards li').nth(5).locator('.go')).toHaveCount(0);
  await expect(page.getByText('Follow one real whale')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'More for curious people' })).toBeVisible();
  for (const img of await page.locator('#games img').all()) { await img.scrollIntoViewIfNeeded(); expect(await img.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(720); }
});

/** Taps the middle of a card's picture, as a finger would. The card's link lies over it. */
async function tapPicture(page: Page, card: Locator): Promise<void> {
  await card.locator('img').scrollIntoViewIfNeeded();
  const box = (await card.locator('img').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

for (const [i, [id, name, game, button]] of CHAPTERS.entries()) {
  test(`card ${i + 1} opens its chapter and its game, and Back returns to the card`, async ({ page }) => {
    await page.goto('/index.html');
    const card = page.locator('#chapter-cards li').nth(i);
    await tapPicture(page, card);
    await expect(page).toHaveURL(new RegExp(`journey.html#${id}$`));
    await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('#now-at')).toHaveText(`Chapter ${i + 1}: ${name}`);
    await page.goBack();
    await expect(card).toBeInViewport();
    if (!game) return;
    await card.getByRole('link', { name: button }).click();
    await expect(page).toHaveURL(new RegExp(`journey.html#${game}$`));
    await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator(game === 'race' ? '#off' : `#${game}-title`)).toBeInViewport();
    await page.goBack();
    await expect(card).toBeInViewport();
  });
}

test('More to play holds the travelling song and the forecast, and the song is also a side trip from the story', async ({ page, baseURL }) => {
  await page.goto('/index.html');
  await expect(page.locator('#more-cards li')).toHaveCount(2);
  await tapPicture(page, page.locator('#more-cards li').nth(1));
  await expect(page).toHaveURL(`${baseURL}/forecast.html`);
  await page.goBack();
  await tapPicture(page, page.locator('#more-cards li').first());
  await expect(page).toHaveURL(`${baseURL}/song.html`);
  await expect(page.locator('#song')).toHaveAttribute('data-step', 'first');
  await page.goto('/journey.html#song');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('link', { name: 'Side trip: a song that crossed the sea' }).click();
  await expect(page).toHaveURL(`${baseURL}/song.html`);
});

test('curious people can get to the map, the whales, the research and the other animals', async ({ page }) => {
  await page.goto('/index.html');
  const more = page.locator('#curious');
  for (const [name, href] of [['Live map', 'map.html'], ['Meet the whales', 'whales.html'], ['What scientists know', 'research.html'], ['Meet a platypus who went home', 'https://ficcc.github.io/platypus-australia/'], ['Meet a wombat who moved in', 'https://ficcc.github.io/wombat-australia/'], ['Australian Animal Stories', 'https://ficcc.github.io/bush-and-burrow/']] as const) await expect(more.getByRole('link', { name })).toHaveAttribute('href', href);
  await expect(more).toContainText('East coast whales are probably swimming south.');
  await expect(more).toContainText('A general pattern from research, not live tracking.');
});

test('the cards and the links under them leave no gap at the end of a row', async ({ page }) => {
  await page.goto('/index.html');
  for (const list of ['#chapter-cards', '#more-cards', '#curious']) {
    const rows = await page.locator(`${list} li`).evaluateAll((cards) => {
      const byTop = new Map<number, number>();
      for (const card of cards) { const b = card.getBoundingClientRect(); byTop.set(Math.round(b.top), Math.max(byTop.get(Math.round(b.top)) ?? 0, b.right)); }
      return [...byTop.values()];
    });
    for (const right of rows) expect(Math.abs(right - rows[0]!), list).toBeLessThanOrEqual(1);
  }
});

const stray = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const parts = [...document.querySelectorAll('#menu a, #intro > *, #chips, #hint, #games > h2, #games li, #games .go, #curious h2, #curious li')].filter(shown);
  const name = (el: Element) => el.id || `${el.tagName} ${el.textContent!.trim().slice(0, 24)}`;
  for (const [i, a] of parts.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || (A.right > innerWidth + 1 && a.id !== 'chips')) found.push(`${name(a)} sticks out`);
    for (const b of parts.slice(i + 1)) {
      const B = b.getBoundingClientRect();
      if (a.contains(b)) continue;
      if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 2) found.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  const lines = new Set([...document.querySelectorAll('#menu a')].map((a) => Math.round(a.getBoundingClientRect().top)));
  if (lines.size !== 1) found.push('the menu wraps');
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  return found;
});
for (const [width, height] of [[320, 568], [375, 812], [812, 375], [667, 375], [768, 1024], [1024, 768], [1366, 768]] as const) {
  test(`at ${width} by ${height} nothing on the front page overlaps, sticks out or wraps in the menu`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await page.evaluate(() => document.fonts.ready);
    expect(await stray(page)).toEqual([]);
  });
}

/** Without 3D the parts are a row of buttons, and everything else is the same. */
const no3D = (page: Page) => page.addInitScript(() => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
    return kind.startsWith('webgl') ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
  } as typeof real;
});
const NAMES = ['Blowholes', 'Head bumps', 'Mouth', 'Eye', 'Throat grooves', 'Flippers', 'Hump', 'Tail'] as const;
const card = (page: Page) => page.locator('#parts li.on');

/** Opens all eight parts, and nothing goes wrong on the way. */
async function readAll(page: Page): Promise<void> {
  const chips = page.locator('#chips button');
  await expect(chips).toHaveText([...NAMES]);
  for (const [i, name] of NAMES.entries()) {
    await chips.nth(i).click();
    await expect(card(page).getByRole('heading')).toHaveText(name);
    await expect(card(page)).toContainText(i < 7 ? `${i + 1} of 8 parts found` : 'You found every part!');
    await expect(page.locator('#act')).toBeHidden();
  }
  await card(page).locator('summary').click();
  await expect(card(page).locator('.why a').first()).toBeVisible();
}

test('with 3D switched off the picture stays and every part still opens', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('scene-')) asked.push(r.url()); });
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await no3D(page);
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'flat');
  await expect(page.locator('#whale-still img')).toBeVisible();
  await readAll(page);
  await expect(page.locator('#hint')).toBeHidden();
  expect(problems).toEqual([]);
  expect(asked, 'the 3D code is not fetched for nothing').toEqual([]);
});

test('Next part goes round all eight, and Whole whale goes back', async ({ page }) => {
  await no3D(page);
  await page.goto('/index.html');
  await page.locator('#chips button').nth(6).click();
  for (const name of ['Tail', 'Blowholes', 'Head bumps', 'Mouth', 'Eye', 'Throat grooves', 'Flippers', 'Hump']) {
    await page.getByRole('button', { name: 'Next part' }).click();
    await expect(card(page).getByRole('heading')).toHaveText(name);
  }
  await page.getByRole('button', { name: 'Whole whale' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('by keyboard a part opens with Enter and closes with Escape, and focus goes along', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await no3D(page);
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'flat');
  await page.getByRole('link', { name: 'Follow the whale' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#chips button').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Blowholes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#chips button').first()).toBeFocused();
});

/** Where the dots are now. They ride on a whale that moves. */
const dots = (page: Page) => page.locator('#dots button').evaluateAll((all) => all.map((b) => {
  const r = b.getBoundingClientRect();
  return { name: b.textContent!, x: r.left + r.width / 2, y: r.top + r.height / 2, shown: getComputedStyle(b).visibility === 'visible' && r.left > -20 && r.right < innerWidth + 20 };
}));
const number = async (page: Page, name: string) => Number(await page.locator('#whale-sea').getAttribute(`data-${name}`));

test('the whale is there in 3D, with glowing dots to tap', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await openWhale(page);
  await expect(page.locator('#invite')).toHaveText('Tap a glowing dot to find out what each part does.');
  await expect(page.locator('#hint')).toBeVisible();
  const shown = (await dots(page)).filter((d) => d.shown);
  expect(shown.length).toBeGreaterThanOrEqual(6);
  const { x, y, name } = shown.find((d) => d.name === 'Eye')!;
  await page.mouse.click(x, y);
  await expect(card(page).getByRole('heading')).toHaveText(name);
  expect(problems).toEqual([]);
});

test('every part comes into view, and does something when asked', async ({ page, isMobile }) => {
  // Eight parts one after another, beside other tests that also draw in 3D without a graphics card.
  test.slow();
  await openWhale(page);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  for (const [i, name] of NAMES.entries()) {
    await expect(card(page).getByRole('heading')).toHaveText(name);
    if (name === 'Head bumps') await expect(page.locator('#act')).toBeHidden(); else await expect(page.locator('#act')).toBeVisible();
    if (name === 'Mouth') await expect.poll(() => number(page, 'open'), { timeout: 10_000 }).toBeGreaterThan(0.9);
    // The part is on the free side of the stage, not behind its card.
    await expect.poll(async () => {
      const dot = (await dots(page))[i]!;
      const box = (await card(page).boundingBox())!;
      return isMobile ? dot.y < box.y : dot.x > box.x + box.width;
    }, { message: name, timeout: 10_000 }).toBe(true);
    await page.getByRole('button', { name: 'Next part' }).click();
  }
});

test('quick taps: the last one wins, and nothing from the others happens late', async ({ page }) => {
  await openWhale(page);
  for (const part of [2, 7]) await page.evaluate((i) => { (document.querySelectorAll('#dots button')[i] as HTMLElement).click(); }, part);
  await expect(card(page).getByRole('heading')).toHaveText('Tail');
  await page.waitForTimeout(1500);
  expect(await number(page, 'open')).toBe(0);
  await expect(page.locator('#act')).toHaveText('Swim');
});

/** Drags from a point, with a finger on a phone and the mouse on a computer. */
async function drag(page: Page, isMobile: boolean, [x, y]: [number, number], dx: number, dy: number): Promise<void> {
  const at = (i: number) => ({ x: x + (dx * i) / 10, y: y + (dy * i) / 10 });
  if (isMobile) {
    const phone = await page.context().newCDPSession(page);
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
    for (let i = 1; i <= 10; i++) await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
    await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(at(i).x, at(i).y);
    await page.mouse.up();
  }
}
/** A place on the stage with nothing but water or whale under it. */
const openWater = (page: Page) => page.evaluate((): [number, number] => {
  for (let y = innerHeight * 0.75; y > innerHeight * 0.3; y -= 10) if (document.elementFromPoint(innerWidth * 0.7, y)?.id === 'whale-sea') return [innerWidth * 0.7, y];
  throw new Error('no open water');
});

test('dragging sideways spins the whale, and on a phone dragging up scrolls the page', async ({ page, isMobile }) => {
  await openWhale(page);
  const was = await number(page, 'yaw');
  await drag(page, isMobile, await openWater(page), -160, 0);
  await expect.poll(async () => Math.abs((await number(page, 'yaw')) - was)).toBeGreaterThan(0.7);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('#hint')).toBeHidden();
  if (!isMobile) return;
  await page.waitForTimeout(800);
  const before = await number(page, 'yaw');
  await drag(page, isMobile, await openWater(page), 0, -200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
  expect(Math.abs((await number(page, 'yaw')) - before)).toBeLessThan(0.3);
});

test('a drag that starts on a dot spins the whale and does not open the part', async ({ page, isMobile }) => {
  await openWhale(page);
  const dot = (await dots(page)).find((d) => d.name === 'Throat grooves')!;
  const was = await number(page, 'yaw');
  await drag(page, isMobile, [dot.x, dot.y], -160, 0);
  await expect.poll(async () => Math.abs((await number(page, 'yaw')) - was)).toBeGreaterThan(0.7);
  await expect(card(page)).toHaveCount(0);
  // The next tap works as usual.
  await expect.poll(async () => (await dots(page)).some((d) => d.shown)).toBe(true);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  await expect(card(page)).toHaveCount(1);
});

test('a tap that wobbles a little still opens the part', async ({ page, isMobile }) => {
  await openWhale(page);
  const dot = (await dots(page)).find((d) => d.name === 'Throat grooves')!;
  const wobble = [1, 2, 3, 3, 2, 4, 5, 4, 3, 3];
  if (isMobile) {
    const phone = await page.context().newCDPSession(page);
    const at = (d: number) => [{ x: dot.x + d, y: dot.y + d / 2 }];
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (const d of wobble) await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) });
    await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(dot.x, dot.y);
    await page.mouse.down();
    for (const d of wobble) await page.mouse.move(dot.x + d, dot.y + d / 2);
    await page.mouse.up();
  }
  await expect(card(page).getByRole('heading')).toHaveText('Throat grooves');
});

test('after many spins, a part is reached by the short way round', async ({ page }) => {
  await openWhale(page);
  // All at once: without a graphics card, every step of a drag waits for a picture.
  await page.locator('#whale-sea').evaluate((sea) => {
    for (let i = 0; i < 30; i++) sea.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  });
  await expect.poll(() => number(page, 'yaw')).toBeGreaterThan(6);
  // Adds up every turn as it is drawn, so it does not matter how slowly that goes.
  await page.evaluate(() => {
    const sea = document.querySelector<HTMLElement>('#whale-sea')!;
    let last: number | null = null;
    let sum = 0;
    new MutationObserver(() => {
      const now = Number(sea.dataset.yaw);
      sum += Math.abs(now - (last ?? now));
      last = now;
      sea.dataset.turned = String(sum);
    }).observe(sea, { attributeFilter: ['data-yaw'] });
    (document.querySelectorAll('#dots button')[2] as HTMLElement).click();
  });
  let turned: number | null = null;
  await expect.poll(async () => { const was = turned; const said = await page.locator('#whale-sea').getAttribute('data-turned'); turned = said === null ? null : Number(said); return turned !== null && was !== null && turned - was < 0.02; }, { intervals: [700], timeout: 15_000 }).toBe(true);
  // Thirty presses are 7.5 radians, a little more than one whole turn from where the mouth is seen best.
  expect(turned).toBeLessThan(1.5);
});

test('by keyboard the dots open and the arrows spin the whale', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openWhale(page);
  await page.locator('#whale-sea').focus();
  const was = await number(page, 'yaw');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(async () => Math.abs((await number(page, 'yaw')) - was)).toBeGreaterThan(0.7);
  await page.locator('#dots button').nth(3).focus();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Eye' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dots button').nth(3)).toBeFocused();
});

/** Dots and names that lie on words, on each other, or off the screen. */
const crowded = (page: Page) => page.evaluate(() => {
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  const touch = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const words = [...document.querySelectorAll('#menu a, #intro > *, #chips, #hint')].filter(shown);
  const all = [...document.querySelectorAll('#dots button')].filter(shown).map((dot) => ({ name: dot.textContent!, marks: [...dot.querySelectorAll('i, span')].filter(shown).map((m) => ({ kind: m.tagName === 'I' ? 'dot' : 'name', box: m.getBoundingClientRect() })) }));
  return all.flatMap(({ name, marks }) => marks.flatMap(({ kind, box }) => [
    ...(box.left < 0 || box.right > innerWidth ? [`${name} ${kind} is off the screen`] : []),
    ...words.filter((w) => touch(box, w.getBoundingClientRect())).map((w) => `${name} ${kind} is on "${w.textContent!.trim().slice(0, 20)}"`),
    ...all.filter((o) => o.name !== name).flatMap((o) => o.marks.filter((m) => touch(box, m.box)).map((m) => `${name} ${kind} is on the ${o.name} ${m.kind}`)),
  ]));
});
for (const [width, height] of [[320, 568], [360, 640], [375, 812], [375, 667], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [812, 375], [667, 375], [1280, 800], [1366, 768], [1920, 1000]] as const) {
  test(`at ${width} by ${height} the dots stay clear of the words, each other and the edge while the whale sways`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openWhale(page);
    const found = new Set<string>();
    // It sways one way for four and a half seconds, then the other way for nine.
    for (let i = 0; i < 30; i++) { for (const c of await crowded(page)) found.add(c); await page.waitForTimeout(470); }
    expect([...found]).toEqual([]);
  });
}

for (const [width, height] of [[768, 1024], [1024, 768], [812, 375], [667, 375], [320, 568]] as const) {
  test(`at ${width} by ${height} an open card fits, and the part is beside or above it`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openWhale(page);
    await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
    for (const [i, name] of NAMES.entries()) {
      await expect(card(page).getByRole('heading')).toHaveText(name);
      const { left, top, right, bottom, low } = await card(page).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, low: document.querySelector('#menu a')!.getBoundingClientRect().bottom }; });
      expect(left >= 0 && right <= width && top >= low && bottom <= height, `${name}: ${[left, top, right, bottom].map(Math.round).join(' ')}`).toBe(true);
      await expect(card(page).getByRole('heading')).toBeInViewport({ ratio: 1 });
      await expect.poll(async () => { const d = (await dots(page))[i]!; return d.x > 0 && d.x < width && d.y > 0 && (d.x > right || d.y < top); }, { message: name, timeout: 10_000 }).toBe(true);
      await page.getByRole('button', { name: 'Next part' }).click();
    }
  });
}

/** The words that are too hard to read against what is really drawn behind them. */
async function faint(page: Page, blank: Page): Promise<string[]> {
  const words = await page.evaluate(() => [...document.querySelectorAll('#menu a, #intro > *, #hint, #chips button, #parts li.on :is(h2, p, button, summary), #dots span')].flatMap((el) => {
    if (el.closest('details:not([open])') && !el.closest('summary')) return [];
    const range = document.createRange();
    range.selectNodeContents(el);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || right - left < 4 || left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return [];
    // The names on the whale ride along with it, a few pixels between here and the photograph.
    const drift = el.matches('#dots span') ? 5 : 0;
    return [{ name: el.textContent!.trim().slice(0, 30), left, top: top + drift, right, bottom: bottom - drift, colour: style.color.match(/[\d.]+/g)!.map(Number), need: parseFloat(style.fontSize) >= 24 ? 3 : 4.5 }];
  }));
  const hide = await page.addStyleTag({ content: '#whale-stage *, #parts * { color: transparent !important; text-decoration: none !important; transition: none !important; }' });
  const shot = (await page.screenshot()).toString('base64');
  await hide.evaluate((el) => { (el as Element).remove(); });
  return blank.evaluate(async ({ words, shot, wide }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${shot}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [img.width, img.height];
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const k = img.width / wide;
    const light = (rgb: ArrayLike<number>) => { let sum = 0; for (let i = 0; i < 3; i++) { const v = rgb[i]! / 255; sum += [0.2126, 0.7152, 0.0722][i]! * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); } return sum; };
    return words.flatMap((w) => {
      const own = light(w.colour);
      const { data } = g.getImageData(w.left * k, w.top * k, Math.max(1, (w.right - w.left) * k), Math.max(1, (w.bottom - w.top) * k));
      const all: number[] = [];
      for (let i = 0; i < data.length; i += 16) { const back = light(data.subarray(i, i + 3)); all.push((Math.max(own, back) + 0.05) / (Math.min(own, back) + 0.05)); }
      // A few stray bubbles do not hide a word.
      const low = all.sort((a, b) => a - b)[Math.floor(all.length * 0.02)]!;
      return low < w.need ? [`${w.name}: ${low.toFixed(2)}`] : [];
    });
  }, { words, shot, wide: page.viewportSize()!.width });
}

test('every word can be read against the whale that is really behind it', async ({ page, context }) => {
  test.slow();
  const blank = await context.newPage();
  await page.bringToFront();
  await openWhale(page);
  await page.waitForTimeout(600);
  expect(await faint(page, blank), 'first view').toEqual([]);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  for (const name of NAMES) {
    await expect(card(page).getByRole('heading')).toHaveText(name);
    await page.waitForTimeout(1800);
    expect.soft(await faint(page, blank), name).toEqual([]);
    await page.getByRole('button', { name: 'Next part' }).click();
  }
});

test('the whale rests when it is out of sight', async ({ page }) => {
  await openWhale(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const rested = await number(page, 'frames');
  await page.waitForTimeout(400);
  expect(await number(page, 'frames')).toBe(rested);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => number(page, 'frames')).toBeGreaterThan(rested);
});

test('the 3D code still says who wrote it, as its licence asks', async ({ page }) => {
  const code = page.waitForResponse('**/assets/scene-*.js');
  await page.goto('/index.html');
  expect(await (await code).text()).toMatch(/Copyright.{0,40}Three\.js Authors/i);
});

test('if the page’s own script cannot be loaded, the parts can still be read', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/index.html');
  for (const name of NAMES) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible({ timeout: 10_000 });
});

test('Games in the menu goes down the page without starting it again', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'ready', { timeout: 25_000 });
  await page.evaluate(() => { document.body.dataset.same = 'yes'; });
  await page.locator('#menu').getByRole('link', { name: 'Games' }).click();
  await expect(page.locator('#games > h2').first()).toBeInViewport();
  await expect(page.locator('body')).toHaveAttribute('data-same', 'yes');
});

test('after Next part, Escape goes back to the part that was open', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openWhale(page);
  await page.locator('#dots button').nth(2).focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next part' }).click();
  const open = (await card(page).getByRole('heading').textContent())!;
  expect(open).not.toBe('Mouth');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dots button').nth(NAMES.indexOf(open as (typeof NAMES)[number]))).toBeFocused();
});

test('if the 3D code cannot be loaded the page goes on without it', async ({ page }) => {
  await page.route('**/assets/scene-*.js', (route) => route.abort());
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'flat');
  await readAll(page);
});

test('if the 3D is lost midway, the picture comes back and the card stays', async ({ page }) => {
  await openWhale(page);
  await page.evaluate(() => { (document.querySelectorAll('#dots button')[1] as HTMLElement).click(); });
  await page.evaluate(() => { (document.querySelector('#whale-sea') as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(); });
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'flat');
  await expect(page.locator('#whale-sea')).toHaveCount(0);
  await expect(page.locator('#whale-still img')).toHaveCSS('opacity', '1');
  await expect(card(page).getByRole('heading')).toHaveText('Head bumps');
  await page.getByRole('button', { name: 'Next part' }).click();
  await expect(card(page).getByRole('heading')).toHaveText('Mouth');
  await expect(page.locator('#act')).toBeHidden();
});

test('with less motion nothing moves by itself, and an action shows its result at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWhale(page);
  await page.waitForTimeout(300);
  const shot = async () => (await page.screenshot()).toString('base64');
  const before = await shot();
  await page.waitForTimeout(800);
  expect((await shot()) === before).toBe(true);
  await page.evaluate(() => { (document.querySelectorAll('#dots button')[2] as HTMLElement).click(); });
  await expect.poll(() => number(page, 'open'), { timeout: 1500 }).toBe(1);
  await page.waitForTimeout(200);
  const opened = await shot();
  await page.waitForTimeout(500);
  expect((await shot()) === opened).toBe(true);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('every part, game and link can still be read', async ({ page }) => {
    await page.goto('/index.html');
    for (const part of PARTS) {
      await expect(page.locator(`[data-part="${part}"] h2`)).toBeVisible();
      await expect(page.locator(`[data-part="${part}"] p`).first()).toBeVisible();
    }
    await expect(page.locator('#whale-still img')).toBeVisible();
    await expect(page.locator('#chapter-cards a')).toHaveCount(7 + 6);
    await expect(page.locator('#more-cards a')).toHaveCount(2);
    await expect(page.locator('button:visible')).toHaveCount(0);
  });
});

test('the dots are on the whale from the moment they appear', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, me) => {
      if (document.querySelector<HTMLElement>('#meet')?.dataset.whale !== 'ready') return;
      me.disconnect();
      document.documentElement.dataset.first = [...document.querySelectorAll<HTMLElement>('#dots button')].filter((d) => !d.style.transform).length.toString();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-whale'] });
  });
  await openWhale(page);
  await expect(page.locator('html')).toHaveAttribute('data-first', '0');
});
