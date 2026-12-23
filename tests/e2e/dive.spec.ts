import { expect, test, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

const DEPTHS = ['size', 'breath', 'lunch', 'tails', 'song', 'up'] as const;
/** Scrolls to a depth, a fraction of the way through its stretch. */
async function goTo(page: Page, id: string, f = id === 'up' ? 0.55 : 0.2): Promise<void> {
  await page.evaluate(([id, f]) => {
    const s = document.getElementById(id as string)!;
    scrollTo({ top: s.getBoundingClientRect().top + scrollY + (f as number) * s.offsetHeight, behavior: 'instant' });
  }, [id, f] as const);
  await expect(page.locator(`#${id}`)).not.toHaveClass(/off/);
  // The words slide in. However slow the computer, wait until they have stopped.
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise((r) => { requestAnimationFrame(r); });
    await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null)));
  });
}
async function open(page: Page): Promise<void> {
  await page.goto('/journey.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  // Words move a little when their lettering arrives.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
/** How far the page sticks out past the screen. A phone zooms out to fit, so innerWidth would hide it. */
const tooWide = (page: Page) => page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width);
const setPull = (page: Page, to: number) => page.locator('#pull').evaluate((el: HTMLInputElement, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, to);
/** Draws a loop round the middle of the pad, as a finger or mouse would. */
async function drawRing(page: Page, { size = 0.85, turn = 1, steps = 36 } = {}): Promise<void> {
  const box = (await page.locator('#pad').boundingBox())!;
  const [cx, cy, r] = [box.x + box.width / 2, box.y + box.height / 2, (box.width / 2) * size];
  await page.mouse.move(cx + r, cy);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(cx + r * Math.cos((i / steps) * turn * 2 * Math.PI), cy + r * Math.sin((i / steps) * turn * 2 * Math.PI));
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

test('every depth can be scrolled past untouched, one scene at a time, down to the doors', async ({ page }) => {
  await open(page);
  for (const id of DEPTHS) {
    await goTo(page, id);
    await expect(page.locator(`#${id} h2`)).toBeInViewport();
    expect(await page.locator('.depth:not(.off)').count(), id).toBe(1);
  }
  await expect(page.locator('#doors').getByRole('link')).toHaveCount(3);
});

test('how do we know: every depth opens its sources without leaving the page', async ({ page, isMobile }) => {
  await open(page);
  for (const id of DEPTHS.slice(0, 5)) {
    await goTo(page, id);
    await page.locator(`#${id} summary`).click();
    const links = page.locator(`#${id} .why a`);
    await expect(links.first()).toBeInViewport();
    for (const link of await links.all()) expect(await link.getAttribute('href')).toMatch(/^https:\/\//);
    const fits = await page.locator(`#${id} .why > div`).evaluate((el) => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; });
    expect(fits, id).toBe(true);
    if (!isMobile) {
      const covered = await page.locator(`#${id}`).evaluate((s) => { const p = s.querySelector('.why > div')!.getBoundingClientRect(); return [...s.querySelectorAll('.do button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width > 0 && q.left < p.right && q.right > p.left && q.top < p.bottom && q.bottom > p.top; }).map((b) => b.id || b.textContent); });
      expect(covered, id).toEqual([]);
    }
    await page.locator(`#${id} summary`).click();
  }
});

test('the rope: pulled by hand and by keyboard, and measured three ways', async ({ page }) => {
  await open(page);
  await goTo(page, 'size');
  const box = (await page.locator('#pull').boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 22, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, y, { steps: 6 });
  await expect(page.locator('#count')).toHaveText('5 children…');
  await page.mouse.move(box.x + 4, y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('#count')).toHaveText('Almost 11 children, nose to tail!');
  await page.getByRole('button', { name: 'Cars' }).click();
  await expect(page.locator('#count')).toHaveText('3 cars, and a bit more!');
  await page.getByRole('button', { name: 'Buses' }).click();
  await expect(page.locator('#count')).toHaveText('Longer than a whole bus!');
  await setPull(page, 0);
  await page.locator('#pull').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#pull')).toHaveValue('4');
  await expect(page.locator('#pull')).toHaveAttribute('aria-valuetext', 'Not one bus yet…');
});

test('the rope is exactly as long as the whale', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const gaps = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#size .spot canvas')!;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let [left, right] = [canvas.width, 0];
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 60) { const x = ((i - 3) / 4) % canvas.width; left = Math.min(left, x); right = Math.max(right, x); }
    const box = canvas.getBoundingClientRect();
    const rope = document.querySelector('#pull')!.getBoundingClientRect();
    const k = box.width / canvas.width;
    return [box.left + left * k - (rope.left + 22), rope.right - 22 - (box.left + right * k)].map((g) => Math.abs(g) / box.width);
  });
  expect(Math.max(...gaps)).toBeLessThan(0.02);
});

test('the breaths: six taps give an answer, hurried taps are sent back', async ({ page }) => {
  await open(page);
  await goTo(page, 'breath');
  const lungs = page.locator('#lungs');
  await lungs.evaluate((el) => { for (let i = 0; i < 6; i++) (el as HTMLElement).click(); });
  await expect(page.locator('#breaths')).toContainText('very fast');
  await expect(lungs).toHaveText('Try again');
  // Still mashing: the advice has to stay long enough to read.
  await lungs.evaluate((el) => { for (let i = 0; i < 4; i++) (el as HTMLElement).click(); });
  await expect(page.locator('#breaths')).toContainText('very fast');
  await page.waitForTimeout(1100);
  for (let i = 0; i < 6; i++) { await lungs.press('Enter'); await page.waitForTimeout(1260); }
  await expect(page.locator('#breaths')).toHaveText(/^You would take about \d{3} breaths\. In that time, a diving whale takes none\.$/);
});

test('lunch: a ring drawn by hand is answered, and there is always more krill', async ({ page }) => {
  await open(page);
  await goTo(page, 'lunch');
  await drawRing(page);
  await expect(page.locator('#eaten')).toHaveText('Here it comes…');
  await expect(page.locator('#eaten')).toContainText('Gulp!');
  await page.locator('#more-krill').click();
  await expect(page.locator('#eaten')).toHaveText('');
  await expect(page.locator('#blow')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#eaten')).toContainText('Gulp!');
});

test('lunch: an open ring says what to do, and the next try still works', async ({ page }) => {
  await open(page);
  await goTo(page, 'lunch');
  await drawRing(page, { turn: 0.6 });
  await expect(page.locator('#eaten')).toHaveText('Join the ends to close your ring.');
  await drawRing(page);
  await expect(page.locator('#eaten')).toContainText('Gulp!');
});

test('lunch: rings still close on a slow device, and for a fast finger', async ({ page }) => {
  // About ten frames a second.
  await page.addInitScript(() => { window.requestAnimationFrame = (then) => window.setTimeout(() => then(performance.now()), 100); });
  await open(page);
  await goTo(page, 'lunch');
  await page.locator('#blow').click();
  await expect(page.locator('#eaten')).toContainText('Gulp!', { timeout: 12_000 });
  await page.locator('#more-krill').click();
  // Few points, and none of them near where the ring began.
  await drawRing(page, { steps: 9, turn: 1.06 });
  await expect(page.locator('#eaten')).toHaveText('Here it comes…');
});

test('lunch: on a phone the pad draws, and the space beside it scrolls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await open(page);
  await goTo(page, 'lunch', 0.1);
  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id?: number }[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  const box = (await page.locator('#pad').boundingBox())!;
  const at = () => page.evaluate(() => scrollY);
  const start = await at();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await send('touchStart', [{ x, y: y + 80, id: 1 }]);
  for (let d = 20; d <= 160; d += 20) await send('touchMove', [{ x, y: y + 80 - d, id: 1 }]);
  // A second finger joins, then both leave.
  await send('touchMove', [{ x, y: y - 80, id: 1 }, { x: x + 40, y, id: 2 }]);
  await send('touchEnd', []);
  expect(await at()).toBe(start);
  await expect(page.locator('#eaten')).toHaveText('Join the ends to close your ring.');
  expect(box.x, 'room for a thumb beside the pad').toBeGreaterThan(24);
  await send('touchStart', [{ x: 12, y: y + 80 }]);
  for (let d = 20; d <= 160; d += 20) await send('touchMove', [{ x: 12, y: y + 80 - d }]);
  await send('touchEnd', []);
  await expect.poll(at).toBeGreaterThan(start + 50);
});

test('tails: a wrong pick is gentle, three rounds can be won, and playing again deals new tails', async ({ page }) => {
  await open(page);
  await goTo(page, 'tails');
  const verdict = page.locator('#verdict');
  const first = await page.locator('#target').getAttribute('aria-label');
  for (let round = 0; round < 3; round++) {
    const words = (await page.locator('#target').getAttribute('aria-label'))!.replace('The tail you saw. ', '');
    if (round === 0) {
      const wrong = page.locator('#picks button').filter({ hasNot: page.locator('x') }).nth(0);
      expect(await wrong.getAttribute('aria-label')).not.toContain(words);
      await wrong.click();
      await expect(verdict).toHaveText('Not that one. Look at the pattern again.');
      await expect(page.locator('#next-tail')).toBeHidden();
    }
    await page.locator(`#picks button[aria-label$="${words}"]`).click();
    await expect(verdict).toHaveText(round < 2 ? 'Yes! Same whale.' : 'You found all three!');
    await page.locator('#next-tail').click();
    await expect(page.locator('#picks button').first()).toBeFocused();
  }
  expect(await page.locator('#target').getAttribute('aria-label')).not.toBe(first);
});

test('the song waits to be asked, can be stopped, and stops when its depth is left', async ({ page }) => {
  const heard: string[] = [];
  page.on('request', (r) => { if (r.url().includes('.mp3')) heard.push(r.url()); });
  await page.addInitScript(() => {
    const made: HTMLAudioElement[] = [];
    const Real = window.Audio;
    window.Audio = class extends Real { constructor(src?: string) { super(src); made.push(this); } } as typeof Audio;
    Object.assign(window, { playing: () => made.filter((a) => !a.paused).length });
  });
  const playing = () => page.evaluate(() => (window as unknown as { playing(): number }).playing());
  await open(page);
  for (const id of DEPTHS) await goTo(page, id);
  expect(heard).toEqual([]);
  await goTo(page, 'song');
  const sing = page.locator('#sing');
  await sing.click();
  await expect(sing).toHaveText('Stop');
  await expect.poll(playing).toBe(1);
  await sing.click();
  await expect(sing).toHaveText('Play the song');
  expect(await playing()).toBe(0);
  await sing.click();
  await expect.poll(playing).toBe(1);
  await goTo(page, 'up');
  expect(await playing()).toBe(0);
  await expect(sing).toHaveText('Play the song');
  expect(new Set(heard).size).toBe(1);
});

test('the song stops when the tab is hidden, or when something else pauses it', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.Audio;
    window.Audio = class extends Real { constructor(src?: string) { super(src); Object.assign(window, { song: this }); } } as typeof Audio;
  });
  await open(page);
  await goTo(page, 'song');
  const sing = page.locator('#sing');
  const paused = () => page.evaluate(() => (window as unknown as { song: HTMLAudioElement }).song.paused);
  await sing.click();
  await expect.poll(paused).toBe(false);
  await page.evaluate(() => (window as unknown as { song: HTMLAudioElement }).song.pause());
  await expect(sing).toHaveText('Play the song');
  await sing.click();
  await expect.poll(paused).toBe(false);
  // Zooming in with two fingers makes some phones report a narrower window. That must not get in the way.
  await page.evaluate(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => 250 });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(sing).toHaveText('Play the song');
  expect(await paused()).toBe(true);
  await page.evaluate(() => { Reflect.deleteProperty(document, 'hidden'); document.dispatchEvent(new Event('visibilitychange')); });
  await goTo(page, 'up');
  await expect(page.locator('#up-title')).toBeInViewport();
});

test('coming back from another window does not lose your place', async ({ page }) => {
  await open(page);
  await goTo(page, 'breath');
  await page.locator('#lungs').focus();
  await goTo(page, 'song');
  const was = await page.evaluate(() => scrollY);
  // What a browser sends when its window is left and returned to.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    document.getElementById('lungs')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(was);
});

test('if the games cannot be loaded, the words stay and the page says so', async ({ page }) => {
  await page.route('**/assets/dive-*.js', (route) => route.abort());
  await page.goto('/journey.html');
  await expect(page.locator('#broken')).toHaveText('The games did not load. Reload the page to play.');
  for (const id of ['#lungs', '#pull', '#sing', '#blow']) await expect(page.locator(id)).toBeHidden();
  for (const id of DEPTHS) await expect(page.locator(`#${id} h2`)).toBeVisible();
});

test('a song that cannot be loaded says so, and can be tried again', async ({ page }) => {
  await page.route('**/*.mp3', (route) => route.abort());
  await open(page);
  await goTo(page, 'song');
  await page.locator('#sing').click();
  await expect(page.locator('#song-problem')).toContainText('could not be played');
  await expect(page.locator('#sing')).toHaveText('Play the song');
  await page.unroute('**/*.mp3');
  await page.locator('#sing').click();
  await expect(page.locator('#sing')).toHaveText('Stop');
  await page.waitForTimeout(400);
  await expect(page.locator('#song-problem')).toBeHidden();
});

test('the doors say what is happening now, and open', async ({ page, baseURL }) => {
  await open(page);
  for (const [name, path] of [['Live map', 'map.html'], ['Meet the whales', 'whales.html'], ['What scientists know', 'research.html']] as const) {
    await goTo(page, 'up');
    const door = page.locator('#doors').getByRole('link', { name });
    if (name === 'Live map') await expect(door).toContainText('East coast whales are probably swimming south.A general pattern from research, not live tracking.');
    await door.click();
    await expect(page).toHaveURL(`${baseURL}/${path}`);
    await page.goto('/journey.html');
    await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  }
});

const SIZES = [[1280, 800], [1920, 1080], [1366, 640], [768, 1024], [375, 812], [360, 620], [320, 640]] as const;
for (const [width, height] of SIZES) {
  test(`at ${width} by ${height} nothing overlaps, sticks out or is hard to read`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await open(page);
    expect(await page.locator('#dive').evaluate((el) => el.classList.contains('deep'))).toBe(true);
    // The longest answer each activity can give, so there is room for all of them.
    await page.evaluate(() => {
      for (const [id, words] of [['count', 'Almost 11 children, nose to tail!'], ['breaths', 'You would take about 290 breaths. In that time, a diving whale takes none.'], ['eaten', 'Good ring! Now make a bigger one.'], ['verdict', 'Not that one. Look at the pattern again.']] as const) document.getElementById(id)!.textContent = words;
      document.getElementById('more-krill')!.hidden = false;
    });
    for (const id of DEPTHS) {
      await goTo(page, id);
      const problems = await page.evaluate((id) => {
        const found: string[] = [];
        const section = document.getElementById(id)!;
        const seen = (el: Element) => { const s = getComputedStyle(el); return el.getClientRects().length > 0 && s.visibility !== 'hidden'; };
        const parts = [...section.querySelectorAll('h2, .say > p, summary, button, #pull, #pad, #target, #count, .do > p, #seen > p, #doors > a, #menu'), document.getElementById('all-games')!].filter(seen).filter((el) => el.textContent !== '' || !el.matches('p'));
        const box = (el: Element) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        const name = (el: Element) => el.id || `${el.tagName} ${el.textContent!.slice(0, 20)}`;
        for (const [i, a] of parts.entries()) {
          const A = box(a);
          const spare = a.id === 'pull' ? 24 : 1;
          if (A.l < -spare || A.r > innerWidth + spare || A.t < -1 || A.b > innerHeight + 1) found.push(`${name(a)} sticks out`);
          for (const b of parts.slice(i + 1)) {
            if (a.contains(b) || b.contains(a)) continue;
            const B = box(b);
            if (Math.min(A.r, B.r) - Math.max(A.l, B.l) > 2 && Math.min(A.b, B.b) - Math.max(A.t, B.t) > 2) found.push(`${name(a)} overlaps ${name(b)}`);
          }
        }
        // The real pixels of the sea behind the words.
        const sea = document.querySelector<HTMLCanvasElement>('#sea')!;
        const ctx = sea.getContext('2d')!;
        const k = sea.width / sea.clientWidth;
        const lin = [0, 1, 2].map(() => (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })[0]!;
        for (const el of section.querySelectorAll('h2, .say > p, summary, .do > p, #seen > p, #menu a')) {
          if (!seen(el) || el.textContent === '') continue;
          const range = document.createRange();
          range.selectNodeContents(el);
          const [r, g, b] = getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number);
          const text = 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
          let low = 99;
          for (const line of range.getClientRects()) {
            if (line.width < 2) continue;
            const { data } = ctx.getImageData(line.left * k, line.top * k, line.width * k, line.height * k);
            const ratios: number[] = [];
            for (let p = 0; p < data.length; p += 28) { const back = 0.2126 * lin(data[p]!) + 0.7152 * lin(data[p + 1]!) + 0.0722 * lin(data[p + 2]!); ratios.push((Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)); }
            // Drifting specks are allowed: judge by all but the worst one percent.
            ratios.sort((x, y) => x - y);
            low = Math.min(low, ratios[Math.floor(ratios.length * 0.01)]!);
          }
          if (low < (el.matches('h2') ? 3 : 4.5)) found.push(`${name(el)} contrast ${low.toFixed(2)}`);
        }
        return found;
      }, id);
      expect(problems, id).toEqual([]);
    }
    // A right answer brings a button with it.
    await goTo(page, 'tails');
    const crowded = await page.evaluate(() => {
      document.getElementById('verdict')!.textContent = 'You found all three!';
      const next = document.getElementById('next-tail')!;
      next.textContent = 'Play again';
      next.hidden = false;
      const boxes = ['target', 'verdict', 'next-tail', 'picks'].map((id) => document.getElementById(id)!.getBoundingClientRect());
      return boxes.some((a, i) => a.bottom > innerHeight + 1 || boxes.slice(i + 1).some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2));
    });
    expect(crowded, 'tails, after a right answer').toBe(false);
    expect(await tooWide(page)).toBeLessThanOrEqual(0);
  });
}

test('a window that gets too short changes to ordinary blocks', async ({ page }) => {
  await open(page);
  await goTo(page, 'tails');
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 430 });
  await expect(page.locator('#dive')).not.toHaveClass(/deep/);
  await page.waitForTimeout(300);
  await expect(page.locator('#tails h2')).toBeInViewport();
});

test('turning the phone keeps the same depth', async ({ page }) => {
  await open(page);
  await goTo(page, 'tails');
  const { width, height } = page.viewportSize()!;
  const turn = async (steps: [number, number][]) => {
    for (const [w, h] of steps) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); }
    await page.waitForTimeout(300);
    await expect(page.locator('#tails h2'), JSON.stringify(steps)).toBeInViewport();
  };
  const [wide, low] = [Math.max(height, 610), Math.max(width, 380)];
  await turn([[wide, low]]);
  await turn([[width, height]]);
  // Some phones report the new height before the new width.
  await turn([[width, low], [wide, low]]);
  await turn([[wide, height], [width, height]]);
});

test('on a short screen each depth is an ordinary block, and the games work', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await open(page);
  await expect(page.locator('#dive')).not.toHaveClass(/deep/);
  const clipped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.view')].filter((v) => v.scrollHeight > v.clientHeight + 2).map((v) => v.parentElement!.id));
  expect(clipped).toEqual([]);
  await page.locator('#pad').scrollIntoViewIfNeeded();
  await page.locator('#blow').click();
  await expect(page.locator('#eaten')).toContainText('Gulp!');
  expect(await tooWide(page)).toBeLessThanOrEqual(0);
});

test('with less motion nothing moves by itself, and every activity still works', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('#dive')).not.toHaveClass(/deep/);
  await page.locator('#lunch').scrollIntoViewIfNeeded();
  // The whole screen, because a picture of one tall part resizes the window, and the button that stays put moves.
  const shot = async () => (await page.screenshot()).toString('base64');
  for (const id of ['#size .spot', '#lunch .view', '#song .view', '#up .view']) {
    await page.locator(id).scrollIntoViewIfNeeded();
    // A slow computer may still be painting. Once it has, two pictures in a row are the same, which nothing moving could be.
    await expect.poll(async () => { const before = await shot(); await page.waitForTimeout(300); return (await shot()) === before; }, { message: id }).toBe(true);
  }
  expect(await page.locator('#sea').getAttribute('data-frames')).toBeNull();
  expect(await tooWide(page), 'nothing sticks out sideways').toBeLessThanOrEqual(0);
  await setPull(page, 100);
  await expect(page.locator('#count')).toHaveText('Almost 11 children, nose to tail!');
  await page.locator('#blow').click();
  await expect(page.locator('#eaten')).toContainText('Gulp!');
  await page.locator('#more-krill').click();
  await page.locator('#pad').scrollIntoViewIfNeeded();
  await drawRing(page);
  await expect(page.locator('#eaten')).toContainText('Gulp!');
  await page.locator('#sing').click();
  await expect(page.locator('#sing')).toHaveText('Stop');
});

test('the sea rests when it is out of sight', async ({ page }) => {
  await open(page);
  const frames = async () => Number((await page.locator('#sea').getAttribute('data-frames')) ?? 0);
  expect(await frames()).toBe(0);
  await goTo(page, 'breath');
  expect(await frames()).toBeGreaterThan(5);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(100);
  const rested = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBe(rested);
});

test('by keyboard, every control that gets focus is on show', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await page.goto('/journey.html#dive');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await page.locator('#size summary').focus();
  const visited = new Set<string>();
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(60);
    const now = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const box = el.getBoundingClientRect();
      const depth = el.closest('.depth');
      return { depth: depth?.id ?? '', name: el.id || el.textContent!, shown: !depth?.classList.contains('off') && box.top >= -1 && box.bottom <= innerHeight + 1 };
    });
    if (!now.depth) break;
    expect(now.shown, `${now.depth}: ${now.name}`).toBe(true);
    visited.add(now.depth);
    await page.keyboard.press('Tab');
  }
  expect([...visited]).toEqual([...DEPTHS]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the words of every depth and the way to the other pages are still there', async ({ page }) => {
    await page.goto('/journey.html');
    for (const id of DEPTHS) await expect(page.locator(`#${id} h2`)).toBeVisible();
    await expect(page.locator('#doors a')).toHaveCount(3);
    for (const id of ['#sing', '#pull', '#lungs', '#blow', '#seen', '#picks', '[data-unit=car]']) await expect(page.locator(id), id).toBeHidden();
  });
});
