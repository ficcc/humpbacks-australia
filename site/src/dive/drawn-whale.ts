/** Draws one humpback, facing right, along a spine that bends as it swims. */
export interface Pose { x: number; y: number; length: number; angle: number }
type Point = [x: number, y: number];
type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

// How far the body reaches above and below the spine, from nose (0) to tail (0.95), in body lengths.
const ALONG = [0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.655, 0.72, 0.8, 0.88, 0.95];
const ABOVE = [0.004, 0.02, 0.034, 0.047, 0.064, 0.088, 0.097, 0.092, 0.078, 0.07, 0.052, 0.034, 0.021, 0.017];
const BELOW = [0.012, 0.034, 0.06, 0.088, 0.112, 0.122, 0.112, 0.092, 0.068, 0.056, 0.042, 0.029, 0.02, 0.016];
const BUMPS: Point[] = [[0.025, -0.012], [0.05, -0.022], [0.08, -0.028], [0.11, -0.034], [0.145, -0.04], [0.04, -0.002], [0.075, -0.008], [0.11, -0.012], [0.15, -0.018], [0.03, 0.032], [0.055, 0.044]];
/** Where the nose is, ahead of the middle, in body lengths. */
export const NOSE = 0.46;
/** What can be seen of it: from the chin, ahead of the middle, to the tips of the tail, in body lengths. */
export const FRONT = 0.446;
export const SPAN = 1.088;

function reach(profile: number[], s: number): number {
  const i = Math.max(1, ALONG.findIndex((at) => s <= at));
  return mix(profile[i - 1]!, profile[i]!, ease((s - ALONG[i - 1]!) / (ALONG[i]! - ALONG[i - 1]!)));
}
const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n));
const jaw = (s: number) => (s < 0.17 ? mix(0.012, 0.05, s / 0.17) : mix(0.05, reach(BELOW, s) * 1.02, ease((s - 0.17) / 0.45)));

function curve(ctx: Ctx, points: Point[], start: boolean): void {
  points.forEach((p, i) => {
    if (i > 0) ctx.quadraticCurveTo(...points[i - 1]!, (points[i - 1]![0] + p[0]) / 2, (points[i - 1]![1] + p[1]) / 2);
    else if (start) ctx.moveTo(...p);
    else ctx.lineTo(...p);
  });
  ctx.lineTo(...points.at(-1)!);
}

export function drawWhale(ctx: Ctx, { x, y, length: L, angle }: Pose, time: number): void {
  const bend = (s: number) => Math.sin(time * 1.5 - s * 3.4) * L * 0.05 * s ** 2.2;
  const slope = (s: number) => Math.atan((bend(s - 0.01) - bend(s + 0.01)) / (0.02 * L));
  /** A point on the body: how far along the spine, and how far from it (down is positive). */
  const at = (s: number, off: number): Point => [(NOSE - s) * L - Math.sin(slope(s)) * off * L, bend(s) + Math.cos(slope(s)) * off * L];

  const flipper = (s: number, off: number, size: number, turn: number, colour: string) => {
    ctx.save();
    ctx.translate(...at(s, off));
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.moveTo(size * 0.02, -size * 0.09);
    for (let k = 1; k <= 7; k++) {
      const wide = 0.1 * (1 - (k / 7) * 0.55);
      ctx.quadraticCurveTo(-size * (k / 7 - 0.09), -size * (wide + 0.05), (-size * k * 0.98) / 7, -size * wide * 0.72);
    }
    ctx.quadraticCurveTo(-size * 1.06, size * 0.02, -size * 0.93, size * 0.045);
    ctx.quadraticCurveTo(-size * 0.45, size * 0.16, -size * 0.02, size * 0.12);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.restore();
  };

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const flap = Math.sin(time * 1.1) * 0.16;
  flipper(0.3, 0.05, L * 0.25, -1.05 - flap, '#1a3340');

  ctx.save();
  ctx.translate(...at(0.94, 0));
  ctx.rotate(slope(0.93));
  const F = L * 0.15;
  const beat = 1 + Math.sin(time * 1.5 - 3.2) * 0.12;
  for (const [side, spread, colour] of [[-1, 0.86 * beat, '#2c4f61'], [1, 0.62 / beat, '#1f3c4c']] as const) {
    const up = side * F * spread;
    ctx.beginPath();
    ctx.moveTo(F * 0.12, 0);
    ctx.bezierCurveTo(-F * 0.12, up * 0.2, -F * 0.5, up * 0.75, -F * 0.98, up * 1.12);
    ctx.bezierCurveTo(-F * 0.92, up * 0.7, -F * 0.82, up * 0.34, -F * 0.52, 0);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.restore();

  const fin = (s: number) => (s > 0.6 && s < 0.7 ? 0.03 * Math.sin(((s - 0.6) / 0.1) * Math.PI) * (s < 0.65 ? 0.75 : 1) : 0);
  const back = ctx.createLinearGradient(0, -L * 0.1, 0, L * 0.12);
  back.addColorStop(0, '#3f6675');
  back.addColorStop(0.5, '#27475a');
  back.addColorStop(1, '#1c3646');
  ctx.beginPath();
  curve(ctx, steps(0, 0.95, 44).map((s) => at(s, -reach(ABOVE, s) - fin(s))), true);
  curve(ctx, steps(0.95, 0, 44).map((s) => at(s, reach(BELOW, s))), false);
  ctx.closePath();
  ctx.fillStyle = back;
  ctx.fill();

  // The pale throat, with its grooves.
  ctx.save();
  ctx.clip();
  const pale = ctx.createLinearGradient(0, 0, 0, L * 0.12);
  pale.addColorStop(0, '#dfeae5');
  pale.addColorStop(1, '#a9c3c2');
  ctx.beginPath();
  curve(ctx, steps(0, 0.62, 24).map((s) => at(s, jaw(s))), true);
  curve(ctx, steps(0.62, 0, 24).map((s) => at(s, 0.2)), false);
  ctx.closePath();
  ctx.fillStyle = pale;
  ctx.fill();
  ctx.strokeStyle = '#5d8088';
  ctx.lineWidth = Math.max(1, L * 0.0022);
  ctx.beginPath();
  for (let i = 1; i < 9; i++) {
    steps(0.02 + 0.01 * i, 0.434 + 0.014 * i, 16).forEach((s, j) => {
      const p = at(s, mix(jaw(s) + 0.004, reach(BELOW, s), i / 9));
      if (j) ctx.lineTo(...p); else ctx.moveTo(...p);
    });
  }
  ctx.stroke();
  ctx.restore();

  const dot = (p: Point, r: number, colour: string, squash = 1) => {
    ctx.beginPath();
    ctx.ellipse(...p, r, r * squash, 0, 0, TAU);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  ctx.strokeStyle = '#16303d';
  ctx.lineWidth = Math.max(1.5, L * 0.004);
  ctx.lineCap = 'round';
  ctx.beginPath();
  steps(0.004, 0.185, 16).forEach((s, i) => {
    const p = at(s, mix(0.012, 0.05, s / 0.17) + Math.max(0, s - 0.15) * 0.6);
    if (i) ctx.lineTo(...p); else ctx.moveTo(...p);
  });
  ctx.stroke();
  const eye = at(0.196, 0.036);
  dot(eye, L * 0.0115, '#8fb0b4', 0.75);
  dot(eye, L * 0.0068, '#0b1d26');
  dot([eye[0] + L * 0.002, eye[1] - L * 0.0025], L * 0.002, '#fff');
  for (const [s, off] of BUMPS) dot(at(s, off), L * 0.0042, '#5f8794');
  flipper(0.27, 0.07, L * 0.3, -0.72 + flap, '#34586a');
  ctx.restore();
}
