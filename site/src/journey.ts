import { daysBetween } from '../../shared/dates.ts';
import { kmBetween } from '../../shared/geo.ts';
import type { Track } from '../../shared/types.ts';
import type { Camera } from './map/camera.ts';
import { longDay, number } from './text.ts';

export type Phase = 'start' | 'travel' | 'end' | 'handover' | 'map';

export interface JourneyView {
  w: number;
  h: number;
  /** Where the living map's camera is, so the journey can land exactly on it. */
  home: Camera;
}

export interface Moment {
  phase: Phase;
  day: number;
  km: number;
  whale: [lon: number, lat: number];
  /** The last recorded day the whale has reached. */
  step: number;
  camera: Camera;
  dark: number;
  /** How far the handover to the living map has gone, 0 to 1. */
  home: number;
  title: string;
  text: string;
}

const PHASES: [until: number, phase: Phase][] = [[0.04, 'start'], [0.72, 'travel'], [0.84, 'end'], [0.95, 'handover'], [Infinity, 'map']];
const NARROW_PX = 760;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (t: number) => t * t * (3 - 2 * t);
/** 0 before `from`, 1 after `to`, smooth between. */
const over = (p: number, from: number, to: number) => ease(clamp01((p - from) / (to - from)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixCamera = (a: Camera, b: Camera, t: number): Camera =>
  ({ lon: mix(a.lon, b.lon, t), lat: mix(a.lat, b.lat, t), scale: mix(a.scale, b.scale, t), x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

const lengths = new WeakMap<Track, number[]>();
/** Distance travelled by each recorded day. */
export function kmByDay(track: Track): number[] {
  let km = lengths.get(track);
  if (!km) {
    let total = 0;
    km = track.days.map(([, lon, lat], i) => (i === 0 ? 0 : (total += kmBetween(track.days[i - 1]![1], track.days[i - 1]![2], lon, lat))));
    lengths.set(track, km);
  }
  return km;
}

/** Distances are the sum of daily positions, so they are only ever given roughly. */
export const roughKm = (km: number): string => (km < 25 ? 'Less than 50 km' : `About ${number(Math.round(km / 50) * 50)} km`);
export const south = (lat: number): string => `${Math.abs(lat).toFixed(0)}° south`;

export interface Along { step: number; whale: [lon: number, lat: number]; km: number; day: number }
/** Where a whale was at a point through its recorded days, from 0 to 1. */
export function along(track: Track, t: number): Along {
  const { days } = track;
  const f = clamp01(t) * (days.length - 1);
  const step = Math.floor(f);
  const a = days[step]!;
  const b = days[Math.min(step + 1, days.length - 1)]!;
  const km = kmByDay(track);
  return {
    step, whale: [mix(a[1], b[1], f - step), mix(a[2], b[2], f - step)],
    km: mix(km[step]!, km[Math.min(step + 1, days.length - 1)]!, f - step), day: daysBetween(days[0]![0], a[0]),
  };
}

export function journeyAt(p: number, track: Track, { w, h, home: homeCamera }: JourneyView): Moment {
  const phase = PHASES.find(([until]) => p < until)![1];
  const { step, whale, km, day } = along(track, (p - 0.04) / 0.66);
  const narrow = w < NARROW_PX;
  const follow: Camera = { lon: whale[0], lat: whale[1], scale: h / 24, x: w * (narrow ? 0.5 : 0.66), y: h * (narrow ? 0.62 : 0.5) };
  const whole: Camera = { lon: 158, lat: -45, scale: h / (narrow ? 80 : 56), x: w * (narrow ? 0.5 : 0.64), y: h * (narrow ? 0.56 : 0.5) };
  const home = over(p, 0.84, 0.95);
  const camera = home === 1 ? homeCamera : mixCamera(mixCamera(follow, whole, over(p, 0.72, 0.82)), homeCamera, home);

  const words: Record<Phase, [title: string, text: string]> = {
    start: ['This whale left Queensland in October 2010.', 'Scientists tagged it off the Sunshine Coast. Scroll to go with it.'],
    travel: [`Day ${day}`, `${roughKm(km)} travelled. Now at ${south(whale[1])}.`],
    end: [`Day ${day}. The last position we have.`, `It had travelled ${roughKm(km).replace('About', 'about')}, from Queensland to Antarctic waters.`],
    handover: ['That was one whale.', 'Next, the humpbacks people have been reporting around Australia.'],
    map: ['', ''],
  };
  return { phase, step, whale, km, day, camera, home, dark: over(p, 0.3, 0.37), title: words[phase][0], text: words[phase][1] };
}

/** The journey in words, for people who prefer no movement. */
export function keyPoints(track: Track): string[] {
  const km = kmByDay(track);
  const rough = (i: number) => roughKm(km[i]!).replace('About', 'about');
  const firstSouthOf = (lat: number) => track.days.findIndex((d) => d[2] < lat);
  const line = (i: number, words: string) => `${longDay(track.days[i]![0])}: ${words}`;
  const [eden, fifty, sixty] = [firstSouthOf(-37), firstSouthOf(-50), firstSouthOf(-60)];
  const last = track.days.length - 1;
  return [
    line(0, 'first position, off the Sunshine Coast, Queensland.'),
    line(eden, `near Eden, New South Wales, after ${rough(eden)}.`),
    line(fifty, `past 50° south, after ${rough(fifty)}.`),
    line(sixty, `past 60° south, after ${rough(sixty)}.`),
    line(last, `the last position we have, at ${south(track.days[last]![2])}, after ${rough(last)}.`),
  ];
}
