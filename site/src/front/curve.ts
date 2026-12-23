export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 before a, 1 after b, and a gentle rise between. */
export const rise = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A smooth line through the points that never goes above or below its neighbours (Fritsch and Carlson's method). */
export function curve(points: [x: number, y: number][]): (x: number) => number {
  const n = points.length;
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));
  const lean = points.map((_, i) => {
    const [before, after] = [slopes[i - 1], slopes[i]];
    if (before === undefined) return after!;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (at) => {
    const x = clamp(at, points[0]![0], points[n - 1]![0]);
    let i = 0;
    while (i < n - 2 && x > points[i + 1]![0]) i++;
    const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * lean[i]! + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * lean[i + 1]!;
  };
}

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export { hash as scatter3 };

function noise(x: number, y: number, z: number): number {
  const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [rise(0, 1, x - X), rise(0, 1, y - Y), rise(0, 1, z - Z)];
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = [i & 1, (i >> 1) & 1, (i >> 2) & 1];
    sum += hash(X + a, Y + b, Z + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  }
  return sum;
}
/** Soft blotches, 0 to 1. */
export const blotches = (x: number, y: number, z: number): number =>
  noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
