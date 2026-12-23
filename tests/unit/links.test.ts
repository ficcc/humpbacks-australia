import { expect, test } from 'vitest';
import { newHome } from '../../site/src/links.ts';

test('links to parts of the old single page lead to their new pages', () => {
  expect(newHome('#map')).toBe('map.html');
  expect(newHome('#whales')).toBe('whales.html');
  expect(newHome('#research')).toBe('research.html');
  expect(newHome('#sources')).toBe('research.html#sources');
  expect(newHome('#fact-andrews-goff-2023')).toBe('research.html#fact-andrews-goff-2023');
  expect(newHome('#source-inat')).toBe('research.html#source-inat');
});

test('everything else stays where it is', () => {
  for (const hash of ['', '#', '#dive', '#size', '#fact', '#mapped', '#fact-"><img src=x>', '#fact-//evil.example']) expect(newHome(hash), hash).toBeNull();
});
