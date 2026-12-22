import { unwrapLon } from '../../../shared/geo.ts';

/** Looks at lon/lat, drawn at pixel x/y. Scale is pixels per degree of latitude. */
export interface Camera { lon: number; lat: number; scale: number; x: number; y: number }

/** Narrows longitude so Australia keeps its familiar shape on a flat map. */
export const LON_SQUEEZE = 0.84;
export const MIN_SCALE = 4;
export const MAX_SCALE = 400;
const MAX_FIT_SCALE = 60;

export const project = (c: Camera, lon: number, lat: number): [number, number] =>
  [c.x + (unwrapLon(lon) - c.lon) * c.scale * LON_SQUEEZE, c.y - (lat - c.lat) * c.scale];

export const unproject = (c: Camera, px: number, py: number): [number, number] =>
  [c.lon + (px - c.x) / (c.scale * LON_SQUEEZE), c.lat - (py - c.y) / c.scale];

export function zoomAt(c: Camera, factor: number, px: number, py: number): Camera {
  const [lon, lat] = unproject(c, px, py);
  return { lon, lat, x: px, y: py, scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.scale * factor)) };
}

export const pan = (c: Camera, dx: number, dy: number): Camera => ({ ...c, x: c.x + dx, y: c.y + dy });

export interface Frame { left: number; top: number; right: number; bottom: number }

/** The closest view that keeps every point inside the frame. */
export function fitCamera(points: [lon: number, lat: number][], frame: Frame): Camera {
  const lons = points.map(([lon]) => unwrapLon(lon));
  const lats = points.map(([, lat]) => lat);
  const [west, east, south, north] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const width = frame.right - frame.left;
  const height = frame.bottom - frame.top;
  const scale = Math.min(MAX_FIT_SCALE, (width * 0.86) / Math.max((east - west) * LON_SQUEEZE, 0.01), (height * 0.86) / Math.max(north - south, 0.01));
  return { lon: (west + east) / 2, lat: (south + north) / 2, scale, x: frame.left + width / 2, y: frame.top + height / 2 };
}
