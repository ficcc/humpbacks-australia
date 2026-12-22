import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exactDay, todayInSydney } from '../../shared/dates.ts';
import { LABELS, TOPICS, type DataSource, type Fact } from '../../content/schema.ts';

const read = <T>(name: string) => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')) as T;
const facts = read<Fact[]>('facts');
const sources = read<DataSource[]>('sources');

test('every fact is complete and can be checked', () => {
  for (const f of facts) {
    for (const key of ['id', 'headline', 'text', 'authors', 'title', 'where'] as const) expect(f[key], `${f.id} ${key}`).toMatch(/\S/);
    expect(f.url, f.id).toMatch(/^https:\/\//);
    expect(TOPICS).toHaveProperty(f.topic);
    expect(LABELS).toContain(f.label);
    expect(['east', 'west', 'both']).toContain(f.region);
    expect(f.year).toBeGreaterThan(1950);
    expect(exactDay(f.checked), f.id).toBe(f.checked);
    expect(f.checked <= todayInSydney(new Date()), `${f.id} checked in the future`).toBe(true);
  }
  expect(new Set(facts.map((f) => f.id)).size).toBe(facts.length);
});

test('the main questions each have at least one fact', () => {
  for (const topic of ['population', 'migration', 'breeding', 'feeding', 'threats']) expect(facts.some((f) => f.topic === topic), topic).toBe(true);
});

test('unreviewed numbers say so in their own words', () => {
  for (const f of facts.filter((x) => x.label === 'Preliminary')) expect(f.text).toContain('has not been peer-reviewed');
});

test('every "right now" statement has its fact', () => {
  for (const row of read<{ cite: string | null }[]>('now')) if (row.cite) expect(facts.map((f) => f.id)).toContain(row.cite);
});

test('every data source has a credit, a licence and links', () => {
  expect(sources.map((s) => s.id)).toEqual(expect.arrayContaining(['inat', 'happywhale', 'tracks', 'areas', 'land']));
  for (const s of sources) {
    expect(s.credit, s.id).toMatch(/\S/);
    expect(s.licence, s.id).toMatch(/\S/);
    for (const url of [s.url, s.licenceUrl]) expect(url, s.id).toMatch(/^https:\/\//);
  }
});

test('datasets are credited to the people who made them, as their own citations ask', () => {
  const credit = (id: string) => sources.find((s) => s.id === id)!.credit;
  for (const name of ['Ropert-Coudert', 'Reisinger', 'Hindell', '2020', 'Standardized Data from the Retrospective Analysis of Antarctic Tracking Data Project']) expect(credit('tracks')).toContain(name);
  for (const sea of ['South Pacific Ocean', 'Indian Ocean', 'Southern Ocean']) expect(credit('happywhale')).toContain(`Humpback whale in ${sea}`);
});
