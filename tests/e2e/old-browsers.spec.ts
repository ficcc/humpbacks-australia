import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { onDay, openMap, openStory, openWhale, toPart } from './helpers.ts';

/* A phone, a tablet or a computer whose browser stopped being updated in 2022. We have none here, so what they do not know is taken away from this one. Every page must then still look as it does with everything. */
async function from2022(page: Page): Promise<void> {
  await page.route(/\.css$/, async (route) => {
    const got = await route.fetch();
    const css = (await got.text())
      // iPhones and iPads before iOS 16.4 do not know a rule like (width<=760px), nor before iOS 16 this way to cut off what sticks out.
      .replace(/@media[^{]*[<>][^{]*\{/g, '@media not all{')
      .replace(/(overflow(?:-[xy])?):clip/g, '$1:unknown')
      // None of them can say whether scripts are on.
      .replaceAll('(scripting:', '(unknown:')
      // Chrome, Edge and Android before version 108.
      .replace(/(\d)[sld]vh/g, '$1unknown')
      // And before version 104.
      .replace(/([;{])(translate|rotate|scale):/g, '$1unknown:')
      // They have mask only under its older name.
      .replace(/([;{])mask:/g, '$1unknown:')
      // Firefox before version 121.
      .replaceAll(':has(', ':unknown(');
    await route.fulfill({ response: got, body: css });
  });
  await page.addInitScript(() => {
    // Safari before version 16, Firefox before version 112.
    for (const { prototype } of [CanvasRenderingContext2D, Path2D]) delete (prototype as { roundRect?: unknown }).roundRect;
    // Firefox before version 104. The others came later still.
    for (const newer of ['findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with']) delete (Array.prototype as unknown as Record<string, unknown>)[newer];
    // The styles a script writes are no better understood.
    const css = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'cssText')!;
    Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', { ...css, set(this: CSSStyleDeclaration, text: string) { css.set!.call(this, text.replace(/\b(translate|rotate|scale):/g, 'unknown:').replace(/\d[sld]vh/g, 'unknown')); } });
  });
}

/** On a busy computer a page can hear a little late that it has moved. This keeps where it last heard it was. */
const listen = (page: Page) => page.addInitScript(() => {
  const heard = window as { heardAt?: number };
  heard.heardAt = 0;
  addEventListener('scroll', () => { heard.heardAt = scrollY; });
});

/** Everything that can be seen and where it is, once nothing is on its way somewhere. */
async function look(page: Page): Promise<string[]> {
  await page.waitForFunction(() => (window as { heardAt?: number }).heardAt === scrollY);
  await page.evaluate(async () => {
    const frames = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => { requestAnimationFrame(r); }); };
    await frames();
    // The lettering is fetched once there are words to write with it, and moves them when it comes.
    await document.fonts.ready;
    await frames();
    await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null)));
  });
  return page.evaluate(() => [
    `the page is ${document.documentElement.scrollWidth} wide`,
    ...[...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((e) => {
      const [b, name] = [e.getBoundingClientRect(), e.getAttribute('class')];
      return `${e.tagName.toLowerCase()}${e.id && `#${e.id}`}${name ? `.${name}` : ''} at ${[b.x, b.y, b.width, b.height].map(Math.round).join(' ')}${getComputedStyle(e).maskImage === 'none' ? '' : ', masked'}`;
    }),
  ]);
}

const PARTS = [...readFileSync('site/journey.html', 'utf8').matchAll(/data-part="([a-z]+)"/g)].map((m) => m[1]!);
const calmly = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' });
type Note = (what: string) => Promise<void>;

const through = (parts: string[]) => async (page: Page, note: Note): Promise<void> => {
  await openStory(page);
  for (const id of parts) {
    await toPart(page, id, 0.05);
    await note(`${id}, as it begins`);
    await toPart(page, id, 0.9);
    const sources = page.locator(`[data-part="${id}"] details`);
    await sources.evaluateAll((all) => { for (const d of all) d.setAttribute('open', ''); });
    await note(`${id}, as it ends, with its sources open`);
    await sources.evaluateAll((all) => { for (const d of all) d.removeAttribute('open'); });
  }
};

/** What to look at. With less motion everything on a page stays where it is put, so two visits can be compared. */
const VISITS: Record<string, (page: Page, note: Note) => Promise<void>> = {
  'the front page': async (page, note) => {
    await calmly(page);
    await openWhale(page);
    await note('the whole whale');
    for (const i of [1, 7]) {
      await page.locator('#dots button').nth(i).evaluate((b) => { (b as HTMLElement).click(); });
      await note(`part ${i + 1} of the whale`);
    }
  },
  'the first half of the story': through(PARTS.slice(0, 7)),
  'the second half of the story': through(PARTS.slice(7)),
  'the story with less motion': async (page, note) => {
    await calmly(page);
    await openStory(page);
    await note('all of it');
  },
  'the travelling song': async (page, note) => {
    await calmly(page);
    await page.goto('/song.html');
    for (const step of ['first', 'south', 'back', 'mystery', 'mix']) {
      await expect(page.locator('#song')).toHaveAttribute('data-step', step);
      await expect(page.locator('#chart')).toHaveAttribute('data-still', 'true');
      await note(`${step}, as it opens`);
      for (const place of await page.locator('#places button').all()) await place.click();
      for (const answer of await page.locator('.step.on .pick').all()) {
        if (await page.locator('.picks[data-solved]').count()) break;
        await answer.click();
        await note(`${step}, after ${await page.locator('.pick.no, .pick.yes').count()} answers`);
      }
      // A tap right after the page has changed is not counted.
      await page.waitForTimeout(600);
      if (step !== 'mix') await page.locator('#next').click();
    }
  },
  'the forecast': async (page, note) => {
    await calmly(page);
    await page.goto('/forecast.html');
    await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true');
    await note('before a guess');
    await page.locator('#places button').nth(3).click();
    await page.locator('#first').press('Home');
    await page.locator('#last').press('End');
    await note('a guess of every week');
    await page.locator('#show').click();
    await note('the answer');
  },
  'the live map': async (page, note) => {
    await openMap(page);
    await note('the map');
    await page.locator('#show-list').click();
    await note('the list');
  },
  'every other page': async (page, note) => {
    await page.goto('/whales.html');
    await expect(page.locator('#whales a[href^="whale.html#tag="]')).toHaveCount(14);
    await note('the whales');
    for (const hash of ['', '#id=46009', '#tag=98129']) {
      // The same page with another ending is not opened again.
      await page.goto('about:blank');
      await page.goto(`/whale.html${hash}`);
      await expect(page.locator('#profile')).toHaveAttribute('data-ready', 'true');
      await note(`one whale ${hash}`);
    }
    await page.goto('/research.html');
    // The last thing to come: how many records there are today.
    await expect(page.locator('#source-happywhale')).toContainText('Newest report');
    await note('the research');
  },
};

for (const [name, visit] of Object.entries(VISITS)) {
  test(`in a browser from 2022 ${name} looks the same`, async ({ context }) => {
    test.slow();
    const seen: Map<string, string[]>[] = [];
    for (const old of [false, true]) {
      const page = await context.newPage();
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      await onDay(page, '2026-12-31');
      await listen(page);
      if (old) await from2022(page);
      const notes = new Map<string, string[]>();
      await visit(page, async (what) => { notes.set(what, await look(page)); });
      expect(problems).toEqual([]);
      seen.push(notes);
      await page.close();
    }
    const [today, then] = seen as [Map<string, string[]>, Map<string, string[]>];
    expect(today.size).toBeGreaterThan(0);
    for (const [what, all] of today) {
      expect(all.length, what).toBeGreaterThan(10);
      expect(then.get(what), what).toEqual(all);
    }
  });
}

/** What is only for a page whose script never comes. An animation hides it at first, and ends by itself. */
const WITHOUT = { index: '#parts', song: '.step:not([data-step="first"])', forecast: '#no-game' };
const hiding = (page: Page, words: string) => page.locator(words).evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).animationName))]);

test('in a browser from 2022, too, the words for a page without its script do not come at once', async ({ context }) => {
  await Promise.all(Object.entries(WITHOUT).map(async ([name, words]) => {
    const page = await context.newPage();
    await from2022(page);
    await page.route('**/*.js', (route) => route.abort());
    await page.goto(`/${name}.html`);
    expect(await hiding(page, words), name).toEqual([name === 'forecast' ? 'appear' : 'unfold']);
    await expect(page.locator(words).last(), name).toBeVisible({ timeout: 10_000 });
  }));
});

test('where scripts are switched off those words are there at once', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const [name, words] of Object.entries(WITHOUT)) {
    await page.goto(`${baseURL}/${name}.html`);
    expect(await hiding(page, words), name).toEqual(['none']);
  }
  await context.close();
});
