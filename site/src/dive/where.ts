export interface Stop { top: number; height: number }

/** A scene shows while it holds still, and a little either side. */
const SHOWS_UNTIL = 0.6;
const SHOWS_FROM = 0.93;
/** The last scene waits until the water has fallen. */
const SURFACED = 0.24;

/**
 * How deep the visitor has scrolled. 0 to 1 while the water rises over the journey,
 * then a whole number at the start of each scene and fractions through it.
 */
export function depthAt(y: number, stops: Stop[], rise: { from: number }): number {
  const first = stops[0]!;
  if (y < first.top) return Math.max(0, (y - rise.from) / (first.top - rise.from));
  let i = stops.length - 1;
  while (y < stops[i]!.top) i--;
  return i + 1 + Math.min(0.999, (y - stops[i]!.top) / stops[i]!.height);
}

/** Which scene's words and controls are showing, if any. */
export function activeStop(u: number, count: number): number | null {
  const i = Math.floor(u);
  const f = u - i;
  if (i === count) return f >= SURFACED ? count - 1 : null;
  if (i >= 1 && f < SHOWS_UNTIL) return i - 1;
  return f > SHOWS_FROM && i + 1 < count ? i : null;
}
