import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Encounter, Track } from '../../shared/types.ts';
import { gapText, stopsOf, trackSummary, whaleSummary } from '../../site/src/profile.ts';

const e = (date: string, lat: number, lon: number, accuracyM: number | null = 1000, id = date): Encounter => ({ id, date, lat, lon, accuracyM, blurred: false, licence: 'cc0' });
const history = [
  e('2000-09-04', -25, 153.1), e('2001-07-05', -28.6, 153.7), e('2001-08-30', -25.05, 153.1), e('2001-08-30', -25, 153.05, 1000, 'again'),
  e('2010-03-01', -68.1, 167.1), e('2024-06-24', -39.1, 146.3, 111319),
];

test('a summary counts days and years, not photos', () => {
  expect(whaleSummary(history)).toMatchObject({ first: '2000-09-04', last: '2024-06-24', days: 5, years: 4, reachedAntarctica: true, southmost: -68.1 });
  expect(whaleSummary(history).favourite).toEqual({ name: 'near Hervey Bay', days: 2 });
  expect(whaleSummary(history).farthestKm).toBeGreaterThan(4500);
  expect(whaleSummary(history).farthestKm).toBeLessThan(5200);
});

test('a whale seen once has no favourite place and no distance', () => {
  expect(whaleSummary([e('2020-08-01', -33.9, 151.3)])).toEqual({ first: '2020-08-01', last: '2020-08-01', days: 1, years: 1, reachedAntarctica: false, southmost: -33.9, favourite: null, farthestKm: 0 });
});

test('Antarctic waters start south of 55 degrees', () => {
  expect(whaleSummary([e('2020-01-01', -55, 150)]).reachedAntarctica).toBe(false);
  expect(whaleSummary([e('2020-01-01', -55.01, 150)]).reachedAntarctica).toBe(true);
});

test('places are numbered in the order of first visit, and return visits share a number', () => {
  const { stops, stopOf } = stopsOf(history);
  expect(stops.map((s) => `${s.n} ${s.name}`)).toEqual(['1 near Hervey Bay', '2 near Byron Bay', '3 in Antarctic waters', '4 off Victoria']);
  expect(stopOf).toEqual([0, 1, 0, 0, 2, 3]);
});

test('two far-apart places with the same loose name stay apart', () => {
  expect(stopsOf([e('2010-01-01', -65, 100), e('2011-01-01', -65, 170)]).stops).toHaveLength(2);
});

test('gaps are told in plain words', () => {
  expect(gapText('2001-08-30', '2001-08-30')).toBe('the same day');
  expect(gapText('2001-08-30', '2001-08-31')).toBe('1 day later');
  expect(gapText('2001-07-05', '2001-08-30')).toBe('56 days later');
  expect(gapText('2001-08-30', '2002-08-01')).toBe('11 months later');
  expect(gapText('2001-08-30', '2010-03-01')).toBe('8 years later');
  expect(gapText('2009-03-01', '2010-03-01')).toBe('1 year later');
});

test('every tagged whale has a complete summary of its own', () => {
  const tracks = JSON.parse(readFileSync('site/src/layers/tracks.json', 'utf8')) as Track[];
  const all = tracks.map((t) => ({ tag: t.tag, ...trackSummary(t) }));
  const whale = all.find((s) => s.tag === '98129')!;
  expect(whale).toMatchObject({ days: 106, startPlace: 'near Noosa', endPlace: 'in Antarctic waters' });
  expect(whale.km).toBeGreaterThan(5900);
  expect(whale.southmost).toBeLessThan(-65);
  for (const s of all) {
    expect(s.km, s.tag).toBeGreaterThan(100);
    expect(s.days, s.tag).toBeGreaterThan(20);
    expect(s.kmPerDay, s.tag).toBeLessThan(200);
  }
  expect(new Set(all.map((s) => Math.round(s.km))).size).toBe(14);
});

const files: Record<string, unknown> = {
  './data/index.json': { years: {}, status: { sources: { happywhale: {} } } },
  './data/whales/09.json': { 46009: history },
};
const asked: string[] = [];
beforeEach(() => {
  asked.length = 0;
  vi.resetModules();
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return files[url] ? Response.json(files[url]) : new Response('', { status: 404 }); });
});
afterEach(() => vi.unstubAllGlobals());

test('a whale is looked up in the file for the end of its number', async () => {
  const { loadWhale } = await import('../../site/src/data.ts');
  expect(await loadWhale('46009')).toHaveLength(6);
  expect(asked).toContain('./data/whales/09.json');
  expect(await loadWhale('99909')).toBeNull();
  expect(await loadWhale('7')).toBeNull();
  expect(asked).toContain('./data/whales/07.json');
  expect(await loadWhale('../index')).toBeNull();
});

test('rough and exact sightings at one place share a number, and the place is marked as rough', () => {
  const at = (id: string, date: string, accuracyM: number): Encounter => ({ id, date, lat: -25, lon: 153.1, accuracyM, blurred: false, licence: 'cc0' });
  const { stops, stopOf } = stopsOf([at('1', '2003-09-25', 100), at('2', '2004-09-25', 111319), at('3', '2005-09-25', 100)]);
  expect(stopOf).toEqual([0, 0, 0]);
  expect(stops).toHaveLength(1);
  expect(stops[0]).toMatchObject({ n: 1, accuracyM: 111319 });
});
