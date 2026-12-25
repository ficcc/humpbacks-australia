import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/* Phones, tablets and computers that stopped being updated in 2022 are still used, often by children. tests/e2e/old-browsers.spec.ts looks at the pages as they show them. */
const files = (end: string) => readdirSync('site/src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith(end)).map((f) => ({ name: f.replaceAll('\\', '/'), text: readFileSync(`site/src/${f}`, 'utf8') }));
const using = (end: string, newer: RegExp) => files(end).flatMap(({ name, text }) => (text.match(newer) ?? []).map((found) => `${name}: ${found.trim()}`));

test('the scripts use nothing that browsers from 2022 are missing', () => {
  expect(files('.ts').length).toBeGreaterThan(20);
  expect(using('.ts', /\.(toSorted|toReversed|toSpliced|findLast|findLastIndex)\(|\b(Object|Map)\.groupBy\(|\b(translate|rotate|scale): ?\$\{|style\.(translate|rotate|scale)\b|matchMedia\([^)]*[<>]/g)).toEqual([]);
  // Asked for in one place, which draws a plain box where it is missing.
  expect(using('.ts', /if \('roundRect' in ctx\) ctx\.roundRect\(|\.roundRect\(/g)).toEqual(["dive/size.ts: if ('roundRect' in ctx) ctx.roundRect("]);
});

test('the styles need nothing that browsers from 2022 do not know', () => {
  expect(files('.css').length).toBeGreaterThan(5);
  expect(using('.css', /:has\(|@media[^{]*[<>]|scripting: enabled|[;{ ](translate|rotate|scale): [^;}]*|transition:[^;}]*\b(translate|rotate|scale)\b/g)).toEqual([]);
  // The height of a phone's screen with its address bar is asked for in one place, which has an answer for the others too.
  expect(using('.css', /[\d.][sld]v[hw]\b/g)).toEqual(['styles.css: 1svh', 'styles.css: 1svh', 'styles.css: 1lvh']);
});
