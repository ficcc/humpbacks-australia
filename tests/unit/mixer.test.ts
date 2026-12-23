import { expect, test } from 'vitest';
import { add, MOST, takeOut } from '../../site/src/song/mixer.ts';
import type { PieceId } from '../../site/src/song/player.ts';

test('a piece goes to the end of the line, and may be used again', () => {
  expect(add([], 'nH')).toEqual(['nH']);
  expect(add(['nH', 'oA'], 'nH')).toEqual(['nH', 'oA', 'nH']);
});

test('six fill the line, and a seventh changes nothing', () => {
  const full: PieceId[] = ['nH', 'nI', 'nJ', 'oA', 'oB', 'oC'];
  expect(full).toHaveLength(MOST);
  expect(add(full, 'oD')).toBe(full);
});

test('only the piece asked for is taken out, and the line given stays as it was', () => {
  const line: PieceId[] = ['nH', 'oA', 'nH'];
  expect(takeOut(line, 2)).toEqual(['nH', 'oA']);
  expect(takeOut(line, 0)).toEqual(['oA', 'nH']);
  expect(line).toHaveLength(3);
});
