import { expect, test } from 'vitest';
import { findCalendar, findTrips } from '../../scripts/findings.ts';
import { addDays } from '../../shared/dates.ts';
import { PLACES, type PlaceId } from '../../shared/forecast.ts';
import type { Sighting } from '../../shared/types.ts';

let n = 0;
const seen = (whale: number, date: string, place: PlaceId | null, over: Partial<Sighting> = {}): Sighting => {
  const at = place ? PLACES[place] : { lat: -20, lon: 149 };
  return { source: 'happywhale', id: String(n++), date, lat: at.lat, lon: at.lon, accuracyM: 1000, blurred: false, licence: 'cc0', whale: String(whale), ...over };
};
/** Whales that each have a favourite day, give or take three, or no favourite at all. */
const herd = (keeps: boolean) => Array.from({ length: 60 }, (_, i) => i).flatMap((i) => [2021, 2022, 2023].map((y, k) => {
  const own = keeps ? (i * 2) + ((i + k) % 3) : (i * i * 37 + i * k * 71 + k * 53) % 120;
  return seen(i, addDays(`${y}-07-01`, own), 'hervey-bay');
}));

test('whales that keep a calendar are closer to themselves than to others', () => {
  const found = findCalendar(herd(true), 'hervey-bay');
  expect(found).toMatchObject({ whales: 60, pairs: 120 });
  expect(found.same).toBeLessThanOrEqual(2);
  expect(found.others).toBeGreaterThan(20);
});

test('whales that do not are no closer', () => {
  const found = findCalendar(herd(false), 'hervey-bay');
  expect(Math.abs(found.same - found.others)).toBeLessThan(8);
});

test('the same data always gives the same answer, in any order', () => {
  const herdNow = herd(true);
  expect(findCalendar(herdNow.toReversed(), 'hervey-bay')).toEqual(findCalendar(herdNow, 'hervey-bay'));
});

test('only the first report of a year counts, and a year without the whale is stepped over', () => {
  const found = findCalendar([seen(1, '2021-07-01', 'hervey-bay'), seen(1, '2021-07-20', 'hervey-bay'), seen(1, '2023-07-11', 'hervey-bay'), seen(1, '2022-07-01', 'eden'), seen(2, '2023-08-30', 'hervey-bay')], 'hervey-bay');
  expect(found).toMatchObject({ whales: 1, pairs: 1, same: 10 });
});

test('rough positions, and whales nobody recognised, are left out of the calendar', () => {
  const found = findCalendar([seen(1, '2021-07-01', 'hervey-bay', { accuracyM: 111_319 }), seen(1, '2022-07-01', 'hervey-bay'), seen(1, '2023-07-05', 'hervey-bay'),
    ...[2021, 2022].map((y) => { const s = seen(9, `${y}-08-01`, 'hervey-bay'); delete s.whale; return s; })], 'hervey-bay');
  expect(found).toMatchObject({ whales: 1, pairs: 1, same: 4 });
});

test('a trip is two reports in a row, the first at one place and the next at the other', () => {
  expect(findTrips([seen(1, '2024-09-01', 'hervey-bay'), seen(1, '2024-09-11', 'sydney'), seen(2, '2024-09-01', 'hervey-bay'), seen(2, '2024-09-21', 'sydney'), seen(3, '2024-09-01', 'hervey-bay'), seen(3, '2024-09-16', 'sydney')], 'hervey-bay', 'sydney'))
    .toEqual({ trips: 3, days: 15, low: 10, high: 20 });
  expect(findTrips([seen(1, '2024-09-01', 'hervey-bay'), seen(1, '2024-09-05', null), seen(1, '2024-09-11', 'sydney')], 'hervey-bay', 'sydney').trips).toBe(0);
  expect(findTrips([seen(1, '2024-09-01', 'sydney'), seen(1, '2024-09-11', 'hervey-bay')], 'hervey-bay', 'sydney').trips).toBe(0);
});

test('a trip of 60 days counts; 61 days, the next year, the same day and a rough position do not', () => {
  const trips = (from: string, to: string, over: Partial<Sighting> = {}) => findTrips([seen(1, from, 'hervey-bay'), seen(1, to, 'eden', over)], 'hervey-bay', 'eden').trips;
  expect(trips('2024-08-01', '2024-09-30')).toBe(1);
  expect(trips('2024-08-01', '2024-10-01')).toBe(0);
  expect(trips('2024-12-20', '2025-01-10')).toBe(0);
  expect(trips('2024-08-01', '2024-08-01')).toBe(0);
  expect(trips('2024-08-01', '2024-08-11', { accuracyM: 111_319 })).toBe(0);
});
