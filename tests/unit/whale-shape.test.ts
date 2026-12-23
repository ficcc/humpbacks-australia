import { describe, expect, test } from 'vitest';
import { curve } from '../../site/src/front/curve.ts';
import { GROOVES, type Sheet, skin, whaleSheets } from '../../site/src/front/shape.ts';

const METRES = 15;
const axis = (sheet: Sheet, k: number) => Array.from({ length: sheet.position.length / 3 }, (_, i) => sheet.position[i * 3 + k]!);
const span = (values: number[]) => Math.max(...values) - Math.min(...values);

test('a curve passes through its points and never overshoots', () => {
  const points: [number, number][] = [[0, 0.1], [0.2, 0.9], [0.5, 0.95], [0.6, 0.2], [1, 0.25]];
  const f = curve(points);
  for (const [x, y] of points) expect(f(x)).toBeCloseTo(y, 9);
  for (let i = 0; i < points.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
    for (let j = 0; j <= 200; j++) {
      const y = f(x0 + ((x1 - x0) * j) / 200);
      expect(y).toBeGreaterThanOrEqual(Math.min(y0, y1) - 1e-9);
      expect(y).toBeLessThanOrEqual(Math.max(y0, y1) + 1e-9);
    }
  }
  expect([f(-1), f(2)]).toEqual([0.1, 0.25]);
});

describe.each([['a computer', 1], ['a phone', 0.6]] as const)('the whale drawn for %s', (_, detail) => {
  const sheets = whaleSheets(detail);
  const long = Math.max(...axis(sheets.back, 0)) - (Math.min(...axis(sheets.flukes, 0)) + Math.min(...axis(sheets.back, 0))) / 2;

  test('is ten units long, which stands for 15 metres', () => { expect(Math.abs(long - 10)).toBeLessThan(0.3); });

  test('has flippers almost a third as long as its body', () => {
    const share = span(axis(sheets.flipper, 2)) / long;
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(1 / 3);
  });

  test('has a tail about as wide as a car is long, within what the sources measured', () => {
    const wide = (span(axis(sheets.flukes, 2)) / long) * METRES;
    expect(wide).toBeGreaterThan(4);
    expect(wide).toBeLessThan(5.5);
  });

  test('has the 14 to 35 throat grooves of a real humpback', () => {
    expect(GROOVES).toBeGreaterThanOrEqual(14);
    expect(GROOVES).toBeLessThanOrEqual(35);
    // Count them half way along the throat: each one is nearer the middle of the body than the skin beside it.
    const rows = sheets.belly.position.length / 3;
    const per = sheets.belly.across + 1;
    const row = Math.round((rows / per) * 0.35);
    const depth = Array.from({ length: per }, (_, j) => Math.hypot(sheets.belly.position[(row * per + j) * 3 + 1]!, sheets.belly.position[(row * per + j) * 3 + 2]!));
    const smooth = depth.map((_, j) => { const [, y, z] = skin(sheets.belly.along[row]!, sheets.belly.around[row * per + j]!); return Math.hypot(y, z); });
    const dent = depth.map((d, j) => smooth[j]! - d);
    const dips = dent.filter((d, j) => d > 0.02 && d >= (dent[j - 1] ?? 9) && d > (dent[j + 1] ?? 9));
    expect(dips.length).toBeGreaterThanOrEqual(14);
    expect(dips.length).toBeLessThanOrEqual(GROOVES);
  });

  test('has no gap along its closed lips', () => {
    const { back, belly } = sheets;
    for (let i = 0; i < back.along.length; i++) {
      const [a, b] = [i * (back.across + 1), i * (belly.across + 1) + belly.across];
      for (const [p, q] of [[a, b], [a + back.across, b - belly.across]] as const) {
        for (let k = 0; k < 3; k++) expect(Math.abs(back.position[p * 3 + k]! - belly.position[q * 3 + k]!)).toBeLessThan(0.001);
      }
    }
  });

  test('opens its mouth without moving anything behind the throat', () => {
    let widest = 0;
    for (const sheet of [sheets.back, sheets.belly]) {
      for (let i = 0; i < sheet.position.length / 3; i++) {
        const moved = Math.hypot(...[0, 1, 2].map((k) => sheet.position[i * 3 + k]! - sheet.open[i * 3 + k]!));
        if (sheet.along[Math.floor(i / (sheet.across + 1))]! > 0.6) expect(moved).toBe(0); else widest = Math.max(widest, moved);
      }
    }
    expect(widest).toBeGreaterThan(0.8);
  });

  test('has no broken numbers, and no triangle pointing at a missing point', () => {
    for (const [name, sheet] of Object.entries(sheets)) {
      const points = sheet.position.length / 3;
      for (const list of [sheet.position, sheet.open, sheet.color, sheet.normal, sheet.openNormal]) {
        expect(list.length, name).toBe(points * 3);
        expect(list.every(Number.isFinite), name).toBe(true);
      }
      expect(sheet.index.length % 3, name).toBe(0);
      expect(sheet.index.every((i) => i >= 0 && i < points), name).toBe(true);
    }
  });

  test('has skin that faces outwards', () => {
    for (const [name, sheet] of [['back', sheets.back], ['belly', sheets.belly]] as const) {
      let out = 0;
      let all = 0;
      for (let i = 0; i < sheet.position.length / 3; i++) {
        const s = sheet.along[Math.floor(i / (sheet.across + 1))]!;
        if (s < 0.1 || s > 0.8) continue;
        all++;
        if (sheet.position[i * 3 + 1]! * sheet.normal[i * 3 + 1]! + sheet.position[i * 3 + 2]! * sheet.normal[i * 3 + 2]! > 0) out++;
      }
      expect(out / all, name).toBeGreaterThan(0.97);
    }
    // The thin parts face up on top and down underneath.
    for (const [name, sheet, middle] of [['flipper', sheets.flipper, 0], ['otherFlipper', sheets.otherFlipper, 0], ['flukes', sheets.flukes, 0]] as const) {
      const agree = axis(sheet, 1).map((y, i) => (y - middle) * sheet.normal[i * 3 + 1]!).filter((v) => v !== 0);
      expect(agree.filter((v) => v > 0).length / agree.length, name).toBeGreaterThan(0.9);
    }
  });
});

test('the whale drawn for a phone has fewer points', () => {
  const count = (detail: 1 | 0.6) => Object.values(whaleSheets(detail)).reduce((n, s) => n + s.position.length / 3, 0);
  expect(count(0.6)).toBeLessThan(count(1) * 0.55);
});
