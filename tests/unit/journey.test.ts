import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { kmBetween } from '../../shared/geo.ts';
import type { Track } from '../../shared/types.ts';
import { journeyAt, keyPoints } from '../../site/src/journey.ts';
import { project, type Camera } from '../../site/src/map/camera.ts';

const track = JSON.parse(readFileSync('site/src/layers/opening-track.json', 'utf8')) as Track;
const home: Camera = { lon: 133.5, lat: -27, scale: 14, x: 800, y: 300 };
const views = [{ w: 1280, h: 800, home }, { w: 375, h: 812, home: { ...home, scale: 9, x: 187, y: 480 } }];
const at = (p: number, view = views[0]!) => journeyAt(p, track, view);

test('the story moves through its parts in order', () => {
  expect([0, 0.039, 0.05, 0.719, 0.73, 0.839, 0.85, 0.949, 0.96, 1].map((p) => at(p).phase))
    .toEqual(['start', 'start', 'travel', 'travel', 'end', 'end', 'handover', 'handover', 'map', 'map']);
});

test('the words are the approved ones, with careful numbers', () => {
  expect(at(0)).toMatchObject({ title: 'This whale left Queensland in October 2010.', text: 'Scientists tagged it off the Sunshine Coast. Scroll to go with it.' });
  expect(at(0.4).title).toMatch(/^Day \d+$/);
  expect(at(0.4).text).toMatch(/^About [\d,]+ km travelled\. Now at \d+° south\.$/);
  expect(at(0.75).title).toBe('Day 106. The last position we have.');
  expect(at(0.75).text).toMatch(/^It had travelled about [\d,]+ km, from Queensland to Antarctic waters\.$/);
  expect(at(0.9).title).toBe('That was one whale.');
  for (let p = 0.05; p < 0.8; p += 0.01) {
    const km = /([\d,]+) km/.exec(at(p).text)![1]!.replace(',', '');
    expect(Number(km) % 50).toBe(0);
  }
});

test('nothing jumps or runs backwards while scrolling', () => {
  let last = at(0);
  for (let p = 0.002; p <= 1; p += 0.002) {
    const now = at(p);
    expect(now.day).toBeGreaterThanOrEqual(last.day);
    expect(now.km).toBeGreaterThanOrEqual(last.km);
    expect(now.dark).toBeGreaterThanOrEqual(last.dark);
    expect(kmBetween(...last.whale, ...now.whale)).toBeLessThan(200);
    last = now;
  }
});

describe.each(views)('at $w by $h', (view) => {
  test('the whale stays in sight, clear of the words, until the handover', () => {
    for (let p = 0; p < 0.84; p += 0.01) {
      const j = at(p, view);
      const [x, y] = project(j.camera, ...j.whale);
      expect(x).toBeGreaterThan(20);
      expect(x).toBeLessThan(view.w - 20);
      expect(y).toBeGreaterThan(view.w < 760 ? view.h * 0.36 : 20);
      expect(y).toBeLessThan(view.h - 90);
      if (view.w >= 760) expect(x).toBeGreaterThan(480);
    }
  });
  test('it ends exactly on the living map', () => {
    const end = at(1, view).camera;
    const [x, y] = project(end, 133.5, -27);
    expect(x).toBeCloseTo(view.home.x);
    expect(y).toBeCloseTo(view.home.y);
    expect(end.scale).toBeCloseTo(view.home.scale);
    expect(at(1, view).dark).toBe(1);
  });
});

test('the key points tell the whole journey in words', () => {
  const points = keyPoints(track);
  expect(points[0]).toBe('15 October 2010: first position, off the Sunshine Coast, Queensland.');
  expect(points.at(-1)).toMatch(/^29 January 2011: the last position we have, at \d+° south, after about [\d,]+ km\.$/);
  expect(points.length).toBeGreaterThanOrEqual(4);
});
