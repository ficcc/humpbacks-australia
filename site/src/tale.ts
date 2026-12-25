import type { Ring, Track } from '../../shared/types.ts';
import { clamp, ease, mix } from './dive/canvas.ts';
import { kmByDay } from './journey.ts';
import { fitCamera, type Camera } from './map/camera.ts';

/** The story over the map, in order. */
export const LEG_IDS = ['tag', 'south', 'eden', 'ocean', 'race', 'ice', 'silence', 'back'] as const;
/** The games under the water, in order. */
export const SCENE_IDS = ['size', 'breath', 'lunch', 'song', 'tails'] as const;
export type LegId = (typeof LEG_IDS)[number];
export type SceneId = (typeof SCENE_IDS)[number];
export type PartId = LegId | SceneId | 'up';

export const CHAPTERS: { id: Exclude<LegId, 'race'>; name: string }[] = [
  { id: 'tag', name: 'The tag' }, { id: 'south', name: 'Heading south' }, { id: 'eden', name: 'A place to eat' }, { id: 'ocean', name: 'Only sea' },
  { id: 'ice', name: 'The far south' }, { id: 'silence', name: 'Silence' }, { id: 'back', name: 'Will it come back?' },
];

export const isLeg = (id: PartId): id is LegId => (LEG_IDS as readonly string[]).includes(id);
export const isScene = (id: PartId): id is SceneId => (SCENE_IDS as readonly string[]).includes(id);

/* ---- Where the visitor is ---- */

/** A part of the page, in page order. */
export interface Span { id: PartId; top: number; height: number }
export interface Now {
  part: PartId;
  /** How far through the time it holds still, 0 to 1. */
  p: number;
  /** 0 is dry, 1 is over the top of the screen. */
  water: number;
  /** The game whose water it is. */
  scene: SceneId | null;
  /** The drawn whale: -1 before it swims in from the left, 0 at rest, 1 once it has left to the right. */
  swim: number;
  /** Whose words and controls are on show. */
  live: PartId | null;
  /** The whale's leap at the end, 0 to 1. */
  leap: number;
  /** The leg the map shows, which goes on being drawn as the water comes and goes. */
  leg: LegId;
  legP: number;
  chapter: number;
}

/** The next part takes over when it is this many screens away. */
const NEARLY = 0.45;
/** Water rises, and falls, over this many screens of scrolling. */
const FLOOD = 0.8;
/** Legs hide their words once the water is this high. */
const WET = 0.35;
/** How much of the last part the leap takes. */
export const LEAP_FOR = 0.46;
/** The ways on wait until the water has fallen. */
const SURFACED = 0.24;

/** Everything the page shows, from how far it has been scrolled. */
export function storyAt(y: number, spans: Span[], screen: number): Now {
  let i = spans.length - 1;
  // A visitor who has landed on the top of a short block is at that block, however near the next one is.
  while (i > 0 && (y < spans[i]!.top - screen * NEARLY || y <= spans[i - 1]!.top + 1)) i--;
  const { id: part, top, height } = spans[i]!;
  const p = clamp((y - top) / Math.max(1, height - screen));

  let water = part === 'up' ? 1 : 0;
  let scene: SceneId | null = null;
  let swim = 0;
  if (part !== 'up') {
    for (const [k, s] of spans.entries()) {
      if (!isScene(s.id)) continue;
      const next = spans[k + 1];
      const rise = clamp((y - (s.top - screen)) / (screen * FLOOD));
      // Before the leap the sea stays over the map.
      const fall = next && isLeg(next.id) ? clamp((y - (s.top + s.height - screen)) / (screen * FLOOD)) : 0;
      const level = Math.min(rise, 1 - fall);
      if (level > water) { water = level; scene = s.id; swim = fall > 0 ? ease(fall) : ease(rise) - 1; }
    }
  }

  const through = (y - top) / height;
  const leap = part === 'up' ? clamp(through / LEAP_FOR) : 0;
  let live: PartId | null = null;
  if (isLeg(part)) live = water < WET ? part : null;
  else if (part === 'up') live = through >= SURFACED ? part : null;
  else if (y > top - screen * 0.22 && y < top + height - screen * 0.92) live = part;

  // Under the water the map changes from the leg before to the leg after while nobody can see it.
  const legBefore = spans.slice(0, i + 1).filter((s) => isLeg(s.id)).at(-1)?.id as LegId | undefined;
  const legAfter = spans[i + 1]?.id;
  let leg = legBefore ?? 'tag';
  let legP = isLeg(part) ? p : 1;
  if (isScene(part) && legAfter && isLeg(legAfter) && y > top + height - screen) { leg = legAfter; legP = 0; }

  const chapterLeg = legBefore === 'race' ? 'ocean' : legBefore ?? 'tag';
  return { part, p, water, scene, swim, live, leap, leg, legP, chapter: CHAPTERS.findIndex((c) => c.id === chapterLeg) };
}

/** Where to scroll to be at a moment of a part. */
export function scrollFor({ part, p }: { part: PartId; p: number }, spans: Span[], screen: number): number {
  const s = spans.find(({ id }) => id === part)!;
  return s.top + p * Math.max(0, s.height - screen);
}

/* ---- What the map shows ---- */

/** 24 and 31 December, counted in days from 15 October 2010. */
export const RACE_DAYS = [70, 77] as const;

interface Leg {
  /** The whale is at each day when the page is at each point, and moves evenly between. */
  days: [p: number, day: number][];
  dark: [p: number, dark: number][];
  /** Degrees of latitude from the top of the screen to the bottom. */
  zoom: number;
}
const LEGS: Record<LegId, Leg> = {
  tag: { days: [[0, 0]], dark: [[0, 0]], zoom: 11 },
  south: { days: [[0.06, 0], [0.3, 5], [0.4, 5], [0.72, 16]], dark: [[0, 0]], zoom: 12 },
  eden: { days: [[0.06, 16], [0.55, 23]], dark: [[0, 0], [1, 0.12]], zoom: 12 },
  ocean: { days: [[0.04, 23], [0.5, 47], [0.92, RACE_DAYS[0]]], dark: [[0, 0.12], [0.6, 1]], zoom: 22 },
  // Raced or not, the whale is a week further on when the next words are read.
  race: { days: [[0.8, RACE_DAYS[0]], [1, RACE_DAYS[1]]], dark: [[0, 1]], zoom: 22 },
  ice: { days: [[0.1, RACE_DAYS[1]], [0.92, 105]], dark: [[0, 1]], zoom: 20 },
  silence: { days: [[0, 105], [0.15, 106]], dark: [[0, 1]], zoom: 18 },
  back: { days: [[0, 106]], dark: [[0, 1], [0.5, 0]], zoom: 22 },
};

function through(keys: [p: number, value: number][], p: number): number {
  const next = keys.findIndex(([at]) => at > p);
  if (next === 0) return keys[0]![1];
  if (next < 0) return keys.at(-1)![1];
  const [[a, from], [b, to]] = [keys[next - 1]!, keys[next]!];
  return mix(from, to, (p - a) / (b - a));
}

export interface MapNow {
  day: number;
  whale: [lon: number, lat: number];
  camera: Camera;
  dark: number;
  /** 0 while the tag calls, 1 once it has stopped. */
  silent: number;
  pathAlpha: number;
}

const NARROW_PX = 760;
/** A phone on its side. */
const SHORT_PX = 600;
const SIDEWAYS_PX = 560;
type Size = { w: number; h: number };
const points = (track: Track) => track.days.map(([, lon, lat]): [number, number] => [lon, lat]);

export function placeAt(track: Track, day: number): [lon: number, lat: number] {
  const i = Math.min(track.days.length - 2, Math.floor(day));
  const [, lonA, latA] = track.days[i]!;
  const [, lonB, latB] = track.days[i + 1]!;
  return [mix(lonA, lonB, day - i), mix(latA, latB, day - i)];
}

function between(a: Camera, b: Camera, t: number): Camera {
  const s = ease(clamp(t));
  // Zooming evenly means multiplying evenly.
  return { lon: mix(a.lon, b.lon, s), lat: mix(a.lat, b.lat, s), scale: s === 1 ? b.scale : a.scale * (b.scale / a.scale) ** s, x: mix(a.x, b.x, s), y: mix(a.y, b.y, s) };
}

export function mapAt(id: LegId, p: number, track: Track, { w, h }: Size): MapNow {
  const sideways = h < SHORT_PX && w >= SIDEWAYS_PX;
  const narrow = w <= NARROW_PX && !sideways;
  const leg = LEGS[id];
  const day = through(leg.days, p);
  const whale = placeAt(track, day);
  const near = (zoom: number, [lon, lat] = whale): Camera => ({ lon, lat, scale: h / zoom, x: w * (narrow ? 0.62 : 0.64), y: h * (narrow ? 0.62 : 0.52) });
  const all = points(track);
  /** Between the words and the buttons. On a very small window, wherever there is room for a line. */
  const weekUnder = () => { const top = Math.min(Math.max(h * 0.38, 285), h * 0.6); return { left: w * 0.2, right: w * 0.9, top, bottom: Math.max(top + 40, Math.min(h * 0.68, h - 215)) }; };
  const week = () => fitCamera(all.slice(RACE_DAYS[0], RACE_DAYS[1] + 4), narrow ? weekUnder() : sideways ? { left: w * 0.52, right: w * 0.95, top: 56, bottom: h * 0.52 } : { left: w * 0.5, right: w * 0.95, top: h * 0.12, bottom: h * 0.94 });
  const whole = () => fitCamera(all, narrow ? { left: w * 0.12, right: w * 0.95, top: h * 0.42, bottom: h * 0.95 } : { left: w * 0.42, right: w * 0.94, top: h * 0.08, bottom: h * 0.95 });

  const views: Record<LegId, () => Camera> = {
    tag: () => between(near(34), near(leg.zoom), p / 0.6),
    south: () => near(leg.zoom),
    eden: () => near(leg.zoom),
    ocean: () => between(between(near(LEGS.eden.zoom), near(leg.zoom), p / 0.3), week(), (p - 0.8) / 0.2),
    race: week,
    ice: () => between(week(), near(leg.zoom), p / 0.25),
    silence: () => between(between(near(LEGS.ice.zoom), near(leg.zoom), p / 0.3), whole(), (p - 0.62) / 0.2),
    back: () => between(whole(), near(leg.zoom, [all[0]![0], -32]), (p - 0.1) / 0.6),
  };
  return {
    day, whale, camera: views[id](), dark: ease(through(leg.dark, p)),
    silent: id === 'back' ? 1 : id === 'silence' ? clamp((p - 0.3) / 0.05) : 0,
    pathAlpha: id === 'back' ? 1 - 0.75 * clamp(p / 0.4) : 1,
  };
}

/** One picture of a part, for people who prefer no movement. */
export function stillAt(id: LegId, track: Track, { w, h }: Size): MapNow {
  const end = mapAt(id, 1, track, { w, h });
  const days = LEGS[id].days;
  const quiet = id === 'silence' || id === 'back';
  const [from, to] = quiet ? [0, track.days.length - 1] : [days[0]![1], days.at(-1)![1]];
  const frame = { left: 0, top: 0, right: w, bottom: h };
  const camera = from === to ? { lon: end.whale[0], lat: end.whale[1], scale: h / LEGS[id].zoom, x: w / 2, y: h / 2 } : fitCamera(points(track).slice(from, to + 1), frame);
  return { ...end, camera, pathAlpha: 1 };
}

/** The last five weeks, in roughly how far it swam in each. */
export function weeksFrom(track: Track): { from: string; km: number }[] {
  const km = kmByDay(track);
  return [0, 1, 2, 3, 4].map((n) => RACE_DAYS[0] + 7 * n).map((d) => ({ from: track.days[d]![0], km: Math.round((km[d + 7]! - km[d]!) / 10) * 10 }));
}

/** The world's coast with fewer points, so that a slow phone can draw it at every step of the scroll.
 * Nothing is moved, only left out: hardly anything where the whale swam, more in the rest of its sea, most beyond that. */
export function coastFor(land: Ring[]): Ring[] {
  const gap = ([lon, lat]: Ring[number]) => (lon > 140 && lon < 160 && lat > -46 && lat < -20 ? 0.015 : lon > 65 && lon < 205 && lat > -85 && lat < 15 ? 0.08 : 1);
  /** The straight edges where the map was cut. */
  const isCut = ([lon, lat]: Ring[number]) => lon === -40 || lon === 180 || lon === 400 || lat === 50 || lat === -90;
  return land.map((ring) => {
    let last: Ring[number] | null = null;
    return ring.filter((p) => {
      if (last && !isCut(p) && Math.hypot(p[0] - last[0], p[1] - last[1]) < gap(p)) return false;
      last = p;
      return true;
    });
  }).filter((ring) => ring.length > 2 || ring.some(isCut));
}
