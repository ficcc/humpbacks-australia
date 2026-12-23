import content from '../../../content/dive.json' with { type: 'json' };
import type { DiveContent } from '../../../content/schema.ts';
import { byId, el } from '../dom.ts';
import { WATER_FROM } from '../journey.ts';
import { mountNow } from '../now-line.ts';
import { mountWhys } from '../why.ts';
import { clamp, ease, fitCanvas, mix } from './canvas.ts';
import { mountBreath } from './breath.ts';
import { drawWhale, FRONT, SPAN, type Pose } from './drawn-whale.ts';
import { mountLunch } from './lunch.ts';
import { mountSize } from './size.ts';
import { mountSong } from './song.ts';
import { mountTails, tailSvg } from './tails.ts';
import { drawLeap, drawSea, type Ring } from './water.ts';
import { activeStop, depthAt, type Stop } from './where.ts';

/** An activity is told when its depth comes into view and when it leaves. */
export interface Activity { active(on: boolean): void }

/** Where in its stretch of scrolling a scene is comfortably on show. */
const REST = 0.2;
const REST_LAST = 0.55;
const SHARPEST = 1.5;
const LOUD_NOTE = 0.62;

export function mountDive(calm: boolean): void {
  const dive = byId('dive');
  const sea = byId<HTMLCanvasElement>('sea');
  const trip = byId('trip');
  const sections = [...dive.querySelectorAll<HTMLElement>('.depth')];
  const last = sections.length;
  const restOf = (i: number) => (i === last - 1 ? REST_LAST : REST);
  const isDeep = () => dive.classList.contains('deep');
  mountWhys(content as DiveContent);
  byId('door-tail').innerHTML = tailSvg(11);
  mountNow();

  mountSize();
  mountBreath();
  mountTails();
  const song = mountSong();
  /** The activities that move or make a sound, and must rest when out of sight. */
  const activities: Partial<Record<string, Activity>> = { lunch: mountLunch(calm), song };

  /* ---- Where everything is. Read again only when the layout changes. ---- */
  let stops: Stop[] = [];
  let rise = { from: 0 };
  let poses: Pose[] = [];
  let paper = fitCanvas(sea, SHARPEST);
  let deep = isDeep();
  /** A whale that fills its box from end to end. */
  const poseOf = (spot: HTMLElement, view: DOMRect): Pose => {
    const box = spot.getBoundingClientRect();
    const angle = Number(spot.dataset.tilt ?? 0);
    const length = box.width / SPAN;
    return { x: box.right - view.left - FRONT * length * Math.cos(angle), y: box.top - view.top + box.height / 2, length, angle };
  };
  function measure(): void {
    deep = isDeep();
    size = sizeNow();
    const top = (node: HTMLElement) => node.getBoundingClientRect().top + scrollY;
    stops = sections.map((s) => ({ top: top(s), height: s.offsetHeight }));
    rise = { from: trip.hidden ? stops[0]!.top - 1 : top(trip) + (trip.offsetHeight - byId('stage').offsetHeight) * WATER_FROM };
    paper = fitCanvas(sea, SHARPEST);
    const { w, h } = paper;
    const spot = (id: string) => poseOf(document.querySelector<HTMLElement>(`#${id} .spot`)!, byId(id).querySelector('.view')!.getBoundingClientRect());
    const away = (x: number, y: number, angle: number): Pose => ({ x: x * w, y: y * h, length: w * 0.6, angle });
    // It swims in from above, leaves to the right while you feed and match tails, and comes back for the song.
    poses = [away(-0.6, -0.2, 0.4), spot('size'), spot('breath'), away(1.7, 0.95, 0.4), away(-0.7, 0.2, 0.4), spot('song'), away(1.7, -0.3, -0.6)];
  }
  function whaleAt(u: number): Pose {
    const i = Math.min(last, Math.floor(u));
    const [from, to] = [poses[i]!, poses[i + 1] ?? poses[i]!];
    // While both ends are off screen it moves across unseen.
    const t = i === 3 ? 1 : ease(clamp((u - i - 0.5) / 0.5));
    return { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), length: mix(from.length, to.length, t), angle: mix(from.angle, to.angle, t) };
  }

  /* ---- Drawing. Stops when the sea is off the screen or the tab is hidden. ---- */
  let u = 0;
  let time = 0;
  let before = 0;
  let running = 0;
  let rings: Ring[] = [];
  let quietFor = 1;
  function frame(now: number): void {
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    time += dt;
    const target = depthAt(scrollY, stops, rise);
    u = Math.abs(target - u) > 0.6 ? target : mix(u, target, 1 - Math.exp(-dt * 10));
    const whale = whaleAt(u);
    const loud = song.loud();
    quietFor += dt;
    if (loud > LOUD_NOTE && quietFor > 0.5) {
      quietFor = 0;
      rings.push({ r: whale.length * 0.04, width: 2 + 5 * loud, x: whale.x + Math.cos(whale.angle) * whale.length * 0.3, y: whale.y + Math.sin(whale.angle) * whale.length * 0.3 });
    }
    rings = rings.filter((r) => { r.r += dt * paper.h * 0.42; return r.r < paper.h * 1.1; });
    drawSea(paper.ctx, { ...paper, time, u, last, whale, loud, rings });
    sea.dataset.frames = String(Number(sea.dataset.frames ?? 0) + 1);
    running = requestAnimationFrame(frame);
  }

  let showing: (string | null)[] = [];
  /** The screen that was last measured. The sea fills it, and unlike the window it ignores a phone's address bar and zooming with two fingers. */
  let size = '';
  const sizeNow = () => `${document.documentElement.clientWidth} ${sea.offsetHeight}`;
  /** Where the visitor was in that layout. */
  let settled = 0;
  function follow(): void {
    // A turning phone can scroll before it says that it has turned.
    const turned = sizeNow() !== size;
    if (turned && !document.hidden) return;
    const target = depthAt(scrollY, stops, rise);
    // Ordinary blocks share the screen, so count the one a third of the way down it.
    if (!turned) settled = deep ? target : depthAt(scrollY + innerHeight / 3, stops, rise);
    const at = activeStop(target, last);
    const on = deep ? sections.map((_, i) => i === at) : sections.map((s) => { const b = s.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
    sections.forEach((s, i) => s.classList.toggle('off', deep && !on[i]));
    const next = sections.map((s, i) => (on[i] && !document.hidden ? s.id : null));
    next.forEach((id, i) => {
      if (id !== (showing[i] ?? null)) activities[sections[i]!.id]?.active(id !== null);
    });
    showing = next;

    const wet = deep && target > 0;
    sea.classList.toggle('on', wet);
    const run = wet && !document.hidden;
    if (run && !running) { before = performance.now(); u = target; running = requestAnimationFrame(frame); }
    if (!run && running) { cancelAnimationFrame(running); running = 0; }
  }

  /* ---- Still pictures, for less motion and short screens. ---- */
  const stills = new Map<HTMLElement, HTMLCanvasElement>();
  function drawStills(): void {
    if (deep) return;
    for (const spot of dive.querySelectorAll<HTMLElement>('.spot')) {
      let canvas = stills.get(spot);
      if (!canvas) { canvas = el('canvas', { 'aria-hidden': 'true' }); spot.append(canvas); stills.set(spot, canvas); }
      const { ctx, w, h } = fitCanvas(canvas);
      ctx.clearRect(0, 0, w, h);
      if (spot.closest('#up')) drawLeap(ctx, { w, h, level: h * 0.72, time: 0, leap: 0.85, x: w * 0.6, length: Math.min(w * 0.5, h * 0.95) });
      else {
        const pose = poseOf(spot, spot.getBoundingClientRect());
        // A tilted one needs a little room. A level one is there to be measured.
        drawWhale(ctx, pose.angle ? { ...pose, length: pose.length * 0.95, x: w * 0.56 } : pose, 1);
      }
    }
  }

  function layout(): void {
    const kept = { u: settled, wasDeep: deep };
    measure();
    dive.classList.toggle('painted', deep);
    drawStills();
    // Turning a phone changes every height, so go back to the same scene.
    if (kept.u >= 1) {
      const i = Math.min(last, Math.floor(kept.u)) - 1;
      const { top, height } = stops[i]!;
      if (kept.wasDeep !== deep) scrollTo({ top: deep ? top + height * restOf(i) : top, behavior: 'instant' });
      else scrollTo({ top: top + (kept.u - i - 1) * height - (deep ? 0 : innerHeight / 3), behavior: 'instant' });
    }
    follow();
  }

  // Tabbing to a control in a scene that has not arrived yet brings the scene, not just the control.
  // Coming back to the window focuses the last control again, which is not a wish to go there.
  let left: Element | null = null;
  let returning = false;
  addEventListener('blur', () => { left = document.activeElement; });
  addEventListener('focus', () => { returning = true; setTimeout(() => { returning = false; }); });
  dive.addEventListener('focusin', (e) => {
    if (returning && e.target === left) return;
    const i = sections.findIndex((s) => s.contains(e.target as Node));
    if (!deep || i < 0 || i === activeStop(depthAt(scrollY, stops, rise), last)) return;
    const { top, height } = stops[i]!;
    requestAnimationFrame(() => scrollTo({ top: top + height * restOf(i), behavior: 'instant' }));
  });

  measure();
  dive.classList.toggle('painted', deep);
  drawStills();
  follow();
  addEventListener('scroll', follow, { passive: true });
  document.addEventListener('visibilitychange', follow);
  // journey-page.ts chooses the layout on the same event, and was listening first.
  addEventListener('resize', () => {
    if (deep !== isDeep() || sizeNow() !== size) layout();
  });
  void document.fonts.ready.then(() => { measure(); drawStills(); follow(); });
  dive.dataset.ready = 'true';
}
