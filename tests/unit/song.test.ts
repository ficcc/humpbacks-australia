import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the loudness track fits the recording', () => {
  const track = JSON.parse(readFileSync('site/src/dive/song.json', 'utf8')) as { seconds: number; step: number; loud: number[] };
  expect(track.seconds).toBeGreaterThan(50);
  expect(Math.abs(track.loud.length * track.step - track.seconds)).toBeLessThan(0.2);
  expect(Math.max(...track.loud)).toBe(1);
  expect(Math.min(...track.loud)).toBeGreaterThanOrEqual(0);
  // A flat line would mean the measuring went wrong.
  expect(track.loud.filter((v) => v < 0.3).length).toBeGreaterThan(20);
  expect(track.loud.filter((v) => v > 0.6).length).toBeGreaterThan(20);
});
