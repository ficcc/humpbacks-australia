import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { DataIndex, Sighting, Status } from '../../shared/types.ts';
import { addDays } from '../../shared/dates.ts';
import { effectiveToday, isStale, lastUpdated, nowFor, offeredYears, rangeFor, sortedLatest, weeklyCounts, type NowRow } from '../../site/src/now.ts';

const rows = JSON.parse(readFileSync('content/now.json', 'utf8')) as NowRow[];
const s = (date: string, id = '1'): Sighting => ({ source: 'inat', id, date, lat: -25, lon: 153, accuracyM: 10, blurred: false, licence: 'cc0' });

test('every day of a leap year has exactly one row', () => {
  for (let day = '2028-01-01'; day < '2029-01-01'; day = addDays(day, 1)) {
    const md = day.slice(5);
    expect(rows.filter((r) => md >= r.from && md <= r.to), day).toHaveLength(1);
  }
});

test('every general statement is hedged, says which whales, and has a source', () => {
  for (const r of rows) {
    if (r.sentence === null) continue;
    expect(r.sentence).toMatch(/^East coast whales are probably /);
    expect(r.cite).toBeTruthy();
  }
});

test.each([
  ['2027-01-01', 'feeding in Antarctic waters'], ['2026-07-01', 'reaching their breeding grounds'],
  ['2026-10-01', 'swimming south'], ['2026-12-31', 'swimming south'], ['2028-02-29', 'feeding in Antarctic waters'],
])('%s: %s', (day, words) => expect(nowFor(day, rows).sentence).toContain(words));

test('today never falls before the newest report', () => {
  expect(effectiveToday('2026-11-01', '2026-12-01')).toBe('2026-12-01');
  expect(effectiveToday('2026-12-23', '2026-12-01')).toBe('2026-12-23');
});

test('the default view is the last twelve months, even on 1 January', () => {
  expect(rangeFor('last12', '2027-01-01')).toEqual({ from: '2026-01-02', to: '2027-01-01' });
  expect(rangeFor('last12', '2028-02-29')).toEqual({ from: '2027-03-01', to: '2028-02-29' });
  expect(rangeFor(2025, '2026-12-23')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  expect(rangeFor(2026, '2026-12-23')).toEqual({ from: '2026-01-01', to: '2026-12-23' });
});

test('weekly counts cover the whole range and count both ends', () => {
  const range = { from: '2026-01-01', to: '2026-01-15' };
  expect(weeklyCounts([s('2026-01-01'), s('2026-01-07'), s('2026-01-08'), s('2026-01-15'), s('2026-01-16'), s('2025-12-31')], range)).toEqual([2, 1, 1]);
});

test('only years with enough reports are offered, newest first', () => {
  const index: DataIndex = { years: { 2019: 99, 2020: 100, 2026: 900 }, status: { sources: {} } };
  expect(offeredYears(index)).toEqual([2026, 2020]);
});

const status = (lastSuccess: string): Status => ({ sources: { inat: { lastChecked: '2026-12-20', lastSuccess, newestRecord: '2026-12-01', count: 1, fetchedAt: lastSuccess } } });
test('data is stale after more than three days', () => {
  expect(isStale(status('2026-12-20'), '2026-12-23')).toEqual([]);
  expect(isStale(status('2026-12-19'), '2026-12-23')).toEqual(['inat']);
});

test('last updated is the latest success of any source', () => {
  const two: Status = { sources: { ...status('2026-12-19').sources, happywhale: { ...status('2026-12-19').sources.inat!, lastSuccess: '2026-12-22' } } };
  expect(lastUpdated(two)).toBe('2026-12-22');
  expect(lastUpdated({ sources: {} })).toBeNull();
});

test('the latest reports come newest first and stop at the chosen day', () => {
  const list = [s('2026-05-01', 'a'), s('2026-06-01', 'b'), s('2026-07-01', 'c')];
  expect(sortedLatest(list, '2026-06-15', 12).map((x) => x.id)).toEqual(['b', 'a']);
  expect(sortedLatest(list, '2026-12-01', 1).map((x) => x.id)).toEqual(['c']);
});
