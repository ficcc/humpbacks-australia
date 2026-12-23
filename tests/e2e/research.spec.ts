import { expect, test } from '@playwright/test';
import { onDay, openMap } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

test('the "right now" sentence leads to its research', async ({ page }) => {
  await openMap(page);
  await page.locator('#now-note a').click();
  const fact = page.locator('#fact-andrews-goff-2023');
  await expect(fact).toBeInViewport();
  expect(await fact.evaluate((el) => el.matches(':target')), 'the linked fact is marked').toBe(true);
  await expect(fact).toContainText('Peer-reviewed study');
  await expect(fact.getByRole('link')).toHaveAttribute('href', /^https:\/\/doi\.org\//);
});

test('facts say what kind of source they are, and when they were checked', async ({ page }) => {
  await page.goto('/research.html');
  const facts = page.locator('.fact');
  expect(await facts.count()).toBeGreaterThanOrEqual(10);
  await expect(facts.first()).toContainText('Preliminary');
  await expect(facts.first()).toContainText('has not been peer-reviewed');
  await expect(facts.first()).toContainText(/Checked \d+ December 2026/);
});

test('what we found ourselves is kept apart from the studies', async ({ page }) => {
  await page.goto('/research.html');
  const ours = page.locator('#ours');
  await expect(ours.getByRole('heading', { name: 'What we found ourselves' })).toBeVisible();
  await expect(ours.getByRole('heading', { level: 3 })).toHaveText(['Whales at Hervey Bay may keep their own calendar', 'The trip south from Hervey Bay']);
  await expect(ours).toContainText('Our own sums. Not checked by other scientists yet.');
  await expect(ours).toContainText('15 days');
  await expect(ours).toContainText('23 days');
  await expect(ours).toContainText('we could not see a clear difference');
  await expect(ours.getByRole('link')).toHaveAttribute('href', 'forecast.html#found');
  await expect(ours).not.toContainText('Peer-reviewed');
  await expect(page.locator('.fact', { hasText: 'Peer-reviewed study' }).first()).not.toContainText('Our own sums');
});

test('the sources say how fresh the data is and what was changed', async ({ page }) => {
  await page.goto('/research.html#sources');
  const sources = page.locator('#sources');
  await expect(sources.locator('#source-inat')).toContainText('Newest report 1 December 2026');
  await expect(sources.locator('#source-inat')).toContainText('Last updated 31 December 2026');
  await expect(sources.locator('#source-happywhale')).toContainText('Newest report 31 October 2026');
  await expect(sources).toContainText('rounded');
  await expect(sources).toContainText('contributors');
  await expect(sources.getByRole('link', { name: 'CC BY 4.0' }).first()).toBeVisible();
});

test('a link straight to the sources lands there, even after the page has filled in', async ({ page }) => {
  await page.goto('/research.html#sources');
  await expect(page.locator('#source-inat')).toContainText('Newest report');
  const top = await page.locator('#sources').evaluate((el) => el.getBoundingClientRect().top);
  expect(Math.abs(top)).toBeLessThan(400);
});

test('without sighting data the research and sources still show', async ({ page }) => {
  await page.route('**/data/**', (route) => route.abort());
  await page.goto('/research.html');
  await expect(page.locator('.fact').first()).toBeVisible();
  await expect(page.locator('#source-inat')).toBeVisible();
});

test('a link to a source still points at it after the numbers arrive', async ({ page }) => {
  await page.goto('/research.html#source-song');
  await expect(page.locator('#source-inat')).toContainText('Last checked');
  await expect(page.locator('#source-song')).toBeInViewport();
  expect(await page.evaluate(() => document.querySelector(':target')?.id)).toBe('source-song');
});
