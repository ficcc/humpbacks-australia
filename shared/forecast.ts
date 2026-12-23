import { addDays, daysBetween } from './dates.ts';
import { kmBetween } from './geo.ts';
import { isVague } from './places.ts';
import type { Sighting, Status } from './types.ts';

/** A season is 30 weeks, from 1 May to 26 November. */
export const WEEKS = 30;
/** The first forecast we test is for 2021. It learns from five seasons, and each of those looks back three more. */
export const FIRST_YEAR = 2013;
/** Earlier seasons have too few reports at some places to play. */
export const FIRST_ROUND = 2023;
/** The first season whose forecast is locked before it starts. */
export const FIRST_LOCK = 2027;
const NEAR_KM = 80;
const LOOK_BACK = 3;
const LEARN_FROM = 5;
/** People upload photos late, so a week is only counted this long after it ends. */
export const WAIT_DAYS = 60;

export const PLACES = {
  'hervey-bay': { name: 'Hervey Bay', lat: -25, lon: 153 },
  'gold-coast': { name: 'Gold Coast and Byron Bay', lat: -28.3, lon: 153.6 },
  sydney: { name: 'Sydney', lat: -33.9, lon: 151.4 },
  eden: { name: 'Eden', lat: -37.1, lon: 150.1 },
  ningaloo: { name: 'Ningaloo', lat: -22.2, lon: 113.9 },
} as const;
export type PlaceId = keyof typeof PLACES;
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];

/** Well placed reports near each place, by season, then week. */
export type Weeks = Record<PlaceId, Record<string, number[]>>;
/** How often a report follows, after 0, 1, 2 and 3 of the last three seasons had one that week. */
export type Chances = [number, number, number, number];
export interface Forecast {
  /** The day it was fixed. Missing while it may still change. */
  locked?: string;
  chances: Chances;
  /** For each week, how many of the last three seasons had a report. */
  counts: Record<PlaceId, number[]>;
}
export type Locked = Record<string, Forecast>;

const eachWeek = <T>(of: (week: number) => T): T[] => Array.from({ length: WEEKS }, (_, w) => of(w));
const eachPlace = <T>(of: (place: PlaceId) => T): Record<PlaceId, T> => Object.fromEntries(PLACE_IDS.map((p) => [p, of(p)])) as Record<PlaceId, T>;
const yearsFrom = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

export function weekOf(day: string): number | null {
  const week = Math.floor(daysBetween(`${day.slice(0, 4)}-05-01`, day) / 7);
  return week >= 0 && week < WEEKS ? week : null;
}

export function weekDays(year: number, week: number): { from: string; to: string } {
  const from = addDays(`${year}-05-01`, week * 7);
  return { from, to: addDays(from, 6) };
}

/** For well placed reports only. */
export const isNear = (at: Pick<Sighting, 'lat' | 'lon'>, place: PlaceId): boolean => kmBetween(at.lon, at.lat, PLACES[place].lon, PLACES[place].lat) <= NEAR_KM;

export function countWeeks(sightings: Sighting[], today: string): Weeks {
  const weeks = eachPlace(() => Object.fromEntries(yearsFrom(FIRST_YEAR, Number(today.slice(0, 4))).map((y) => [String(y), eachWeek(() => 0)])) as Record<string, number[]>);
  for (const s of sightings) {
    const week = weekOf(s.date);
    if (week === null || isVague(s)) continue;
    for (const place of PLACE_IDS) {
      const row = weeks[place][s.date.slice(0, 4)];
      if (row && isNear(s, place)) row[week]!++;
    }
  }
  return weeks;
}

const reported = (weeks: Weeks, place: PlaceId, year: number, week: number): boolean => (weeks[place][year]?.[week] ?? 0) > 0;

/** Uses only seasons before the one it is for. */
export function forecast(weeks: Weeks, season: number): Forecast {
  const before = (place: PlaceId, year: number, week: number) => yearsFrom(year - LOOK_BACK, year - 1).filter((y) => reported(weeks, place, y, week)).length;
  // Starting each count at one in two keeps a rare count from claiming to be certain.
  const seen = Array.from({ length: LOOK_BACK + 1 }, () => ({ hits: 1, times: 2 }));
  for (const place of PLACE_IDS) {
    for (const year of yearsFrom(season - LEARN_FROM, season - 1)) {
      for (let w = 0; w < WEEKS; w++) {
        const s = seen[before(place, year, w)]!;
        s.times++;
        if (reported(weeks, place, year, w)) s.hits++;
      }
    }
  }
  return { chances: seen.map((s) => s.hits / s.times) as Chances, counts: eachPlace((place) => eachWeek((w) => before(place, season, w))) };
}

/** The weeks we expect a report in: those more likely than not. */
export const says = (f: Forecast, place: PlaceId): boolean[] => f.counts[place].map((c) => f.chances[c]! > 0.5);

/** How many of the counted weeks a guess got right. */
export const score = (guess: boolean[], reports: number[], counted: boolean[]): number => guess.filter((yes, w) => counted[w] && yes === reports[w]! > 0).length;

/** The day up to which both sources have been collected, or null when one never was. */
export function caughtUpTo(status: Status): string | null {
  const { inat, happywhale } = status.sources;
  // Happywhale can go weeks without publishing, so a good collection says nothing about how new it is.
  if (!inat || !happywhale?.published) return null;
  return [inat.lastSuccess, ...happywhale.published.split(',')].reduce((a, b) => (b < a ? b : a));
}

export function countedWeeks(season: number, status: Status): boolean[] {
  const upTo = caughtUpTo(status);
  return eachWeek((w) => upTo !== null && upTo > addDays(weekDays(season, w).to, WAIT_DAYS));
}

/** The seasons that can be played, those over but still being counted, and the one to guess next. */
export function seasons(today: string, status: Status): { settled: number[]; counting: number[]; next: number } {
  const year = Number(today.slice(0, 4));
  const next = Math.max(FIRST_LOCK, today > weekDays(year, WEEKS - 1).to ? year + 1 : year);
  const over = yearsFrom(FIRST_ROUND, next - 1);
  const isSettled = (y: number) => countedWeeks(y, status).every(Boolean);
  return { settled: over.filter(isSettled), counting: over.filter((y) => y >= FIRST_LOCK && !isSettled(y)), next };
}

export interface Guess { season: number; place: PlaceId; from: number; to: number }

/** Kept after the #, which browsers never send to a server. */
export const toHash = (g: Guess): string => `#guess=${g.season}.${g.place}.${g.from}.${g.to}`;

export function fromHash(hash: string): Guess | null {
  const m = /^#guess=(\d{4})\.([a-z-]+)\.(\d{1,2})\.(\d{1,2})$/.exec(hash);
  if (!m) return null;
  const guess = { season: Number(m[1]), place: m[2] as PlaceId, from: Number(m[3]), to: Number(m[4]) };
  return PLACE_IDS.includes(guess.place) && guess.season >= FIRST_ROUND && guess.from <= guess.to && guess.to < WEEKS ? guess : null;
}
