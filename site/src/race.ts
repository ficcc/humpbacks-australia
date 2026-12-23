import type { Track } from '../../shared/types.ts';
import { clamp, mix } from './dive/canvas.ts';
import { kmByDay } from './journey.ts';
import { RACE_DAYS } from './tale.ts';

/** Kilometres an hour. We chose these, and the page says so. */
export const SPEEDS = { walk: 5, run: 8, bike: 15 } as const;
export type By = keyof typeof SPEEDS;
const HOURS_A_DAY = 8;
export const WEEK_HOURS = 7 * 24;

export interface RaceNow {
  /** Kilometres since the start. */
  you: number;
  whale: number;
  /** Where that puts each along the whale's path, in days of its journey. */
  youDay: number;
  whaleDay: number;
  resting: boolean;
  over: boolean;
}

function dayAtKm(km: number[], d: number): number {
  let i = 0;
  while (i < km.length - 2 && km[i + 1]! < d) i++;
  return i + clamp((d - km[i]!) / Math.max(1, km[i + 1]! - km[i]!));
}

/** You travel for the first eight hours of each day. The whale never stops. */
export function raceAt(hours: number, by: By, track: Track): RaceNow {
  const km = kmByDay(track);
  const start = km[RACE_DAYS[0]]!;
  const whaleDay = RACE_DAYS[0] + clamp(hours, 0, WEEK_HOURS) / 24;
  const i = Math.floor(whaleDay);
  const you = (Math.floor(hours / 24) * HOURS_A_DAY + Math.min(HOURS_A_DAY, hours % 24)) * SPEEDS[by];
  return {
    you, whale: mix(km[i]!, km[i + 1]!, whaleDay - i) - start,
    youDay: you === 0 ? RACE_DAYS[0] : dayAtKm(km, start + you), whaleDay,
    resting: hours % 24 >= HOURS_A_DAY, over: hours >= WEEK_HOURS,
  };
}

const tens = (km: number) => Math.round(km / 10) * 10;
export function raceSays({ you, whale, resting, over }: RaceNow, hours: number): string {
  if (!over) return `Day ${Math.floor(hours / 24) + 1} of 7. ${resting ? 'You are resting. The whale is not.' : 'Go!'}`;
  return you > whale ? `You win, on a bike! ${tens(you)} km to ${tens(whale)}.` : `The whale wins! It swam ${tens(whale)} km. You got ${tens(you)}.`;
}
