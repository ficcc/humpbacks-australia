import featured from '../../content/featured-whales.json' with { type: 'json' };
import type { Track } from '../../shared/types.ts';
import { loadLayer, loadWhale } from './data.ts';
import { byId, el } from './dom.ts';
import { finder, tagLink, whaleLink } from './finder.ts';
import { roughKm } from './journey.ts';
import { trackSummary, whaleSummary } from './profile.ts';
import { longMonth, plural } from './text.ts';

const BOX = 100;

/** The shape of one whale's path, drawn to fill a small square. */
function portrait(track: Track): SVGSVGElement {
  const xs = track.days.map((d) => d[1] * 0.6);
  const ys = track.days.map((d) => -d[2]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - top);
  const pad = (span: number) => (BOX * 0.86 * (1 - span / size)) / 2 + BOX * 0.07;
  const [dx, dy] = [pad(Math.max(...xs) - left), pad(Math.max(...ys) - top)];
  const at = (i: number) => [dx + ((xs[i]! - left) / size) * BOX * 0.86, dy + ((ys[i]! - top) / size) * BOX * 0.86].map((v) => v.toFixed(1));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${BOX} ${BOX}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', `M${xs.map((_, i) => at(i).join(' ')).join('L')}`);
  const end = document.createElementNS(ns, 'circle');
  const [cx, cy] = at(xs.length - 1);
  end.setAttribute('cx', cx!); end.setAttribute('cy', cy!); end.setAttribute('r', '4');
  svg.append(path, end);
  return svg;
}

export async function mountMeet(): Promise<void> {
  const tagged = el('ul', { class: 'cards' });
  const known = el('ul', { class: 'cards' });
  byId('whales').append(
    el('h1', {}, 'Meet the whales'),
    el('h2', {}, 'Followed by satellite'),
    el('p', {}, 'Scientists tagged these 14 whales off eastern Australia in 2008 and 2010. Each shape is one whale’s real path south. These are past journeys, not live positions.'),
    tagged,
    el('h2', {}, 'Recognised from photos'),
    el('p', {}, 'Happywhale matches photos of tails, so the same whale can be recognised years apart. These are a few with long histories. You can open any other whale by its number.'),
    known, finder());

  const [tracks, whales] = await Promise.all([
    loadLayer('tracks').catch(() => null),
    Promise.all(featured.map(async (id) => ({ id, encounters: await loadWhale(id).catch(() => null) }))),
  ]);
  if (tracks) {
    tagged.append(...tracks.map((t) => {
      const s = trackSummary(t);
      return el('li', {}, el('a', { href: tagLink(t.tag) }, portrait(t), el('strong', {}, `Tag ${t.tag}`),
        el('span', {}, `${roughKm(s.km)} in ${plural(s.days, 'day')}`), el('span', { class: 'small' }, `From ${longMonth(t.start)}`)));
    }));
  } else tagged.replaceWith(el('p', { class: 'warn' }, 'These journeys could not be loaded. Reload the page to try again.'));
  known.append(...whales.flatMap(({ id, encounters }) => {
    if (!encounters?.length) return [];
    const s = whaleSummary(encounters);
    return [el('li', {}, el('a', { href: whaleLink(id) }, el('strong', {}, `Whale ${id}`),
      el('span', {}, `Recognised on ${plural(s.days, 'day')} in ${plural(s.years, 'year')}`),
      el('span', { class: 'small' }, `${s.first.slice(0, 4)} to ${s.last.slice(0, 4)}${s.reachedAntarctica ? ', Australia and Antarctica' : ''}`)))];
  }));
}
