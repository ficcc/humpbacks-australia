import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { runCollector } from '../../collector/run.ts';
import type { Weeks } from '../../shared/forecast.ts';
import type { DataIndex, Sighting, Status } from '../../shared/types.ts';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'collect-')); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const dataDir = () => join(dir, 'data');
const statusFile = () => join(dir, 'status.json');
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const status = () => read<Status>(statusFile());
const sightings = (year: number) => read<Sighting[]>(join(dataDir(), 'sightings', `${year}.json`));

interface World { inat?: number | 'down'; happy?: number | 'down'; published?: string; misplaced?: number }
function world({ inat = 10, happy = 10, published = '2026-11-16', misplaced = 0 }: World) {
  const asked = { inat: 0, happy: 0 };
  const get = async (url: string) => {
    if (url.includes('inaturalist')) {
      asked.inat++;
      if (inat === 'down') throw new Error('api.inaturalist.org answered 500');
      return { results: Array.from({ length: inat }, (_, i) => ({ id: i + 1, observed_on: '2026-07-01', license_code: 'cc0', location: i < misplaced ? '50,153' : '-25,153', public_positional_accuracy: 5 })) };
    }
    if (happy === 'down') throw new Error('api.gbif.org answered 500');
    if (url.includes('/dataset/')) return { pubDate: `${published}T00:00:00` };
    asked.happy++;
    const here = url.includes('519461fd');
    if (url.includes('facet=year')) return { results: [], facets: [{ counts: here ? [{ name: '2025', count: happy }] : [] }] };
    return { endOfRecords: true, results: Array.from({ length: happy }, (_, i) => ({
      occurrenceID: String(i), organismID: `https://happywhale.com/individual/${100 + i}`, eventDate: '2025-08-01', decimalLatitude: -25, decimalLongitude: 153,
      countryCode: 'AU', license: 'http://creativecommons.org/publicdomain/zero/1.0/' })) };
  };
  return { get, asked };
}
const run = (w: ReturnType<typeof world>, now = '2026-12-01T18:17:00Z') => runCollector({ get: w.get, dataDir: dataDir(), statusFile: statusFile(), now: new Date(now), log: () => {} });

test('stores sightings by year, whales by the end of their number, and an index', async () => {
  expect(await run(world({}))).toEqual({ failed: [] });
  expect(sightings(2026)).toHaveLength(10);
  expect(sightings(2025)).toHaveLength(10);
  expect(Object.keys(read<object>(join(dataDir(), 'whales', '05.json')))).toEqual(['105']);
  const index = read<DataIndex>(join(dataDir(), 'index.json'));
  expect(index.years).toEqual({ 2025: 10, 2026: 10 });
  expect(index.status).toEqual(status());
  expect(status().sources.inat).toEqual({ lastChecked: '2026-12-02', lastSuccess: '2026-12-02', fetchedAt: '2026-12-02', newestRecord: '2026-07-01', count: 10 });
  expect(status().sources.happywhale).toMatchObject({ count: 10, whales: 10, published: '2026-11-16,2026-11-16,2026-11-16' });
});

const reportsNear = (year: number) => read<Weeks>(join(dataDir(), 'weeks.json'))['hervey-bay'][year]!.reduce((a, b) => a + b);

test('the run writes the weeks beside the sightings', async () => {
  await run(world({}));
  const weeks = read<Weeks>(join(dataDir(), 'weeks.json'));
  expect(Object.keys(weeks.eden)).toEqual(Array.from({ length: 14 }, (_, i) => String(2013 + i)));
  expect(weeks['hervey-bay'][2026]![8]).toBe(10);
  expect([reportsNear(2025), reportsNear(2026)]).toEqual([10, 10]);
});

test('when a source fails, its last good reports still count', async () => {
  await run(world({}));
  await run(world({ inat: 'down', published: '2026-12-10', happy: 12 }), '2026-12-11T18:17:00Z');
  expect([reportsNear(2025), reportsNear(2026)]).toEqual([12, 10]);
});

test('a failing source keeps its last good records while the other updates', async () => {
  await run(world({}));
  expect(await run(world({ inat: 'down', published: '2026-12-10', happy: 12 }), '2026-12-11T18:17:00Z')).toEqual({ failed: ['inat'] });
  expect(sightings(2026)).toHaveLength(10);
  expect(sightings(2025)).toHaveLength(12);
  expect(status().sources.inat).toMatchObject({ lastChecked: '2026-12-12', lastSuccess: '2026-12-02' });
  expect(status().sources.happywhale).toMatchObject({ lastSuccess: '2026-12-12', count: 12 });
});

test('a sudden fall in records counts as a failure', async () => {
  await run(world({ inat: 100 }));
  expect(await run(world({ inat: 50 }), '2026-12-03T18:17:00Z')).toEqual({ failed: ['inat'] });
  expect(sightings(2026)).toHaveLength(100);
});

test('Happywhale is not fetched again until it changes or 30 days pass', async () => {
  await run(world({}));
  const same = world({});
  await run(same, '2026-12-20T18:17:00Z');
  expect(same.asked.happy).toBe(0);
  expect(status().sources.happywhale).toMatchObject({ lastChecked: '2026-12-21', lastSuccess: '2026-12-21', fetchedAt: '2026-12-02' });
  expect(sightings(2025)).toHaveLength(10);
  const month = world({});
  await run(month, '2027-01-01T18:17:00Z');
  expect(month.asked.happy).toBeGreaterThan(0);
  const changed = world({ published: '2027-01-02' });
  await run(changed, '2027-01-03T18:17:00Z');
  expect(changed.asked.happy).toBeGreaterThan(0);
});

test('a first run with one source down stores the other', async () => {
  expect(await run(world({ happy: 'down' }))).toEqual({ failed: ['happywhale'] });
  expect(sightings(2026)).toHaveLength(10);
  expect(status().sources).not.toHaveProperty('happywhale');
});

test('a first run with everything down stores nothing and says so', async () => {
  await expect(run(world({ inat: 'down', happy: 'down' }))).rejects.toThrow('no source could be collected');
  expect(existsSync(dataDir())).toBe(false);
});

test('stops without writing when the stored data has gone missing', async () => {
  await run(world({}));
  const before = readFileSync(statusFile(), 'utf8');
  rmSync(dataDir(), { recursive: true });
  await expect(run(world({}))).rejects.toThrow('stored data is missing');
  expect(readFileSync(statusFile(), 'utf8')).toBe(before);
  expect(existsSync(dataDir())).toBe(false);
});

test('leaves no temporary folders behind, and removes files that are no longer needed', async () => {
  await run(world({}));
  writeFileSync(join(dataDir(), 'sightings', '1999.json'), '[]');
  await run(world({}));
  expect(readdirSync(dir).sort()).toEqual(['data', 'status.json']);
  expect(existsSync(join(dataDir(), 'sightings', '1999.json'))).toBe(false);
});

test('recovers from a first run without Happywhale, even though git does not keep empty folders', async () => {
  await run(world({ happy: 'down' }));
  rmSync(join(dataDir(), 'whales'), { recursive: true });
  expect(await run(world({}), '2026-12-02T18:17:00Z')).toEqual({ failed: [] });
  expect(status().sources.happywhale).toMatchObject({ count: 10, whales: 10 });
});

test('a source that takes too long fails alone, and the other is still stored', async () => {
  let minutes = 0;
  const w = world({});
  const get = async (url: string) => { if (url.includes('gbif')) minutes += 15; return w.get(url); };
  const result = await runCollector({ get, dataDir: dataDir(), statusFile: statusFile(), now: new Date('2026-12-01T18:17:00Z'), log: () => {}, clock: () => minutes * 60_000 });
  expect(result).toEqual({ failed: ['happywhale'] });
  expect(sightings(2026)).toHaveLength(10);
  expect(minutes).toBeLessThan(60);
});

test('a few records in impossible places are left out; many mean something is wrong', async () => {
  expect(await run(world({ inat: 150, misplaced: 1 }))).toEqual({ failed: [] });
  expect(sightings(2026)).toHaveLength(149);
  expect(await run(world({ inat: 150, misplaced: 2 }), '2026-12-03T18:17:00Z')).toEqual({ failed: ['inat'] });
  expect(sightings(2026)).toHaveLength(149);
});
