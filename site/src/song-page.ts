import travel from '../../content/travel.json' with { type: 'json' };
import type { TravelContent } from '../../content/schema.ts';
import './fonts.ts';
import './styles.css';
import './song.css';
import { loadLayer } from './data.ts';
import { byId, el, say } from './dom.ts';
import { makeMixer } from './song/mixer.ts';
import { pieceButton, piecePicture, piecesOf, soundUrl } from './song/pieces.ts';
import { makePlayer, type PieceId, type Place } from './song/player.ts';
import { mountSeaMap } from './song/sea-map.ts';
import { makeSinging, type Act } from './song/singing.ts';
import { FAMILY_NAMES, SONGS, STEPS, type Family, type Step } from './song/steps.ts';
import { mountWhys } from './why.ts';

const PLAY = 'M7 4v16l13-8z';
const STOP = 'M6 6h12v12H6z';
/** A second tap this soon after Next or an answer was meant for what was there before. */
const SETTLE_MS = 500;
function icon(): { svg: SVGElement; shape: SVGElement } {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(shape);
  return { svg, shape };
}

function start(): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  mountWhys(travel as TravelContent);
  const song = byId('song');
  const [heard, onward, back, line, problem] = [new Set<Place>(), byId<HTMLButtonElement>('next'), byId<HTMLButtonElement>('back'), byId('say'), byId('problem')];
  const singing = makeSinging(makePlayer(new Audio(), soundUrl));
  song.classList.add('playing');
  // The page itself needs to know as well, for how far it scrolls.
  document.documentElement.classList.add('playing');
  byId('stage').hidden = false;
  const chart = byId<HTMLCanvasElement>('chart');
  const map = mountSeaMap(chart, calm);
  // The sea and its buttons are enough to go on with, if the coastlines cannot be loaded.
  loadLayer('land').then(map.land, () => {});

  let now = 0;
  let changed = -SETTLE_MS;
  let places = new Map<Place, { button: HTMLButtonElement; shape: SVGElement }>();
  let rows = new Map<Place, { title: HTMLElement; tiles: HTMLButtonElement[] }>();
  let picks: HTMLElement | null = null;
  const section = (step: Step) => song.querySelector<HTMLElement>(`.step[data-step="${step.id}"]`)!;

  function wholeSong(place: Place): Act {
    const ids = piecesOf(place).filter((id): id is PieceId => id !== null);
    return { key: place, place, ids, tiles: rows.get(place)?.tiles ?? [] };
  }
  /** Moves the page only as far as it takes to see something new. */
  const bringUp = (what: HTMLElement) => { what.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' }); };
  /** The box for the answer and the way on takes no room while there is nothing in it. */
  const tidy = () => { byId('onward').hidden = [...byId('onward').children].every((c) => (c as HTMLElement).hidden); };
  /** Asks the question once every place has been started, by its button or by one of its pieces. */
  function listened(place: Place): void {
    heard.add(place);
    if (picks && picks.parentElement!.hidden && STEPS[now]!.places.every((p) => heard.has(p))) {
      picks.parentElement!.hidden = false;
      bringUp(picks);
    }
  }
  function placeButton(place: Place): HTMLButtonElement {
    const { name, when } = SONGS[place];
    const { svg, shape } = icon();
    const button = el('button', { type: 'button', class: 'place', 'data-place': place }, el('i', {}, svg), el('span', {}, name, el('br'), when));
    button.addEventListener('click', () => {
      if (singing.playing()?.place === place) singing.stop();
      else { singing.play(wholeSong(place)); listened(place); }
    });
    places.set(place, { button, shape });
    return button;
  }
  function songRow(place: Place): HTMLElement {
    const { name, when } = SONGS[place];
    const title = el('h3', {}, `${name}, ${when}`);
    const tiles: HTMLButtonElement[] = [];
    const bits = piecesOf(place).map((id, i) => {
      if (!id) return el('span', { class: 'bit none' });
      const label = `Piece ${i + 1} of the song from ${name}, ${when}`;
      const tile = pieceButton(id, label);
      tile.dataset.label = label;
      tile.addEventListener('click', () => { singing.toggle({ key: id, place, ids: [id], tiles: [tile] }); listened(place); });
      tiles.push(tile);
      return tile;
    });
    rows.set(place, { title, tiles });
    return el('div', { class: 'song' }, title, el('div', { class: 'bits' }, ...bits));
  }
  function answers(step: Step, box: HTMLElement): HTMLElement {
    const { picks: choices, right, hint } = step.ask!;
    const buttons = choices.map((choice, i) => {
      const button = 'words' in choice
        ? el('button', { type: 'button', class: 'pick plain' }, choice.words)
        : el('button', { type: 'button', class: 'pick' }, el('span', {}, `${SONGS[choice.song].name}, ${SONGS[choice.song].when}`),
          el('span', { class: 'bits' }, ...piecesOf(choice.song).map((id) => piecePicture(id!))));
      button.addEventListener('click', () => {
        if (picks!.dataset.solved) return;
        if (i !== right) { button.classList.add('no'); say(line, hint); tidy(); return; }
        picks!.dataset.solved = 'true';
        changed = performance.now();
        for (const [j, b] of buttons.entries()) { b.classList.toggle('yes', j === right); b.classList.toggle('no', j !== right); }
        say(line, box.querySelector('.answer')!.textContent!);
        colour(step);
        onward.hidden = false;
        tidy();
        bringUp(onward);
      });
      return button;
    });
    return el('div', { class: 'picks' }, ...buttons);
  }
  /** Shows whose song each piece belongs to, in colour and in words. */
  function colour(step: Step): void {
    const paint = (tiles: Iterable<Element>, family: Family) => { for (const t of tiles) t.classList.add(family); };
    for (const [place, { title, tiles }] of rows) {
      const { name, when, family } = SONGS[place];
      paint(tiles, family);
      title.textContent = `${name}, ${when}: ${FAMILY_NAMES[family]}`;
    }
    for (const [i, choice] of step.ask!.picks.entries()) if ('song' in choice) paint(picks!.children[i]!.querySelectorAll('.bit'), SONGS[choice.song].family);
  }

  function show(index: number, moved = true): void {
    singing.stop();
    now = index;
    changed = performance.now();
    const step = STEPS[index]!;
    const box = section(step);
    heard.clear();
    places = new Map();
    rows = new Map();
    picks = null;
    for (const old of song.querySelectorAll('.songs, .picks, #mixer')) old.remove();
    for (const s of song.querySelectorAll('.step')) s.classList.toggle('on', s === box);
    song.dataset.step = document.documentElement.dataset.step = step.id;
    say(byId('progress'), `${index + 1} of ${STEPS.length}`);
    say(line, '');
    say(problem, '');
    byId('places').replaceChildren(...step.places.map(placeButton));
    byId('places').classList.toggle('three', step.places.length > 2);
    const ask = box.querySelector<HTMLElement>('.ask');
    if (step.rows) (box.querySelector('.note') ?? ask ?? box).before(el('div', { class: 'songs' }, ...step.places.map(songRow)));
    if (step.ask && ask) {
      ask.hidden = true;
      picks = answers(step, box);
      ask.append(picks);
    }
    if (step.id === 'mix') box.querySelector('.why')!.before(makeMixer(singing, line));
    // The answer and the way on come right after the question, before the small print.
    box.querySelector('.why')!.before(byId('onward'));
    onward.hidden = Boolean(step.ask) || index === STEPS.length - 1;
    back.hidden = index === 0;
    tidy();
    map.show(step);
    agree();
    settle();
    if (moved) {
      scrollTo({ top: 0, behavior: 'instant' });
      box.querySelector('h2')!.focus({ preventScroll: true });
    }
  }
  /** Every button says what tapping it will do now. */
  function agree(): void {
    const act = singing.playing();
    for (const [place, { button, shape }] of places) {
      const on = act?.place === place;
      shape.setAttribute('d', on ? STOP : PLAY);
      button.classList.toggle('on', on);
      button.classList.toggle('found', heard.has(place));
      button.setAttribute('aria-label', `${on ? 'Stop' : 'Listen'}: ${SONGS[place].name}, ${SONGS[place].when}`);
    }
    for (const { tiles } of rows.values()) for (const t of tiles) t.setAttribute('aria-label', `${act?.key === t.dataset.id ? 'Stop: ' : ''}${t.dataset.label!}`);
  }
  function settle(): void {
    for (const [place, { button }] of places) {
      const { x, y } = map.at(place);
      // Two of three places stand to the left of their dot: song.css says how far.
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(var(--back, 0%))`;
    }
  }

  singing.onChange((state) => {
    say(problem, state === 'failed' ? 'That sound could not be played. Check your connection, then try again.' : '');
    tidy();
    if (state === 'failed') bringUp(problem);
    const place = singing.playing()?.place;
    if (place) heard.add(place);
    agree();
  });
  map.onFrame = () => {
    settle();
    const loud = singing.frame();
    const place = singing.playing()?.place;
    if (place && places.has(place)) map.ring(place, loud);
  };
  const go = (by: 1 | -1) => { if (performance.now() - changed >= SETTLE_MS) show(now + by); };
  onward.addEventListener('click', () => { go(1); });
  back.addEventListener('click', () => { go(-1); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) singing.stop(); });
  addEventListener('pagehide', () => { singing.stop(); });
  show(0, false);
}

start();
