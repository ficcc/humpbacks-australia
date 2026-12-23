import { expect, test } from 'vitest';
import { activeStop, depthAt } from '../../site/src/dive/where.ts';
import { breathsSay } from '../../site/src/dive/breath.ts';
import { inside, lunchSays, ringFrom, unfinishedSays } from '../../site/src/dive/lunch.ts';
import { ropeSays } from '../../site/src/dive/size.ts';
import { loudAt } from '../../site/src/dive/song.ts';
import { describeTail, ROUNDS, tailSvg } from '../../site/src/dive/tails.ts';

const rise = { from: 5000, to: 6000 };
const stops = [0, 1, 2, 3, 4, 5].map((i) => ({ top: 6800 + i * 1680, height: 1680 }));

test('depth is 0 before the water rises, whole numbers where each scene starts, and never past the end', () => {
  expect(depthAt(0, stops, rise)).toBe(0);
  expect(depthAt(5000, stops, rise)).toBe(0);
  stops.forEach((s, i) => expect(depthAt(s.top, stops, rise)).toBeCloseTo(i + 1));
  expect(depthAt(stops[2]!.top + 840, stops, rise)).toBeCloseTo(3.5);
  expect(depthAt(1e6, stops, rise)).toBeLessThan(7);
});

test('scrolling down never moves up, and nothing jumps', () => {
  let last = 0;
  for (let y = 4000; y < 17000; y += 5) {
    const u = depthAt(y, stops, rise);
    expect(u).toBeGreaterThanOrEqual(last);
    expect(u - last).toBeLessThan(0.02);
    last = u;
  }
});

test('one scene shows at a time, for as long as it holds still', () => {
  expect(activeStop(0.5, 6)).toBeNull();
  expect(activeStop(0.95, 6)).toBe(0);
  expect(activeStop(1, 6)).toBe(0);
  expect(activeStop(1.52, 6)).toBe(0);
  expect(activeStop(1.7, 6)).toBeNull();
  expect(activeStop(2, 6)).toBe(1);
  expect(activeStop(6.1, 6), 'the last words wait for the water to fall').toBeNull();
  expect(activeStop(6.99, 6)).toBe(5);
});

test('the rope counts what fits along a 15 metre whale', () => {
  expect(ropeSays('child', 0)).toBe('');
  expect(ropeSays('child', 0.05)).toBe('Not one child yet…');
  expect(ropeSays('child', 0.1)).toBe('1 child…');
  expect(ropeSays('child', 0.5)).toBe('5 children…');
  expect(ropeSays('child', 1)).toBe('Almost 11 children, nose to tail!');
  expect(ropeSays('car', 1)).toBe('3 cars, and a bit more!');
  expect(ropeSays('bus', 0.5)).toBe('Not one bus yet…');
  expect(ropeSays('bus', 1)).toBe('Longer than a whole bus!');
});

const every = (gap: number) => [0, 1, 2, 3, 4, 5].map((i) => 1000 + i * gap);
test('breaths are counted over one 12 minute dive', () => {
  expect(breathsSay(every(3000))).toBe('You would take about 240 breaths. In that time, a diving whale takes none.');
  expect(breathsSay(every(2500))).toContain('about 290 breaths');
});
test('taps that cannot be breathing are never turned into a number', () => {
  expect(breathsSay(every(200))).toBe('That was very fast! Try again, and just breathe normally.');
  expect(breathsSay([0, 100, 200, 300, 400, 9000])).toMatch(/very fast/);
  expect(breathsSay([0, 3000, 6000, 90_000, 93_000, 96_000])).toBe('Did you stop for a rest? Try again, and tap at every breath in.');
});

const circle = (r: number, turn = 1, n = 40) => Array.from({ length: n + 1 }, (_, i): [number, number] => [300 + r * Math.cos((i / n) * turn * 2 * Math.PI), 300 + r * Math.sin((i / n) * turn * 2 * Math.PI)]);
test('a ring closes when its ends meet around enough water', () => {
  expect(ringFrom(circle(120))).not.toBeNull();
  expect(ringFrom(circle(120, 0.95)), 'nearly closed is close enough').not.toBeNull();
  expect(ringFrom(circle(120, 0.7))).toBeNull();
  expect(ringFrom(circle(12)), 'too small').toBeNull();
  expect(ringFrom(Array.from({ length: 60 }, (_, i): [number, number] => [100 + (i % 30) * 8, 300])), 'a line back and forth').toBeNull();
  expect(ringFrom([[1, 1]])).toBeNull();
  expect(ringFrom([])).toBeNull();
});
test('a stray start before the ring does not spoil it', () => {
  const tail = Array.from({ length: 12 }, (_, i): [number, number] => [600 - i * 15, 300]);
  const ring = ringFrom([...tail, ...circle(120)]);
  expect(ring).not.toBeNull();
  expect(inside([300, 300], ring!)).toBe(true);
  expect(inside([560, 300], ring!)).toBe(false);
});
test('only krill inside the ring are caught', () => {
  const ring = ringFrom(circle(120))!;
  expect(inside([300, 300], ring)).toBe(true);
  expect(inside([300, 430], ring)).toBe(false);
  const bean: [number, number][] = [[0, 0], [300, 0], [300, 300], [200, 300], [200, 100], [100, 100], [100, 300], [0, 300]];
  expect(inside([150, 200], bean), 'the hollow of a bean shape').toBe(false);
  expect(inside([50, 200], bean)).toBe(true);
});
test('a drawing that is not a ring gets advice that fits it', () => {
  expect(unfinishedSays([[300, 300]])).toBe('Press down and draw a ring around the krill.');
  for (const r of [15, 30, 46]) expect(unfinishedSays(circle(r)), `radius ${r}`).toBe('Good ring! Now make a bigger one.');
  expect(unfinishedSays(circle(120, 0.6))).toBe('Join the ends to close your ring.');
  expect(unfinishedSays([[100, 100], [160, 100], [220, 100], [280, 100]])).toBe('Join the ends to close your ring.');
});
test('the whale says what it ate', () => {
  expect(lunchSays(200, 0)).toBe('Gulp! It ate every one.');
  expect(lunchSays(190, 10)).toBe('Gulp! It ate nearly every one.');
  expect(lunchSays(80, 120)).toBe('Gulp! But lots got away. Try a bigger ring.');
  expect(lunchSays(0, 200)).toBe('No krill in there. Draw your ring around them.');
});

test('every tail round has one right answer, and three tails that can be told apart in words too', () => {
  expect(ROUNDS.length).toBeGreaterThanOrEqual(6);
  for (const { answer, choices } of ROUNDS) {
    expect(choices.length).toBe(3);
    expect(choices.filter((c) => c === answer).length).toBe(1);
    expect(new Set(choices.map(describeTail)).size, choices.map(describeTail).join(' / ')).toBe(3);
  }
  expect(new Set(ROUNDS.slice(0, 3).map((r) => r.choices.indexOf(r.answer))).size, 'the answer is not always in the same place').toBeGreaterThan(1);
});
test('every mark in a tail’s description is really drawn, apart from the others', () => {
  for (const seed of ROUNDS.flatMap((r) => r.choices)) {
    const marks = [...tailSvg(seed).matchAll(/data-mark="([\d.]+) ([\d.]+) (left|right)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), side: m[3] }));
    expect(marks.length, `tail ${seed}`).toBe(Number(/\d+/.exec(describeTail(seed))![0]));
    for (const [i, a] of marks.entries()) for (const b of marks.slice(i + 1)) if (a.side === b.side) expect(Math.hypot(a.x - b.x, a.y - b.y), `tail ${seed}`).toBeGreaterThan(12);
  }
});
test('a tail looks the same every time it is drawn', () => {
  const shapes = (svg: string) => svg.replace(/id="[^"]*"|url\([^)]*\)|rotate\([^)]*\)/g, '');
  expect(shapes(tailSvg(4, -6))).toBe(shapes(tailSvg(4, 3)));
  expect(shapes(tailSvg(4, 0))).not.toBe(shapes(tailSvg(7, 0)));
});

test('the loudness follows the recording and is silent outside it', () => {
  const track = { seconds: 0.3, step: 0.1, loud: [0.2, 1, 0.4] };
  expect([0, 0.1, 0.29].map((s) => loudAt(s, track))).toEqual([0.2, 1, 0.4]);
  expect(loudAt(-1, track)).toBe(0);
  expect(loudAt(9, track)).toBe(0);
});
