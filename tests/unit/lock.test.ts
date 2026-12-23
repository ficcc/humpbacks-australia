import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { lockForecast } from '../../collector/lock.ts';
import { countWeeks, forecast, PLACE_IDS, type Locked } from '../../shared/forecast.ts';
import type { Sighting } from '../../shared/types.ts';

let dir: string;
let file: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'lock-')); file = join(dir, 'forecasts.json'); writeFileSync(file, '{}\n'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const saved = () => JSON.parse(readFileSync(file, 'utf8')) as Locked;

const report = (date: string): Sighting => ({ source: 'inat', id: date, date, lat: -25, lon: 153, accuracyM: 10, blurred: false, licence: 'cc0' });
const reports = ['2024-07-01', '2025-07-01', '2026-07-01'].map(report);
const weeks = (today: string, more: Sighting[] = []) => countWeeks([...reports, ...more], today);

test('nothing is locked on 30 April; 2027 is locked on 1 May', () => {
  expect(lockForecast(file, weeks('2027-04-30'), '2027-04-30')).toBeNull();
  expect(readFileSync(file, 'utf8')).toBe('{}\n');
  expect(lockForecast(file, weeks('2027-05-01'), '2027-05-01')).toBe(2027);
  expect(saved()).toEqual({ 2027: { locked: '2027-05-01', ...forecast(weeks('2027-05-01'), 2027) } });
});

test('a missed 1 May is locked by the next good run', () => {
  expect(lockForecast(file, weeks('2027-05-09'), '2027-05-09')).toBe(2027);
  expect(saved()[2027]!.locked).toBe('2027-05-09');
});

test('nothing is locked after 26 November, or before 2027', () => {
  for (const day of ['2027-11-27', '2026-05-01', '2026-08-01']) expect(lockForecast(file, weeks(day), day), day).toBeNull();
  expect(saved()).toEqual({});
  expect(lockForecast(file, weeks('2027-11-26'), '2027-11-26')).toBe(2027);
});

test('a locked season is never changed, even when the reports are', () => {
  lockForecast(file, weeks('2027-05-01'), '2027-05-01');
  const first = readFileSync(file, 'utf8');
  expect(lockForecast(file, weeks('2027-05-01', [report('2025-08-01')]), '2027-05-01')).toBeNull();
  expect(lockForecast(file, weeks('2027-08-01', [report('2026-09-01')]), '2027-08-01')).toBeNull();
  expect(readFileSync(file, 'utf8')).toBe(first);
});

test('each year adds one season and keeps the others', () => {
  lockForecast(file, weeks('2027-05-01'), '2027-05-01');
  const first = saved()[2027];
  expect(lockForecast(file, weeks('2028-05-01'), '2028-05-01')).toBe(2028);
  expect(Object.keys(saved())).toEqual(['2027', '2028']);
  expect(saved()[2027]).toEqual(first);
});

test('the file holds only counts, chances and dates', () => {
  lockForecast(file, weeks('2027-05-01'), '2027-05-01');
  expect(Object.keys(saved()[2027]!).sort()).toEqual(['chances', 'counts', 'locked']);
  expect(Object.keys(saved()[2027]!.counts)).toEqual(PLACE_IDS);
});

test('a file that cannot be read stops the run instead of starting again', () => {
  writeFileSync(file, '{ "2027": ');
  expect(() => lockForecast(file, weeks('2027-05-01'), '2027-05-01')).toThrow();
  rmSync(file);
  expect(() => lockForecast(file, weeks('2027-05-01'), '2027-05-01')).toThrow();
});
