import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { weekDays, type Locked, type Weeks } from '../../shared/forecast.ts';
import type { DataIndex, Sighting } from '../../shared/types.ts';

/** Sets the visitor's date, and serves only the data that existed on that date. */
export async function onDay(page: Page, day: string, opts: { lastSuccess?: string; published?: string; locked?: Locked } = {}): Promise<void> {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00+10:00`));
  await page.route('**/data/index.json', async (route) => {
    const index = JSON.parse(readFileSync('tests/fixtures/public/data/index.json', 'utf8')) as DataIndex;
    for (const s of Object.values(index.status.sources)) {
      s.lastSuccess = s.lastChecked = opts.lastSuccess ?? day;
      if (s.newestRecord > day) s.newestRecord = day;
    }
    // Happywhale last published in November 2026, as it really did, unless a test says otherwise.
    index.status.sources.happywhale!.published = opts.published ?? (day < '2026-11-16' ? day : '2026-11-16');
    await route.fulfill({ json: index });
  });
  await page.route('**/data/weeks.json', async (route) => {
    const weeks = JSON.parse(readFileSync('tests/fixtures/public/data/weeks.json', 'utf8')) as Weeks;
    const soFar = Object.entries(weeks).map(([place, years]) => [place, Object.fromEntries(Object.entries(years)
      .filter(([year]) => year <= day.slice(0, 4))
      .map(([year, row]) => [year, row.map((n, w) => (weekDays(Number(year), w).from <= day ? n : 0))]))]);
    await route.fulfill({ json: Object.fromEntries(soFar) as Weeks });
  });
  await page.route('**/forecasts*.json', (route) => route.fulfill({ json: opts.locked ?? {} }));
  await page.route('**/data/sightings/*.json', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)!;
    const all = JSON.parse(readFileSync(`tests/fixtures/public/data/sightings/${name}`, 'utf8')) as Sighting[];
    await route.fulfill({ json: all.filter((s) => s.date <= day) });
  });
}

/** Some phones and computers draw the same letters a little wider, which can need a line more. */
export const widerLetters = (page: Page) => page.addStyleTag({ content: '#tale *, #bar * { letter-spacing: .012em }' });

/** Opens the living map and waits for its reports. */
export async function openMap(page: Page): Promise<void> {
  await page.goto('/map.html');
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

export const marks = async (page: Page, kind: string): Promise<number> => Number(await page.locator('#map').getAttribute(`data-${kind}`));

/** Moves the time slider as a person dragging it would. */
export async function goToDay(page: Page, day: string): Promise<void> {
  await page.locator('#day').evaluate((el: HTMLInputElement, to) => {
    el.value = String(Math.round((Date.parse(to) - Date.parse(el.dataset.from!)) / 86_400_000));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, day);
}

export async function clickMap(page: Page, lon: number, lat: number): Promise<void> {
  const at = await page.locator('#map').evaluate((el: HTMLCanvasElement, [x, y]) => {
    const c = JSON.parse(el.dataset.camera!) as { lon: number; lat: number; scale: number; x: number; y: number };
    return { x: c.x + (x! - c.lon) * c.scale * 0.84, y: c.y - (y! - c.lat) * c.scale };
  }, [lon, lat]);
  await page.locator('#map').click({ position: at });
}

/** Opens the front page and waits for the 3D whale. */
export async function openWhale(page: Page): Promise<void> {
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'ready', { timeout: 25_000 });
  await expect(page.locator('#whale-sea')).toHaveAttribute('data-frames', /[1-9]/);
}

/** Opens the story and waits for its map, sea and games. */
export async function openStory(page: Page, hash = ''): Promise<void> {
  await page.goto(`/journey.html${hash}`);
  await expect(page.locator('#path')).toHaveAttribute('data-story', 'ready');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Scrolls to a moment of a part of the story: 0 where it starts to hold still, 1 where it lets go. */
export async function toPart(page: Page, id: string, p = 0): Promise<void> {
  await page.evaluate(async ([id, p]) => {
    const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
    const hold = part.querySelector<HTMLElement>('.hold, .view')!;
    scrollTo({ top: part.getBoundingClientRect().top + scrollY + (part.offsetHeight - hold.offsetHeight) * Number(p), behavior: 'instant' });
    for (let i = 0; i < 3; i++) await new Promise((r) => { requestAnimationFrame(r); });
    await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null)));
  }, [id, p] as const);
}
