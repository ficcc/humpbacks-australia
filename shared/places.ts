import places from './places.json' with { type: 'json' };
import type { Licence, Position, Source } from './types.ts';

const VAGUE_M = 20_000;
const NEAR_KM = 90;
const EARTH_KM = 6371;

export function kmBetween(aLon: number, aLat: number, bLon: number, bLat: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const isVague = (p: Pick<Position, 'accuracyM' | 'blurred'>): boolean => p.blurred || (p.accuracyM ?? 0) > VAGUE_M;

type Box = [west: number, east: number, north: number, south: number, name: string];
const REGIONS: Box[] = [
  [109, 129, -11, -38, 'off Western Australia'],
  [129, 138, -9, -26, 'off the Northern Territory'],
  [129, 141, -26, -40, 'off South Australia'],
  [138, 156, -9, -28.2, 'off Queensland'],
  [141, 156, -28.2, -37.5, 'off New South Wales'],
  [141, 151, -37.5, -39.2, 'off Victoria'],
  [143, 150, -39.2, -45, 'off Tasmania'],
];

function regionName(lat: number, lon: number): string {
  if (lat < -55) return 'in Antarctic waters';
  const box = REGIONS.find(([w, e, n, s]) => lon >= w && lon <= e && lat <= n && lat >= s);
  return box ? box[4] : 'outside Australian waters';
}

/** Where a report was, only as precisely as the source allows. */
export function areaName(p: Position): string {
  if (!isVague(p)) {
    let best: { name: string; km: number } | null = null;
    for (const place of places) {
      const km = kmBetween(p.lon, p.lat, place.lon, place.lat);
      if (km <= NEAR_KM && (!best || km < best.km)) best = { name: place.name, km };
    }
    if (best) return `near ${best.name}`;
  }
  return regionName(p.lat, p.lon);
}

export const sourceUrl = (source: Source, id: string): string =>
  source === 'inat' ? `https://www.inaturalist.org/observations/${id}` : `https://happywhale.com/encounter/${id}`;

export const licenceUrl = (l: Licence): string =>
  l === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : `https://creativecommons.org/licenses/${l.slice(3)}/4.0/`;
