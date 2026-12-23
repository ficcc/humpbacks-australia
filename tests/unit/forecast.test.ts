import { describe, expect, test } from 'vitest';
import type { Sighting, Status } from '../../shared/types.ts';
import { caughtUpTo, countWeeks, countedWeeks, forecast, fromHash, PLACES, says, score, seasons, toHash, WEEKS, weekDays, weekOf, type PlaceId, type Weeks } from '../../shared/forecast.ts';

const IDS = Object.keys(PLACES) as PlaceId[];
const sighting = (over: Partial<Sighting>): Sighting => ({ source: 'inat', id: '1', date: '2024-07-01', lat: -25, lon: 153, accuracyM: 100, blurred: false, licence: 'cc0', ...over });
const status = (inat: string, published?: string): Status => ({ sources: {
  inat: { lastChecked: inat, lastSuccess: inat, fetchedAt: inat, newestRecord: inat, count: 1 },
  happywhale: { lastChecked: inat, lastSuccess: inat, fetchedAt: inat, newestRecord: inat, count: 1, ...(published ? { published } : {}) } } });

/** Every place and season empty, then the given weeks filled in. */
const made = (fill: (place: PlaceId, year: number, week: number) => boolean): Weeks => Object.fromEntries(IDS.map((p) => [p,
  Object.fromEntries(Array.from({ length: 15 }, (_, i) => 2013 + i).map((y) => [y, Array.from({ length: WEEKS }, (_, w) => Number(fill(p, y, w)))]))])) as Weeks;

describe('weeks', () => {
  test('week 0 starts on 1 May and week 29 ends on 26 November, leap years too', () => {
    for (const y of [2023, 2024]) {
      expect(weekOf(`${y}-05-01`)).toBe(0);
      expect(weekOf(`${y}-05-07`)).toBe(0);
      expect(weekOf(`${y}-05-08`)).toBe(1);
      expect(weekOf(`${y}-11-26`)).toBe(29);
      expect(weekOf(`${y}-04-30`)).toBeNull();
      expect(weekOf(`${y}-11-27`)).toBeNull();
      expect(weekDays(y, 0)).toEqual({ from: `${y}-05-01`, to: `${y}-05-07` });
      expect(weekDays(y, 29)).toEqual({ from: `${y}-11-20`, to: `${y}-11-26` });
    }
  });
});

describe('counting reports', () => {
  const july = weekOf('2024-07-01')!;
  const count = (over: Partial<Sighting>) => countWeeks([sighting(over)], '2026-12-24')['hervey-bay']['2024']![july];

  test('79 km counts and 81 km does not', () => {
    expect(count({ lat: -25 + 79 / 111.195 })).toBe(1);
    expect(count({ lat: -25 + 81 / 111.195 })).toBe(0);
  });

  test('hidden, or known only to 111 km, does not count; no stated accuracy does', () => {
    expect(count({ blurred: true })).toBe(0);
    expect(count({ accuracyM: 111_319 })).toBe(0);
    expect(count({ accuracyM: null })).toBe(1);
  });

  test('every season from 2013 to this year is there, zeros included', () => {
    const weeks = countWeeks([sighting({}), sighting({ id: '2', date: '2012-07-01' }), sighting({ id: '3', date: '2024-04-30' })], '2026-12-24');
    expect(Object.keys(weeks)).toEqual(IDS);
    for (const p of IDS) {
      expect(Object.keys(weeks[p])).toEqual(Array.from({ length: 14 }, (_, i) => String(2013 + i)));
      for (const row of Object.values(weeks[p])) expect(row).toHaveLength(WEEKS);
    }
    expect(Object.values(weeks).flatMap((y) => Object.values(y)).flat().reduce((a, b) => a + b)).toBe(1);
  });
});

describe('the forecast', () => {
  test('one place worked by hand', () => {
    // Hervey Bay has a report in week 0 every season from 2020. Nothing else anywhere.
    const f = forecast(made((p, y, w) => p === 'hervey-bay' && w === 0 && y >= 2020), 2025);
    expect(f.counts['hervey-bay'].slice(0, 2)).toEqual([3, 0]);
    // Seasons 2020 to 2024 hold 5 x 5 x 30 = 750 weeks. The three before had 0, 1, 2, 3 and 3 reports in that one week.
    expect(f.chances[0]).toBeCloseTo((1 + 1) / (2 + 746), 10);
    expect(f.chances[1]).toBeCloseTo(2 / 3, 10);
    expect(f.chances[2]).toBeCloseTo(2 / 3, 10);
    expect(f.chances[3]).toBeCloseTo(3 / 4, 10);
    expect(says(f, 'hervey-bay').map(Number).join('')).toBe(`1${'0'.repeat(29)}`);
    expect(says(f, 'eden')).not.toContain(true);
  });

  test('changing a season\'s reports, or later ones, never changes its own forecast', () => {
    const base = made((_, y, w) => (y + w) % 3 === 0);
    const changed = made((_, y, w) => y >= 2024 || (y + w) % 3 === 0);
    expect(forecast(changed, 2024)).toEqual(forecast(base, 2024));
    expect(forecast(changed, 2025)).not.toEqual(forecast(base, 2025));
  });

  test('exactly even odds is a no', () => {
    const f = { chances: [0.1, 0.5, 0.5000001, 0.9] as [number, number, number, number], counts: Object.fromEntries(IDS.map((p) => [p, [0, 1, 2, 3]])) as Record<PlaceId, number[]> };
    expect(says(f, 'sydney')).toEqual([false, false, true, true]);
  });
});

describe('scoring', () => {
  const all = [true, true, true, true];
  test('a guess scores for weeks inside with a report and weeks outside without', () => {
    expect(score([true, true, false, false], [5, 0, 0, 1], all)).toBe(2);
  });
  test('weeks not counted yet score nothing', () => {
    expect(score([true, true, false, false], [5, 0, 0, 1], [true, true, false, false])).toBe(1);
    expect(score([true], [1], [false])).toBe(0);
  });
});

describe('when a season is counted', () => {
  test('caught up to is the earliest of what both sources have', () => {
    expect(caughtUpTo(status('2027-02-01', '2027-01-20,2027-01-10,2027-01-30'))).toBe('2027-01-10');
    expect(caughtUpTo(status('2027-01-05', '2027-01-20,2027-01-10,2027-01-30'))).toBe('2027-01-05');
    expect(caughtUpTo(status('2027-01-05'))).toBeNull();
    expect(caughtUpTo({ sources: { inat: status('2027-01-05').sources.inat! } })).toBeNull();
  });

  test('a week waits for 60 days after it ends', () => {
    expect(countedWeeks(2026, status('2027-03-01', '2027-01-25'))).toEqual([...Array<boolean>(29).fill(true), false]);
    expect(countedWeeks(2026, status('2027-01-26', '2027-01-26'))).toEqual(Array(30).fill(true));
    expect(countedWeeks(2026, status('2027-01-26'))).toEqual(Array(30).fill(false));
  });

  test('which seasons can be played, are being counted, and come next', () => {
    const now = status('2026-12-24', '2026-11-16,2026-11-16,2026-11-16');
    expect(seasons('2026-12-24', now)).toEqual({ settled: [2023, 2024, 2025], counting: [], next: 2027 });
    expect(seasons('2027-01-27', status('2027-01-27', '2027-01-27'))).toEqual({ settled: [2023, 2024, 2025, 2026], counting: [], next: 2027 });
    expect(seasons('2027-11-26', status('2027-11-26', '2027-11-20'))).toEqual({ settled: [2023, 2024, 2025, 2026], counting: [], next: 2027 });
    expect(seasons('2027-11-27', status('2027-11-27', '2027-11-20'))).toEqual({ settled: [2023, 2024, 2025, 2026], counting: [2027], next: 2028 });
    expect(seasons('2028-02-01', status('2028-02-01', '2028-02-01'))).toEqual({ settled: [2023, 2024, 2025, 2026, 2027], counting: [], next: 2028 });
    expect(seasons('2026-06-01', status('2026-06-01', '2026-06-01')).next).toBe(2027);
  });
});

describe('a kept guess', () => {
  test('goes there and back', () => {
    const guess = { season: 2027, place: 'hervey-bay' as const, from: 7, to: 27 };
    expect(toHash(guess)).toBe('#guess=2027.hervey-bay.7.27');
    expect(fromHash(toHash(guess))).toEqual(guess);
  });
  test.each(['', '#', '#found', '#guess=2027.hervey-bay.7.30', '#guess=2027.hervey-bay.27.7', '#guess=2027.perth.7.27', '#guess=2027.toString.7.27', '#guess=2022.eden.7.27',
    '#guess=2027.eden.a.27', '#guess=2027.eden.7', '#guess=2027.eden.7.27.1', '#guess=2027.eden.-1.27', '#guess=2027.eden.7.5.27', '#guess=20270.eden.7.27'])('%s is not a guess', (hash) => {
    expect(fromHash(hash)).toBeNull();
  });
});
