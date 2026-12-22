import { daysBetween } from '../../../shared/dates.ts';
import type { Position, Sighting } from '../../../shared/types.ts';
import { project, type Camera } from './camera.ts';

export const FADE_DAYS = 21;
export const DOT_PX = 4;
const METRES_PER_DEGREE = 111_320;
const SOFT_MIN_PX = 8;
const SOFT_MAX_PX = 60;

/** 1 on the day of the report, falling to 0 over three weeks. Null when it should not be shown. */
export function fadeFor(date: string, day: string): number | null {
  const age = daysBetween(date, day);
  return age >= 0 && age < FADE_DAYS ? 1 - age / FADE_DAYS : null;
}

type Accuracy = Pick<Position, 'accuracyM' | 'blurred'>;
const accuracyPx = (p: Accuracy, scale: number) => ((p.accuracyM ?? 0) / METRES_PER_DEGREE) * scale;

/** True when the position is less certain than a crisp dot would suggest. */
export const isSoft = (p: Accuracy, scale: number): boolean => p.blurred || accuracyPx(p, scale) > DOT_PX;
export const softRadius = (p: Accuracy, scale: number): number => Math.min(SOFT_MAX_PX, Math.max(SOFT_MIN_PX, accuracyPx(p, scale)));

export interface Group { px: number; py: number; reports: Sighting[]; soft: boolean; radius: number }

export function groupReports(reports: Sighting[], c: Camera, cellPx: number): Group[] {
  const groups = new Map<string, Group>();
  for (const report of reports) {
    const [px, py] = project(c, report.lon, report.lat);
    const soft = isSoft(report, c.scale);
    const key = `${soft}/${Math.round(px / cellPx)}/${Math.round(py / cellPx)}`;
    const group = groups.get(key);
    if (group) {
      group.reports.push(report);
      if (soft) group.radius = Math.max(group.radius, softRadius(report, c.scale));
    } else {
      groups.set(key, { px, py, reports: [report], soft, radius: soft ? softRadius(report, c.scale) : DOT_PX });
    }
  }
  for (const g of groups.values()) if (!g.soft) g.radius = Math.min(16, DOT_PX + 1.6 * Math.sqrt(g.reports.length - 1));
  return [...groups.values()];
}

/** Every group under a tap, exact ones first. A tap must never pick one report and hide hundreds beneath it. */
export function hitGroups(groups: Group[], px: number, py: number, reach: number): Group[] {
  return groups
    .map((g) => ({ g, d: Math.hypot(g.px - px, g.py - py) }))
    .filter(({ g, d }) => d <= Math.max(reach, g.radius))
    .sort((a, b) => Number(a.g.soft) - Number(b.g.soft) || a.d - b.d)
    .map(({ g }) => g);
}
