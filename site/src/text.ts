import type { Licence, Position, Source } from '../../shared/types.ts';

const LONG = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' });
const DAY_MONTH = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT_DAY = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const LONG_MONTH = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const longMonth = (day: string): string => LONG_MONTH.format(new Date(`${day}T00:00:00Z`));
export const longDay = (day: string): string => LONG.format(new Date(`${day}T00:00:00Z`));
export const dayMonth = (day: string): string => DAY_MONTH.format(new Date(`${day}T00:00:00Z`));
export const shortDayMonth = (day: string): string => SHORT_DAY.format(new Date(`${day}T00:00:00Z`));
export const shortMonth = (day: string): string => MONTH.format(new Date(`${day}T00:00:00Z`));
export const number = (n: number): string => n.toLocaleString('en-AU');
export const plural = (n: number, one: string, many = `${one}s`): string => `${number(n)} ${n === 1 ? one : many}`;
export const joined = (parts: string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

export const SOURCE_NAME: Record<Source, string> = { inat: 'iNaturalist', happywhale: 'Happywhale' };
export const licenceName = (l: Licence): string => (l === 'cc0' ? 'CC0' : `CC ${l.slice(3).toUpperCase()} 4.0`);

/** Says how sure the position is, when it is not sure. */
export function positionNote(p: Position): string {
  if (p.blurred) return 'The exact place was hidden to protect the whale or the observer.';
  if ((p.accuracyM ?? 0) >= 5000) return `The place is only known to within about ${number(Math.round(p.accuracyM! / 1000))} km.`;
  return '';
}
