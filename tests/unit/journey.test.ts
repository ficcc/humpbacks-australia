import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Track } from '../../shared/types.ts';
import { kmByDay, roughKm, south } from '../../site/src/journey.ts';

const track = JSON.parse(readFileSync('site/src/layers/opening-track.json', 'utf8')) as Track;

test('distance adds up day by day, and never shrinks', () => {
  const km = kmByDay(track);
  expect(km).toHaveLength(track.days.length);
  expect(km[0]).toBe(0);
  km.slice(1).forEach((d, i) => expect(d).toBeGreaterThanOrEqual(km[i]!));
});

test('distances are only ever given roughly', () => {
  expect(roughKm(10)).toBe('Less than 50 km');
  expect(roughKm(914)).toBe('About 900 km');
  expect(roughKm(6179)).toBe('About 6,200 km');
  expect(south(-65.56)).toBe('66° south');
});
