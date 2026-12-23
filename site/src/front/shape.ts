/**
 * A humpback made from sums: an illustration, not a scan. Its nose points along +x, its back up +y, and its left side is +z.
 * It is ten units long. `s` runs along the body from the nose, 0 to 1, and `a` runs round it: 0 at its left side, a quarter turn at its back.
 */
import { blotches, clamp, curve, mix, rise, scatter3 } from './curve.ts';

export type Vec3 = [x: number, y: number, z: number];

export interface Sheet {
  position: Float32Array;
  /** Where each point goes when the mouth is wide open. */
  open: Float32Array;
  normal: Float32Array;
  openNormal: Float32Array;
  color: Float32Array;
  index: number[];
}
/** A sheet of skin, with where each row and point is on the body. */
export interface Skin extends Sheet { across: number; along: number[]; around: number[] }

export const GROOVES = 24;
const PI = Math.PI;

/* Half heights and half widths of the body, as shares of its length. */
const above = curve([[0, 0.006], [0.02, 0.018], [0.06, 0.03], [0.12, 0.043], [0.16, 0.055], [0.2, 0.064], [0.3, 0.087], [0.4, 0.097], [0.5, 0.093], [0.6, 0.081], [0.72, 0.054], [0.8, 0.037], [0.88, 0.025], [0.95, 0.018]]);
const below = curve([[0, 0.014], [0.02, 0.036], [0.06, 0.062], [0.12, 0.089], [0.2, 0.112], [0.3, 0.122], [0.4, 0.113], [0.5, 0.093], [0.6, 0.069], [0.72, 0.043], [0.8, 0.03], [0.88, 0.022], [0.95, 0.016]]);
const wide = curve([[0, 0.012], [0.02, 0.034], [0.06, 0.053], [0.12, 0.071], [0.2, 0.088], [0.3, 0.103], [0.4, 0.104], [0.5, 0.093], [0.6, 0.073], [0.72, 0.045], [0.8, 0.029], [0.88, 0.018], [0.95, 0.011]]);
const lipLine = curve([[0, 0.004], [0.06, 0.012], [0.12, 0.02], [0.17, 0.034], [0.2, 0.05], [0.23, 0.056], [0.4, 0.045], [0.6, 0.03], [0.95, 0.007]]);

const xAt = (s: number) => 4.6 - 10 * s;
export function skin(s: number, a: number): Vec3 {
  const [c, n] = [Math.cos(a), Math.sin(a)];
  return [xAt(s), (n > 0 ? above(s) : below(s)) * 10 * Math.sign(n) * Math.abs(n) ** 0.92, wide(s) * 10 * Math.sign(c) * Math.abs(c) ** 0.92];
}
/** How far round the body the lip is. */
const lip = (s: number) => -Math.asin(Math.min(0.93, lipLine(s) / below(s)));

/* The mouth opens about a hinge behind its corner. */
const HINGE = 0.205;
const [HX, HY] = [xAt(HINGE), -lipLine(HINGE) * 10];
function turn([x, y, z]: Vec3, angle: number): Vec3 {
  const [c, n] = [Math.cos(angle), Math.sin(angle)];
  return [HX + (x - HX) * c - (y - HY) * n, HY + (x - HX) * n + (y - HY) * c, z];
}
/** Behind the corner of the mouth the two sheets are one skin, so their shared edge stays put. */
const hold = (s: number, edge: number) => mix(1, rise(0, 0.22, edge), rise(HINGE - 0.012, HINGE + 0.02, s));
export function jawDown(p: Vec3, s: number, edge = 1): Vec3 {
  if (s > 0.6) return p;
  const [x, y, z] = turn(p, -0.62 * (1 - rise(0.15, 0.31, s)) * hold(s, edge));
  const full = rise(0.05, 0.2, s) * (1 - rise(0.34, 0.56, s)) * clamp(HY - p[1]);
  return [x, y - full * 0.55, z * (1 + full * 0.3)];
}
export const headUp = (p: Vec3, s: number, edge = 1): Vec3 => (s > 0.3 ? p : turn(p, 0.13 * (1 - rise(0.12, 0.3, s)) * hold(s, edge)));

/* Colours, in the linear light that shading is worked out in. */
const rgb = (hex: string): Vec3 => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as Vec3;
const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const [BACK, DARK, FLANK, WHITE, PINK, DEEP, GROOVE, SHELL, PUPIL, SLIT] = ['#2c4252', '#16232d', '#3f5a69', '#e9efec', '#b9777a', '#5a2f38', '#6d7f86', '#d9d3c0', '#04070a', '#05090c'].map(rgb) as [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3];

/** For every point, the direction the surface faces. */
function facing(points: Float32Array, index: number[]): Float32Array {
  const out = new Float32Array(points.length);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ux, uy, uz] = [points[c]! - points[b]!, points[c + 1]! - points[b + 1]!, points[c + 2]! - points[b + 2]!];
    const [vx, vy, vz] = [points[a]! - points[b]!, points[a + 1]! - points[b + 1]!, points[a + 2]! - points[b + 2]!];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) out[p + k]! += n[k]!;
  }
  for (let i = 0; i < out.length; i += 3) level(out, i);
  return out;
}
function level(list: Float32Array, i: number): void {
  const long = Math.hypot(list[i]!, list[i + 1]!, list[i + 2]!) || 1;
  for (let k = 0; k < 3; k++) list[i + k]! /= long;
}

interface Point { p: Vec3; o?: Vec3; c: Vec3 }
function finish(points: Point[], index: number[]): Sheet {
  const position = new Float32Array(points.flatMap(({ p }) => p));
  const open = new Float32Array(points.flatMap(({ p, o }) => o ?? p));
  return { position, open, normal: facing(position, index), openNormal: facing(open, index), color: new Float32Array(points.flatMap(({ c }) => c)), index };
}
/** A sheet of rows and columns, bent into shape. */
function grid(rows: number, across: number, at: (row: number, column: number) => Point): Sheet {
  const points: Point[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= across; j++) {
      const a = points.push(at(i / rows, j / across)) - 1;
      if (i < rows && j < across) index.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  }
  return finish(points, index);
}

/** Rows are closer together at the head, where there is more to see. */
const rowAt = (t: number) => 0.95 * t ** 1.22;

function back(rows: number, across: number): Skin {
  const along = Array.from({ length: rows + 1 }, (_, i) => rowAt(i / rows));
  const around: number[] = [];
  const sheet = grid(rows, across, (t, v) => {
    const s = rowAt(t);
    const a = mix(lip(s), PI - lip(s), v);
    around.push(a);
    const p = skin(s, a);
    const ridge = Math.exp(-(((v - 0.5) / 0.06) ** 2));
    const knuckles = 0.05 * rise(0.66, 0.72, s) * (1 - rise(0.9, 0.94, s)) * Math.abs(Math.sin((s - 0.66) * 78));
    const splashguard = 0.1 * Math.exp(-(((v - 0.5) / 0.1) ** 4)) * rise(0.12, 0.158, s) * (1 - rise(0.17, 0.24, s));
    p[1] += ridge * (knuckles + 0.03 * rise(0, 0.04, s) * (1 - rise(0.1, 0.15, s))) + splashguard;
    const n = blotches(p[0] * 1.3, p[1] * 2, p[2] * 2);
    const up = Math.sin(a);
    const skinColour = blend(blend(FLANK, BACK, rise(-0.1, 0.55, up)), DARK, rise(0.4, 1, up) * 0.55 + (n - 0.5) * 0.5);
    return { p, o: headUp(p, s, Math.min(v, 1 - v)), c: blend(skinColour, WHITE, rise(0.6, 0.78, n) * (1 - rise(-0.05, 0.35, up)) * 0.55) };
  });
  return { ...sheet, across, along, around };
}

function belly(rows: number, across: number): Skin {
  const along = Array.from({ length: rows + 1 }, (_, i) => rowAt(i / rows));
  const around: number[] = [];
  const sheet = grid(rows, across, (t, v) => {
    const s = rowAt(t);
    const a = mix(-PI - lip(s), lip(s), v);
    around.push(a);
    const p = skin(s, a);
    const edge = Math.min(v, 1 - v);
    const grooved = rise(0.012, 0.05, s) * (1 - rise(0.5, 0.585, s)) * rise(0.035, 0.085, edge) * (1 - Math.abs(Math.sin(v * PI * GROOVES)) ** 0.55);
    const pinch = 1 - (grooved * 0.075) / (below(s) * 10 + 0.05);
    p[1] *= pinch;
    p[2] *= pinch;
    const n = blotches(p[0] * 1.1 + 9, p[1] * 1.6, p[2] * 1.6);
    const pale = clamp(rise(0.12, 0.34, edge + (n - 0.5) * 0.24) * (1 - rise(0.5, 0.8, s + (n - 0.5) * 0.25)));
    return { p, o: jawDown(p, s, edge), c: blend(blend(blend(FLANK, BACK, n), WHITE, pale), GROOVE, grooved * 0.85) };
  });
  return { ...sheet, across, along, around };
}
/** Behind the corner of the mouth the two sheets are one skin, so they must catch the light as one. */
function stitch(top: Skin, bottom: Skin): void {
  for (const [name, from] of [['normal', HINGE], ['openNormal', 0.3]] as const) {
    const [A, B] = [top[name], bottom[name]];
    for (const [i, s] of top.along.entries()) {
      if (s < from) continue;
      for (const [ja, jb] of [[0, bottom.across], [top.across, 0]] as const) {
        const [a, b] = [(i * (top.across + 1) + ja) * 3, (i * (bottom.across + 1) + jb) * 3];
        for (let k = 0; k < 3; k++) A[a + k] = B[b + k] = A[a + k]! + B[b + k]!;
        level(A, a);
        level(B, b);
      }
    }
  }
}

const mouthSide = (top: boolean) => grid(60, 24, (t, v) => {
  const s = 0.004 + t * (HINGE + 0.012);
  const [x, y, z] = skin(s, lip(s));
  const arch = Math.sin(v * PI) * (1 - rise(0.13, 0.215, s));
  const p: Vec3 = [x - 0.01, y + arch * (top ? above(s) * 6 : -below(s) * 6.2), mix(z, -z, v) * 0.985];
  return { p, o: top ? headUp(p, s) : jawDown(p, s), c: blend(PINK, DEEP, rise(0.04, 0.2, s) * 0.9 + (top ? 0.25 : 0)) };
});

function baleen(): Sheet {
  const EACH_SIDE = 150;
  const PLATE = { root: { dark: rgb('#12120f'), pale: rgb('#23231f') }, tip: { dark: rgb('#57513d'), pale: rgb('#857c5e') } };
  const points: Point[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < EACH_SIDE; i++) {
      const s = mix(0.016, 0.192, i / EACH_SIDE);
      const [x, y, z0] = skin(s, lip(s));
      const w = 0.0125 * (i % 2 ? 1 : 0.82);
      const long = 0.62 * Math.sin(PI * mix(0.12, 0.93, i / EACH_SIDE)) ** 0.7;
      const z = z0 * 0.9 * side;
      const k = points.length;
      const plate: Vec3[] = [[x - w, y + 0.03, z], [x + w, y + 0.03, z], [x - w * 0.7, y - long, z * 0.86], [x + w * 0.7, y - long, z * 0.86]];
      // Folded away flat while the mouth is shut.
      for (const [j, p] of plate.entries()) points.push({ p: [p[0], y + (j > 1 ? -0.02 : 0.03), z * 0.95], o: headUp(p, s), c: PLATE[j > 1 ? 'tip' : 'root'][i % 2 ? 'pale' : 'dark'] });
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  return finish(points, index);
}

interface Stud { p: Vec3; r?: number; c: Vec3; size?: Vec3; move?: (p: Vec3) => Vec3 }
/** Small round things that sit on the skin. */
function studs(list: Stud[]): Sheet {
  const [ROUND, RINGS] = [10, 7];
  const points: Point[] = [];
  const index: number[] = [];
  for (const { p, r = 1, c, size: given, move } of list) {
    const size: Vec3 = given ?? [1, 1, 1];
    const k = points.length;
    for (let i = 0; i <= RINGS; i++) {
      for (let j = 0; j <= ROUND; j++) {
        const [down, turned] = [(i / RINGS) * PI, (j / ROUND) * 2 * PI];
        const q: Vec3 = [p[0] - Math.cos(turned) * Math.sin(down) * r * size[0], p[1] + Math.cos(down) * r * size[1], p[2] + Math.sin(turned) * Math.sin(down) * r * size[2]];
        const at = points.push({ p: q, o: move?.(q), c }) - 1 - k;
        if (i === RINGS || j === ROUND) continue;
        const [a, b, d, e] = [k + at + 1, k + at, k + at + ROUND + 1, k + at + ROUND + 2];
        if (i > 0) index.push(a, b, e);
        if (i < RINGS - 1) index.push(b, d, e);
      }
    }
  }
  return finish(points, index);
}

/** The same place on the whale's other side. */
const mirrored = (side: number, a: number) => (side > 0 ? a : PI - a);
function knobs(): Sheet {
  const BUMP = blend(FLANK, WHITE, 0.14);
  const list: { p: Vec3; r: number; c: Vec3; s: number; low?: boolean; size?: Vec3 }[] = [];
  for (let i = 0; i < 7; i++) {
    const s = 0.016 + i * 0.02;
    const [x, y, z] = skin(s, PI / 2);
    list.push({ p: [x, y + 0.03, z], r: 0.05 + 0.012 * (i % 3), c: BUMP, s });
  }
  for (const side of [1, -1]) {
    const row = (count: number, from: number, step: number, around: (s: number, i: number) => number, size: (i: number) => number, low = false) => {
      for (let i = 0; i < count; i++) { const s = from + i * step; list.push({ p: skin(s, mirrored(side, around(s, i))), r: size(i), c: BUMP, s, low }); }
    };
    row(7, 0.03, 0.021, (_, i) => 0.95 + 0.05 * (i % 2), (i) => 0.052 + 0.01 * (i % 2));
    row(9, 0.018, 0.0175, (s) => lip(s) + 0.34, (i) => 0.05 + 0.012 * ((i * 7) % 3));
    row(8, 0.02, 0.019, (s) => lip(s) - 0.24, (i) => 0.052 + 0.012 * ((i * 5) % 3), true);
  }
  // Barnacles on the chin.
  for (let i = 0; i < 16; i++) {
    const s = 0.008 + scatter3(i, 1, 2) * 0.03;
    list.push({ p: skin(s, -PI / 2 + (scatter3(i, 3, 1) - 0.5) * 1.7), r: 0.035 + 0.03 * scatter3(i, 5, 5), c: SHELL, s, low: true, size: [1, 0.7, 1] });
  }
  for (const o of list) {
    const middle = (above(o.s) - below(o.s)) * 2;
    o.p = [o.p[0] - o.r * 0.12, mix(o.p[1], middle, o.r * 0.55), o.p[2] * (1 - o.r * 0.5)];
    if (o.c === BUMP) o.r *= 0.92;
  }
  // The very tip of the snout and of the chin.
  const tip = skin(0, 0)[0] - 0.03;
  list.push({ p: [tip, 0, 0], r: 1, size: [0.06, 0.075, 0.125], c: BACK, s: 0 }, { p: [tip, -0.075, 0], r: 1, size: [0.06, 0.075, 0.125], c: FLANK, s: 0, low: true });
  return studs(list.map((o) => ({ ...o, move: (p) => (o.low ? jawDown : headUp)(p, o.s) })));
}

/** Where things are on the body, as [s, a]. */
export const PLACES = { blowholes: [0.168, PI / 2], eye: [0.207, lip(0.207) + 0.2], flipper: [0.27, -0.62], fin: 0.655 } as const;

function blowholes(): Sheet {
  const [s, a] = PLACES.blowholes;
  const [x, y] = skin(s, a);
  return studs([1, -1].map((side) => ({ p: [x - 0.02, y + 0.088, side * 0.07], size: [0.13, 0.022, 0.022], c: SLIT, move: (p) => headUp(p, s) })));
}
function eyes(): Sheet {
  return studs([1, -1].flatMap((side): Stud[] => {
    const [x, y, z] = skin(PLACES.eye[0], mirrored(side, PLACES.eye[1]));
    return [
      { p: [x, y, z - side * 0.055], size: [0.155, 0.12, 0.09], c: blend(FLANK, WHITE, 0.1) },
      { p: [x + 0.01, y, z + side * 0.012], size: [0.078, 0.066, 0.045], c: PUPIL },
      { p: [x + 0.035, y + 0.025, z + side * 0.05], r: 0.014, c: [1, 1, 1] },
    ];
  }));
}

const FLIPPER_SPAN = 3.15;
/** The front edge of a flipper, k of the way to its tip. */
const flipperEdge = (k: number) => 0.4 - 0.95 * k ** 1.7;
/** The middle of a flipper, k of the way to its tip, measured from the shoulder. */
export const alongFlipper = (side: number, k: number): Vec3 => [flipperEdge(k) - 0.3, 0, side * FLIPPER_SPAN * k];

function flipper(side: 1 | -1, rows: number): Sheet {
  const chord = curve([[0, 0.62], [0.1, 0.8], [0.35, 0.78], [0.65, 0.62], [0.88, 0.36], [0.97, 0.16], [1, 0.02]]);
  // The right one is the left one in a mirror, so its rows run the other way round.
  return grid(rows, 28, (k, j) => {
    const a = side * j * 2 * PI;
    const u = 0.5 + 0.5 * Math.cos(a);
    const y = (0.15 * (1 - k) ** 0.6 + 0.025) * Math.sin(a) * (0.35 + 0.65 * Math.sin(PI * clamp(u * 0.92 + 0.04)));
    const bumps = 0.11 * u ** 5 * (Math.abs(Math.sin(k * PI * 10.5)) ** 0.7 - 0.4) * (1 - k * 0.4);
    const p: Vec3 = [flipperEdge(k) - chord(k) * (1 - u) + bumps, y, side * k * FLIPPER_SPAN];
    const n = blotches(p[0] * 2, Math.abs(p[2]) * 2, side * 3);
    const c = Math.sin(a) < 0
      ? blend(WHITE, FLANK, rise(0.62, 0.8, n) * 0.6)
      : blend(blend(BACK, DARK, 0.35), WHITE, clamp(rise(0.8, 1, u) * 0.55 + rise(0.63, 0.75, n) * 0.4));
    return { p, c };
  });
}

function flukes(rows: number): Sheet {
  const front = curve([[0, 0.42], [0.15, 0.2], [0.5, -0.38], [0.8, -0.86], [1, -1.22]]);
  const rear = curve([[0, -0.52], [0.06, -0.74], [0.2, -0.98], [0.5, -1.08], [0.8, -1.12], [1, -1.24]]);
  return grid(rows, 28, (q, j) => {
    const side = q * 2 - 1;
    const k = Math.abs(side);
    const a = j * PI * 2;
    const [u, up] = [0.5 + 0.5 * Math.cos(a), Math.sin(a)];
    const ragged = u < 0.5 ? (Math.abs(Math.sin(k * 29)) * 0.05 + Math.abs(Math.sin(k * 61)) * 0.02) * (1 - k) * rise(0.05, 0.15, k) : 0;
    const p: Vec3 = [
      mix(rear(k) + ragged, front(k), u) + xAt(0.95) + 0.1,
      (0.13 * (1 - k) ** 1.2 + 0.018) * up * (0.3 + 0.7 * Math.sin(PI * clamp(u * 0.9 + 0.05))),
      side * 1.68,
    ];
    const n = blotches(p[0] * 2.4 + 4, p[2] * 2.4, 2);
    const rim = Math.min(u, 1 - u) * 2;
    const pale = clamp(rise(0.1, 0.34, rim + (n - 0.5) * 0.5) * rise(0.06, 0.24, k + (n - 0.5) * 0.2) * (1 - rise(0.84, 0.97, k)));
    return { p, c: up < 0 ? blend(DARK, WHITE, pale) : blend(BACK, DARK, n) };
  });
}

/** The top of the small fin on the hump. */
export const finTop: Vec3 = [xAt(PLACES.fin) - 0.25, above(PLACES.fin) * 10 + 0.3, 0];
function dorsal(): Sheet {
  const chord = curve([[0, 1.35], [0.25, 0.7], [0.6, 0.4], [0.88, 0.2], [1, 0.02]]);
  return grid(26, 24, (k, j) => {
    const a = j * PI * 2;
    const u = 0.5 + 0.5 * Math.cos(a);
    return {
      p: [xAt(PLACES.fin) + 0.62 - 1.02 * k ** 0.8 - chord(k) * (1 - u), above(PLACES.fin) * 10 - 0.09 + k * 0.52, Math.sin(a) * (0.11 * (1 - k) + 0.02) * (0.4 + 0.6 * Math.sin(PI * clamp(u * 0.9 + 0.05)))],
      c: blend(BACK, DARK, 0.6),
    };
  });
}

export type Sheets = Record<'palate' | 'floor' | 'baleen' | 'knobs' | 'blowholes' | 'eyes' | 'dorsal' | 'flukes' | 'flipper' | 'otherFlipper', Sheet> & Record<'back' | 'belly', Skin>;

/** Every part of the whale's surface. Phones get fewer points. */
export function whaleSheets(detail: 1 | 0.6): Sheets {
  const some = (n: number) => Math.round(n * detail);
  const [top, bottom] = [back(some(230), some(80)), belly(some(230), GROOVES * some(11))];
  stitch(top, bottom);
  return {
    back: top, belly: bottom, palate: mouthSide(true), floor: mouthSide(false), baleen: baleen(), knobs: knobs(), blowholes: blowholes(), eyes: eyes(),
    dorsal: dorsal(), flukes: flukes(some(150)), flipper: flipper(1, some(90)), otherFlipper: flipper(-1, some(90)),
  };
}
