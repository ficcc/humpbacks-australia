import { expect, test } from 'vitest';
import { allowedPerson, findPrivate } from '../../scripts/check-private.ts';

const at = '@';
test.each([
  ['someone' + at + 'example.com', ['email']],
  ['123+someone' + at + 'users.noreply.github.com', []],
  ['noreply' + at + 'anthropic.com', []],
  ['someone' + at + 'anthropic.com', ['email']],
  ['C:' + '\\Users\\someone\\x', ['local-path']],
  ['C:/Us' + 'ers/someone/x', ['local-path']],
  ['/ho' + 'me/someone/x', ['local-path']],
  ['ghp' + '_' + 'a'.repeat(36), ['token']],
  ['Andrews-Goff and others, 2023', []],
  ['"@playwright/test": "^1.66.1"', []],
])('%s', (text, expected) => expect(findPrivate(text)).toEqual(expected));

test('only neutral identities may author or commit', () => {
  expect(allowedPerson('humpback-site', 'author')).toBe(true);
  expect(allowedPerson('github-actions[bot]', 'author')).toBe(true);
  expect(allowedPerson('GitHub', 'committer')).toBe(true);
  expect(allowedPerson('GitHub', 'author')).toBe(false);
  expect(allowedPerson('Any Other Name', 'author')).toBe(false);
});
