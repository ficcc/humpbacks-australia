import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { licences } from '../../scripts/licences.ts';

test('the site carries the licence of everything in it that others made', () => {
  const text = licences();
  // What the site's own scripts and styles take from others.
  const own = readdirSync('site/src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|css)$/.test(f)).map((f) => readFileSync(`site/src/${f}`, 'utf8')).join('\n');
  const others = new Set([...own.matchAll(/(?:from|import) '((?:@[a-z-]+\/)?[a-z][a-z\d-]*)(?:\/[^']*)?'/g)].map((m) => m[1]!));
  expect([...others].sort()).toEqual(['@fontsource/source-sans-3', '@fontsource/source-serif-4', 'three']);
  for (const name of others) expect(text).toContain(readFileSync(`node_modules/${name}/LICENSE`, 'utf8').split('\n').slice(1).join('\n').trim());
  // Who made them, as they say it themselves.
  expect(text).toMatch(/Source Serif 4.*\n+.*Adobe.*Reserved Font Name ‘Source’/);
  expect(text).toMatch(/Source Sans 3.*\n+.*Adobe.*Reserved Font Name ‘Source’/);
  expect(text).toMatch(/three\.js.*\n+The MIT License\n+Copyright © [\d-]+ three\.js authors/);
});
