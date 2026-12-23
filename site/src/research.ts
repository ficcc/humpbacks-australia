import facts from '../../content/facts.json' with { type: 'json' };
import sources from '../../content/sources.json' with { type: 'json' };
import { TOPICS, type DataSource, type Fact } from '../../content/schema.ts';
import type { Source, Status } from '../../shared/types.ts';
import { loadIndex } from './data.ts';
import { byId, el } from './dom.ts';
import { longDay, number } from './text.ts';

const REGION: Record<Fact['region'], string> = { east: 'East coast', west: 'West coast', both: 'Both coasts' };

const factItem = (f: Fact) => el('article', { class: 'fact', id: `fact-${f.id}` },
  el('div', {}, el('p', { class: 'small' }, `${TOPICS[f.topic]}, ${REGION[f.region].toLowerCase()}`), el('h2', {}, f.headline)),
  el('div', {},
    el('p', {}, f.text),
    el('p', { class: 'small' }, el('strong', {}, `${f.label}. `), `${f.authors}, ${f.year}. `, el('a', { href: f.url }, f.title), `. ${f.where}. Checked ${longDay(f.checked)}.`)));

function sourceItem(s: DataSource): HTMLElement {
  return el('article', { class: 'fact', id: `source-${s.id}` },
    el('div', {}, el('h3', {}, s.name)),
    el('div', {},
      el('p', {}, s.use),
      el('p', { class: 'small' }, `${s.credit} `, el('a', { href: s.url }, `Visit ${s.name.split(',')[0]}`), '. Licence: ', el('a', { href: s.licenceUrl }, s.licence), '.')));
}

/** How much there is from a source, and how new it is. Added to the item, so a link to it still points at it. */
function addFresh(id: string, status: Status): void {
  const fresh = status.sources[id as Source];
  if (fresh) byId(`source-${id}`).querySelector('p')!.after(el('p', {}, `${number(fresh.count)} records${fresh.whales ? ` and ${number(fresh.whales)} recognised whales` : ''}. Newest report ${longDay(fresh.newestRecord)}. Last updated ${longDay(fresh.lastSuccess)}. Last checked ${longDay(fresh.lastChecked)}.`));
}

export function mountResearch(): void {
  byId('research').append(
    el('h1', {}, 'What the research says, and how sure it is'),
    ...(facts as Fact[]).map(factItem));

  const list = el('div', {}, ...(sources as DataSource[]).map((s) => sourceItem(s)));
  byId('sources').append(
    el('h2', {}, 'Where this comes from'),
    el('p', {}, 'This site copies open data once a day and never asks you for anything. Before showing it, we leave out reports without an exact date, a confirmed identity or an open licence. Positions are rounded to about 1 km, and hazy marks show places that are only roughly known.'),
    el('p', {}, 'It is not a complete count. People report whales where people go, in daylight and good weather, so quiet parts of the map are not empty sea.'),
    list,
    el('p', { class: 'small' }, 'Whales are wild and protected by law. Keep your distance on the water and in the air.'));
  loadIndex().then(({ status }) => { for (const s of sources) addFresh(s.id, status); }, () => {});
}
