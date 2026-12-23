import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { DataIndex, Sighting } from '../../shared/types.ts';

/** Sets the visitor's date, and serves only the data that existed on that date. */
export async function onDay(page: Page, day: string, opts: { lastSuccess?: string } = {}): Promise<void> {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00+10:00`));
  await page.route('**/data/index.json', async (route) => {
    const index = JSON.parse(readFileSync('tests/fixtures/public/data/index.json', 'utf8')) as DataIndex;
    for (const s of Object.values(index.status.sources)) {
      s.lastSuccess = s.lastChecked = opts.lastSuccess ?? day;
      if (s.newestRecord > day) s.newestRecord = day;
    }
    await route.fulfill({ json: index });
  });
  await page.route('**/data/sightings/*.json', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)!;
    const all = JSON.parse(readFileSync(`tests/fixtures/public/data/sightings/${name}`, 'utf8')) as Sighting[];
    await route.fulfill({ json: all.filter((s) => s.date <= day) });
  });
}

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
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'ready', { timeout: 15_000 });
  await expect(page.locator('#whale-sea')).toHaveAttribute('data-frames', /[1-9]/);
}
