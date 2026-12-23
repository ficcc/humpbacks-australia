import { expect, test, type Page } from '@playwright/test';
import { widerLetters, onDay, openStory, toPart } from './helpers.ts';

const LEGS = ['tag', 'south', 'eden', 'ocean', 'race', 'ice', 'silence', 'back'];
const PARTS = ['tag', 'size', 'south', 'breath', 'eden', 'lunch', 'ocean', 'race', 'ice', 'song', 'silence', 'back', 'tails', 'up'];
const CHAPTERS = ['tag', 'south', 'eden', 'ocean', 'ice', 'silence', 'back'];
const NAMES = ['The tag', 'Heading south', 'A place to eat', 'Only sea', 'The far south', 'Silence', 'Will it come back?'];

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

/** The sentences that can be seen now, on the map. */
const seen = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.beat')].filter((b) => {
  const box = b.getBoundingClientRect();
  return getComputedStyle(b).opacity === '1' && getComputedStyle(b.parentElement!).opacity === '1' && box.bottom > 0 && box.top < innerHeight;
}).map((b) => b.querySelector('h3')!.textContent));
const beatsOf = (page: Page, id: string) => page.locator(`[data-part="${id}"] .beat`).evaluateAll((all) => all.map((b) => ({ at: Number((b as HTMLElement).dataset.at), title: b.querySelector('h3')!.textContent })));
const data = (page: Page, name: string) => page.locator('#path').getAttribute(`data-${name}`);
/** One spot of the map, as red, green, blue and how solid it is. */
const pixel = (page: Page, x: number, y: number) => page.locator('#path').evaluate((c: HTMLCanvasElement, [x, y]) => [...c.getContext('2d')!.getImageData(x! * c.width, y! * c.height, 1, 1).data], [x, y]);

test('scrolling tells each chapter’s sentences in order, one at a time, as the whale goes south', async ({ page }) => {
  await openStory(page);
  let day = 0;
  for (const id of LEGS) {
    const beats = await beatsOf(page, id);
    for (const [i, { at, title }] of beats.entries()) {
      const end = beats[i + 1]?.at ?? 1;
      for (const p of [at + 0.01, (at + end) / 2, end - 0.01]) {
        await toPart(page, id, p);
        expect(await seen(page), `${id} at ${p}`).toEqual([title]);
        await expect(page.locator(`[data-part="${id}"] .beat.on`)).toBeInViewport({ ratio: 0.99 });
      }
      await expect.poll(async () => Number(await data(page, 'day'))).toBeGreaterThanOrEqual(day);
      day = Number(await data(page, 'day'));
    }
  }
  expect(day).toBe(106);
});

test('the map is drawn from the start, and is still there once the lettering has loaded', async ({ page }) => {
  await openStory(page);
  await page.waitForTimeout(300);
  expect((await pixel(page, 0.5, 0.5))[3]).toBe(255);
  await page.setViewportSize({ width: page.viewportSize()!.width - 20, height: page.viewportSize()!.height });
  await expect.poll(async () => (await pixel(page, 0.5, 0.5))[3]).toBe(255);
});

test('it starts on pale paper and ends in deep sea', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'tag', 0.9);
  expect((await pixel(page, 0.95, 0.75))[0]).toBeGreaterThan(200);
  await toPart(page, 'silence', 0.5);
  expect((await pixel(page, 0.95, 0.4))[0]).toBeLessThan(40);
});

test('the tag calls until 29 January, then stops, and the map waits before it pulls back', async ({ page }) => {
  await openStory(page);
  const ring = page.locator('#ring');
  await toPart(page, 'south', 0.5);
  await expect(ring).toHaveClass('on');
  await toPart(page, 'silence', 0.2);
  await expect(ring).toHaveClass('on');
  await toPart(page, 'silence', 0.4);
  await expect(ring).not.toHaveClass('on');
  await expect(ring).toBeHidden();
  expect(await seen(page)).toEqual(['Then nothing.']);
  expect(await data(page, 'silent')).toBe('1');
  await toPart(page, 'back', 0.5);
  await expect(ring).toBeHidden();
});

test('the sea rises over the map before each game and falls after it, and the ring goes with it', async ({ page }) => {
  await openStory(page);
  for (const id of ['size', 'breath', 'lunch', 'song', 'tails']) {
    await toPart(page, id, 0.4);
    await expect(page.locator('#sea')).toBeVisible();
    await expect(page.locator('#ring')).toBeHidden();
    expect(await seen(page), id).toEqual([]);
  }
  for (const id of LEGS) { await toPart(page, id, 0.5); await expect(page.locator('#sea'), id).toBeHidden(); }
});

test('the words can be read over every part of the map', async ({ page }) => {
  test.slow();
  await openStory(page);
  for (const id of LEGS) for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    await toPart(page, id, p);
    const low = await page.evaluate((id) => {
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const light = ([r, g, b]: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
      let low = 99;
      for (const box of document.querySelectorAll<HTMLElement>(`[data-part="${id}"] :is(.beat.on, .foot, #slow)`)) {
        const ground = rgb(getComputedStyle(box).backgroundColor);
        if ((ground[3] ?? 1) < 1) return 0;
        for (const el of [box, ...box.querySelectorAll<HTMLElement>('h3, p, summary, li')].filter((e) => !e.closest('.why > div'))) {
          const [a, b] = [light(rgb(getComputedStyle(el).color)), light(ground)];
          low = Math.min(low, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
        }
      }
      return low;
    }, id);
    expect(low, `${id} at ${p}`).toBeGreaterThanOrEqual(4.5);
  }
});

for (const [width, height, wider] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [375, 667], [320, 640], [320, 568], [812, 375], [667, 375], [375, 812, 'wider letters'], [320, 640, 'wider letters'], [320, 568, 'wider letters'], [812, 375, 'wider letters'], [667, 375, 'wider letters']] as const) {
  test(`at ${width} by ${height}${wider ? ` with ${wider}` : ''} nothing on the map legs overlaps or sticks out`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    if (wider) await widerLetters(page);
    // The longest answer the race can give.
    await page.evaluate(() => { document.getElementById('clock')!.textContent = 'Day 3 of 7. You are resting. The whale is not.'; document.getElementById('off')!.textContent = 'Start the race'; });
    for (const id of LEGS) for (const { at } of await beatsOf(page, id)) {
      await toPart(page, id, Math.min(1, at + 0.02));
      const problems = await page.evaluate((id) => {
        const found: string[] = [];
        const parts = [document.getElementById('bar')!, ...document.querySelectorAll<HTMLElement>(`[data-part="${id}"] :is(.beat.on, .do, #slow, .foot)`)].filter((e) => getComputedStyle(e).opacity !== '0' && e.getClientRects().length > 0);
        for (const [i, a] of parts.entries()) {
          const A = a.getBoundingClientRect();
          if (A.left < -1 || A.right > document.documentElement.clientWidth + 1 || A.top < -1 || A.bottom > innerHeight + 1) found.push(`${a.className || a.id} sticks out`);
          for (const b of parts.slice(i + 1)) { const B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) found.push(`${a.className || a.id} overlaps ${b.className || b.id}`); }
        }
        return found;
      }, id);
      expect(problems, `${id} at ${at}`).toEqual([]);
    }
    // The sources open where they can be read.
    for (const id of LEGS) {
      await toPart(page, id, 0.1);
      const why = page.locator(`[data-part="${id}"] .why`);
      await why.locator('summary').click();
      const box = (await why.locator('> div').boundingBox())!;
      expect(box.y, `${id} sources`).toBeGreaterThanOrEqual((await page.locator('#bar').boundingBox())!.height - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height, `${id} sources`).toBeLessThanOrEqual(height);
      expect(box.height, `${id} sources`).toBeGreaterThan(90);
      await expect(why.locator('p').first()).toBeInViewport({ ratio: 0.5 });
      await why.locator('a').first().focus();
      await expect(why.locator('a').first()).toBeInViewport({ ratio: 0.99 });
      await why.locator('summary').click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('nothing is drawn while the tab is hidden, or while nothing on the map changes', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'ocean', 0.3);
  const frames = async () => `${await data(page, 'frames')} ${await page.locator('#sea').getAttribute('data-frames')}`;
  const still = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBe(still);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await toPart(page, 'breath', 0.4);
  await page.waitForTimeout(200);
  expect(await frames()).toBe(still);
});

/* ---- The bar, links and keeping your place ---- */

test('the bar names the chapter, marks it and those passed, and is never read out by itself', async ({ page, isMobile }) => {
  await openStory(page);
  await expect(page.locator('#bar [aria-live], #bar [role=status]')).toHaveCount(0);
  for (const [i, id] of CHAPTERS.entries()) {
    await toPart(page, id, 0.5);
    await expect(page.locator('#now-at')).toHaveText(`Chapter ${i + 1}: ${NAMES[i]}`);
    await expect(page.locator(`#${id}-name`)).toHaveText(`${i + 1}. ${NAMES[i]}`);
    if (isMobile) { await expect(page.locator('#numbers')).toBeHidden(); continue; }
    await expect(page.locator('#numbers [aria-current]')).toHaveText(String(i + 1));
    await expect(page.locator('#numbers [data-done]')).toHaveCount(i);
  }
  for (const [game, chapter] of [['size', 1], ['race', 4], ['song', 5], ['tails', 7]] as const) { await toPart(page, game, 0.4); await expect(page.locator('#now-at')).toContainText(`Chapter ${chapter}:`); }
  await expect(page.locator('#bar').getByRole('link', { name: 'All chapters' })).toBeInViewport({ ratio: 1 });
  // The menu takes over at the end.
  await toPart(page, 'up', 0.9);
  await expect(page.locator('#bar')).toBeHidden();
  await expect(page.locator('#menu').getByRole('link', { name: 'Games' })).toBeInViewport({ ratio: 1 });
});

test('each number goes to its chapter, and Back returns', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no room for the numbers');
  await openStory(page);
  await page.getByRole('link', { name: 'Chapter 5: The far south' }).click();
  await expect.poll(() => seen(page)).toEqual(['New Year’s Eve']);
  await page.getByRole('link', { name: 'Chapter 2: Heading south' }).click();
  await expect.poll(() => seen(page)).toEqual(['It turns south.']);
  await page.goBack();
  await expect.poll(() => seen(page)).toEqual(['New Year’s Eve']);
  // Back means back to where you were reading, not to the start of that chapter.
  await toPart(page, 'silence', 0.5);
  await page.getByRole('link', { name: 'Chapter 2: Heading south' }).click();
  await expect.poll(() => seen(page)).toEqual(['It turns south.']);
  await page.goBack();
  await expect.poll(() => seen(page)).toEqual(['Then nothing.']);
});

for (const id of [...PARTS, 'dive']) {
  test(`a link to #${id} lands on it, even when everything loads slowly`, async ({ page }) => {
    await page.route('**/*.{woff2,json}', async (route) => { await new Promise((r) => { setTimeout(r, 250); }); await route.fallback(); });
    await openStory(page, `#${id}`);
    await page.waitForTimeout(150);
    const part = id === 'dive' ? 'size' : id;
    if (LEGS.includes(part)) expect(await seen(page)).toEqual([(await beatsOf(page, part))[0]!.title]);
    else { await expect(page.locator(`#${part}-title`)).toBeInViewport({ ratio: 1 }); await expect(page.locator(`#${part}`)).not.toHaveClass(/off/); }
  });
}

/** The first words of a part, or of the chapter it opens, and where the bar ends. */
const heading = (page: Page, id: string) => page.evaluate((id) => {
  const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
  const chapter = part.closest('.chapter');
  const plain = !document.getElementById('tale')!.classList.contains('tall');
  const words = plain && chapter?.id === id ? chapter.querySelector('h2')! : part.querySelector('h2, h3')!;
  const [w, bar] = [words.getBoundingClientRect(), document.getElementById('bar')!.getBoundingClientRect()];
  return { clear: getComputedStyle(document.getElementById('bar')!).visibility === 'hidden' || w.top + parseFloat(getComputedStyle(words).paddingTop) >= bar.bottom, seen: w.bottom <= innerHeight, now: document.getElementById('now-at')!.textContent, y: w.top };
}, id);
const chapterOf = (id: string) => ({ size: 0, breath: 1, lunch: 2, race: 3, song: 4, tails: 6, up: 6 } as Record<string, number>)[id] ?? CHAPTERS.indexOf(id);
for (const [name, width, height, how] of [['a small phone', 320, 568, ''], ['a phone on its side', 812, 375, ''], ['less motion on a phone', 375, 812, 'calm'], ['less motion on a computer', 1280, 800, 'calm'], ['no track', 1280, 800, 'no track'], ['no track and no games on a phone', 375, 812, 'nothing']] as const) {
  test(`${name}: a link to any part shows its first words, clear of the bar`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    if (how === 'calm') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (how === 'no track' || how === 'nothing') await page.route('**/opening-track*.json', (route) => route.abort());
    if (how === 'nothing') await page.route('**/assets/dive-*.js', (route) => route.abort());
    for (const id of PARTS.slice(1)) {
      await page.goto('about:blank');
      await page.goto(`/journey.html#${id}`);
      if (how === 'nothing') await expect(page.locator('#broken')).toBeAttached(); else await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(200);
      const at = await heading(page, id);
      expect(at, `${id}: ${JSON.stringify(at)}`).toMatchObject({ clear: true, seen: true, now: `Chapter ${chapterOf(id) + 1}: ${NAMES[chapterOf(id)]}` });
    }
  });
}

test('dragging the scrollbar away from a linked chapter is never undone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set here');
  await page.goto('/journey.html#ice');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(300);
  await toPart(page, 'silence', 0.5);  // no wheel, touch or key: only the page's position changes
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect.poll(() => seen(page)).toEqual(['Then nothing.']);
  await page.waitForTimeout(300);
  expect(await seen(page)).toEqual(['Then nothing.']);
});

test('opening the sources in a game does not put the words after it out of step', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set here');
  await page.setViewportSize({ width: 812, height: 375 });
  await openStory(page);
  for (const id of ['size', 'breath', 'lunch']) await page.locator(`#${id} summary`).evaluate((s: HTMLElement) => { s.click(); });
  for (const [id, p, title] of [['south', 0, 'It turns south.'], ['south', 0.95, '31 October'], ['silence', 0.95, 'We don’t know where it went next.']] as const) {
    await toPart(page, id, p);
    expect(await seen(page), `${id} at ${p}`).toEqual([title]);
  }
  await expect(page.locator('#now-at')).toHaveText('Chapter 6: Silence');
});

test('backwards by keyboard on a phone on its side, nothing gets focus behind the bar', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await page.setViewportSize({ width: 812, height: 375 });
  await openStory(page);
  await page.getByRole('link', { name: 'Back to the chapters' }).focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Shift+Tab');
    await page.waitForTimeout(50);
    const at = await page.evaluate(() => { const el = document.activeElement as HTMLElement; return { name: el.id || el.textContent, story: !!el.closest('#tale'), top: el.getBoundingClientRect().top, bar: document.getElementById('bar')!.getBoundingClientRect().bottom }; });
    if (!at.story) break;
    expect(at.top, at.name!).toBeGreaterThanOrEqual(at.bar - 1);
  }
});

/** Where in the story the page is: the part whose words show, and which of its sentences. */
const place = async (page: Page) => (await seen(page))[0] ?? page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.scene')].find((s) => { const b = s.querySelector('h2, h3')!.getBoundingClientRect(); return !s.classList.contains('off') && b.top >= 0 && b.bottom <= innerHeight; })?.id);
for (const [id, p] of [['south', 0.5], ['race', 0.4], ['silence', 0.5], ['breath', 0.4], ['tails', 0.4]] as const) {
  test(`turning the phone in ${id} keeps the same moment`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openStory(page);
    await toPart(page, id, p);
    const was = await place(page);
    expect(was).toBeTruthy();
    const turn = async (...sizes: [number, number][]) => {
      for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); await page.waitForTimeout(120); }
      await expect.poll(() => place(page), { message: JSON.stringify(sizes) }).toBe(was);
    };
    await turn([812, 375]);
    await turn([375, 812]);
    // Some phones report the new height before the new width.
    await turn([375, 375], [812, 375]);
    await turn([812, 812], [375, 812]);
  });
}

test('coming back from another window does not move the page', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'tag', 0.5);
  await page.locator('[data-part="tag"] summary').focus();
  await toPart(page, 'ice', 0.6);
  const was = await page.evaluate(() => scrollY);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    document.activeElement!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(was);
});

test('by keyboard, every control that gets focus is on show, from the first number to the last link', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  test.slow();
  await openStory(page);
  const visited: string[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const now = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const box = el.getBoundingClientRect();
      const part = el.closest<HTMLElement>('[data-part]');
      return { part: part?.dataset.part ?? '', name: el.id || el.textContent!, last: el.textContent === 'Back to the chapters', shown: !part?.classList.contains('off') && box.top >= -1 && box.bottom <= innerHeight + 1 };
    });
    expect(now.shown, `${now.part}: ${now.name}`).toBe(true);
    if (now.part && visited.at(-1) !== now.part) visited.push(now.part);
    if (now.last) break;
  }
  expect(visited).toEqual(PARTS);
});

/* ---- When it cannot move ---- */

test('with less motion each chapter is its words beside a still map, then its game', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One whale’s journey');
  for (const beat of await page.locator('.beat').all()) await expect(beat).toBeVisible();
  for (const id of LEGS) {
    const map = page.locator(`[data-part="${id}"] .still`);
    await map.scrollIntoViewIfNeeded();
    expect(await map.evaluate((c: HTMLCanvasElement) => new Set(new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer)).size), id).toBeGreaterThan(20);
  }
  await expect(page.locator('#path')).toBeHidden();
  await expect(page.locator('#ring')).toBeHidden();
  expect(await data(page, 'frames')).toBeNull();
  await page.locator('#silence').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.getElementById('silence')!.scrollIntoView());
  await expect(page.locator('#now-at')).toHaveText('Chapter 6: Silence');
});

test('if the track cannot be loaded, all the words and games are there, and no race is offered', async ({ page }) => {
  await page.route('**/opening-track*.json', (route) => route.abort());
  await page.goto('/journey.html');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  for (const beat of await page.locator('.beat').all()) await expect(beat).toBeVisible();
  await expect(page.locator('#off')).toBeHidden();
  await expect(page.locator('.still').first()).toBeHidden();
  await page.locator('#blow').click();
  await expect(page.locator('#eaten')).toContainText('Gulp!');
});

test('if the games cannot be loaded, the words and the moving map stay', async ({ page }) => {
  await page.route('**/assets/dive-*.js', (route) => route.abort());
  await page.goto('/journey.html');
  await expect(page.locator('#broken')).toHaveText('The games did not load. Reload the page to play.');
  await toPart(page, 'south', 0.5);
  expect(await seen(page)).toEqual(['20 October']);
  expect(Number(await data(page, 'day'))).toBeGreaterThan(4);
  for (const id of ['#lungs', '#pull', '#sing', '#blow', '#off']) await expect(page.locator(id)).toBeHidden();
  // Said where the child is looking, and not covered by anything.
  for (const id of ['size', 'breath', 'lunch', 'race', 'song', 'tails']) {
    await toPart(page, id, 0);
    const words = page.locator(`[data-part="${id}"]`).getByText('The games did not load. Reload the page to play.');
    await expect(words).toBeInViewport({ ratio: 1 });
    expect(await words.evaluate((el) => { const b = el.getBoundingClientRect(); return document.elementFromPoint(b.left + 20, b.top + 8) === el; }), id).toBe(true);
  }
  await toPart(page, 'breath', 0);
  await expect(page.locator('#breath-title')).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('every chapter, sentence, bar and link is there', async ({ page }) => {
    await page.goto('/journey.html');
    await expect(page.locator('.chapter > h2')).toHaveText(NAMES.map((n, i) => `${i + 1}. ${n}`));
    for (const beat of await page.locator('.beat').all()) await expect(beat).toBeVisible();
    await expect(page.locator('#slow li')).toHaveCount(5);
    await expect(page.locator('#numbers a')).toHaveCount(7);
    await expect(page.locator('#off')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Make a guess' })).toBeVisible();
  });
});
