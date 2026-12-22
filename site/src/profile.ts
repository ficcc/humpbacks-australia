import { daysBetween } from '../../shared/dates.ts';
import { kmBetween } from '../../shared/geo.ts';
import { areaName } from '../../shared/places.ts';
import type { Encounter, Position, Track } from '../../shared/types.ts';
import { kmByDay } from './journey.ts';
import { plural } from './text.ts';

const ANTARCTIC_LAT = -55;
const SAME_PLACE_KM = 150;
/** Closer than this, two marks would hide each other, whatever their places are called. */
const SAME_MARK_KM = 25;

export interface WhaleSummary {
  first: string;
  last: string;
  /** Different days, and different calendar years, on which it was recognised. */
  days: number;
  years: number;
  reachedAntarctica: boolean;
  southmost: number;
  /** The place it was recognised on the most days, when it has been back to one. */
  favourite: { name: string; days: number } | null;
  /** Straight-line distance between the two sightings farthest apart. */
  farthestKm: number;
}

export function whaleSummary(encounters: Encounter[]): WhaleSummary {
  const dates = encounters.map((e) => e.date).sort();
  const southmost = Math.min(...encounters.map((e) => e.lat));
  const byPlace = new Map<string, Set<string>>();
  for (const e of encounters) byPlace.set(areaName(e), (byPlace.get(areaName(e)) ?? new Set()).add(e.date));
  const [name, visits] = [...byPlace].sort((a, b) => b[1].size - a[1].size)[0]!;
  const farthestKm = Math.max(...encounters.flatMap((a, i) => encounters.slice(i).map((b) => kmBetween(a.lon, a.lat, b.lon, b.lat))));
  return {
    first: dates[0]!, last: dates.at(-1)!, days: new Set(dates).size, years: new Set(dates.map((d) => d.slice(0, 4))).size,
    reachedAntarctica: southmost < ANTARCTIC_LAT, southmost, favourite: visits.size > 1 ? { name, days: visits.size } : null, farthestKm,
  };
}

export interface Stop extends Position { n: number; name: string }

/** Places in order of first visit. A place seen again keeps its number. */
export function stopsOf(encounters: Encounter[]): { stops: Stop[]; stopOf: number[] } {
  const stops: Stop[] = [];
  const stopOf = encounters.map((e) => {
    const name = areaName(e);
    const known = stops.findIndex((s) => kmBetween(s.lon, s.lat, e.lon, e.lat) <= (s.name === name ? SAME_PLACE_KM : SAME_MARK_KM));
    const stop = stops[known];
    if (stop) {
      // One mark stands for every visit, so it is only as exact as the roughest of them.
      stop.accuracyM = Math.max(stop.accuracyM ?? 0, e.accuracyM ?? 0) || null;
      stop.blurred ||= e.blurred;
      return known;
    }
    return stops.push({ n: stops.length + 1, name, lat: e.lat, lon: e.lon, accuracyM: e.accuracyM, blurred: e.blurred }) - 1;
  });
  return { stops, stopOf };
}

export function gapText(from: string, to: string): string {
  const days = daysBetween(from, to);
  if (days === 0) return 'the same day';
  if (days < 60) return `${plural(days, 'day')} later`;
  if (days < 365) return `${plural(Math.floor(days / 30.44), 'month')} later`;
  return `${plural(Math.floor(days / 365.24 + 0.003), 'year')} later`;
}

export interface TrackSummary { days: number; km: number; kmPerDay: number; southmost: number; startPlace: string; endPlace: string }

export function trackSummary(track: Track): TrackSummary {
  const days = daysBetween(track.start, track.end);
  const km = kmByDay(track).at(-1)!;
  const place = ([, lon, lat]: Track['days'][number]) => areaName({ lon, lat, accuracyM: null, blurred: false });
  return { days, km, kmPerDay: km / days, southmost: Math.min(...track.days.map((d) => d[2])), startPlace: place(track.days[0]!), endPlace: place(track.days.at(-1)!) };
}
