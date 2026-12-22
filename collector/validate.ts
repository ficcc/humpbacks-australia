import { exactDay } from '../shared/dates.ts';
import type { Encounter, Sighting } from '../shared/types.ts';

const ENCOUNTER_FIELDS = ['id', 'date', 'lat', 'lon', 'accuracyM', 'blurred', 'licence'];
const SIGHTING_FIELDS = ['source', ...ENCOUNTER_FIELDS, 'whale'];
const KEEP_AT_LEAST = 0.9;

const NORTH = 5;
const SOUTH = -85;
const MOST_MISPLACED = 0.01;
const placed = (r: Encounter, north: number, south: number) => r.lat >= south && r.lat <= north && r.lon >= -180 && r.lon <= 180;

/** Leaves out the odd record in an impossible place. More than a few are kept in, so that `validate` rejects them all. */
export function dropMisplaced(records: Sighting[]): Sighting[] {
  const kept = records.filter((r) => placed(r, NORTH, SOUTH));
  return records.length - kept.length <= records.length * MOST_MISPLACED ? kept : records;
}

/** Describes problems by count and field name only. Values may be private and logs are public. */
function recordProblems(records: Encounter[], allowed: string[], north: number, south: number, today: string): string[] {
  const problems: string[] = [];
  const extra = records.flatMap((r) => Object.keys(r).filter((k) => !allowed.includes(k)));
  for (const field of new Set(extra)) problems.push(`${extra.filter((k) => k === field).length} records have a field that is not allowed: ${field}`);
  const lost = records.filter((r) => !placed(r, north, south)).length;
  if (lost) problems.push(`${lost} records have an implausible position`);
  const undated = records.filter((r) => exactDay(r.date) !== r.date || r.date > today).length;
  if (undated) problems.push(`${undated} records have a bad date`);
  return problems;
}

const fewer = (count: number, previous: number | null, what: string): string[] =>
  previous !== null && count < previous * KEEP_AT_LEAST ? [`only ${count} ${what}, down from ${previous}`] : [];

export function validate(next: Sighting[], previousCount: number | null, today: string): string[] {
  if (next.length === 0) return ['no records'];
  return [...recordProblems(next, SIGHTING_FIELDS, NORTH, SOUTH, today), ...fewer(next.length, previousCount, 'records')];
}

export function validateWhales(next: Record<string, Encounter[]>, previousCount: number | null, today: string): string[] {
  const ids = Object.keys(next);
  if (ids.length === 0) return ['no records'];
  const badIds = ids.filter((id) => !/^\d+$/.test(id)).length;
  return [
    ...(badIds ? [`${badIds} whales have a bad ID`] : []),
    ...recordProblems(Object.values(next).flat(), ENCOUNTER_FIELDS, 90, -90, today),
    ...fewer(ids.length, previousCount, 'whales'),
  ];
}
