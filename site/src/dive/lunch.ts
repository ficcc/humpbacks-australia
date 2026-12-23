import { byId } from '../dom.ts';
import { clamp, ease, fitCanvas, mix } from './canvas.ts';
import type { Activity } from './dive.ts';
import { drawWhale, NOSE } from './drawn-whale.ts';

export type Point = [x: number, y: number];
const CLOSE_PX = 48;
const SMALLEST_PX2 = 7000;

/** The ring in what has been drawn so far: the biggest loop whose ends meet at the latest point, or null. */
export function ringFrom(path: Point[]): Point[] | null {
  const end = path.at(-1);
  if (!end) return null;
  let [from, most, sum] = [-1, SMALLEST_PX2 * 2, 0];
  for (let i = path.length - 2; i >= 0; i--) {
    const [a, b] = [path[i]!, path[i + 1]!];
    sum += a[0] * b[1] - b[0] * a[1];
    const area = Math.abs(sum + end[0] * a[1] - a[0] * end[1]);
    if (area > most && Math.hypot(a[0] - end[0], a[1] - end[1]) < CLOSE_PX) [from, most] = [i, area];
  }
  return from < 0 ? null : path.slice(from);
}

export function inside([x, y]: Point, ring: Point[]): boolean {
  let within = false;
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  });
  return within;
}

/** What to try next, when the finger was lifted before any ring was made. */
export function unfinishedSays(path: Point[]): string {
  const end = path.at(-1);
  let along = 0;
  for (let i = path.length - 2; end && i >= 0; i--) {
    along += Math.hypot(path[i]![0] - path[i + 1]![0], path[i]![1] - path[i + 1]![1]);
    if (along > CLOSE_PX * 1.6 && Math.hypot(path[i]![0] - end[0], path[i]![1] - end[1]) < CLOSE_PX) return 'Good ring! Now make a bigger one.';
  }
  return along < CLOSE_PX ? 'Press down and draw a ring around the krill.' : 'Join the ends to close your ring.';
}

export function lunchSays(eaten: number, left: number): string {
  if (eaten === 0) return 'No krill in there. Draw your ring around them.';
  if (left === 0) return 'Gulp! It ate every one.';
  return eaten > left * 4 ? 'Gulp! It ate nearly every one.' : 'Gulp! But lots got away. Try a bigger ring.';
}

interface Krill { x: number; y: number; vx: number; vy: number; heading: number; size: number }
interface Bubble { x: number; y: number; age: number; parts: [dx: number, dy: number, r: number][] }
const BUBBLES_LAST_S = 9;
const LUNGE_S = 1.7;
const AUTO_S = 1.1;
const FEW = 60;
const STEP_PX = 14;
const TAU = Math.PI * 2;

export function mountLunch(calm: boolean): Activity {
  const canvas = byId<HTMLCanvasElement>('krill');
  const pad = byId('pad');
  const words = byId('eaten');
  const blow = byId('blow');
  const more = byId('more-krill');
  let paper = fitCanvas(canvas, 1.5);
  let field = { x: 0, y: 0, r: 1 };
  let krill: Krill[] = [];
  let bubbles: Bubble[] = [];
  let path: Point[] = [];
  let finger: number | null = null;
  let auto = -1;
  let eaten = 0;
  let lunge: { x: number; y: number; age: number; food: Set<Krill> } | null = null;
  let running = 0;
  let before = 0;
  let time = 0;

  function fill(): void {
    krill = Array.from({ length: paper.w <= 760 ? 150 : 240 }, () => {
      const [a, r] = [Math.random() * TAU, Math.sqrt(Math.random()) * field.r];
      return { x: field.x + Math.cos(a) * r, y: field.y + Math.sin(a) * r, vx: 0, vy: 0, heading: Math.random() * TAU, size: 0.7 + Math.random() * 0.6 };
    });
    bubbles = [];
    lunge = null;
    auto = -1;
    more.hidden = true;
    words.textContent = '';
  }
  function measure(): void {
    paper = fitCanvas(canvas, 1.5);
    const [view, box] = [canvas.getBoundingClientRect(), pad.getBoundingClientRect()];
    // The dotted ring is 1.22 times the size of the swarm, and the pad reaches a little past it.
    const was = field;
    field = { x: box.left - view.left + box.width / 2, y: box.top - view.top + box.height / 2, r: box.width / 2 / 1.42 };
    // Words appearing can push the pad along. Only a new size is a reason to start again.
    if (Math.abs(field.r - was.r) > 1) fill();
    else for (const thing of [...krill, ...bubbles, ...(lunge ? [lunge] : [])]) { thing.x += field.x - was.x; thing.y += field.y - was.y; }
    if (!running) draw();
  }

  /** A point on the dotted ring, from 0 at the top round to 1. */
  const dotted = (turn: number): Point => { const a = -Math.PI / 2 + turn * TAU; return [field.x + Math.cos(a) * field.r * 1.22, field.y + Math.sin(a) * field.r * 1.22]; };
  function bubbleAt([x, y]: Point): void {
    const last = bubbles.at(-1);
    if (last && Math.hypot(last.x - x, last.y - y) < 13) return;
    bubbles.push({ x, y, age: 0, parts: Array.from({ length: 3 }, () => [(Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15, 2.5 + Math.random() * 5]) });
  }
  /** Fast fingers and slow devices leave long gaps, so each move is filled in with small steps. */
  function drawTo(to: Point): void {
    const from = path.at(-1) ?? to;
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / STEP_PX));
    for (let i = 1; i <= steps; i++) if (closes([mix(from[0], to[0], i / steps), mix(from[1], to[1], i / steps)])) return;
  }
  /** Adds one bubble. True when it closes the ring. */
  function closes(point: Point): boolean {
    path.push(point);
    if (path.length > 800) path.shift();
    bubbleAt(point);
    const ring = ringFrom(path);
    if (!ring) return false;
    finger = null;
    auto = -1;
    path = [];
    const food = krill.filter((k) => inside([k.x, k.y], ring));
    if (food.length === 0) { words.textContent = lunchSays(0, krill.length); return true; }
    const middle = (axis: 0 | 1) => ring.reduce((sum, p) => sum + p[axis], 0) / ring.length;
    lunge = { x: middle(0), y: middle(1), age: 0, food: new Set(food) };
    eaten = food.length;
    words.textContent = 'Here it comes…';
    if (calm) finish();
    return true;
  }
  function finish(): void {
    krill = krill.filter((k) => !lunge!.food.has(k));
    words.textContent = lunchSays(eaten, krill.length);
    more.hidden = false;
    if (!calm) { lunge = null; bubbles = []; }
    draw();
  }

  function move(dt: number): void {
    time += dt;
    for (const b of bubbles) { b.age += dt; b.y -= dt * 7; }
    bubbles = bubbles.filter((b) => b.age < BUBBLES_LAST_S);
    if (auto >= 0) {
      auto += dt / AUTO_S;
      drawTo(dotted(Math.min(1, auto)));
    }
    for (const k of krill) {
      k.heading += (Math.random() - 0.5) * dt * 6;
      let [ax, ay] = [Math.cos(k.heading) * 26 + (field.x - k.x) * 0.32, Math.sin(k.heading) * 26 + (field.y - k.y) * 0.32];
      for (const b of bubbles) {
        const [dx, dy] = [k.x - b.x, k.y - b.y];
        const far = dx * dx + dy * dy;
        if (far < 1500) { const d = Math.sqrt(far) || 1; ax += (dx / d) * 230; ay += (dy / d) * 230; }
      }
      k.vx = (k.vx + ax * dt) * 0.95;
      k.vy = (k.vy + ay * dt) * 0.95;
      k.x += k.vx * dt * 2.2;
      k.y += k.vy * dt * 2.2;
    }
    if (lunge) {
      lunge.age += dt;
      const nose = whaleY() - whaleLength() * NOSE;
      krill = krill.filter((k) => !(lunge!.food.has(k) && k.y > nose - 14));
      if (lunge.age >= LUNGE_S) finish();
    }
  }
  const whaleLength = () => field.r * 3;
  const whaleY = () => (calm ? lunge!.y + whaleLength() * 0.5 : mix(paper.h + whaleLength() * 0.7, -whaleLength() * 0.8, ease(clamp(lunge!.age / LUNGE_S))));

  function draw(): void {
    const { ctx, w, h } = paper;
    ctx.clearRect(0, 0, w, h);
    if (lunge) drawWhale(ctx, { x: lunge.x, y: whaleY(), length: whaleLength(), angle: -Math.PI / 2 + 0.06 }, lunge.age * 4);
    ctx.lineCap = 'round';
    if (bubbles.length === 0 && !lunge && krill.length >= FEW) {
      ctx.strokeStyle = 'rgba(235,250,247,.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([1, 14]);
      ctx.lineDashOffset = -time * 16;
      ctx.beginPath();
      ctx.arc(field.x, field.y, field.r * 1.22, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // One long line for all the krill is far quicker than a line each.
    ctx.strokeStyle = '#ff9d78';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (const k of krill) {
      const a = calm ? k.heading : Math.atan2(k.vy, k.vx || 0.01);
      const [c, s, l] = [Math.cos(a), Math.sin(a), 8 * k.size];
      const at = (x: number, y: number): Point => [k.x + x * c - y * s, k.y + x * s + y * c];
      ctx.moveTo(...at(-l, 2));
      ctx.quadraticCurveTo(...at(0, -3), ...at(l * 0.8, 0));
    }
    ctx.stroke();
    ctx.lineWidth = 1.6;
    for (const b of bubbles) {
      const fade = clamp((BUBBLES_LAST_S - b.age) / 2);
      ctx.strokeStyle = `rgba(235,250,247,${0.85 * fade})`;
      ctx.fillStyle = `rgba(235,250,247,${0.16 * fade})`;
      ctx.beginPath();
      for (const [dx, dy, r] of b.parts) { const grown = r * (calm ? 1 : clamp(b.age * 5, 0.2)); ctx.moveTo(b.x + dx + grown, b.y + dy); ctx.arc(b.x + dx, b.y + dy, grown, 0, TAU); }
      ctx.fill();
      ctx.stroke();
    }
  }
  function frame(now: number): void {
    move(Math.min(0.05, (now - before) / 1000));
    before = now;
    draw();
    running = requestAnimationFrame(frame);
  }

  const at = (e: PointerEvent): Point => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
  const ready = () => { if (lunge && calm) fill(); if (krill.length < FEW) fill(); };
  pad.addEventListener('pointerdown', (e) => {
    if (finger !== null || (lunge && !calm) || e.button !== 0) return;
    ready();
    finger = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    auto = -1;
    path = [];
    bubbles = [];
    drawTo(at(e));
    if (calm) draw();
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    drawTo(at(e));
    if (calm) draw();
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    finger = null;
    words.textContent = unfinishedSays(path);
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);

  blow.addEventListener('click', () => {
    if ((lunge && !calm) || auto >= 0) return;
    ready();
    bubbles = [];
    path = [];
    finger = null;
    drawTo(dotted(0));
    if (!calm) { auto = 0; return; }
    for (let i = 1; i <= 40 && !lunge; i++) drawTo(dotted(i / 40));
  });
  more.addEventListener('click', () => {
    fill();
    blow.focus({ preventScroll: true });
    if (calm) draw();
  });

  measure();
  new ResizeObserver(measure).observe(canvas);
  return {
    active(on) {
      if (calm) return;
      if (on && !running) { before = performance.now(); running = requestAnimationFrame(frame); }
      if (!on && running) { cancelAnimationFrame(running); running = 0; finger = null; }
    },
  };
}
