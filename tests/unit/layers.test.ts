import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { trackKm } from '../../shared/geo.ts';
import type { Area, Ring, Track } from '../../shared/types.ts';

const read = <T>(name: string) => JSON.parse(readFileSync(`site/src/layers/${name}.json`, 'utf8')) as T;

test('the opening whale made the journey the story tells', () => {
  const t = read<Track>('opening-track');
  expect([t.tag, t.start, t.end]).toEqual(['98129', '2010-10-15', '2011-01-29']);
  expect(trackKm(t.days)).toBeGreaterThan(5900);
  expect(trackKm(t.days)).toBeLessThan(6500);
  expect(t.days.at(-1)![2]).toBeCloseTo(-65.6, 0);
});

test('fourteen tagged whales, all starting off eastern Australia', () => {
  const tracks = read<Track[]>('tracks');
  expect(new Set(tracks.map((t) => t.tag)).size).toBe(14);
  for (const t of tracks) {
    const [, lon, lat] = t.days[0]!;
    expect(lon, t.tag).toBeGreaterThan(145);
    expect(lon, t.tag).toBeLessThan(156);
    expect(lat, t.tag).toBeGreaterThan(-44);
    expect(['2008', '2009', '2010']).toContain(t.start.slice(0, 4));
  }
});

test('no track jumps back across the map', () => {
  for (const t of read<Track[]>('tracks')) {
    t.days.slice(1).forEach(([, lon], i) => expect(Math.abs(lon - t.days[i]![1]), `${t.tag} day ${i}`).toBeLessThan(30));
  }
});

test('27 important areas, with nothing but behaviour, date and shape', () => {
  const areas = read<Area[]>('areas');
  expect(areas).toHaveLength(27);
  for (const a of areas) {
    expect(Object.keys(a)).toEqual(['behaviour', 'mapped', 'rings']);
    expect(['Migration', 'Resting', 'Reproduction']).toContain(a.behaviour);
    expect(['2012', '2013']).toContain(a.mapped);
    expect(a.rings.length).toBeGreaterThan(0);
  }
});

test('the coast covers Australia and both sides of 180 degrees', () => {
  const land = read<Ring[]>('land');
  const spans = (lon: number, lat: number) => land.some((r) => r.some(([x, y]) => Math.abs(x - lon) < 1 && Math.abs(y - lat) < 1));
  expect(spans(153.6, -28.6)).toBe(true);
  expect(spans(174.8, -36.9)).toBe(true);
  expect(spans(210.5, -17.6)).toBe(true);
});

test('no coastline runs straight across the map', () => {
  for (const ring of read<Ring[]>('land')) {
    ring.forEach(([x, y], i) => {
      const prev = ring.at(i - 1)!;
      if (y > -60 && y < 49.9 && Math.abs(x - prev[0]) > 20) throw new Error(`a line from ${prev} to ${x},${y}`);
    });
  }
});

test('land carries on past the edges a visitor can pan to', () => {
  const points = read<Ring[]>('land').flat();
  expect(Math.min(...points.map((p) => p[0]))).toBeLessThanOrEqual(-15);
  expect(Math.max(...points.map((p) => p[0]))).toBeGreaterThanOrEqual(390);
  expect(Math.max(...points.map((p) => p[1]))).toBeGreaterThanOrEqual(45);
});
