import type { Ring, Track } from './types.ts';

const EARTH_KM = 6371;

/** Puts longitudes on one line running east from Greenwich, so tracks can cross 180 degrees without jumping back. */
export const unwrapLon = (lon: number): number => (lon < 0 ? lon + 360 : lon);

export function kmBetween(aLon: number, aLat: number, bLon: number, bLat: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function median(values: number[]): number {
  const s = values.toSorted((a, b) => a - b);
  const mid = s.length >> 1;
  const value = s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  return Math.round(value * 100) / 100;
}

/** Satellite fixes are noisy, so a day is shown as the middle of its fixes. */
export function dailyMedians(fixes: { time: string; lon: number; lat: number }[]): Track['days'] {
  const days = new Map<string, { lon: number; lat: number }[]>();
  for (const f of fixes) {
    const day = f.time.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), { lon: unwrapLon(f.lon), lat: f.lat }]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => [day, median(list.map((p) => p.lon)), median(list.map((p) => p.lat))]);
}

export function trackKm(days: Track['days']): number {
  return days.slice(1).reduce((km, [, lon, lat], i) => km + kmBetween(days[i]![1], days[i]![2], lon, lat), 0);
}

export interface Box { west: number; east: number; north: number; south: number }

/** Cuts a closed shape to a box, one edge at a time (Sutherland-Hodgman). */
export function clipRing(ring: Ring, box: Box): Ring {
  const edges: [axis: 0 | 1, limit: number, sign: 1 | -1][] = [[0, box.west, 1], [0, box.east, -1], [1, box.south, 1], [1, box.north, -1]];
  let points = ring;
  for (const [axis, limit, sign] of edges) {
    const inside = (p: Ring[number]) => (p[axis] - limit) * sign >= 0;
    const next: Ring = [];
    points.forEach((p, i) => {
      const prev = points.at(i - 1)!;
      if (inside(p) !== inside(prev)) {
        const t = (limit - prev[axis]) / (p[axis] - prev[axis]);
        const cut: Ring[number] = [prev[0] + t * (p[0] - prev[0]), prev[1] + t * (p[1] - prev[1])];
        cut[axis] = limit;
        next.push(cut);
      }
      if (inside(p)) next.push(p);
    });
    points = next;
  }
  return points;
}
