import type { Ring, Track } from '../../shared/types.ts';
import { loadLayer } from './data.ts';
import { fitCanvas } from './dive/canvas.ts';
import { byId, el } from './dom.ts';
import { project, type Camera } from './map/camera.ts';
import { drawMap } from './map/draw.ts';
import { coastFor, isLeg, mapAt, placeAt, scrollFor, stillAt, storyAt, type LegId, type MapNow, type Now, type PartId, type Span } from './tale.ts';

/** Shorter screens get each game as an ordinary block. */
const DEEP_PX = 600;
const NARROW_PX = 760;
/** Where in each kind of part its words and controls are comfortably on show. */
const restIn = (part: PartId) => (part === 'up' ? 0.8 : isLeg(part) ? 0 : 0.2);

export interface Racers { whaleDay: number; youDay: number; resting: boolean }
export interface View {
  now: Now;
  /** Games hold still while the page scrolls. */
  deep: boolean;
  /** Everything whose words and controls can be seen. Empty while the tab is hidden. */
  shown: ReadonlySet<PartId>;
  /** There is water to draw. */
  wet: boolean;
}
export interface Story {
  /** The whale's track, or null if it could not be loaded. */
  track: Promise<Track | null>;
  view(): View;
  /** After every scroll, and every change of size or layout. */
  onChange(fn: (view: View) => void): void;
  /** After the layout has changed, before `onChange`. */
  onLayout(fn: () => void): void;
  goTo(part: PartId, p?: number): void;
  /** Puts two racers on the map, or takes them off. */
  race(racers: Racers | null): void;
  /** The games cannot be played, so their words become ordinary blocks. */
  broken(): void;
}

const PLACES: [name: string, lon: number, lat: number, side: 'left' | 'right' | 'mid'][] = [
  ['Sunshine Coast', 153.05, -26.5, 'left'], ['Gold Coast', 153.4, -28, 'left'], ['Sydney', 151.2, -33.87, 'left'], ['Eden', 149.9, -37.07, 'left'],
  ['Tasmania', 146.6, -42.1, 'mid'], ['New Zealand', 171.6, -43.3, 'mid'], ['Macquarie Island', 158.9, -54.6, 'right'], ['Antarctica', 160, -73.5, 'mid'],
];
/** Too close together to name both from far away. */
const CLOSE_UP = new Set(['Sunshine Coast', 'Gold Coast']);
const CLOSE_UP_SCALE = 14;
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const inkOn = (dark: number) => (dark > 0.5 ? '#ff8f5e' : '#b8401f');

function drawPlaces(ctx: Ctx, camera: Camera, dark: number, w: number, h: number): void {
  ctx.font = `600 ${w <= NARROW_PX ? 15 : 18}px "Source Sans 3", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = dark > 0.5 ? '#cfe3df' : '#22302f';
  for (const [name, lon, lat, side] of PLACES) {
    const [x, y] = project(camera, lon, lat);
    if (x < -40 || x > w + 40 || y < 0 || y > h || (CLOSE_UP.has(name) && camera.scale < CLOSE_UP_SCALE)) continue;
    if (side !== 'mid') { ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
    ctx.textAlign = side === 'left' ? 'right' : side === 'right' ? 'left' : 'center';
    ctx.fillText(name, x + (side === 'left' ? -12 : side === 'right' ? 12 : 0), y);
  }
}

/** The signal has stopped: an empty circle where the whale was last known to be. */
function drawSilence(ctx: Ctx, [x, y]: [number, number], { dark, silent }: MapNow, alpha: number): void {
  ctx.globalAlpha = silent * alpha;
  ctx.fillStyle = `rgb(${[239, 233, 218].map((v, i) => Math.round(v + ([6, 33, 41][i]! - v) * dark)).join(' ')})`;
  ctx.strokeStyle = inkOn(dark);
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawRacer(ctx: Ctx, [x, y]: [number, number], words: string, colour: string, left: boolean): void {
  ctx.fillStyle = colour;
  ctx.strokeStyle = '#04161c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, TAU);
  ctx.stroke();
  ctx.fill();
  ctx.font = '600 18px "Source Sans 3", sans-serif';
  ctx.textAlign = left ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.strokeText(words, x + (left ? -18 : 18), y);
  ctx.fillText(words, x + (left ? -18 : 18), y);
}

function drawStory(ctx: Ctx, map: MapNow, { track, land, w, h, racers }: { track: Track; land: Ring[]; w: number; h: number; racers: Racers | null }): void {
  const { camera, dark, day, whale, silent, pathAlpha } = map;
  const upTo = Math.floor(day);
  const points = track.days.slice(0, upTo + 1).map(([, lon, lat]): [number, number] => [lon, lat]);
  drawMap(ctx, { camera, width: w, height: h, dark, land, path: { points, upTo, head: whale, alpha: pathAlpha } });
  drawPlaces(ctx, camera, dark, w, h);
  if (silent > 0) drawSilence(ctx, project(camera, ...whale), map, pathAlpha);
  if (!racers) return;
  drawRacer(ctx, project(camera, ...placeAt(track, racers.youDay)), racers.resting ? 'You, resting' : 'You', '#fff', true);
  drawRacer(ctx, project(camera, ...whale), 'Whale', '#ff8f5e', false);
}

/** The story's one spine. It alone listens to the page moving, and tells everything else where the visitor is. */
export function mountStory(calm: boolean): Story {
  const tale = byId('tale');
  const path = byId<HTMLCanvasElement>('path');
  const ring = byId('ring');
  const nodes = [...tale.querySelectorAll<HTMLElement>('[data-part]')];
  const idOf = (node: HTMLElement) => node.dataset.part as PartId;
  const beats = new Map(nodes.map((n) => [idOf(n), [...n.querySelectorAll<HTMLElement>('.beat')]]));
  /** As tall as the screen with a phone's address bar showing, which does not change as the bar comes and goes. */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;height:100vh;height:100svh';
  document.body.append(probe);

  let tall = !calm;
  let failed = false;
  let deep = false;
  let spans: Span[] = [];
  let screen = 1;
  let paper = fitCanvas(path);
  let size = '';
  let track: Track | null = null;
  let land: Ring[] = [];
  let racers: Racers | null = null;
  /** What the map last showed. */
  let drawn = '';
  const changed: ((view: View) => void)[] = [];
  const laidOut: (() => void)[] = [];
  const sizeNow = () => `${document.documentElement.clientWidth} ${probe.offsetHeight}`;
  const holds = (id: PartId) => (isLeg(id) ? tall : deep);

  /** Where every part is. In the plain layout a chapter's first part starts at the chapter's name. */
  function place(): void {
    spans = nodes.map((n) => {
      const chapter = n.closest<HTMLElement>('.chapter');
      const first = !tall && chapter?.querySelector('[data-part]') === n ? chapter : n;
      const top = first.getBoundingClientRect().top;
      return { id: idOf(n), top: top + scrollY, height: n.getBoundingClientRect().bottom - top };
    });
  }
  /** The bar stands outside the story. A tall story passes under it, and at the end the menu takes its place. */
  const up = byId('up');
  function tellBar(): void {
    document.body.classList.toggle('tall-story', tall);
    document.body.classList.toggle('ended', deep && !up.classList.contains('off'));
  }
  function measure(): void {
    size = sizeNow();
    screen = probe.offsetHeight;
    deep = tall && !failed && screen >= DEEP_PX;
    tale.classList.toggle('tall', tall);
    tale.classList.toggle('deep', deep);
    // Before the parts are measured, as it moves them.
    tellBar();
    place();
    // Fitting a canvas wipes it, so it must be drawn again.
    if (tall) { paper = fitCanvas(path); drawn = ''; }
  }

  /* ---- The bar. It is never read out just because the page moved. ---- */
  const numbers = [...document.querySelectorAll<HTMLAnchorElement>('#numbers a')];
  let marked = -1;
  function mark(chapter: number): void {
    if (chapter === marked) return;
    marked = chapter;
    byId('now-at').textContent = numbers[chapter]!.getAttribute('aria-label');
    for (const [i, a] of numbers.entries()) {
      a.toggleAttribute('data-done', i < chapter);
      if (i === chapter) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    }
  }

  /* ---- What is on show ---- */
  let view: View;
  function look(): void {
    const now = storyAt(scrollY, spans, screen);
    const seen = nodes.filter((n) => {
      if (holds(idOf(n))) return now.live === idOf(n);
      const b = n.getBoundingClientRect();
      return b.bottom > 0 && b.top < innerHeight;
    });
    view = { now, deep, shown: new Set(document.hidden ? [] : seen.map(idOf)), wet: deep && now.water > 0 && !document.hidden };
  }

  /* ---- The map. Drawn only when something on it has changed. ---- */
  let queued = false;
  function paint(): void {
    queued = false;
    if (!track || !tall || document.hidden) return;
    const { now } = view;
    const map = mapAt(now.leg, now.legP, track, { w: paper.w, h: screen });
    const racing = now.leg === 'race' ? racers : null;
    if (racing) { map.day = racing.whaleDay; map.whale = placeAt(track, map.day); }
    // The tag is calling. Its ring is moved, not drawn, so it costs the map nothing.
    const [x, y] = project(map.camera, ...map.whale);
    ring.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.color = inkOn(map.dark);
    ring.classList.toggle('on', map.silent === 0 && !racing && now.water < 1);
    const key = `${now.leg} ${now.legP} ${size} ${racing ? `${racing.whaleDay} ${racing.youDay} ${racing.resting}` : ''} ${land.length}`;
    if (key === drawn || now.water >= 1) return;
    drawn = key;
    drawStory(paper.ctx, map, { track, land, w: paper.w, h: paper.h, racers: racing });
    path.dataset.day = map.day.toFixed(1);
    path.dataset.silent = String(map.silent);
    path.dataset.frames = String(Number(path.dataset.frames ?? 0) + 1);
    tale.classList.toggle('light', map.dark < 0.5);
  }
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };

  /** Still pictures, one for each part, when nothing may move. */
  function drawStills(): void {
    if (tall || !track) return;
    for (const node of nodes) {
      const canvas = node.querySelector<HTMLCanvasElement>('.still');
      if (!canvas) continue;
      const { ctx, w, h } = fitCanvas(canvas);
      drawStory(ctx, stillAt(idOf(node) as LegId, track, { w, h }), { track, land, w, h, racers: null });
    }
  }

  /** Where the visitor last was, for when the layout changes under them. */
  let settled: { part: PartId; p: number } = { part: 'tag', p: 0 };
  function follow(): void {
    // A turning phone can scroll before it says that it has turned.
    if (sizeNow() !== size) return;
    look();
    const { now } = view;
    settled = { part: now.part, p: now.p };
    mark(now.chapter);
    for (const node of nodes) {
      const id = idOf(node);
      node.classList.toggle('off', holds(id) && !view.shown.has(id) && !document.hidden);
      const mine = beats.get(id)!;
      if (now.part !== id || mine.length === 0) continue;
      const on = mine.filter((b) => now.p >= Number(b.dataset.at) - 0.001).at(-1);
      for (const b of mine) b.classList.toggle('on', b === on);
      node.dataset.beat = String(mine.indexOf(on!) + 1);
    }
    tellBar();
    for (const fn of changed) fn(view);
    draw();
  }

  function layout(): void {
    const was = { ...settled, deep };
    measure();
    for (const fn of laidOut) fn();
    drawStills();
    let { p } = was;
    // A game that starts or stops holding still is shown from where it is easiest to use.
    if (was.deep !== deep && !isLeg(was.part)) p = deep ? restIn(was.part) : 0;
    if (!moved && linked()) goToLinked();
    else if (scrollY > 0) scrollTo({ top: scrollFor({ part: was.part, p }, spans, screen), behavior: 'instant' });
    follow();
  }

  const goTo = (part: PartId, p = holds(part) ? restIn(part) : 0) => scrollTo({ top: scrollFor({ part, p }, spans, screen), behavior: 'instant' });

  /* ---- Links. The page grows after the browser has looked for the part they name. ---- */
  const linked = (): PartId | null => {
    const id = location.hash.slice(1);
    return id === 'dive' ? 'size' : (spans.find((s) => s.id === id)?.id ?? null);
  };
  let landed = { y: 0, height: 0 };
  const goToLinked = () => {
    const part = linked();
    if (part) goTo(part, part === 'up' ? undefined : 0);
    landed = { y: scrollY, height: tale.offsetHeight };
  };
  /** The visitor has moved, so the page must not take them back to the link they came by. */
  let moved = false;

  // Each part's first words are on show before it is reached.
  for (const mine of beats.values()) mine[0]?.classList.add('on');
  measure();
  look();
  // After Back or a reload the browser returns to where the visitor was.
  const [visit] = performance.getEntriesByType('navigation') as (PerformanceNavigationTiming | undefined)[];
  moved = visit?.type === 'reload' || visit?.type === 'back_forward';
  if (!moved) goToLinked();
  follow();

  addEventListener('scroll', () => {
    // A dragged scrollbar gives no other sign. While the page is loading, or its height has changed, it was not the visitor.
    if (document.readyState === 'complete' && sizeNow() === size && tale.offsetHeight === landed.height && Math.abs(scrollY - landed.y) > 2) moved = true;
    follow();
  }, { passive: true });
  for (const sign of ['wheel', 'touchmove', 'pointerdown', 'keydown', 'click']) addEventListener(sign, () => { moved = true; }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', follow);
  addEventListener('resize', () => { if (sizeNow() !== size) layout(); });
  // Ordinary blocks grow: when the games arrive, and when somebody asks how we know.
  new ResizeObserver(() => {
    if (sizeNow() !== size) return;
    place();
    if (!moved) goToLinked();
    follow();
  }).observe(tale);
  // Lettering changes the height of ordinary blocks, and what is written on the map.
  void document.fonts.ready.then(() => {
    measure();
    for (const fn of laidOut) fn();
    if (!moved) goToLinked();
    follow();
  });

  // Tabbing to a control in a part that has not arrived yet brings the part, not just the control.
  // Coming back to the window focuses the last control again, which is not a wish to go there.
  let left: Element | null = null;
  let returning = false;
  addEventListener('blur', () => { left = document.activeElement; });
  addEventListener('focus', () => { returning = true; setTimeout(() => { returning = false; }); });
  tale.addEventListener('focusin', (e) => {
    if (returning && e.target === left) return;
    const node = nodes.find((n) => n.contains(e.target as Node));
    if (!node || !holds(idOf(node)) || view.now.live === idOf(node)) return;
    requestAnimationFrame(() => goTo(idOf(node)));
  });

  const loading = Promise.all([loadLayer('opening-track'), loadLayer('land').catch((): Ring[] => [])]).then(([t, l]) => {
    track = t;
    land = coastFor(l);
    drawStills();
    follow();
    paint();
    path.dataset.story = 'ready';
    return t;
  }).catch(() => {
    // Without the path there is nothing to hold still for.
    tall = false;
    tale.classList.add('no-track');
    layout();
    return null;
  });

  return {
    track: loading,
    view: () => view,
    onChange(fn) { changed.push(fn); fn(view); },
    onLayout(fn) { laidOut.push(fn); fn(); },
    goTo,
    race(next) { racers = next; draw(); },
    broken() {
      failed = true;
      tale.classList.add('broken');
      const notice = byId('broken');
      notice.hidden = false;
      // Said again wherever a game is missing. The one at the top is out of sight by then.
      for (const node of nodes) if (idOf(node) === 'race' || (!isLeg(idOf(node)) && idOf(node) !== 'up')) node.querySelector('.beat, .say')!.append(el('p', { class: 'lost' }, notice.textContent!));
      layout();
    },
  };
}
