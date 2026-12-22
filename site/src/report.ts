import { areaName, licenceUrl, sourceUrl } from '../../shared/places.ts';
import type { Sighting } from '../../shared/types.ts';
import { el } from './dom.ts';
import { whaleLink } from './finder.ts';
import { licenceName, longDay, positionNote, SOURCE_NAME } from './text.ts';

/** One report as a list item: when, where, how sure, from whom and under what licence. */
export function reportItem(s: Sighting): HTMLElement {
  const note = positionNote(s);
  return el('li', { class: 'report' },
    el('strong', {}, longDay(s.date)), `, ${areaName(s)}.`,
    note && ` ${note}`,
    el('span', { class: 'links' },
      el('a', { href: sourceUrl(s.source, s.id) }, `See it on ${SOURCE_NAME[s.source]}`),
      el('a', { href: licenceUrl(s.licence) }, licenceName(s.licence)),
      s.whale && el('a', { href: whaleLink(s.whale) }, `Whale ${s.whale}: see its history`)));
}
