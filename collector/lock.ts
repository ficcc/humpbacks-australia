import { readFileSync, writeFileSync } from 'node:fs';
import { FIRST_LOCK, forecast, weekOf, type Locked, type Weeks } from '../shared/forecast.ts';

/** Fixes the coming season's forecast on the first good run of the season, and never touches one that is there. Returns the season it locked. */
export function lockForecast(file: string, weeks: Weeks, today: string): number | null {
  const season = Number(today.slice(0, 4));
  if (season < FIRST_LOCK || weekOf(today) === null) return null;
  const locked = JSON.parse(readFileSync(file, 'utf8')) as Locked;
  if (locked[season]) return null;
  writeFileSync(file, `${JSON.stringify({ ...locked, [season]: { locked: today, ...forecast(weeks, season) } })}\n`);
  return season;
}
