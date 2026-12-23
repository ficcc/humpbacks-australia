import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Track } from '../../shared/types.ts';
import { raceAt, raceSays, WEEK_HOURS, type By } from '../../site/src/race.ts';

const track = JSON.parse(readFileSync('site/src/layers/opening-track.json', 'utf8')) as Track;
const tens = (n: number) => Math.round(n / 10) * 10;
const end = (by: By) => raceAt(WEEK_HOURS, by, track);

test('a week of walking, running and riding, against the whale', () => {
  expect((['walk', 'run', 'bike'] as const).map((by) => tens(end(by).you))).toEqual([280, 450, 840]);
  expect(tens(end('walk').whale)).toBe(660);
});

test('only the bike wins', () => {
  expect(raceSays(end('walk'), WEEK_HOURS)).toBe('The whale wins! It swam 660 km. You got 280.');
  expect(raceSays(end('run'), WEEK_HOURS)).toBe('The whale wins! It swam 660 km. You got 450.');
  expect(raceSays(end('bike'), WEEK_HOURS)).toBe('You win, on a bike! 840 km to 660.');
});

test('you rest sixteen hours a day and the whale never does', () => {
  let resting = 0;
  for (let h = 0; h < WEEK_HOURS; h++) {
    const [a, b] = [raceAt(h, 'run', track), raceAt(h + 1, 'run', track)];
    expect(b.whale).toBeGreaterThan(a.whale);
    expect(b.whaleDay).toBeGreaterThan(a.whaleDay);
    if (a.resting) { resting++; expect(b.you).toBeCloseTo(a.you); } else expect(b.you - a.you).toBeCloseTo(8);
  }
  expect(resting).toBe(16 * 7);
});

test('it starts level on 24 December, with you on the move, and ends on 31 December', () => {
  expect(raceAt(0, 'walk', track)).toMatchObject({ you: 0, whale: 0, youDay: 70, whaleDay: 70, resting: false, over: false });
  expect(end('walk')).toMatchObject({ whaleDay: 77, over: true });
  expect(track.days[70]![0]).toBe('2010-12-24');
});

test('the clock says which day it is, and who is resting', () => {
  expect(raceSays(raceAt(50, 'walk', track), 50)).toBe('Day 3 of 7. Go!');
  expect(raceSays(raceAt(60, 'walk', track), 60)).toBe('Day 3 of 7. You are resting. The whale is not.');
});
