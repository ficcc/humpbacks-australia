import type { Sourced } from '../../content/schema.ts';
import { el } from './dom.ts';

/** Turns every `data-why` place into a "How do we know?" button with its sources inside. */
export function mountWhys(content: Record<string, Sourced>): void {
  for (const place of document.querySelectorAll<HTMLElement>('[data-why]')) {
    const { facts, ours } = content[place.dataset.why!]!;
    place.replaceWith(el('details', { class: 'why' },
      el('summary', {}, 'How do we know?'),
      el('div', {},
        ...facts.map((f) => el('p', {}, `${f.text} `, el('a', { href: f.url }, `${f.authors}${f.year ? `, ${f.year}` : ''}: ${f.title}`))),
        ours && el('p', {}, ours),
        el('p', { class: 'small', 'aria-hidden': 'true' }, '↗\ufe0e opens another site'))));
  }
}
