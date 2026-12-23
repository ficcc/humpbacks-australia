import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exactDay, todayInSydney } from '../../shared/dates.ts';
import { FIRST_LOCK, PLACE_IDS, weekOf, WEEKS, type Locked } from '../../shared/forecast.ts';
import { DEPTHS, LABELS, OUR_OWN, PARTS, STORY_STEPS, TOPICS, TRAVEL_STEPS, type DataSource, type DiveContent, type Fact, type Findings, type Sourced, type StoryContent, type TravelContent, type WhaleContent } from '../../content/schema.ts';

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
  expect(sources.map((s) => s.id)).toEqual(expect.arrayContaining(['inat', 'happywhale', 'tracks', 'areas', 'land', 'song', 'travelling-song']));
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

/** Every one of the names has at least one fact, and every fact says where it comes from. */
function expectSourced(content: Record<string, Sourced>, names: readonly string[]): void {
  expect(Object.keys(content).sort()).toEqual([...names].sort());
  const ids = Object.values(content).flatMap(({ facts: list }) => list.map((f) => f.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const name of names) {
    expect(content[name]!.facts.length, name).toBeGreaterThan(0);
    for (const f of content[name]!.facts) {
      for (const key of ['id', 'text', 'authors', 'title', 'where'] as const) expect(f[key], `${f.id} ${key}`).toMatch(/\S/);
      expect(f.url, f.id).toMatch(/^https:\/\//);
      expect(LABELS).toContain(f.label);
      if (f.year !== undefined) expect(f.year).toBeGreaterThan(1950);
      expect(exactDay(f.checked), f.id).toBe(f.checked);
      expect(f.checked <= todayInSydney(new Date()), `${f.id} checked in the future`).toBe(true);
    }
  }
}

test('every game of the story has a sourced fact', () => { expectSourced(read<DiveContent>('dive'), DEPTHS); });

test('every part of the story over the map has a sourced fact', () => { expectSourced(read<StoryContent>('story'), STORY_STEPS); });

test('the story owns up to what is rough, drawn or chosen by us', () => {
  const story = read<StoryContent>('story');
  for (const words of ['one position for each day', 'rough', 'ring']) expect(story.tag.ours).toContain(words);
  for (const words of ['5 km an hour', '8 running', '15 on a bike', 'eight hours a day', 'about 4 km an hour']) expect(story.race.ours).toContain(words);
});

test('every part of the whale has a sourced fact', () => { expectSourced(read<WhaleContent>('whale'), PARTS); });

test('the front page asks for the facts of every part, and only those', () => {
  const asked = [...readFileSync('site/index.html', 'utf8').matchAll(/data-why="([^"]*)"/g)].map((m) => m[1]!);
  expect(asked).toEqual([...PARTS]);
});

test('what we made up or chose about the 3D whale is owned as ours', () => {
  const whale = read<WhaleContent>('whale');
  expect(whale.tail.ours).toContain('4.5 m');
  expect(whale.bumps.ours).toContain('illustration');
});

test('the story asks for the facts of every part and game in order, and only those', () => {
  const asked = [...readFileSync('site/journey.html', 'utf8').matchAll(/data-why="([^"]*)"/g)].map((m) => m[1]!);
  expect(asked).toEqual(['tag', 'size', 'south', 'breath', 'eden', 'lunch', 'ocean', 'race', 'ice', 'song', 'silence', 'back', 'tails']);
});

test('numbers we chose for the drawings are owned as ours', () => {
  const dive = read<DiveContent>('dive');
  for (const n of ['1.4 m', '4.5 m', '12.5 m']) expect(dive.size.ours).toContain(n);
  expect(dive.breath.ours).toContain('12 minutes');
  expect(dive.tails.ours).toContain('drawings');
});

test('the front page’s pictures are small, and no two are the same', () => {
  const folder = 'site/src/front/cards';
  const pictures = readdirSync(folder);
  expect(pictures.toSorted()).toEqual(['breath', 'forecast', 'lunch', 'path', 'silence', 'size', 'song', 'tails', 'travel', 'whale-computer', 'whale-phone'].map((n) => `${n}.jpg`));
  const sizes = pictures.map((name) => statSync(`${folder}/${name}`).size);
  for (const [i, size] of sizes.entries()) expect(size, pictures[i]).toBeLessThan(45_000);
  expect(sizes.reduce((a, b) => a + b)).toBeLessThan(250_000);
  expect(new Set(pictures.map((name) => readFileSync(`${folder}/${name}`, 'base64'))).size).toBe(pictures.length);
});

test('every step of the travelling song has a sourced fact', () => { expectSourced(read<TravelContent>('travel'), TRAVEL_STEPS); });

test('we own up to what we changed in the travelling song', () => {
  const { ours } = read<TravelContent>('travel').first;
  for (const words of ['six of its seven parts', 'cut', 'background noise', 'loudness']) expect(ours).toContain(words);
  const source = sources.find((s) => s.id === 'travelling-song')!;
  expect(source.licence).toBe('CC BY 2.5');
  expect(source.credit).toContain('Garland');
  expect(source.credit).toContain('10.1371/journal.pone.0079422');
  expect(readFileSync('DATA-LICENCES.md', 'utf8')).toContain('10.1371/journal.pone.0079422');
});

test('the locked forecasts are sound, before the first one and after', () => {
  const locked = read<Locked>('forecasts');
  for (const [season, f] of Object.entries(locked)) {
    expect(Number(season)).toBeGreaterThanOrEqual(FIRST_LOCK);
    expect(weekOf(f.locked!), 'locked during its own season').not.toBeNull();
    expect(f.locked!.slice(0, 4)).toBe(season);
    expect(f.chances).toHaveLength(4);
    for (const c of f.chances) { expect(c).toBeGreaterThan(0); expect(c).toBeLessThan(1); }
    expect(Object.keys(f.counts)).toEqual(PLACE_IDS);
    for (const row of Object.values(f.counts)) { expect(row).toHaveLength(WEEKS); for (const n of row) expect([0, 1, 2, 3]).toContain(n); }
  }
});

test('the saved findings have only sums and a date', () => {
  const found = read<Findings>('findings');
  expect(exactDay(found.date)).toBe(found.date);
  expect(Object.keys(found)).toEqual(['date', 'calendar', 'trips']);
  for (const f of [...Object.values(found.calendar), ...Object.values(found.trips)]) for (const n of Object.values(f)) expect(typeof n).toBe('number');
  // What the page says rests on these. If new data changes them, the words need another look.
  expect(found.calendar['hervey-bay'].same).toBeLessThan(found.calendar['hervey-bay'].others * 0.75);
  expect(LABELS as readonly string[]).not.toContain(OUR_OWN);
});

test('the song page asks for the facts of every step, and only those', () => {
  const asked = [...readFileSync('site/song.html', 'utf8').matchAll(/data-why="([^"]*)"/g)].map((m) => m[1]!);
  expect(asked).toEqual([...TRAVEL_STEPS]);
});
