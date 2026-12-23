import { clamp, ease, mix, scatter } from './canvas.ts';
import { drawWhale, type Pose } from './drawn-whale.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** The sea from the sunlit surface down to the dark. */
const COLOURS = [[43, 138, 156], [23, 102, 123], [13, 76, 96], [8, 56, 72], [5, 39, 52], [1, 12, 17]] as const;
export const SKY = '#efe9da';
const random = scatter(11);
const SPECKS = Array.from({ length: 70 }, () => ({ x: random(), y: random(), r: 0.5 + random() * 1.8, speed: 0.2 + random() }));
const DROPS = Array.from({ length: 70 }, () => [random(), random(), random(), random()] as const);

export interface Ring { r: number; width: number; x: number; y: number }
export interface SeaView {
  w: number; h: number; time: number;
  /** From `depthAt`. */
  u: number;
  /** How many scenes there are, so it knows when to surface. */
  last: number;
  whale: Pose;
  /** How loud the song is now, 0 to 1. */
  loud: number;
  rings: Ring[];
}

function colour(depth: number): string {
  const f = clamp(depth, 0, COLOURS.length - 1);
  const i = Math.min(COLOURS.length - 2, Math.floor(f));
  return `rgb(${COLOURS[i]!.map((v, k) => Math.round(mix(v, COLOURS[i + 1]![k]!, f - i))).join()})`;
}
/** 0 at the surface, 5 in the dark, and back up at the end. */
const darkness = (u: number, last: number) => (u < 1 ? 0 : u < last - 0.5 ? (u - 1) * 1.15 : mix(5, 0, ease(clamp((u - last + 0.5) / 0.6))));

const wave = (level: number, x: number, time: number) => level + Math.sin(x * 0.008 + time * 1.3) * 9 + Math.sin(x * 0.019 - time * 0.9) * 5;
function surface(ctx: Ctx, w: number, h: number, level: number, time: number): void {
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 16; x += 16) ctx.lineTo(x, wave(level, x, time));
  ctx.lineTo(w + 16, h);
  ctx.closePath();
}

/** The whale leaping out of the water. `leap` runs from 0, under the surface, to 1, high in the air. */
export function drawLeap(ctx: Ctx, { w, h, level, time, leap, x, length }: { w: number; h: number; level: number; time: number; leap: number; x: number; length: number }): void {
  const at = x - Math.cos(leap * Math.PI) * w * 0.05;
  const y = wave(level, at, time) + length * 0.62 - Math.sin(leap * Math.PI * 0.6) * length * 0.98;
  const foam = Math.sin(clamp(leap * 1.15) * Math.PI * 0.78);
  ctx.fillStyle = '#fff';
  if (leap > 0.05) {
    for (const [a, b, c, d] of DROPS) {
      const px = at - length * 0.12 + (a < 0.5 ? -1 : 1) * length * (0.05 + b * 0.42) * (0.5 + foam * 0.5);
      ctx.beginPath();
      ctx.arc(px, wave(level, px, time) - length * c * c * 0.36 * foam * (1 - b * 0.6) + 4, 1.5 + d * length * 0.014, 0, TAU);
      ctx.fill();
    }
  }
  drawWhale(ctx, { x: at, y, length, angle: -1.05 + leap * 0.22 }, 2 + leap * 3);
  surface(ctx, w, h, level + 2, time);
  const water = ctx.createLinearGradient(0, level, 0, h);
  water.addColorStop(0, 'rgba(43,138,156,.88)');
  water.addColorStop(1, 'rgb(23,102,123)');
  ctx.fillStyle = water;
  ctx.fill();
  if (leap <= 0.05) return;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 16; i++) {
    const off = (i / 15) * 2 - 1;
    const px = at - length * 0.12 + off * length * 0.34;
    const r = length * (0.03 + 0.022 * DROPS[i]![3]) * (1 - Math.abs(off) * 0.75);
    ctx.beginPath();
    ctx.arc(px, wave(level, px, time) + r * 0.25, r, 0, TAU);
    ctx.fill();
  }
}

/** Light and shade have no sharp edges, so they are painted small and stretched. This keeps slow phones smooth. */
const SOFT = 4;
let soft: Ctx;
function paintSoft(w: number, h: number, level: number, dark: number, time: number, u: number, last: number): void {
  soft ??= document.createElement('canvas').getContext('2d', { alpha: false })!;
  const [sw, sh] = [Math.ceil(w / SOFT), Math.ceil(h / SOFT)];
  if (soft.canvas.width !== sw || soft.canvas.height !== sh) { soft.canvas.width = sw; soft.canvas.height = sh; }
  const ctx = soft;
  const narrow = w <= 760;
  ctx.setTransform(sw / w, 0, 0, sh / h, 0, 0);
  const water = ctx.createLinearGradient(0, Math.max(0, level), 0, h);
  water.addColorStop(0, colour(dark - 0.25));
  water.addColorStop(1, colour(dark + 0.75));
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, w, h);
  const light = clamp(1 - dark / 2.6);
  if (light > 0) {
    const ray = ctx.createLinearGradient(0, level, 0, level + h * 0.95);
    ray.addColorStop(0, `rgba(214,244,238,${0.17 * light})`);
    ray.addColorStop(1, 'rgba(214,244,238,0)');
    ctx.fillStyle = ray;
    for (let i = 0; i < 6; i++) {
      const x = w * (0.08 + i * 0.17) + Math.sin(time * 0.25 + i * 2) * 30;
      ctx.beginPath();
      ctx.moveTo(x, level - 9);
      ctx.lineTo(x + 46 + i * 9, level - 9);
      ctx.lineTo(x + 190 + i * 20, h);
      ctx.lineTo(x + 40, h);
      ctx.fill();
    }
  }
  // Darker water behind the words, so they can be read near the bright surface too.
  const shade = 0.62 * clamp((u - 0.8) / 0.15) * clamp(1.15 - dark / 4) * (u > last - 0.4 ? 0 : 1);
  if (shade > 0) {
    const behind = narrow ? ctx.createLinearGradient(0, 0, 0, h * 0.55) : ctx.createLinearGradient(0, 0, w * 0.72, 0);
    // Many small steps, so there is no edge to see.
    for (let i = 0; i <= 8; i++) behind.addColorStop(i / 8, `rgba(4,22,28,${(shade * (1 - ease(clamp((i / 8 - 0.3) / 0.7)))).toFixed(3)})`);
    ctx.fillStyle = behind;
    ctx.fillRect(0, 0, w, h);
  }
}

let shadow: Ctx;
function paintGloom(w: number, h: number, whale: Pose, gloom: number, loud: number): void {
  shadow ??= document.createElement('canvas').getContext('2d')!;
  const [sw, sh] = [Math.ceil(w / SOFT), Math.ceil(h / SOFT)];
  if (shadow.canvas.width !== sw || shadow.canvas.height !== sh) { shadow.canvas.width = sw; shadow.canvas.height = sh; }
  shadow.setTransform(sw / w, 0, 0, sh / h, 0, 0);
  shadow.clearRect(0, 0, w, h);
  const dark = shadow.createRadialGradient(whale.x, whale.y, whale.length * 0.08, whale.x, whale.y, whale.length * (0.62 + 0.25 * loud));
  dark.addColorStop(0, `rgba(2,14,19,${gloom * (0.5 - 0.35 * loud)})`);
  dark.addColorStop(1, `rgba(2,14,19,${gloom * 0.93})`);
  shadow.fillStyle = dark;
  shadow.fillRect(0, 0, w, h);
}

export function drawSea(ctx: Ctx, { w, h, time, u, last, whale, loud, rings }: SeaView): void {
  const narrow = w <= 760;
  const dark = darkness(u, last);
  const surfacing = clamp((u - last) / 0.42);
  // The water is over the top of the screen by the time the journey starts to scroll away.
  const level = u < 1 ? h * (1.08 - 1.35 * ease(clamp((u - 0.12) / 0.4))) : u > last ? mix(-0.12 * h, h * (narrow ? 0.3 : 0.44), ease(surfacing)) : -99;
  ctx.clearRect(0, 0, w, h);
  if (u > last - 0.1) { ctx.fillStyle = SKY; ctx.fillRect(0, 0, w, h); }
  if (level > h + 20) return;

  ctx.save();
  if (level > -20) { surface(ctx, w, h, level, time); ctx.clip(); }
  paintSoft(w, h, level, dark, time, u, last);
  ctx.drawImage(soft.canvas, 0, 0, w, h);
  ctx.fillStyle = '#e6f1ee';
  for (const s of SPECKS) {
    const span = h * 1.1;
    const y = (((s.y * h * 1.2 + time * s.speed * 9 - u * h * 0.55 * s.speed) % span) + span) % span;
    ctx.globalAlpha = 0.1 + 0.22 * clamp(dark / 3) * Math.min(1, s.speed);
    ctx.fillRect(s.x * w + Math.sin(time * 0.4 + s.y * 9) * 8, y, s.r * 1.7, s.r * 1.7);
  }
  ctx.globalAlpha = 1;
  const seen = whale.x > -whale.length * 0.7 && whale.x < w + whale.length * 0.7 && whale.y > -whale.length * 0.7 && whale.y < h + whale.length * 0.7;
  if (u < last && seen) drawWhale(ctx, whale, time);
  ctx.restore();

  // In the deep only a little light is left around the whale. Its song brings more.
  const gloom = clamp(dark - 4);
  if (gloom > 0 && u < last) {
    paintGloom(w, h, whale, gloom, loud);
    ctx.drawImage(shadow.canvas, 0, 0, w, h);
  }
  for (const ring of rings) {
    ctx.strokeStyle = `rgba(255,176,135,${0.5 * clamp(1 - ring.r / (h * 1.1))})`;
    ctx.lineWidth = ring.width;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
    ctx.stroke();
  }
  if (u > last) drawLeap(ctx, { w, h, level, time, leap: clamp((u - last - 0.1) / 0.36), x: w * (narrow ? 0.7 : 0.72), length: narrow ? w * 0.6 : Math.min(w * 0.3, h * 0.55) });
}
