import { expect, test } from 'vitest';
import { addDays, daysBetween, exactDay, todayInSydney } from '../../shared/dates.ts';

test('exactDay keeps a single real day', () => {
  expect(exactDay('2026-04-24')).toBe('2026-04-24');
  expect(exactDay('2026-04-24T09:12')).toBe('2026-04-24');
  expect(exactDay('2026-07-15T00:00/2026-07-15T23:59')).toBe('2026-07-15');
});

test.each(['2024', '2024-06', '2024-06-01/2024-06-30', '2024-02-31', '', 'June 2024'])('exactDay rejects "%s"', (bad) => {
  expect(exactDay(bad)).toBeNull();
});

test('day arithmetic crosses years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(daysBetween('2010-10-15', '2011-01-29')).toBe(106);
});

test('today is the date in eastern Australia', () => {
  expect(todayInSydney(new Date('2026-07-01T18:17:00Z'))).toBe('2026-07-02');
  expect(todayInSydney(new Date('2026-07-01T10:00:00Z'))).toBe('2026-07-01');
});
