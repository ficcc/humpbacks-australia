import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Findings } from '../../content/schema.ts';
import { forecast, type Weeks } from '../../shared/forecast.ts';
import { onDay } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-24'); });

async function openGame(page: Page, hash = ''): Promise<void> {
  await page.goto(`/forecast.html${hash}`);
  await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
const place = (page: Page, name: string) => page.getByRole('group', { name: 'Choose a place' }).getByRole('button', { name });
const season = (page: Page, name: string | RegExp) => page.getByRole('group', { name: 'Choose a season' }).getByRole('button', { name });
const flag = (page: Page, which: 'First' | 'Last') => page.getByRole('slider', { name: `${which} week` });
const show = (page: Page) => page.getByRole('button', { name: 'Show what happened' });
const isOpen = (page: Page, open: boolean) => expect(page.locator('#game')).toHaveAttribute('data-open', String(open));

/** Moves the flags by keyboard to the weeks given, counted from 0. */
async function setFlags(page: Page, from: number, to: number): Promise<void> {
  await flag(page, 'First').focus();
  await page.keyboard.press('Home');
  for (const [which, week, first] of [['Last', to, 'End'], ['First', from, 'Home']] as const) {
    await flag(page, which).focus();
    await page.keyboard.press(first);
    const steps = which === 'First' ? week : 29 - week;
    for (let i = 0; i < steps; i++) await page.keyboard.press(which === 'First' ? 'ArrowRight' : 'ArrowLeft');
    await expect(flag(page, which)).toHaveAttribute('aria-valuenow', String(week));
  }
}
const scores = async (page: Page) => [Number(await page.locator('#my-weeks').textContent()), Number(await page.locator('#our-weeks').textContent())];

test('it opens on Hervey Bay, 2024, and shows no answer', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#ask')).toHaveText('When did people report humpbacks near Hervey Bay in 2024? Move the two flags to the first and last week.');
  await expect(place(page, 'Hervey Bay')).toHaveAttribute('aria-pressed', 'true');
  await expect(season(page, '2024')).toHaveAttribute('aria-pressed', 'true');
  await isOpen(page, false);
  await expect(page.locator('#answer')).toBeHidden();
  await expect(page.locator('#bars')).toHaveAttribute('hidden', '');
  await expect(page.locator('#bars li')).toHaveCount(0);
});

test('a win, a tie and a loss say so', async ({ page }) => {
  await openGame(page);
  await season(page, '2023').click();
  for (const [from, to, words, mine] of [[9, 24, 'You beat the forecast!', 30], [9, 21, 'It’s a tie!', 27], [10, 19, 'The forecast won this time.', 24]] as const) {
    await setFlags(page, from, to);
    await show(page).click();
    await expect(page.locator('#verdict')).toHaveText(words);
    expect(await scores(page)).toEqual([mine, 27]);
    await expect(page.locator('#answer')).toContainText('A week is right when it is between your flags and had a report, or outside them and had none.');
    await page.getByRole('button', { name: 'Guess again' }).click();
    await isOpen(page, false);
  }
});

test('a whole round by keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no keyboard');
  await openGame(page);
  await setFlags(page, 8, 22);
  await expect(flag(page, 'First')).toHaveAttribute('aria-valuetext', 'From 26 June');
  await expect(flag(page, 'Last')).toHaveAttribute('aria-valuetext', 'To 8 October');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(show(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#verdict')).toBeFocused();
  await expect(page.locator('#verdict')).toHaveText('You beat the forecast!');
  await expect(page.getByRole('button', { name: 'Next place' })).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next place' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ask')).toContainText('near the Gold Coast and Byron Bay in 2024');
  await isOpen(page, false);
});

/** Where the middle of a week is on the strip. */
const weekAt = async (page: Page, week: number) => {
  const b = (await page.locator('#strip').boundingBox())!;
  return { x: b.x + ((week + 0.5) / 30) * b.width, y: b.y + b.height / 2 };
};
/** Where to put a flag down so it takes in just that week: its own edge of it. */
const edgeOf = async (page: Page, which: 'First' | 'Last', week: number) => {
  const b = (await page.locator('#strip').boundingBox())!;
  return b.x + ((which === 'First' ? week : week + 1) / 30) * b.width;
};

test('a whole round by mouse, or by finger on a phone', async ({ page, isMobile }) => {
  await openGame(page);
  await season(page, '2023').click();
  await flag(page, 'First').scrollIntoViewIfNeeded();
  const cdp = isMobile ? await page.context().newCDPSession(page) : null;
  const touch = (type: string, points: { x: number; y: number }[]) => cdp!.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points });
  for (const [which, week] of [['First', 9], ['Last', 24]] as const) {
    const f = (await flag(page, which).boundingBox())!;
    // Taken by its corner: the flag must not jump to the finger.
    const [x, y] = [f.x + 6, f.y + f.height / 2];
    const now = Number(await flag(page, which).getAttribute('aria-valuenow'));
    const far = (await edgeOf(page, which, week)) - (await edgeOf(page, which, now));
    if (isMobile) {
      await touch('touchStart', [{ x, y }]);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: x + (far * i) / 8, y: y + i }]);
      await touch('touchEnd', []);
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + far, y + 3, { steps: 8 });
      await page.mouse.up();
    }
    await expect(flag(page, which)).toHaveAttribute('aria-valuenow', String(week));
  }
  // The browser drops a tap within a few milliseconds of a drag, faster than any finger.
  await page.waitForTimeout(150);
  if (isMobile) await show(page).tap(); else await show(page).click();
  await expect(page.locator('#verdict')).toHaveText('You beat the forecast!');
  await expect(page.locator('#verdict')).toBeInViewport();
});

test('the flags cannot cross, and dragging off the strip leaves them inside it', async ({ page }) => {
  await openGame(page);
  const drag = async (which: 'First' | 'Last', toX: number) => {
    await flag(page, which).scrollIntoViewIfNeeded();
    const f = (await flag(page, which).boundingBox())!;
    await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2);
    await page.mouse.down();
    await page.mouse.move(toX, f.y + 200, { steps: 6 });
    await page.mouse.up();
  };
  const at = async () => [await flag(page, 'First').getAttribute('aria-valuenow'), await flag(page, 'Last').getAttribute('aria-valuenow')].map(Number);
  await drag('First', (await weekAt(page, 28)).x);
  expect(await at()).toEqual([19, 19]);
  await drag('First', -50);
  expect(await at()).toEqual([0, 19]);
  await drag('Last', 5000);
  expect(await at()).toEqual([0, 29]);
  await page.mouse.move(100, 100);
  expect(await at(), 'letting go lets go').toEqual([0, 29]);
  for (const f of ['First', 'Last'] as const) {
    const b = (await flag(page, f).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test('tapping a week moves the nearer flag, until the answer is showing', async ({ page }) => {
  await openGame(page);
  await page.locator('#strip').scrollIntoViewIfNeeded();
  const tap = async (week: number) => { const p = await weekAt(page, week); await page.mouse.click(p.x, p.y); };
  await tap(5);
  await expect(flag(page, 'First')).toHaveAttribute('aria-valuenow', '5');
  await tap(25);
  await expect(flag(page, 'Last')).toHaveAttribute('aria-valuenow', '25');
  await show(page).click();
  await page.locator('#strip').scrollIntoViewIfNeeded();
  await tap(7);
  await isOpen(page, true);
  await expect(flag(page, 'First')).toHaveAttribute('aria-valuenow', '5');
});

test('tapping works from any two flags, even both on one week', async ({ page }) => {
  await openGame(page);
  const tap = async (week: number) => { await page.locator('#strip').scrollIntoViewIfNeeded(); const p = await weekAt(page, week); await page.mouse.click(p.x, p.y); };
  const at = async () => [await flag(page, 'First').getAttribute('aria-valuenow'), await flag(page, 'Last').getAttribute('aria-valuenow')].map(Number);
  await setFlags(page, 10, 10);
  await tap(20);
  expect(await at()).toEqual([10, 20]);
  await setFlags(page, 10, 10);
  await tap(4);
  expect(await at()).toEqual([4, 10]);
  await setFlags(page, 0, 0);
  await tap(12);
  expect(await at()).toEqual([0, 12]);
});

test('while the reports are on their way it says so, and again after Try again', async ({ page }) => {
  let go = (): void => {};
  let how: 'wait' | 'fail' = 'fail';
  await page.route('**/data/weeks.json', async (route) => {
    if (how === 'fail') { await route.abort(); return; }
    await new Promise<void>((done) => { go = done; });
    await route.fallback();
  });
  await page.goto('/forecast.html');
  await expect(page.locator('#trouble')).toContainText('did not load');
  how = 'wait';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#trouble')).toHaveText('Getting the reports…');
  go();
  await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#trouble')).toBeHidden();
});

test('a link to what we found lands there, even once the game has filled in above it', async ({ page }) => {
  // As in browsers that do not hold the page still by themselves.
  await page.addInitScript(() => { addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('overflow-anchor', 'none'); }); });
  // And on a slow connection, so the page has settled before the game fills in.
  await page.route('**/data/weeks.json', async (route) => { await new Promise((done) => setTimeout(done, 1200)); await route.fallback(); });
  await openGame(page, '#found');
  // At the top of the screen, or as near as the end of the page allows.
  await expect.poll(() => page.locator('#found').evaluate((e) => {
    const left = document.documentElement.scrollHeight - innerHeight - scrollY;
    return Math.min(Math.abs(e.getBoundingClientRect().top), Math.abs(left));
  })).toBeLessThan(2);
  await expect(page.locator('#found h2')).toBeInViewport();
});

test('a double tap on Show does not hide the answer again', async ({ page }) => {
  await openGame(page);
  await show(page).scrollIntoViewIfNeeded();
  const b = (await show(page).boundingBox())!;
  // The second tap lands wherever the page has put the next buttons.
  await page.evaluate(() => { document.addEventListener('click', () => { for (const id of ['onward', 'again']) document.getElementById(id)!.click(); }, { once: true }); });
  await page.mouse.click(b.x + 40, b.y + 20);
  await isOpen(page, true);
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Guess again' }).click();
  await isOpen(page, false);
});

test('moving a flag after the answer hides it again', async ({ page }) => {
  await openGame(page);
  await show(page).click();
  await isOpen(page, true);
  await flag(page, 'First').focus();
  await page.keyboard.press('ArrowLeft');
  await isOpen(page, false);
  await expect(page.locator('#answer')).toBeHidden();
  await expect(show(page)).toBeVisible();
});

test('Next place goes round all five, and every season can be played', async ({ page }) => {
  await openGame(page);
  const near = ['Hervey Bay', 'the Gold Coast and Byron Bay', 'Sydney', 'Eden', 'Ningaloo', 'Hervey Bay'];
  for (const year of ['2023', '2024', '2025']) {
    await season(page, year).click();
    for (const [i, name] of near.entries()) {
      await expect(page.locator('#ask')).toContainText(`near ${name} in ${year}?`);
      await show(page).click();
      const [mine, ours] = await scores(page);
      expect(mine).toBeGreaterThan(5);
      expect(ours).toBeGreaterThan(20);
      await expect(page.locator('#said-title')).toHaveText(`Our forecast, made only from seasons before ${year}`);
      if (i < near.length - 1) await page.getByRole('button', { name: 'Next place' }).click();
    }
  }
});

test('each week can be read aloud', async ({ page }) => {
  await openGame(page);
  await season(page, '2023').click();
  await show(page).click();
  const weeks = page.locator('#bars li');
  await expect(weeks).toHaveCount(30);
  await expect(weeks.nth(8)).toHaveText('26 June: no reports. We said yes.');
  await expect(weeks.nth(9)).toHaveText(/^3 July: \d reports?\. We said yes\.$/);
  await expect(weeks.nth(24)).toHaveText(/^16 October: \d reports?\. We said no\.$/);
});

test('it says how good the forecast is, beside copying last year', async ({ page }) => {
  await openGame(page);
  const good = page.locator('#good');
  await expect(good.locator('tbody tr')).toHaveCount(5);
  await expect(good.locator('tbody tr').first().locator('th')).toHaveText('Hervey Bay');
  await expect(good).toContainText('Copying last year does about as well as our forecast.');
  await expect(good).toContainText('from 2023 to 2025');
  await expect(good).toContainText('A report needs a whale and a person. A week with no reports can still have whales in it.');
  await expect(good).toContainText('A very late report can still change a week.');
  await expect(good).not.toContainText(/better than copying|beats/);
});

test('when copying last year does much worse, it only gives the two numbers', async ({ page }) => {
  await page.route('**/data/weeks.json', async (route) => {
    const weeks = JSON.parse(readFileSync('tests/fixtures/public/data/weeks.json', 'utf8')) as Weeks;
    for (const years of Object.values(weeks)) for (const [y, row] of Object.entries(years)) years[y] = row.map((_, w) => ((w + Number(y)) % 2 ? 1 : 0));
    await route.fulfill({ json: weeks });
  });
  await openGame(page);
  await expect(page.locator('#good')).not.toContainText('about as well');
  await expect(page.locator('#good')).toContainText('Copying last year');
});

const found = JSON.parse(readFileSync('content/findings.json', 'utf8')) as Findings;
test('the words match the saved findings', async ({ page }) => {
  await openGame(page);
  const words = page.locator('#found');
  const { calendar, trips } = found;
  for (const part of [`about ${Math.round(calendar['hervey-bay'].same)} days apart`, `about ${Math.round(calendar['hervey-bay'].others)} days apart`, `${calendar['hervey-bay'].whales} whales`,
    `${calendar['gold-coast'].whales} whales`, `${trips['gold-coast'].trips} trips`, `${trips.sydney.trips} trips`, `${trips.eden.trips} trips`, 'Not checked by other scientists yet', 'we could not see a clear difference', '23 December 2026']) await expect(words).toContainText(part);
  const bars = await words.locator('.bar').evaluateAll((all) => all.map((b) => [b.lastElementChild!.textContent, (b.children[1] as HTMLElement).style.getPropertyValue('--days')]));
  const days = [calendar['hervey-bay'].same, calendar['hervey-bay'].others, trips['gold-coast'].days, trips.sydney.days, trips.eden.days].map(Math.round);
  expect(bars).toEqual(days.map((d) => [`${d} days`, String(d)]));
  await expect(words.getByText('How did we work this out?')).toHaveCount(2);
  await expect(words).toContainText('the next year the same whale was seen there, sometimes many years later');
  await expect(words).toContainText('whales seen in the same year');
});

test('if the counts do not load, it says so and tries again, and the findings still show', async ({ page }) => {
  let broken = true;
  await page.route('**/data/weeks.json', (route) => (broken ? route.abort() : route.fallback()));
  await page.goto('/forecast.html');
  await expect(page.locator('#trouble')).toContainText('The reports did not load.');
  await expect(page.locator('#play')).toBeHidden();
  await expect(page.locator('#found')).toContainText('Whales at Hervey Bay may keep their own calendar');
  broken = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#trouble')).toBeHidden();
  await expect(show(page)).toBeVisible();
});

test('without JavaScript, the findings and how the forecast works can be read', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/forecast.html`);
  await expect(page.getByRole('heading', { name: 'Beat the forecast', level: 1 })).toBeVisible();
  await expect(page.locator('#good')).toContainText('the last three seasons');
  await expect(page.locator('#found')).toContainText('The trip south from Hervey Bay');
  await expect(page.locator('#play')).toBeHidden();
  await expect(page.getByText('The game needs JavaScript')).toBeVisible();
  await context.close();
});

/** Whatever lies on something else, is cut off, is too small to tap, or sticks out. */
const stray = (page: Page) => page.evaluate(() => {
  const bad: string[] = [];
  const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.unseen, details:not([open]) > div');
  const name = (e: Element) => e.id || `${e.tagName} ${e.textContent!.trim().slice(0, 28)}`;
  const all = [...document.querySelectorAll('main :is(h1, h2, h3, p, button, summary, table, .dot), #menu a')].filter(shown);
  for (const [i, a] of all.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || A.right > innerWidth + 1) bad.push(`${name(a)} sticks out`);
    if (a.matches('button') && (A.width < 43.5 || A.height < 43.5)) bad.push(`${name(a)} is ${A.width.toFixed(0)} by ${A.height.toFixed(0)}`);
    if (a.scrollWidth > a.clientWidth + 1 && getComputedStyle(a).display !== 'inline') bad.push(`${name(a)} is too wide for its box`);
    for (const b of all.slice(i + 1)) {
      const B = b.getBoundingClientRect();
      if (!a.contains(b) && !b.contains(a) && Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
  return bad;
});
for (const [width, height] of [[1920, 1080], [1366, 768], [768, 1024], [812, 375], [375, 812], [320, 568]] as const) {
  test(`at ${width} by ${height} nothing overlaps, is cut off or sticks out`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openGame(page);
    expect(await stray(page), 'at the start').toEqual([]);
    for (const [from, to] of [[0, 29], [14, 14], [0, 0], [29, 29]] as const) {
      await setFlags(page, from, to);
      expect(await stray(page), `flags at ${from} and ${to}`).toEqual([]);
    }
    await show(page).click();
    expect(await stray(page), 'with the answer').toEqual([]);
  });
}

/* ---- The season nobody knows yet ---- */
const fixture = JSON.parse(readFileSync('tests/fixtures/public/data/weeks.json', 'utf8')) as Weeks;
const locked2027 = () => ({ 2027: { locked: '2027-05-01', ...forecast(fixture, 2027) } });
const moreButtons = (page: Page) => page.getByRole('group', { name: 'Choose a season' }).getByRole('button');
const ask2027 = (page: Page) => season(page, /^2027/).click();

test('before the season, it gives chances and says it is a first version', async ({ page }) => {
  await openGame(page);
  await expect(moreButtons(page)).toHaveText(['2023', '2024', '2025', '2027: not yet!']);
  await ask2027(page);
  await expect(page.locator('#ask')).toHaveText('Nobody knows this one yet. When will people report humpbacks near Hervey Bay in 2027? Move the two flags to the first and last week.');
  await setFlags(page, 8, 22);
  await page.getByRole('button', { name: 'Show our forecast' }).click();
  await expect(page.locator('#verdict')).toHaveText('We say yes to 15 of the 30 weeks.');
  await expect(page.locator('#outcome')).toContainText('You and the forecast agree on all 30 weeks.');
  await expect(page.locator('#outcome')).toContainText('This is a first version. It may still change until 1 May, when we lock it.');
  const key = page.locator('#key li');
  await expect(key).toHaveCount(4);
  await expect(key.first()).toHaveText('All of the last three seasons had a report: another comes almost every time. We say yes.');
  await expect(key.nth(1)).toHaveText('Two did: about 8 times in 10. We say yes.');
  await expect(key.nth(2)).toHaveText('One did: about 1 time in 10. We say no.');
  await expect(page.locator('#bars li').nth(8)).toHaveText('26 June: a report comes almost every time. We say yes.');
  await expect(page.locator('#my-weeks')).toHaveCount(0);
  // Brighter means more likely.
  const bright = await page.locator('#said i').evaluateAll((all) => all.map((i) => Number(getComputedStyle(i).opacity)));
  expect(bright[8]!).toBeGreaterThan(bright[0]! + 0.5);
  // And the weeks we say yes to stand taller, so nobody has to judge by brightness alone.
  const tall = await page.locator('#said i').evaluateAll((all) => all.map((i) => i.getBoundingClientRect().height));
  expect(tall.map((h) => h > tall[0]!)).toEqual(Array.from({ length: 30 }, (_, w) => w >= 8 && w <= 22));
});

test('after 1 May, a locked forecast says so, and one that is not still says it may change', async ({ page }) => {
  await onDay(page, '2027-05-02', { published: '2027-04-20', locked: locked2027() });
  await openGame(page);
  await expect(moreButtons(page)).toHaveText(['2023', '2024', '2025', '2026', '2027: now!']);
  await ask2027(page);
  await page.getByRole('button', { name: 'Show what we know so far' }).click();
  await expect(page.locator('#said-title')).toHaveText('Our forecast, locked on 1 May 2027. Brighter means more likely.');
  await expect(page.locator('#verdict')).toHaveText('No weeks are counted yet.');
  await expect(page.locator('#outcome')).toContainText('A week counts 60 days after it ends, so late reports can come in.');

  await onDay(page, '2027-05-02', { published: '2027-04-20' });
  await openGame(page);
  await ask2027(page);
  await page.getByRole('button', { name: 'Show what we know so far' }).click();
  await expect(page.locator('#outcome')).toContainText('This is a first version. It may still change until we lock it.');
  await expect(page.locator('#said-title')).not.toContainText('locked on');
  await expect(page.locator('#my-weeks')).toHaveCount(0);
});

test('during the season, reports show at once but weeks are scored later, hits and misses alike', async ({ page }) => {
  const so = async (day: string, published: string) => {
    await onDay(page, day, { published, locked: locked2027() });
    await openGame(page);
    await ask2027(page);
    await setFlags(page, 9, 23);
    await page.getByRole('button', { name: 'Show what we know so far' }).click();
  };
  await so('2027-08-01', '2027-07-31');
  await expect(page.locator('#bars li.some')).toHaveCount(5);
  await expect(page.locator('#outcome')).toContainText('4 of the 30 weeks are counted');
  await expect(page.locator('#outcome')).toContainText('A very late report can still change a week.');
  expect(await scores(page)).toEqual([4, 4]);
  // Week 8 is one we get wrong and week 9 one we get right. Each counts 60 days after it ends.
  await so('2027-08-31', '2027-08-31');
  expect(await scores(page)).toEqual([8, 8]);
  await so('2027-09-01', '2027-09-01');
  expect(await scores(page)).toEqual([9, 8]);
  await expect(page.locator('#verdict')).toHaveText('You are ahead so far!');
  await so('2027-09-08', '2027-09-08');
  expect(await scores(page)).toEqual([10, 9]);
  await expect(page.locator('#bars li').nth(8)).toHaveText('26 June: no reports. We said yes.');
  await expect(page.locator('#bars li').nth(10)).toHaveText(/^10 July: \d reports? so far, not counted yet\. We said yes\.$/);
});

test('while a source is behind, it says which one', async ({ page }) => {
  await onDay(page, '2027-10-01', { published: '2027-07-31', locked: locked2027() });
  await openGame(page);
  await ask2027(page);
  await page.getByRole('button', { name: 'Show what we know so far' }).click();
  await expect(page.locator('#outcome')).toContainText('4 of the 30 weeks are counted');
  await expect(page.locator('#outcome')).toContainText('We are waiting for newer reports from Happywhale.');
  await onDay(page, '2027-10-01', { published: '2027-09-30', lastSuccess: '2027-06-30', locked: locked2027() });
  await openGame(page);
  await ask2027(page);
  await page.getByRole('button', { name: 'Show what we know so far' }).click();
  await expect(page.locator('#outcome')).toContainText('We are waiting for newer reports from iNaturalist.');
});

test('a season that was never locked does not go on promising a lock', async ({ page }) => {
  await onDay(page, '2027-12-10', { published: '2027-12-08' });
  await openGame(page);
  await ask2027(page);
  await page.getByRole('button', { name: 'Show what we know so far' }).click();
  await expect(page.locator('#outcome')).toContainText('This forecast was not locked in time, so it is not marked.');
  await expect(page.locator('#outcome')).not.toContainText('until we lock it');
});

test('from 27 November the season that is over is still being counted, and the next can be guessed', async ({ page }) => {
  await onDay(page, '2027-11-27', { published: '2027-11-20', locked: locked2027() });
  await openGame(page);
  await expect(moreButtons(page)).toHaveText(['2023', '2024', '2025', '2026', '2027: still counting', '2028: not yet!']);
  await ask2027(page);
  await expect(page.locator('#ask')).toContainText('This season is over, but late reports are still coming in.');
  await season(page, /^2028/).click();
  await page.getByRole('button', { name: 'Show our forecast' }).click();
  await expect(page.locator('#outcome')).toContainText('This is a first version.');
});

test('once it is settled, the season is a normal round, scored with the forecast we locked', async ({ page }) => {
  const locked = locked2027();
  // As if every older report had changed since: the locked forecast says no to every week.
  locked[2027].counts['hervey-bay'] = Array<number>(30).fill(0);
  await onDay(page, '2028-02-01', { published: '2028-02-01', locked });
  await openGame(page);
  await expect(moreButtons(page)).toHaveText(['2023', '2024', '2025', '2026', '2027', '2028: not yet!']);
  await season(page, '2027').click();
  await setFlags(page, 9, 23);
  await show(page).click();
  await expect(page.locator('#said-title')).toHaveText('Our forecast, locked on 1 May 2027');
  expect(await scores(page)).toEqual([30, 15]);
  await onDay(page, '2028-02-01', { published: '2028-02-01' });
  await openGame(page);
  await season(page, '2027').click();
  await show(page).click();
  await expect(page.locator('#said-title')).toHaveText('Our forecast, worked out afterwards from seasons before 2027. It was not locked in time.');
});

/* ---- A kept guess ---- */
const link = '#guess=2027.eden.12.25';
test('Keep my guess copies a link that brings it back, and nothing is stored or sent', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL! });
  const asked: string[] = [];
  page.on('request', (r) => asked.push(`${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`));
  await openGame(page);
  await expect(page.getByRole('button', { name: 'Keep my guess' })).toBeHidden();
  // There from the start, or a screen reader may miss the words put in it later.
  expect(await page.locator('#kept').evaluate((e) => getComputedStyle(e).display)).not.toBe('none');
  await ask2027(page);
  await place(page, 'Eden').click();
  await setFlags(page, 12, 25);
  await page.getByRole('button', { name: 'Keep my guess' }).click();
  await expect(page.locator('#kept')).toContainText('Link copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/forecast.html${link}`);
  expect(page.url()).toBe(`${baseURL}/forecast.html${link}`);
  await page.reload();
  await expect(page.locator('#game')).toHaveAttribute('data-open', 'true');
  await expect(page.locator('#ask')).toHaveText('This is the guess you kept for Eden in 2027.');
  await expect(flag(page, 'First')).toHaveAttribute('aria-valuenow', '12');
  await expect(flag(page, 'Last')).toHaveAttribute('aria-valuenow', '25');
  await expect(page.locator('#verdict')).toContainText('We say yes to');
  expect(asked.filter((a) => a.includes('guess'))).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(await context.cookies()).toEqual([]);
  // A new guess is not the one in the address.
  await flag(page, 'First').focus();
  await page.keyboard.press('ArrowLeft');
  expect(page.url()).toBe(`${baseURL}/forecast.html`);
  await expect(page.locator('#ask')).toContainText('When will people report humpbacks near Eden in 2027?');
});

test('when copying is refused, the link is shown, ready to copy', async ({ page, baseURL }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); });
  await openGame(page);
  await ask2027(page);
  await page.getByRole('button', { name: 'Keep my guess' }).click();
  const box = page.getByRole('textbox', { name: 'Link to your guess' });
  await expect(box).toHaveValue(`${baseURL}/forecast.html#guess=2027.hervey-bay.10.19`);
  await expect(box).toBeFocused();
  expect(await box.evaluate((i: HTMLInputElement) => i.value.slice(i.selectionStart!, i.selectionEnd!))).toBe(await box.inputValue());
});

test('a kept guess opens in its season, before, during and after', async ({ page }) => {
  for (const [day, published, words] of [['2027-01-10', '2027-01-05', 'We say yes to'], ['2027-09-08', '2027-09-08', 'so far'], ['2027-12-10', '2027-12-08', 'so far'], ['2028-02-01', '2028-02-01', 'forecast']] as const) {
    await onDay(page, day, { published, locked: day < '2027-05-01' ? {} : locked2027() });
    await page.goto('/index.html');
    await openGame(page, link);
    await expect(page.locator('#game')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#ask'), day).toHaveText('This is the guess you kept for Eden in 2027.');
    await expect(page.locator('#verdict'), day).toContainText(words);
  }
});

test('a broken link, or one for a season not on offer, opens the normal game', async ({ page }) => {
  for (const hash of ['#guess=2027.eden.25.12', '#guess=2027.atlantis.1.2', '#guess=2031.eden.12.25', '#guess=2026.eden.12.25', '#guess=', '#%E0%A4%A']) {
    await page.goto('/index.html');
    await openGame(page, hash);
    await isOpen(page, false);
    await expect(page.locator('#ask'), hash).toContainText('near Hervey Bay in 2024?');
  }
});

test('pasting a kept link into a page that is already open works', async ({ page }) => {
  await openGame(page);
  await page.evaluate((to) => { location.hash = to; }, link);
  await expect(page.locator('#ask')).toHaveText('This is the guess you kept for Eden in 2027.');
  await isOpen(page, true);
});

for (const [width, height] of [[1366, 768], [812, 375], [375, 812], [320, 568]] as const) {
  test(`at ${width} by ${height} the coming season fits too`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); });
    await page.setViewportSize({ width, height });
    await openGame(page);
    await ask2027(page);
    expect(await stray(page)).toEqual([]);
    await page.getByRole('button', { name: 'Show our forecast' }).click();
    await page.getByRole('button', { name: 'Keep my guess' }).click();
    expect(await stray(page)).toEqual([]);
    await onDay(page, '2027-11-27', { published: '2027-11-20', locked: locked2027() });
    await openGame(page);
    await ask2027(page);
    await page.getByRole('button', { name: 'Show what we know so far' }).click();
    expect(await stray(page)).toEqual([]);
  });
}
