import { el } from './dom.ts';

export const whaleLink = (id: string): string => `whale.html#id=${id}`;
export const tagLink = (tag: string): string => `whale.html#tag=${tag}`;

/** A box that opens any recognised whale by its Happywhale number. */
export function finder(): HTMLFormElement {
  const input = el('input', { id: 'find', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '46009' });
  const form = el('form', { class: 'finder' },
    el('label', { for: 'find' }, 'Happywhale number'),
    el('div', {}, input, el('button', { type: 'submit' }, 'Open')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = input.value.replace(/\D/g, '');
    if (id) location.assign(whaleLink(id)); else input.focus();
  });
  return form;
}
