import { kmBetween, unwrapLon } from './geo.ts';
import places from './places.json' with { type: 'json' };
import type { Licence, Position, Source } from './types.ts';

const VAGUE_M = 20_000;
const NEAR_KM = 90;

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
  [156, 166, -28, -47, 'in the Tasman Sea'],
  [166, 182, -33, -53, 'off New Zealand'],
  [158, 171, -17, -25, 'off New Caledonia'],
  [175, 182.5, -15, -21, 'off Fiji'],
  [182.5, 188, -14, -25, 'off Tonga'],
];

function regionName(lat: number, lon: number): string {
  if (lat < -55) return 'in Antarctic waters';
  const x = unwrapLon(lon);
  const box = REGIONS.find(([w, e, n, s]) => x >= w && x <= e && lat <= n && lat >= s);
  return box ? box[4] : lat < -47 ? 'in the Southern Ocean' : 'outside Australian waters';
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
