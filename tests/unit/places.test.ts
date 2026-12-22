import { expect, test } from 'vitest';
import { areaName, isVague, licenceUrl, sourceUrl } from '../../shared/places.ts';

const p = (lat: number, lon: number, accuracyM: number | null = 500, blurred = false) => areaName({ lat, lon, accuracyM, blurred });

test('names a nearby coastal place when the position is good enough', () => {
  expect(p(-25.0, 153.1)).toBe('near Hervey Bay');
  expect(p(-41.87, 148.3)).toBe('near Bicheno');
  expect(p(-25.0, 153.1, null)).toBe('near Hervey Bay');
});

test('names only the region when the position is vague or blurred', () => {
  expect(p(-25.0, 153.1, 111319)).toBe('off Queensland');
  expect(p(-25.0, 153.1, 500, true)).toBe('off Queensland');
  expect(p(-33.5, 115.0, 111319)).toBe('off Western Australia');
  expect(p(-39.1, 146.3, 111319)).toBe('off Victoria');
  expect(p(-35, 151, 111319)).toBe('off New South Wales');
  expect(p(-43, 148, 111319)).toBe('off Tasmania');
  expect(p(-36, 137, 111319)).toBe('off South Australia');
  expect(p(-12, 131, 111319)).toBe('off the Northern Territory');
});

test('does not claim overseas positions are Australian', () => {
  expect(p(-68.1, 167.0)).toBe('in Antarctic waters');
  expect(p(-45, 165)).toBe('in the Tasman Sea');
  expect(p(-20, -174)).toBe('off Tonga');
  expect(p(-8, 112)).toBe('outside Australian waters');
});

test('vague means blurred, or worse than 20 km', () => {
  expect(isVague({ accuracyM: 20000, blurred: false })).toBe(false);
  expect(isVague({ accuracyM: 20001, blurred: false })).toBe(true);
  expect(isVague({ accuracyM: null, blurred: false })).toBe(false);
  expect(isVague({ accuracyM: 5, blurred: true })).toBe(true);
});

test('links go to the original record and licence', () => {
  expect(sourceUrl('inat', '1')).toBe('https://www.inaturalist.org/observations/1');
  expect(sourceUrl('happywhale', '1')).toBe('https://happywhale.com/encounter/1');
  expect(licenceUrl('cc0')).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
  expect(licenceUrl('cc-by-nc-sa')).toBe('https://creativecommons.org/licenses/by-nc-sa/4.0/');
});

test.each([
  [-43.78, 164.22, 'in the Tasman Sea'], [-41, 174.9, 'off New Zealand'], [-50.69, 163.48, 'in the Southern Ocean'],
  [-18.7, -174, 'off Tonga'], [-22, 166, 'off New Caledonia'], [-60, 100, 'in Antarctic waters'], [-5, 60, 'outside Australian waters'],
])('waters beyond Australia have names too: %f, %f', (lat, lon, name) => {
  expect(areaName({ lat, lon, accuracyM: null, blurred: false })).toBe(name);
});
