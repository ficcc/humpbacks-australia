import { expect, test } from 'vitest';
import { validate, validateWhales } from '../../collector/validate.ts';
import type { Encounter, Sighting } from '../../shared/types.ts';

const today = '2026-12-23';
const s = (over: Partial<Sighting> = {}): Sighting => ({ source: 'inat', id: '1', date: '2026-07-01', lat: -25, lon: 153, accuracyM: 10, blurred: false, licence: 'cc0', ...over });
const many = (n: number) => Array.from({ length: n }, (_, i) => s({ id: String(i) }));

test('good data has no problems', () => expect(validate([s()], null, today)).toEqual([]));
test('a field outside the allow-list is named without its value', () => {
  const problems = validate([{ ...s(), rightsHolder: 'Private Person' } as Sighting], null, today);
  expect(problems).toEqual(['1 records have a field that is not allowed: rightsHolder']);
});
test.each([{ lat: -86 }, { lat: 6 }, { lat: NaN }, { lon: 181 }])('implausible position %o', (over) => {
  expect(validate([s(over)], null, today)).toEqual(['1 records have an implausible position']);
});
test.each([{ date: '2026-12-24' }, { date: '2026-07' }])('bad date %o', (over) => {
  expect(validate([s(over)], null, today)).toEqual(['1 records have a bad date']);
});
test('an empty result is a problem', () => expect(validate([], null, today)).toEqual(['no records']));
test('losing more than a tenth of the records is a problem', () => {
  expect(validate(many(90), 100, today)).toEqual([]);
  expect(validate(many(89), 100, today)).toEqual(['only 89 records, down from 100']);
});

const e = (over: Partial<Encounter> = {}): Encounter => ({ id: '1', date: '2010-03-01', lat: -68.1, lon: 167.1, accuracyM: null, blurred: false, licence: 'cc0', ...over });
test('whale histories follow the same rules, anywhere on Earth', () => {
  expect(validateWhales({ '1': [e(), e({ lat: 20 })] }, null, today)).toEqual([]);
  expect(validateWhales({ '1': [{ ...e(), nickname: 'Bob' } as Encounter] }, null, today)).toEqual(['1 records have a field that is not allowed: nickname']);
  expect(validateWhales({ '1': [e({ date: '2027-01-01' })] }, null, today)).toEqual(['1 records have a bad date']);
  expect(validateWhales({}, null, today)).toEqual(['no records']);
  expect(validateWhales({ '1': [e()] }, 2, today)).toEqual(['only 1 whales, down from 2']);
  expect(validateWhales({ 'Bob Smith': [e()] }, null, today)).toEqual(['1 whales have a bad ID']);
});
