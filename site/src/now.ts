import { addDays, daysBetween } from '../../shared/dates.ts';
import type { DataIndex, Sighting, Source, Status } from '../../shared/types.ts';

/** What the whales are probably doing between two dates ('MM-DD', both included), and the research that says so. */
export interface NowRow { from: string; to: string; sentence: string | null; cite: string | null }
export interface Range { from: string; to: string }

const STALE_DAYS = 3;
const ENOUGH_REPORTS = 100;

export const nowFor = (day: string, rows: NowRow[]): NowRow =>
  rows.find((r) => day.slice(5) >= r.from && day.slice(5) <= r.to) ?? { from: '01-01', to: '12-31', sentence: null, cite: null };

/** A visitor's clock can be wrong, but a report cannot come from the future. */
export const effectiveToday = (clock: string, newest: string): string => (clock > newest ? clock : newest);

export function rangeFor(choice: 'last12' | number, today: string): Range {
  if (choice !== 'last12') return { from: `${choice}-01-01`, to: `${choice}-12-31` > today ? today : `${choice}-12-31` };
  const yearBefore = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return { from: today.endsWith('-02-29') ? `${yearBefore.slice(0, 4)}-03-01` : addDays(yearBefore, 1), to: today };
}

export function weeklyCounts(sightings: Sighting[], range: Range): number[] {
  const weeks = Array<number>(Math.floor(daysBetween(range.from, range.to) / 7) + 1).fill(0);
  for (const s of sightings) {
    if (s.date >= range.from && s.date <= range.to) weeks[Math.floor(daysBetween(range.from, s.date) / 7)]!++;
  }
  return weeks;
}

export const offeredYears = (index: DataIndex): number[] =>
  Object.entries(index.years).filter(([, n]) => n >= ENOUGH_REPORTS).map(([y]) => Number(y)).sort((a, b) => b - a);

export const isStale = (status: Status, today: string): Source[] =>
  (Object.keys(status.sources) as Source[]).filter((s) => daysBetween(status.sources[s]!.lastSuccess, today) > STALE_DAYS);

export const lastUpdated = (status: Status): string | null =>
  Object.values(status.sources).map((s) => s.lastSuccess).sort().at(-1) ?? null;

export const sortedLatest = (sightings: Sighting[], day: string, n: number): Sighting[] =>
  sightings.filter((s) => s.date <= day).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
