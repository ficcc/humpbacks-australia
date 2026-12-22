const DAY_MS = 86_400_000;
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function realDay(raw: string): string | null {
  const day = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(raw)?.[1];
  if (!day) return null;
  const ms = toMs(day);
  return Number.isFinite(ms) && toDay(ms) === day ? day : null;
}

/** One exact calendar day, or null for a bare year, a month or a range of days. */
export function exactDay(raw: string): string | null {
  const parts = raw.split('/').map(realDay);
  const first = parts[0] ?? null;
  return parts.length <= 2 && parts.every((p) => p === first) ? first : null;
}

export const addDays = (day: string, n: number): string => toDay(toMs(day) + n * DAY_MS);
export const daysBetween = (a: string, b: string): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);

export function todayInSydney(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
