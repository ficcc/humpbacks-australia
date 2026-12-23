import { expect, test, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

const PARTS = ['blowholes', 'bumps', 'mouth', 'eye', 'throat', 'flippers', 'hump', 'tail'] as const;
const GAMES = ['size', 'breath', 'lunch', 'tails', 'song'] as const;

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

for (const [width, height] of [[1280, 800], [375, 812], [375, 667]] as const) {
  test(`at ${width} by ${height} the first screen shows a whale, what to do, and that there are games`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#whale-still img')).toBeInViewport();
    expect(await page.locator('#whale-still img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(300);
    const signs = [page.locator('#intro .go'), page.locator('#games > h2')];
    const seen = await Promise.all(signs.map((s) => s.evaluate((el) => { const b = el.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; })));
    expect(seen).toContain(true);
  });
}

test('every game card opens its game, and Back returns to the card', async ({ page }) => {
  await page.goto('/index.html');
  const cards = page.locator('#game-cards a');
  await expect(cards).toHaveCount(GAMES.length);
  for (const [i, id] of GAMES.entries()) {
    await expect(cards.nth(i)).toHaveAttribute('href', `journey.html#${id}`);
    await cards.nth(i).click();
    await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator(`#${id}-title`)).toBeInViewport();
    await page.goBack();
    await expect(cards.nth(i)).toBeInViewport();
  }
});

test('the journey can be started from its beginning', async ({ page, baseURL }) => {
  await page.goto('/index.html');
  await page.getByRole('link', { name: 'Start the journey' }).click();
  await expect(page).toHaveURL(`${baseURL}/journey.html`);
  await expect(page.locator('#story-title')).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('curious people can get to the map, the whales and the research', async ({ page }) => {
  await page.goto('/index.html');
  const more = page.locator('#curious');
  for (const [name, href] of [['Live map', 'map.html'], ['Meet the whales', 'whales.html'], ['What scientists know', 'research.html']] as const) await expect(more.getByRole('link', { name })).toHaveAttribute('href', href);
  await expect(more).toContainText('East coast whales are probably swimming south.');
  await expect(more).toContainText('A general pattern from research, not live tracking.');
});

test('five cards leave no gap', async ({ page }) => {
  await page.goto('/index.html');
  const rows = await page.locator('#game-cards a').evaluateAll((cards) => {
    const byTop = new Map<number, number>();
    for (const card of cards) { const b = card.getBoundingClientRect(); byTop.set(Math.round(b.top), Math.max(byTop.get(Math.round(b.top)) ?? 0, b.right)); }
    return [...byTop.values()];
  });
  expect(rows.length).toBeGreaterThan(1);
  for (const right of rows) expect(Math.abs(right - rows[0]!)).toBeLessThanOrEqual(1);
});

const stray = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const parts = [...document.querySelectorAll('#menu a, #intro > *, #chips, #hint, #games > h2, #game-cards a, #trip-card h2, #trip-card p, #trip-card a, #curious h2, #curious li')].filter(shown);
  const name = (el: Element) => el.id || `${el.tagName} ${el.textContent!.trim().slice(0, 24)}`;
  for (const [i, a] of parts.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || (A.right > innerWidth + 1 && a.id !== 'chips')) found.push(`${name(a)} sticks out`);
    for (const b of parts.slice(i + 1)) {
      const B = b.getBoundingClientRect();
      if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 2) found.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  const lines = new Set([...document.querySelectorAll('#menu a')].map((a) => Math.round(a.getBoundingClientRect().top)));
  if (lines.size !== 1) found.push('the menu wraps');
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  return found;
});
for (const [width, height] of [[320, 568], [375, 812], [812, 375], [768, 1024], [1366, 768]] as const) {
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
  await page.getByRole('link', { name: 'Play the games' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#chips button').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Blowholes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#chips button').first()).toBeFocused();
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
    await expect(page.locator('#game-cards a')).toHaveCount(5);
    await expect(page.locator('button:visible')).toHaveCount(0);
  });
});
