import { expect, test } from 'vitest';
import { clipRing, dailyMedians, trackKm, unwrapLon } from '../../shared/geo.ts';

test('longitudes past 180 carry on eastwards', () => {
  expect(unwrapLon(-179)).toBe(181);
  expect(unwrapLon(153)).toBe(153);
});

test('a day either side of 180 degrees has a sensible middle', () => {
  expect(dailyMedians([{ time: '2011-01-01T01:00', lon: 179.9, lat: -60 }, { time: '2011-01-01T05:00', lon: -179.9, lat: -60 }]))
    .toEqual([['2011-01-01', 180, -60]]);
});

test('one position a day, in order, unmoved by a single bad fix', () => {
  const fix = (time: string, lon: number, lat: number) => ({ time, lon, lat });
  expect(dailyMedians([fix('2010-10-16T01:00', 154, -28), fix('2010-10-15T01:00', 153, -26), fix('2010-10-15T02:00', 10, 40), fix('2010-10-15T03:00', 153.02, -26.02)]))
    .toEqual([['2010-10-15', 153, -26], ['2010-10-16', 154, -28]]);
});

test('track length adds up great-circle legs', () => {
  expect(trackKm([['a', 150, 0], ['b', 151, 0], ['c', 151, 1]])).toBeCloseTo(222.4, 0);
  expect(trackKm([['a', 150, 0]])).toBe(0);
});

test('shapes are cut at the edge of the map, not bent around it', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, -10], [0, -10]];
  const cut = clipRing(square, { west: 5, east: 20, north: 5, south: -5 });
  expect(Math.min(...cut.map((p) => p[0]))).toBe(5);
  expect(Math.max(...cut.map((p) => p[0]))).toBe(10);
  expect(Math.min(...cut.map((p) => p[1]))).toBe(-5);
  expect(clipRing(square, { west: 50, east: 60, north: 5, south: -5 })).toEqual([]);
});
