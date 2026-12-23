import { PLACE_IDS, PLACES, type PlaceId } from '../../../shared/forecast.ts';
import { el } from '../dom.ts';

/** The drawing's own units, shared with the script that makes it. */
export const OUTLINE = { width: 100, height: 86 };
export const onOutline = (lon: number, lat: number): { x: number; y: number } => ({ x: (lon - 111) * 2.03 + 3, y: (-9.5 - lat) * 2.32 + 2 });

const SHORT: Record<PlaceId, string> = { 'hervey-bay': 'Hervey Bay', 'gold-coast': 'Gold Coast', sydney: 'Sydney', eden: 'Eden', ningaloo: 'Ningaloo' };
/** Names further apart than a finger is wide. */
const APART = 48;
const [SIDE, GAP] = [10, 16];
const SVG = 'http://www.w3.org/2000/svg';

/** Australia with a dot where each place really is, and a button with its name beside it. */
export function mountPlaceMap(root: HTMLElement, onPick: (place: PlaceId) => void): { choose(place: PlaceId): void } {
  const picture = el('img', { src: new URL('./outline.svg', import.meta.url).href, alt: '' });
  const lines = document.createElementNS(SVG, 'svg');
  lines.setAttribute('aria-hidden', 'true');
  const marks = PLACE_IDS.map((id) => {
    const button = el('button', { type: 'button', 'aria-pressed': 'false' }, SHORT[id]);
    button.addEventListener('click', () => { onPick(id); });
    const line = document.createElementNS(SVG, 'line');
    lines.append(line);
    return { id, button, line, dot: el('i', { class: 'dot' }), at: onOutline(PLACES[id].lon, PLACES[id].lat) };
  });
  root.append(picture, lines, ...marks.flatMap((m) => [m.dot, m.button]));

  function lay(): void {
    const { width: w, height: h } = root.getBoundingClientRect();
    if (!w || !h) return;
    const east = marks.filter((m) => m.at.x > OUTLINE.width / 2).sort((a, b) => a.at.y - b.at.y);
    const names = Math.max(...east.map((m) => m.button.offsetWidth));
    const furthest = Math.max(...east.map((m) => m.at.x));
    // The east coast's names stand in the sea beside it, so they need room on that side.
    const size = Math.min((w - 2 * SIDE - GAP - names) / furthest, (h - 2 * SIDE) / OUTLINE.height);
    const left = (w - (furthest * size + GAP + names)) / 2;
    const top = (h - OUTLINE.height * size) / 2;
    picture.style.cssText = `left: ${left}px; top: ${top}px; width: ${OUTLINE.width * size}px; height: ${OUTLINE.height * size}px`;
    const column = left + furthest * size + GAP;
    const middle = east.reduce((sum, m) => sum + m.at.y, 0) / east.length;
    const first = Math.max(SIDE, Math.min(h - SIDE - APART * east.length, top + middle * size - (APART * east.length) / 2));
    for (const m of marks) {
      const [x, y] = [left + m.at.x * size, top + m.at.y * size];
      const i = east.indexOf(m);
      const to = i < 0 ? { x: x + GAP, y } : { x: column, y: first + APART * (i + 0.5) };
      m.dot.style.cssText = `left: ${x}px; top: ${y}px`;
      m.button.style.cssText = `left: ${to.x}px; top: ${to.y}px`;
      for (const [name, value] of Object.entries({ x1: x, y1: y, x2: to.x, y2: to.y })) m.line.setAttribute(name, String(value));
    }
  }
  new ResizeObserver(lay).observe(root);
  document.fonts.ready.then(lay, () => {});
  lay();
  return {
    choose(place) {
      for (const m of marks) {
        m.button.setAttribute('aria-pressed', String(m.id === place));
        m.dot.classList.toggle('on', m.id === place);
      }
    },
  };
}
