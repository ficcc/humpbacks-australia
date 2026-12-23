import { byId } from '../dom.ts';
import { fitCanvas } from './canvas.ts';

export type Unit = 'child' | 'car' | 'bus';
const WHALE_M = 15;
const UNITS: Record<Unit, { m: number; many: string; whole: string }> = {
  child: { m: 1.4, many: 'children', whole: 'Almost 11 children, nose to tail!' },
  car: { m: 4.5, many: 'cars', whole: '3 cars, and a bit more!' },
  bus: { m: 12.5, many: 'buses', whole: 'Longer than a whole bus!' },
};

/** What fits along the rope when it is pulled this much of the way, 0 to 1. */
export function ropeSays(unit: Unit, pulled: number): string {
  if (pulled <= 0) return '';
  if (pulled >= 0.99) return UNITS[unit].whole;
  const whole = Math.floor((pulled * WHALE_M) / UNITS[unit].m + 0.02);
  return whole === 0 ? `Not one ${unit} yet…` : `${whole} ${whole === 1 ? unit : UNITS[unit].many}…`;
}

const CORAL = '#ffb087';
const DARK = '#04161c';
/** Draws one child, car or bus lying along the rope. `w` is its length, and it stands on y = 0. */
function drawUnit(ctx: CanvasRenderingContext2D, unit: Unit, x: number, w: number): void {
  const dot = (cx: number, cy: number, r: number) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); };
  const line = (width: number, ...points: [number, number][]) => { ctx.lineWidth = width; ctx.beginPath(); points.forEach((p, i) => { if (i) ctx.lineTo(...p); else ctx.moveTo(...p); }); ctx.stroke(); };
  // Older phones cannot draw rounded boxes.
  const block = (bx: number, by: number, bw: number, bh: number, r: number) => { ctx.beginPath(); if ('roundRect' in ctx) ctx.roundRect(bx, by, bw, bh, r); else (ctx as CanvasRenderingContext2D).rect(bx, by, bw, bh); ctx.fill(); };
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(w / 100, w / 100);
  ctx.fillStyle = ctx.strokeStyle = CORAL;
  ctx.lineCap = 'round';
  if (unit === 'child') {
    dot(90, -13, 9);
    line(13, [72, -13], [48, -13]);
    line(7, [48, -16], [8, -19]);
    line(7, [48, -11], [8, -7]);
    line(7, [70, -17], [52, -29]);
  } else if (unit === 'car') {
    block(3, -25, 94, 16, 7);
    ctx.beginPath(); ctx.moveTo(20, -24); ctx.lineTo(34, -39); ctx.lineTo(66, -39); ctx.lineTo(80, -24); ctx.fill();
    ctx.fillStyle = '#0d4c60';
    ctx.beginPath(); ctx.moveTo(27, -25); ctx.lineTo(37, -35); ctx.lineTo(48, -35); ctx.lineTo(48, -25); ctx.moveTo(52, -25); ctx.lineTo(52, -35); ctx.lineTo(64, -35); ctx.lineTo(73, -25); ctx.fill();
    ctx.fillStyle = DARK;
    dot(24, -9, 9); dot(76, -9, 9);
  } else {
    block(1.5, -25, 97, 22, 3);
    ctx.fillStyle = '#0d4c60';
    for (let i = 0; i < 8; i++) ctx.fillRect(6 + i * 11.4, -21, 9, 8);
    ctx.fillStyle = DARK;
    dot(18, -3.5, 4); dot(80, -3.5, 4);
  }
  ctx.restore();
}

export function mountSize(): void {
  const pull = byId<HTMLInputElement>('pull');
  const count = byId('count');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-unit]')];
  let unit: Unit = 'child';

  function show(): void {
    const pulled = Number(pull.value) / 100;
    const words = ropeSays(unit, pulled);
    if (count.textContent !== words) count.textContent = words;
    pull.setAttribute('aria-valuetext', words || 'At the nose');
    const { ctx, w, h } = fitCanvas(byId<HTMLCanvasElement>('units'));
    ctx.clearRect(0, 0, w, h);
    const each = (UNITS[unit].m / WHALE_M) * w;
    ctx.beginPath();
    ctx.rect(w * (1 - pulled), 0, w * pulled, h);
    ctx.clip();
    ctx.translate(0, h - 3);
    for (let i = 1; (i - 1) * each < w * pulled; i++) drawUnit(ctx, unit, w - i * each, each);
  }
  pull.addEventListener('input', show);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      unit = button.dataset.unit as Unit;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      show();
    });
  }
  // Browsers can remember where the handle was.
  new ResizeObserver(show).observe(byId('units'));
}
