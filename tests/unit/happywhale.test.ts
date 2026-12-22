import { expect, test } from 'vitest';
import { collectHappywhale, happywhaleVersion } from '../../collector/happywhale.ts';
import { sourceUrl } from '../../shared/places.ts';

const today = '2026-12-23';
const raw = (over: Record<string, unknown> = {}) => ({
  key: 999, gbifID: '999', occurrenceID: '660101', organismID: 'https://happywhale.com/individual/46009', eventDate: '2024-06-24T10:00',
  decimalLatitude: -39.1234, decimalLongitude: 146.3456, coordinateUncertaintyInMeters: 111319.49, countryCode: 'AU',
  license: 'http://creativecommons.org/publicdomain/zero/1.0/legalcode',
  rightsHolder: 'Private Person', verbatimLocality: 'My boat', identificationRemarks: 'Hi', media: [{ creator: 'Private Person' }], ...over,
});
/** Puts all records in the first dataset asked for; the other two are empty. */
const serve = (records: unknown[], urls: string[] = []) => async (url: string) => {
  urls.push(url);
  const first = new URL(urls[0]!).searchParams.get('datasetKey') === new URL(url).searchParams.get('datasetKey');
  const offset = Number(new URL(url).searchParams.get('offset'));
  const results = first ? records.slice(offset, offset + 300) : [];
  return { results, endOfRecords: !first || offset + 300 >= records.length };
};
const collect = (records: unknown[], urls?: string[]) => collectHappywhale(serve(records, urls), today);

test('keeps only the allowed fields', async () => {
  const { sightings, whales } = await collect([raw()]);
  expect(sightings).toEqual([{
    source: 'happywhale', id: '660101', date: '2024-06-24', lat: -39.12, lon: 146.35, accuracyM: 111319, blurred: false, licence: 'cc0', whale: '46009',
  }]);
  expect(whales).toEqual({ '46009': [{ id: '660101', date: '2024-06-24', lat: -39.12, lon: 146.35, accuracyM: 111319, blurred: false, licence: 'cc0' }] });
});

test('the ID leads to the original encounter page', async () => {
  const { sightings } = await collect([raw()]);
  expect(sourceUrl('happywhale', sightings[0]!.id)).toBe('https://happywhale.com/encounter/660101');
});

test('a whale nobody has recognised has no whale ID', async () => {
  const { sightings, whales } = await collect([raw({ organismID: undefined })]);
  expect(sightings[0]).not.toHaveProperty('whale');
  expect(whales).toEqual({});
});

test.each([
  ['http://creativecommons.org/licenses/by-nc/4.0/legalcode', 'cc-by-nc'],
  ['http://creativecommons.org/licenses/by/4.0/legalcode', 'cc-by'],
])('reads the licence on the record: %s', async (license, licence) => {
  expect((await collect([raw({ license })])).sightings[0]?.licence).toBe(licence);
});

test.each([{ license: 'http://creativecommons.org/licenses/by-nd/4.0/' }, { license: undefined }, { eventDate: '2024' }, { eventDate: '2027-01-01' }, { decimalLatitude: undefined }, { occurrenceID: undefined }])(
  'drops %o', async (over) => { expect((await collect([raw(over)])).sightings).toEqual([]); });

test('follows an Australian whale abroad, but not whales never seen in Australia', async () => {
  const { sightings, whales } = await collect([
    raw({ occurrenceID: '3' }),
    raw({ occurrenceID: '2', eventDate: '2010-03-01', countryCode: undefined, decimalLatitude: -68.1, decimalLongitude: 167.1 }),
    raw({ occurrenceID: '9', countryCode: 'TO', organismID: 'https://happywhale.com/individual/5' }),
  ]);
  expect(sightings.map((s) => s.id)).toEqual(['3']);
  expect(Object.keys(whales)).toEqual(['46009']);
  expect(whales['46009']!.map((e) => e.id)).toEqual(['2', '3']);
});

test('repeated records are stored once', async () => {
  const { sightings, whales } = await collect([raw(), raw()]);
  expect(sightings).toHaveLength(1);
  expect(whales['46009']).toHaveLength(1);
});

test('reads every page of all three datasets, humpbacks only', async () => {
  const urls: string[] = [];
  const { sightings } = await collect(Array.from({ length: 301 }, (_, i) => raw({ occurrenceID: String(i) })), urls);
  expect(sightings).toHaveLength(301);
  expect(urls).toHaveLength(4);
  expect(urls.every((u) => new URL(u).searchParams.get('taxonKey') === '5220086')).toBe(true);
});

test('a reply without results is an error', async () => {
  await expect(collectHappywhale(async () => ({}), today)).rejects.toThrow('GBIF sent an unexpected reply');
});

test('the version changes when any dataset is published again', async () => {
  let n = 0;
  expect(await happywhaleVersion(async () => ({ pubDate: `2026-11-1${++n}T00:00:00.000+00:00` }))).toBe('2026-11-11,2026-11-12,2026-11-13');
  await expect(happywhaleVersion(async () => ({}))).rejects.toThrow('GBIF sent an unexpected reply');
});
