import { expect, test, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });
const open = async (page: Page, hash: string) => {
  await page.goto(`/whale.html${hash}`);
  await expect(page.locator('#profile')).toHaveAttribute('data-ready', 'true');
};

test('a recognised whale has its own page, numbers and map', async ({ page }) => {
  await open(page, '#id=46009');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whale 46009');
  await expect(page).toHaveTitle(/Whale 46009/);
  const stats = page.locator('#stats');
  await expect(stats).toContainText('4 September 2000');
  await expect(stats).toContainText('24 June 2024');
  await expect(stats).toContainText('68° south');
  await expect(stats).toContainText('near Hervey Bay');
  await expect(page.locator('#lead')).toHaveText('Recognised on 6 days in 5 different years, and seen both off Australia and in Antarctic waters.');
  await expect(page.locator('#caveat')).toContainText("We don't know the route between these points.");
  await expect(page.locator('#caveat')).toContainText("places and dates in Happywhale's public records for the southern oceans");
  await expect(page.locator('#whale-map')).toHaveAttribute('data-lines', '0');
  await expect(page.locator('#whale-map')).toHaveAttribute('data-points', '4');
});

test('its sightings play in date order, and can be stepped by keyboard', async ({ page }) => {
  await open(page, '#id=46009');
  await expect(page.locator('#moment')).toContainText('Sighting 6 of 6: 24 June 2024');
  await page.locator('#at').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#moment')).toContainText('Sighting 1 of 6: 4 September 2000, near Hervey Bay.');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#moment')).toContainText('Sighting 4 of 6: 1 March 2010, in Antarctic waters. 8 years later.');
  await page.locator('#go').click();
  await expect(page.locator('#go')).toHaveText('Pause');
  await expect(page.locator('#moment')).toContainText('Sighting 5 of 6');
  await expect(page.locator('#go')).toHaveText('Play', { timeout: 8000 });
});

test('every date is listed with its place, licence and original', async ({ page }) => {
  await open(page, '#id=46009');
  const rows = page.locator('#dates li');
  await expect(rows).toHaveCount(6);
  await expect(rows.last()).toContainText('24 June 2024, off Victoria');
  await expect(rows.first().getByRole('link', { name: 'See it on Happywhale' })).toHaveAttribute('href', 'https://happywhale.com/encounter/1');
  await expect(rows.first().getByRole('link', { name: 'CC0' })).toBeVisible();
});

test('a tagged whale has its real path, labelled as past', async ({ page }) => {
  await open(page, '#tag=98129');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tagged whale 98129');
  await expect(page.locator('#lead')).toContainText('about 6,200 km in 106 days');
  await expect(page.locator('#caveat')).toContainText('A past journey, October 2010 to January 2011');
  await expect(page.locator('#whale-map')).toHaveAttribute('data-lines', '1');
  await page.locator('#at').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#moment')).toContainText('Day 0: 15 October 2010');
  await page.locator('#go').click();
  await expect.poll(async () => Number(await page.locator('#at').inputValue())).toBeGreaterThan(5);
  await page.locator('#go').click();
  await expect(page.locator('#go')).toHaveText('Play');
});

test('a whale seen once still has a page, without a pointless Play button', async ({ page }) => {
  await open(page, '#id=5');
  await expect(page.locator('#lead')).toHaveText('Recognised once so far.');
  await expect(page.locator('#go')).toBeHidden();
});

for (const hash of ['#id=999999', '#id=../../x', '#tag=1', '']) {
  test(`an unknown whale (${hash || 'no number'}) explains itself and offers a way on`, async ({ page }) => {
    await open(page, hash);
    await expect(page.locator('#profile')).toContainText(hash ? 'We have no records for that whale' : 'Choose a whale');
    await page.getByLabel('Happywhale number').fill('46009');
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whale 46009');
  });
}

test('a failed download is not called an unknown whale', async ({ page }) => {
  await page.route('**/data/whales/**', (route) => route.abort());
  await open(page, '#id=46009');
  await expect(page.locator('#profile')).toContainText('could not be loaded');
});

test('meet the whales: all fourteen tagged whales and the featured ones, and Back returns', async ({ page }) => {
  await page.goto('/index.html#whales');
  await page.locator('#whales').scrollIntoViewIfNeeded();
  await expect(page.locator('#whales a[href^="whale.html#tag="]')).toHaveCount(14);
  const featured = page.locator('#whales a[href="whale.html#id=46009"]');
  await expect(featured).toContainText('6 days in 5 years');
  await featured.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whale 46009');
  await page.goBack();
  await expect(page.locator('#whales')).toBeInViewport();
});

test('the page fits the screen', async ({ page }) => {
  for (const hash of ['#id=46009', '#tag=88741']) {
    await open(page, hash);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('a rough sighting on an exact spot keeps its own, looser place', async ({ page }) => {
  await page.goto('/whale.html#id=7105');
  await expect(page.locator('#moment')).toContainText('Sighting 2 of 2: 1 August 2021, off Queensland.');
  await page.locator('#profile input[type=range]').press('ArrowLeft');
  await expect(page.locator('#moment')).toContainText('Sighting 1 of 2: 1 August 2020, near Hervey Bay.');
});
