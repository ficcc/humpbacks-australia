import './fonts.ts';
import './styles.css';
import { daysBetween } from '../../shared/dates.ts';
import { areaName } from '../../shared/places.ts';
import type { Encounter, Ring, Track } from '../../shared/types.ts';
import { loadLayer, loadWhale } from './data.ts';
import { byId, el } from './dom.ts';
import { finder } from './finder.ts';
import { kmByDay, roughKm, south } from './journey.ts';
import { reportItem } from './report.ts';
import { fitCamera } from './map/camera.ts';
import type { ProfilePoint } from './map/draw.ts';
import { mountMap, type SceneContent } from './mapview.ts';
import { gapText, stopsOf, trackSummary, whaleSummary } from './profile.ts';
import { longDay, longMonth, plural } from './text.ts';

interface Profile {
  title: string;
  lead: string;
  caveat: (Node | string)[];
  stats: [label: string, value: string][];
  /** How many moments there are to play through, and how long each lasts. */
  moments: number;
  pace: number;
  say(i: number): string;
  points: [lon: number, lat: number][];
  lines: 0 | 1;
  marks: number;
  scene(i: number): Partial<SceneContent>;
  listTitle: string;
  list: HTMLElement[];
}

const about = (km: number) => roughKm(km).replace('About', 'about').replace('Less', 'less');

function recognised(id: string, encounters: Encounter[]): Profile {
  const s = whaleSummary(encounters);
  const { stops, stopOf } = stopsOf(encounters);
  const once = s.days === 1;
  const where = s.reachedAntarctica ? ', and seen both off Australia and in Antarctic waters.' : '.';
  const stats: Profile['stats'] = [[once ? 'Recognised' : 'First recognised', longDay(s.first)]];
  if (!once) stats.push(['Latest', longDay(s.last)]);
  stats.push(['Farthest south', south(s.southmost)]);
  if (s.favourite) stats.push(['Seen most', `${s.favourite.name}, on ${plural(s.favourite.days, 'day')}`]);
  if (s.farthestKm >= 200) stats.push(['Widest gap between sightings', `${about(s.farthestKm)} in a straight line`]);
  return {
    title: `Whale ${id}`,
    lead: once ? 'Recognised once so far.' : `Recognised on ${s.days} days ${s.years > 1 ? `in ${s.years} different years` : `in ${s.first.slice(0, 4)}`}${where}`,
    caveat: [
      once ? '' : "We don't know the route between these points. ",
      "This page shows the places and dates in Happywhale's public records for the southern oceans, not every place this whale was ever photographed. People recognise it by the pattern on its tail.",
    ],
    stats, moments: encounters.length, pace: 1200,
    say(i) {
      const e = encounters[i]!;
      const gap = i > 0 ? ` ${gapText(encounters[i - 1]!.date, e.date).replace(/^t/, 'T')}.` : '';
      return `Sighting ${i + 1} of ${encounters.length}: ${longDay(e.date)}, ${areaName(e)}.${gap}`;
    },
    points: stops.map((p) => [p.lon, p.lat]), lines: 0, marks: stops.length,
    scene: (i) => ({
      points: stops
        .map((p, k): ProfilePoint => ({ ...p, label: String(p.n), state: k === stopOf[i] ? 'now' : stopOf.slice(0, i).includes(k) ? 'before' : 'after' }))
        .sort((a, b) => Number(a.state === 'now') - Number(b.state === 'now')),
    }),
    listTitle: 'Every sighting on record',
    list: encounters.map((e) => reportItem({ source: 'happywhale', ...e })),
  };
}

function tagged(track: Track): Profile {
  const s = trackSummary(track);
  const km = kmByDay(track);
  const points = track.days.map(([, lon, lat]): [number, number] => [lon, lat]);
  const line = (i: number) => {
    const [day, , lat] = track.days[i]!;
    return `${longDay(day)}. ${i === 0 ? 'The first position' : `${roughKm(km[i]!)} so far`}, at ${south(lat)}.`;
  };
  const monthStarts = track.days.flatMap(([day], i) => (i === 0 || i === track.days.length - 1 || day.slice(0, 7) !== track.days[i - 1]![0].slice(0, 7) ? [i] : []));
  return {
    title: `Tagged whale ${track.tag}`,
    lead: `Followed by satellite for ${about(s.km)} in ${s.days} days. It started ${s.startPlace}, and its last position was ${s.endPlace}.`,
    caveat: [
      `A past journey, ${longMonth(track.start)} to ${longMonth(track.end)}, not a live position. Each point is the middle of one day’s satellite positions, so distances are rough. The path ends where the signal stopped, not necessarily where the whale did. `,
      el('a', { href: 'index.html#sources' }, 'Australian Antarctic Program and SCAR'), '.',
    ],
    stats: [
      ['Distance', about(s.km)], ['Time followed', plural(s.days, 'day')], ['Average', `about ${Math.round(s.kmPerDay / 5) * 5} km a day`],
      ['Farthest south', south(s.southmost)], ['First position', longDay(track.start)], ['Last position', longDay(track.end)],
    ],
    moments: track.days.length, pace: 90,
    say: (i) => `Day ${daysBetween(track.start, track.days[i]![0])}: ${line(i)}`,
    points, lines: 1, marks: 0,
    scene: (i) => ({ path: { points, upTo: i, head: points[i]!, alpha: 1 } }),
    listTitle: 'The journey in words',
    list: monthStarts.map((i) => el('li', { class: 'report' }, line(i))),
  };
}

let stopPlaying = () => {};

function show(profile: Profile): void {
  const canvas = el('canvas', { id: 'whale-map', tabindex: '0', role: 'application', 'aria-label': `Map of where this whale was. Arrow keys move the map, plus and minus zoom. The same places are listed on this page.` });
  const go = el('button', { id: 'go', type: 'button' }, 'Play');
  const slider = el('input', { id: 'at', type: 'range', min: '0', max: String(profile.moments - 1), value: String(profile.moments - 1), 'aria-label': 'Point in this whale’s history' });
  const moment = el('p', { id: 'moment' });
  const zoom = el('div', { id: 'zoom', role: 'group', 'aria-label': 'Zoom' });
  let land: Ring[] = [];
  let at = profile.moments - 1;
  let timer = 0;

  byId('profile').replaceChildren(
    el('section', { id: 'about' },
      el('h1', {}, profile.title),
      el('p', { id: 'lead' }, profile.lead),
      el('dl', { id: 'stats' }, ...profile.stats.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
      el('p', { id: 'caveat', class: 'small' }, ...profile.caveat)),
    el('section', { id: 'where', 'aria-label': 'Map' },
      el('div', { id: 'frame' }, canvas, zoom),
      moment,
      el('div', { id: 'steps' }, go, slider)),
    el('section', { id: 'dates' }, el('h2', {}, profile.listTitle), el('ul', { class: 'reports' }, ...profile.list)),
    el('section', { id: 'more' }, el('h2', {}, 'Find another whale'), finder(), el('p', {}, el('a', { href: 'index.html#whales' }, 'See all the tagged whales'))));

  canvas.dataset.lines = String(profile.lines);
  canvas.dataset.points = String(profile.marks);
  const map = mountMap(canvas, {
    home: ({ w, h }) => fitCamera(profile.points, { left: 24, top: 24, right: w - 76, bottom: h - 24 }),
    scene: () => ({ dark: 1, land, ...profile.scene(at) }),
  });
  for (const [label, sign, act] of [['Zoom in', '+', () => map.zoom(1.5)], ['Zoom out', '−', () => map.zoom(1 / 1.5)], ['Reset the map', '↺', () => map.reset()]] as const) {
    const button = el('button', { type: 'button', 'aria-label': label }, sign);
    button.addEventListener('click', act);
    zoom.append(button);
  }

  const goTo = (i: number) => {
    at = i;
    slider.value = String(i);
    moment.textContent = profile.say(i);
    slider.setAttribute('aria-valuetext', profile.say(i));
    map.draw();
  };
  const stop = () => { clearInterval(timer); timer = 0; go.textContent = 'Play'; };
  stopPlaying = stop;
  go.addEventListener('click', () => {
    if (timer) return stop();
    if (at >= profile.moments - 1) goTo(0);
    go.textContent = 'Pause';
    timer = window.setInterval(() => {
      goTo(at + 1);
      if (at >= profile.moments - 1) stop();
    }, profile.pace);
  });
  slider.addEventListener('input', () => { stop(); goTo(Number(slider.value)); });
  byId('steps').hidden = profile.moments < 2;
  goTo(at);
  loadLayer('land').then((rings) => { land = rings; map.draw(); }, () => {});
}

function explain(title: string, text: string): void {
  byId('profile').replaceChildren(el('section', { id: 'about' }, el('h1', {}, title), el('p', {}, text), finder(),
    el('p', {}, el('a', { href: 'index.html#whales' }, 'See all the tagged whales'))));
}

async function open(): Promise<void> {
  const root = byId('profile');
  const asked = location.hash;
  stopPlaying();
  root.dataset.ready = 'false';
  const [kind, value = ''] = asked.slice(1).split('=');
  try {
    let profile: Profile | null = null;
    if (kind === 'tag') {
      const track = (await loadLayer('tracks')).find((t) => t.tag === value);
      if (track) profile = tagged(track);
    } else if (kind === 'id') {
      const encounters = await loadWhale(value);
      if (encounters?.length) profile = recognised(value, encounters);
    }
    if (asked !== location.hash) return;
    if (profile) show(profile);
    else if (value) explain('We have no records for that whale', 'Check the number, or try another one. Only whales recognised at least once off Australia are here.');
    else explain('Choose a whale', 'Type the number of a whale from Happywhale, or pick one of the tagged whales.');
  } catch {
    if (asked !== location.hash) return;
    explain('This whale’s records could not be loaded', 'Check your connection, then reload the page.');
  }
  document.title = `${root.querySelector('h1')!.textContent} | Humpback whales around Australia`;
  root.dataset.ready = 'true';
}

addEventListener('hashchange', () => { scrollTo(0, 0); void open(); });
void open();
