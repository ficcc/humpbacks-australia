import { PARTS, type Part } from '../../../content/schema.ts';
import { byId, el } from '../dom.ts';

/** The 3D whale, as far as the words around it need to know. */
export interface Scene3D {
  /** Goes to a part, or back to the whole whale. */
  look(part: Part | null): void;
  /** Shows what the part does. */
  act(part: Part): void;
  /** Where a part is on the stage, and whether it faces the visitor. */
  dotAt(part: Part): { x: number; y: number; shown: boolean };
  spin(turn: number, tilt: number): void;
  /** Called after every picture is drawn. */
  onFrame: () => void;
  stop(): void;
}

export interface Explore {
  choose(part: Part | null): void;
  attach(scene: Scene3D): void;
  /** Goes on with the still picture. */
  detach(): void;
}

const LOOK_FIRST_MS = 900;
const ARROW = '<svg viewBox="0 0 44 26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6 3 13l7 7M34 6l7 7-7 7M4 13h36"/></svg>';

/** Turns the list of parts into cards that open from buttons, with or without the 3D whale. */
export function mountExplore(calm: boolean): Explore {
  const meet = byId('meet');
  const stage = byId('whale-stage');
  const intro = byId('intro');
  const items = new Map(PARTS.map((part) => [part, meet.querySelector<HTMLElement>(`[data-part="${part}"]`)!]));
  const nameOf = (part: Part) => items.get(part)!.querySelector('h2')!.textContent!;
  const found = new Set<Part>();
  let scene: Scene3D | null = null;
  let now: Part | null = null;
  let opener: HTMLElement | null = null;
  let later = 0;

  const button = (part: Part, ...inside: (Node | string)[]) => {
    const b = el('button', { type: 'button' }, ...inside);
    b.addEventListener('click', () => { opener = b; choose(part); });
    return b;
  };
  const dots = new Map(PARTS.map((part) => [part, button(part, el('i'), el('span', {}, nameOf(part)))]));
  // Its written name is not always shown.
  for (const [part, dot] of dots) dot.setAttribute('aria-label', nameOf(part));
  const chips = new Map(PARTS.map((part) => [part, button(part, nameOf(part))]));
  const row = el('div', { id: 'chips', role: 'group', 'aria-label': 'Parts of the whale' }, ...chips.values());
  const dotBox = el('div', { id: 'dots', role: 'group', 'aria-label': 'Parts of the whale' }, ...dots.values());
  const hint = el('p', { id: 'hint', hidden: '' }, 'Drag to spin the whale');
  hint.insertAdjacentHTML('afterbegin', ARROW);
  const invite = el('p', { id: 'invite' });
  intro.querySelector('p')!.after(invite);
  stage.append(dotBox, row, hint);

  // One set of controls, which moves to whichever card is open.
  const act = el('button', { id: 'act', type: 'button', class: 'go' });
  const next = el('button', { type: 'button', class: 'soft' }, 'Next part');
  const whole = el('button', { type: 'button', class: 'soft' }, 'Whole whale');
  const count = el('p', { class: 'small' });
  const controls = el('div', { class: 'controls' }, el('div', { class: 'row' }, act, next, whole), count);

  /** On smaller screens the row of names does the same job as the dots, so a keyboard or a screen reader meets each part once. */
  const named = matchMedia('(max-width: 1199px)');
  const tidy = () => {
    if (named.matches) dotBox.setAttribute('aria-hidden', 'true'); else dotBox.removeAttribute('aria-hidden');
    for (const dot of dots.values()) dot.tabIndex = named.matches ? -1 : 0;
  };
  named.addEventListener('change', tidy);
  tidy();

  function choose(part: Part | null): void {
    clearTimeout(later);
    const from = now;
    now = part;
    meet.classList.toggle('near', part !== null);
    if (part) meet.dataset.part = part; else delete meet.dataset.part;
    intro.hidden = part !== null;
    for (const [p, item] of items) {
      item.classList.toggle('on', p === part);
      if (p !== part) item.querySelector('details')?.removeAttribute('open');
      dots.get(p)!.classList.toggle('on', p === part);
      chips.get(p)!.setAttribute('aria-pressed', String(p === part));
    }
    if (!part) {
      scene?.look(null);
      controls.remove();
      const back = [opener, from && dots.get(from), from && chips.get(from)].find((b) => b && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden');
      if (back) back.focus({ preventScroll: true });
      return;
    }
    found.add(part);
    for (const list of [dots, chips]) list.get(part)!.classList.add('found');
    const item = items.get(part)!;
    count.textContent = found.size === PARTS.length ? 'You found every part!' : `${found.size} of ${PARTS.length} parts found`;
    act.textContent = item.dataset.act ?? '';
    act.hidden = !scene || !item.dataset.act;
    item.querySelector('.why')!.before(controls);
    // Now that the card has its size.
    scene?.look(part);
    const chip = chips.get(part)!;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: calm ? 'instant' : 'smooth' });
    const title = item.querySelector('h2')!;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    if (item.dataset.act) later = window.setTimeout(() => scene?.act(part), calm ? 0 : LOOK_FIRST_MS);
  }

  act.addEventListener('click', () => { clearTimeout(later); if (now) scene?.act(now); });
  whole.addEventListener('click', () => choose(null));
  next.addEventListener('click', () => {
    // Going back leads to the part that is open then, not to where the visitor began.
    opener = null;
    const i = PARTS.indexOf(now!);
    const round = [...PARTS.slice(i + 1), ...PARTS.slice(0, i)];
    choose(round.find((p) => !found.has(p)) ?? round[0]!);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && now) choose(null); });

  function show(state: 'still' | 'ready' | 'flat'): void {
    meet.dataset.whale = state;
    hint.hidden = state !== 'ready';
    dotBox.hidden = state !== 'ready';
    invite.textContent = state === 'ready' ? 'Tap a glowing dot to find out what each part does.' : 'Choose a part to find out what it does.';
  }
  function place(): void {
    for (const [part, dot] of dots) {
      const { x, y, shown } = scene!.dotAt(part);
      dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      dot.classList.toggle('back', !shown);
    }
  }
  meet.classList.add('exploring');
  show('still');

  return {
    choose,
    attach(got) {
      scene = got;
      // The dots are shown once the first picture says where they go.
      scene.onFrame = () => { place(); show('ready'); scene!.onFrame = place; };
      if (now) { scene.look(now); act.hidden = !items.get(now)!.dataset.act; }
    },
    detach() {
      scene?.stop();
      scene = null;
      act.hidden = true;
      show('flat');
    },
  };
}
