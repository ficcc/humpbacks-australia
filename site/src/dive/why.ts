import content from '../../../content/dive.json' with { type: 'json' };
import type { Depth, DiveContent } from '../../../content/schema.ts';
import { el } from '../dom.ts';

/** Puts a "How do we know?" button, with its sources inside, at every depth. */
export function mountWhys(): void {
  for (const place of document.querySelectorAll<HTMLElement>('[data-why]')) {
    const { facts, ours } = (content as DiveContent)[place.dataset.why as Depth];
    place.replaceWith(el('details', { class: 'why' },
      el('summary', {}, 'How do we know?'),
      el('div', {},
        ...facts.map((f) => el('p', {}, `${f.text} `, el('a', { href: f.url }, `${f.authors}${f.year ? `, ${f.year}` : ''}: ${f.title}`))),
        ours && el('p', {}, ours),
        el('p', { class: 'small', 'aria-hidden': 'true' }, '↗\ufe0e opens another site'))));
  }
}
