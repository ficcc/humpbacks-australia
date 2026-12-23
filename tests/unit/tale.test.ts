import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Ring, Track } from '../../shared/types.ts';
import { project } from '../../site/src/map/camera.ts';
import { CHAPTERS, coastFor, isLeg, LEG_IDS, mapAt, SCENE_IDS, scrollFor, stillAt, storyAt, weeksFrom, type LegId, type PartId, type Span } from '../../site/src/tale.ts';

const track = JSON.parse(readFileSync('site/src/layers/opening-track.json', 'utf8')) as Track;
/** How tall each part is, in screens, and where in its hold each sentence starts. */
const TALL: Record<PartId, number> = { tag: 2, size: 2, south: 2.8, breath: 2, eden: 2.2, lunch: 2, ocean: 2.9, race: 1.9, ice: 2.6, song: 2, silence: 3.4, back: 2.2, tails: 2, up: 2.5 };
const BEATS: Record<LegId, number[]> = { tag: [0, 0.5], south: [0, 0.3, 0.72], eden: [0, 0.55], ocean: [0, 0.5], race: [0], ice: [0, 0.45], silence: [0, 0.36, 0.66], back: [0, 0.55] };
const SCREEN = 800;
let top = 0;
const spans: Span[] = (Object.keys(TALL) as PartId[]).map((id) => { const s = { id, top, height: TALL[id] * SCREEN }; top += s.height; return s; });
const span = (id: PartId) => spans.find((s) => s.id === id)!;
const at = (y: number) => storyAt(y, spans, SCREEN);
const every = (fn: (y: number) => void, step = 7) => { for (let y = 0; y <= top - SCREEN; y += step) fn(y); };

test('every part is met once, in order, and p runs 0 to 1', () => {
  const met: PartId[] = [];
  let last = 0;
  every((y) => {
    const { part, p } = at(y);
    if (part !== met.at(-1)) { met.push(part); last = 0; }
    expect(p).toBeGreaterThanOrEqual(last);
    expect(p).toBeLessThanOrEqual(1);
    last = p;
  });
  expect(met).toEqual(Object.keys(TALL));
  for (const s of spans) { expect(at(s.top).p).toBe(0); expect(at(s.top + s.height - SCREEN).p).toBeCloseTo(1); }
});

test('the water is full while a game holds still, and gone while words are read', () => {
  for (const id of SCENE_IDS) {
    const s = span(id);
    for (const f of [0, 0.5, 1]) expect(at(s.top + f * (s.height - SCREEN)), id).toMatchObject({ water: 1, scene: id, live: id });
  }
  for (const id of LEG_IDS) {
    const s = span(id);
    for (const f of [0, 0.5, 1]) expect(at(s.top + f * (s.height - SCREEN)), id).toMatchObject({ water: 0, scene: null, live: id });
  }
});

test('the water never jumps, and nothing under it can be used', () => {
  let before = at(0).water;
  every((y) => {
    const { water, live } = at(y);
    expect(Math.abs(water - before)).toBeLessThan(0.02);
    if (live && isLeg(live)) expect(water).toBeLessThan(0.5);
    before = water;
  });
});

test('under the water the map moves on to the next leg only when it cannot be seen', () => {
  let before = at(0).leg;
  every((y) => { const { leg, water, scene } = at(y); if (leg !== before && scene) expect(water).toBeGreaterThan(0.98); before = leg; });
  expect(at(span('size').top)).toMatchObject({ leg: 'tag', legP: 1 });
  expect(at(span('south').top - 1)).toMatchObject({ leg: 'south', legP: 0 });
});

test('the leap goes from 0 to 1 at the end, and the ways on wait for it', () => {
  expect(at(span('up').top).leap).toBe(0);
  expect(at(span('up').top).live).toBeNull();
  expect(at(top - SCREEN)).toMatchObject({ leap: 1, live: 'up', water: 1, chapter: 6 });
  every((y) => { if (at(y).part !== 'up') expect(at(y).leap).toBe(0); });
});

test('games belong to the chapter before them, and the race to chapter 4', () => {
  expect(CHAPTERS.map((c) => c.id)).toEqual(['tag', 'south', 'eden', 'ocean', 'ice', 'silence', 'back']);
  const chapter = (id: PartId) => at(span(id).top).chapter;
  expect((['size', 'breath', 'lunch', 'race', 'song', 'silence', 'tails'] as const).map(chapter)).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

test('scrollFor undoes storyAt', () => {
  for (const { id } of spans) for (const p of [0, 0.25, 0.8, 1]) {
    const now = at(scrollFor({ part: id, p }, spans, SCREEN));
    expect(now.part).toBe(id);
    expect(now.p).toBeCloseTo(p);
  }
});

test('the page is at most 33 screens, and every sentence holds for at least half of one', () => {
  expect(top / SCREEN).toBeLessThanOrEqual(33);
  for (const id of LEG_IDS) [...BEATS[id], 1].slice(1).forEach((end, i) => expect((end - BEATS[id][i]!) * (TALL[id] - 1), id).toBeGreaterThanOrEqual(0.499));
});

describe.each([{ w: 1280, h: 800 }, { w: 375, h: 812 }])('the map at $w by $h', (size) => {
  const map = (leg: LegId, p: number) => mapAt(leg, p, track, size);
  test.each([['ocean', 'race'], ['race', 'ice'], ['silence', 'back']] as const)('nothing jumps from %s to %s', (a, b) => {
    const [one, two] = [map(a, 1), map(b, 0)];
    expect(two.day).toBeCloseTo(one.day);
    expect(two.dark).toBeCloseTo(one.dark);
    expect(two.silent).toBeCloseTo(one.silent);
    for (const place of [[153, -27], [166, -57], [164, -65]] as [number, number][]) {
      const [p, q] = [project(one.camera, ...place), project(two.camera, ...place)];
      expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1);
    }
  });
  test('the day never goes backwards on the way south', () => {
    let last = 0;
    for (const id of LEG_IDS) for (let p = 0; p <= 1; p += 0.02) { const { day } = map(id, p); expect(day).toBeGreaterThanOrEqual(last); last = day; }
    expect(last).toBe(106);
  });
  test('the whale stays on the screen and clear of the words', () => {
    for (const id of LEG_IDS.filter((l) => l !== 'back')) for (let p = 0; p <= 1; p += 0.02) {
      const { whale, camera } = map(id, p);
      const [x, y] = project(camera, ...whale);
      expect(x, `${id} ${p}`).toBeGreaterThan(size.w > 760 ? 570 : 30);
      expect(x).toBeLessThan(size.w - 24);
      expect(y, `${id} ${p}`).toBeGreaterThan(size.w > 760 ? 60 : size.h * 0.38);
      expect(y).toBeLessThan(size.h - 24);
    }
  });
  test('the call stops before "Then nothing.", and the map pulls back only after it', () => {
    expect(map('silence', 0.3).silent).toBe(0);
    expect(map('silence', 0.36).silent).toBe(1);
    expect(map('silence', 0.6).camera).toEqual(map('silence', 0.3).camera);
    expect(map('silence', 0.9).camera.scale).toBeLessThan(map('silence', 0.3).camera.scale);
    expect(map('back', 0.5).silent).toBe(1);
    for (const id of LEG_IDS.slice(0, -2)) expect(map(id, 1).silent).toBe(0);
  });
});

test('the whale is where the words say, when they say it', () => {
  const day = (leg: LegId, p: number) => mapAt(leg, p, track, { w: 1280, h: 800 }).day;
  expect(day('tag', 1)).toBe(0);
  expect(day('south', 0.3)).toBeCloseTo(5);
  expect(day('south', 0.72)).toBeCloseTo(16);
  expect(day('eden', 0.55)).toBeCloseTo(23);
  expect(day('ocean', 0.5)).toBeCloseTo(47);
  expect(day('race', 0.5)).toBe(70);
  expect(day('ice', 0)).toBe(77);
  expect(day('silence', 0.2)).toBe(106);
});

test('five weeks, slowing right down and then a little faster', () => {
  expect(weeksFrom(track)).toEqual([
    { from: '2010-12-24', km: 660 }, { from: '2010-12-31', km: 350 }, { from: '2011-01-07', km: 250 }, { from: '2011-01-14', km: 100 }, { from: '2011-01-21', km: 190 }]);
});

test('the drawn whale swims in with the water, rests, and swims out as it falls', () => {
  const s = span('breath');
  expect(at(s.top - 0.97 * SCREEN).swim).toBeCloseTo(-1, 1);
  for (const f of [0, 0.5, 1]) expect(at(s.top + f * (s.height - SCREEN)).swim).toBe(0);
  expect(at(s.top + s.height - 0.21 * SCREEN).swim).toBeCloseTo(1, 1);
  let before = -1;
  for (let y = s.top - SCREEN; y < s.top + s.height - 0.21 * SCREEN; y += 7) { const { scene, swim } = at(y); if (scene !== 'breath') continue; expect(swim).toBeGreaterThanOrEqual(before); before = swim; }
});

test('a still map of each part shows where the whale got to, and all of the path once the tag is silent', () => {
  const size = { w: 640, h: 360 };
  for (const id of LEG_IDS) {
    const { whale, camera, day } = stillAt(id, track, size);
    const [x, y] = project(camera, ...whale);
    expect(x > 10 && x < 630 && y > 10 && y < 350, id).toBe(true);
    expect(day).toBe(mapAt(id, 1, track, size).day);
  }
  const { camera, silent } = stillAt('silence', track, size);
  const [, y] = project(camera, 153.17, -26.38);
  expect(y).toBeGreaterThan(0);
  expect(silent).toBe(1);
});

test.each([[1280, 800], [720, 450], [667, 375], [560, 375], [375, 812], [375, 450], [320, 568], [375, 300]])('at %i by %i the whole race week is on the screen, right way up', (w, h) => {
  for (const day of [70, 73, 77]) {
    const now = mapAt('race', (day - 70) / 7, track, { w, h });
    const [x, y] = project(now.camera, ...now.whale);
    expect(now.camera.scale).toBeGreaterThan(0);
    expect(x, `day ${day}`).toBeGreaterThan(0);
    expect(x).toBeLessThan(w);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(h);
  }
  const [top, bottom] = [0, 1].map((p) => { const n = mapAt('race', p, track, { w, h }); return project(n.camera, ...n.whale)[1]; });
  expect(bottom, 'it swims south').toBeGreaterThan(top!);
});

test('the story draws a lighter coast: its own points only, close together where the whale swam', () => {
  const land = JSON.parse(readFileSync('site/src/layers/land.json', 'utf8')) as Ring[];
  const coast = coastFor(land);
  const count = (rings: Ring[]) => rings.reduce((n, r) => n + r.length, 0);
  expect(count(coast)).toBeLessThan(count(land) / 3);
  const real = new Set(land.flat().map(String));
  for (const p of coast.flat()) expect(real.has(String(p))).toBe(true);
  // Along the east coast nothing is more than a pixel or two out, even at the closest view.
  const kept = coast.flat().filter(([x, y]) => x > 139 && x < 161 && y > -47 && y < -19);
  const islands = land.filter((r) => r.length > 8).flat().filter(([x, y]) => x > 145 && x < 155 && y > -44 && y < -24);
  expect(islands.length).toBeGreaterThan(200);
  for (const [x, y] of islands) expect(Math.min(...kept.map(([a, b]) => Math.hypot(a - x, b - y))), `${x} ${y}`).toBeLessThan(0.02);
  // The straight cuts at the edge of the map must not turn into coastline.
  for (const p of land.flat().filter(([x, y]) => [-40, 180, 400].includes(x) || [50, -90].includes(y))) expect(coast.some((r) => r.some((q) => q[0] === p[0] && q[1] === p[1])), String(p)).toBe(true);
});

test('in the plain layout, landing on a short block is that block, not the one below it', () => {
  const short: Span[] = [{ id: 'ocean', top: 0, height: 700 }, { id: 'race', top: 700, height: 180 }, { id: 'ice', top: 880, height: 600 }, { id: 'song', top: 1480, height: 700 }];
  for (const { id, top } of short) expect(storyAt(top, short, 800).part, id).toBe(id);
  expect(storyAt(880, short, 800).chapter).toBe(4);
});
