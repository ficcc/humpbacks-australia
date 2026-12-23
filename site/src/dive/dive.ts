import { mountRace } from '../race-game.ts';
import type { Story, View } from '../story.ts';
import type { PartId, SceneId } from '../tale.ts';
import { byId, el } from '../dom.ts';
import { clamp, ease, fitCanvas, mix } from './canvas.ts';
import { mountBreath } from './breath.ts';
import { drawWhale, FRONT, SPAN, type Pose } from './drawn-whale.ts';
import { mountLunch } from './lunch.ts';
import { mountSize } from './size.ts';
import { mountSong } from './song.ts';
import { mountTails } from './tails.ts';
import { drawLeap, drawSea, type Ring } from './water.ts';

/** An activity is told when its words and controls come into view and when they leave. */
export interface Activity { active(on: boolean): void }

const SHARPEST = 1.5;
const LOUD_NOTE = 0.62;
/** How dark the water is in each game. */
const DARK: Record<SceneId, number> = { size: 0.2, breath: 1.2, lunch: 2.2, song: 5, tails: 1.4 };

/** The sea, and the games in it. `story` says where the visitor is. */
export function mountDive(story: Story, calm: boolean): void {
  const tale = byId('tale');
  const sea = byId<HTMLCanvasElement>('sea');

  mountSize();
  mountBreath();
  mountTails();
  const song = mountSong();
  /** The activities that move or make a sound, and must rest when out of sight. */
  const activities: Partial<Record<PartId, Activity>> = { lunch: mountLunch(calm), song, race: mountRace(story, calm) };

  /** A whale that fills its box from end to end. */
  const poseOf = (spot: HTMLElement, view: DOMRect): Pose => {
    const box = spot.getBoundingClientRect();
    const angle = Number(spot.dataset.tilt ?? 0);
    const length = box.width / SPAN;
    return { x: box.right - view.left - FRONT * length * Math.cos(angle), y: box.top - view.top + box.height / 2, length, angle };
  };
  let paper = fitCanvas(sea, SHARPEST);
  /** Where each game's whale rests. */
  let poses: Partial<Record<SceneId, Pose>> = {};
  let view: View = story.view();

  /* ---- Drawing. Stops when there is no water on the screen or the tab is hidden. ---- */
  let time = 0;
  let before = 0;
  let running = 0;
  let rings: Ring[] = [];
  let quietFor = 1;
  /** Follows the scrolling a little behind it, so that a mouse wheel's steps are smooth. */
  let swim = 0;
  let inWater: SceneId | null = null;
  function frame(at: number): void {
    const dt = Math.min(0.05, (at - before) / 1000);
    before = at;
    time += dt;
    const { water, scene, leap, swim: wanted } = view.now;
    if (scene !== inWater) { inWater = scene; swim = wanted; }
    swim = mix(swim, wanted, 1 - Math.exp(-dt * 12));
    const rest = scene && poses[scene];
    const whale = rest ? { ...rest, x: rest.x + swim * paper.w * 1.25 } : null;
    const loud = song.loud();
    quietFor += dt;
    if (loud > LOUD_NOTE && quietFor > 0.5 && whale) {
      quietFor = 0;
      rings.push({ r: whale.length * 0.04, width: 2 + 5 * loud, x: whale.x + Math.cos(whale.angle) * whale.length * 0.3, y: whale.y + Math.sin(whale.angle) * whale.length * 0.3 });
    }
    rings = rings.filter((r) => { r.r += dt * paper.h * 0.42; return r.r < paper.h * 1.1; });
    // The light comes back on the way up to the last leap.
    const dark = scene ? DARK[scene] : mix(DARK.tails, 0, ease(clamp(leap * 2)));
    drawSea(paper.ctx, { ...paper, time, water, dark, leap, whale, loud, rings });
    sea.dataset.frames = String(Number(sea.dataset.frames ?? 0) + 1);
    running = requestAnimationFrame(frame);
  }

  /* ---- Still pictures, for less motion and short screens. ---- */
  const stills = new Map<HTMLElement, HTMLCanvasElement>();
  function drawStills(): void {
    for (const spot of tale.querySelectorAll<HTMLElement>('.spot')) {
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

  story.onLayout(() => {
    paper = fitCanvas(sea, SHARPEST);
    const deep = tale.classList.contains('deep');
    tale.classList.toggle('painted', deep);
    poses = {};
    if (!deep) { drawStills(); return; }
    for (const spot of tale.querySelectorAll<HTMLElement>('.spot')) {
      const scene = spot.closest<HTMLElement>('.scene')!;
      if (scene.id !== 'up') poses[scene.id as SceneId] = poseOf(spot, scene.querySelector('.view')!.getBoundingClientRect());
    }
  });

  let shown: ReadonlySet<PartId> = new Set();
  story.onChange((next) => {
    view = next;
    for (const [id, activity] of Object.entries(activities) as [PartId, Activity][]) if (next.shown.has(id) !== shown.has(id)) activity.active(next.shown.has(id));
    shown = next.shown;
    sea.classList.toggle('on', next.wet);
    if (next.wet && !running) { before = performance.now(); inWater = null; running = requestAnimationFrame(frame); }
    if (!next.wet && running) { cancelAnimationFrame(running); running = 0; }
  });
  tale.dataset.ready = 'true';
}
