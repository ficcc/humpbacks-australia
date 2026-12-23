import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the pages use nothing that tablets from before 2023 are missing', () => {
  const files = readdirSync('site/src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
  expect(files.length).toBeGreaterThan(20);
  const found = files.filter((f) => /\.(toSorted|toReversed|toSpliced)\(|\b(Object|Map)\.groupBy\(/.test(readFileSync(`site/src/${f}`, 'utf8')));
  expect(found).toEqual([]);
});
