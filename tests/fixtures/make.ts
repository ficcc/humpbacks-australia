/** Builds small, made-up data for the browser tests. */
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { addDays } from '../../shared/dates.ts';
import { PLACE_IDS, WEEKS, type PlaceId } from '../../shared/forecast.ts';
import type { DataIndex, Encounter, Sighting } from '../../shared/types.ts';

const out = 'tests/fixtures/public/data';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/sightings`, { recursive: true });
mkdirSync(`${out}/whales`, { recursive: true });
const write = (path: string, value: unknown) => writeFileSync(`${out}/${path}`, JSON.stringify(value));
copyFileSync('site/public/icon.svg', 'tests/fixtures/public/icon.svg');

const sightings: Sighting[] = [];
let id = 1;
const add = (over: Partial<Sighting>) => sightings.push({ source: 'inat', id: String(id++), date: '2026-07-01', lat: -25, lon: 153.1, accuracyM: 100, blurred: false, licence: 'cc-by-nc', ...over });
for (const year of [2025, 2026]) {
  for (let day = `${year}-05-20`; day <= `${year}-10-31`; day = addDays(day, 1)) {
    add({ date: day, lat: -33.9, lon: 151.3 });
    add({ date: day, lat: -32, lon: 115.6, source: 'happywhale', licence: 'cc0', whale: '46009' });
  }
}
for (let i = 0; i < 300; i++) add({ date: '2026-07-20' });
add({ date: '2026-08-10', lat: -20, lon: 149, accuracyM: 111319, source: 'happywhale', licence: 'cc0' });
for (let i = 0; i < 30; i++) add({ date: '2026-11-10', lat: -25, lon: 153.1, accuracyM: 111319 });
add({ date: '2026-11-10', lat: -25.1, lon: 153.1 });
add({ date: '2026-12-01', lat: -41.87, lon: 148.3 });
for (let i = 0; i < 99; i++) add({ date: '2019-07-01' });
for (let i = 0; i < 100; i++) add({ date: '2020-07-01' });

const years: DataIndex['years'] = {};
for (const s of sightings) years[s.date.slice(0, 4)] = (years[s.date.slice(0, 4)] ?? 0) + 1;
for (const year of Object.keys(years)) write(`sightings/${year}.json`, sightings.filter((s) => s.date.startsWith(year)));
const source = { lastChecked: '2026-12-01', lastSuccess: '2026-12-01', fetchedAt: '2026-12-01', count: 500 };
write('index.json', { years, status: { sources: { inat: { ...source, newestRecord: '2026-12-01' }, happywhale: { ...source, newestRecord: '2026-10-31', whales: 3 } } } } satisfies DataIndex);

// The forecast's weeks are made up on their own, so the reports above stay as the map's tests need them.
const SEASON: Record<PlaceId, [first: number, last: number]> = { 'hervey-bay': [8, 22], 'gold-coast': [6, 24], sydney: [4, 26], eden: [14, 26], ningaloo: [10, 20] };
/** Hervey Bay started late and ran late in 2023 and 2027, so the forecast is wrong there for a few weeks. */
const ODD: Record<number, [number, number]> = { 2023: [9, 24], 2027: [9, 23] };
write('weeks.json', Object.fromEntries(PLACE_IDS.map((place) => [place, Object.fromEntries(Array.from({ length: 16 }, (_, i) => 2013 + i).map((year) => {
  const [first, last] = (place === 'hervey-bay' && ODD[year]) || SEASON[place];
  return [year, Array.from({ length: WEEKS }, (_, w) => (w >= first && w <= last ? 1 + ((w * 7 + year) % 9) : 0))];
}))])));

const e = (n: string, date: string, lat: number, lon: number, accuracyM = 1000): Encounter => ({ id: n, date, lat, lon, accuracyM, blurred: false, licence: 'cc0' });
write('whales/09.json', { 46009: [
  e('1', '2000-09-04', -25, 153.1), e('2', '2001-07-05', -28.6, 153.7), e('3', '2001-08-30', -25, 153.1), e('4', '2010-03-01', -68.1, 167.1),
  e('5', '2017-09-21', -25, 153.1), e('6', '2024-06-24', -39.1, 146.3, 111319)] });
write('whales/67.json', { 10967: [e('7', '2003-09-25', -25, 153.1), e('8', '2026-07-15', -25.1, 153)] });
write('whales/05.json', { 5: [e('9', '2020-08-01', -33.9, 151.3)], 7105: [e('10', '2020-08-01', -25, 153.1), e('11', '2021-08-01', -25, 153.1, 111319)] });
console.log(`${sightings.length} fixture sightings`);
