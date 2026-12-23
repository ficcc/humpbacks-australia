import { kmBetween } from '../../shared/geo.ts';
import type { Track } from '../../shared/types.ts';
import { number } from './text.ts';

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
