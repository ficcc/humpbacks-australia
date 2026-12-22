import { expect, test } from 'vitest';
import { collectInat, toSighting } from '../../collector/inaturalist.ts';

const today = '2026-12-23';
const raw = (over: Record<string, unknown> = {}) => ({
  id: 300071817, observed_on: '2025-07-22', license_code: 'cc-by-nc', location: '-21.0470415187,149.2304857448',
  public_positional_accuracy: 485, positional_accuracy: 3, obscured: false, geoprivacy: null, taxon_geoprivacy: 'open',
  captive: false, user: { login: 'someone', name: 'Some One' }, place_guess: 'My house', description: 'Hi', photos: [{ url: 'x' }],
  ...over,
});

test('keeps only the allowed fields', () => {
  expect(toSighting(raw(), today)).toEqual({
    source: 'inat', id: '300071817', date: '2025-07-22', lat: -21.05, lon: 149.23, accuracyM: 485, blurred: false, licence: 'cc-by-nc',
  });
});

test.each([{ obscured: true }, { geoprivacy: 'obscured' }, { taxon_geoprivacy: 'obscured' }])('marks %o as blurred', (over) => {
  expect(toSighting(raw(over), today)?.blurred).toBe(true);
});

test('accuracy is null when the source gives none', () => {
  expect(toSighting(raw({ public_positional_accuracy: null }), today)?.accuracyM).toBeNull();
});

test.each([
  { license_code: null }, { license_code: 'cc-by-nd' }, { license_code: 'cc-by-nc-nd' }, { location: null }, { location: 'x,y' },
  { observed_on: '2025-07' }, { observed_on: null }, { observed_on: '2026-12-24' }, { captive: true },
])('drops %o', (over) => {
  expect(toSighting(raw(over), today)).toBeNull();
});

test('pages by id until a short page', async () => {
  const urls: string[] = [];
  const page = (from: number, n: number) => ({ results: Array.from({ length: n }, (_, i) => raw({ id: from + i })) });
  const all = await collectInat(async (url) => { urls.push(url); return urls.length === 1 ? page(1, 200) : page(201, 5); }, today);
  expect(all).toHaveLength(205);
  expect(urls).toHaveLength(2);
  expect(new URL(urls[0]!).searchParams.get('id_above')).toBe('0');
  expect(new URL(urls[1]!).searchParams.get('id_above')).toBe('200');
  expect(new URL(urls[0]!).searchParams.get('taxon_id')).toBe('41566');
  expect(new URL(urls[0]!).searchParams.get('fields')).toBe(
    'id,observed_on,license_code,location,public_positional_accuracy,obscured,geoprivacy,taxon_geoprivacy,captive',
  );
});

test('a reply without results is an error, not an empty collection', async () => {
  await expect(collectInat(async () => ({ error: 'x' }), today)).rejects.toThrow('iNaturalist sent an unexpected reply');
});
