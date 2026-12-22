import nowRows from '../../content/now.json' with { type: 'json' };
import { addDays, daysBetween, todayInSydney } from '../../shared/dates.ts';
import { areaName, licenceUrl, sourceUrl } from '../../shared/places.ts';
import type { Area, DataIndex, Ring, Sighting, Source, Track } from '../../shared/types.ts';
import { loadIndex, loadLayer, loadYear } from './data.ts';
import { byId, el, say } from './dom.ts';
import { fitCamera, type Camera, type Frame } from './map/camera.ts';
import { AREA_COLOUR, TRACK_COLOUR } from './map/draw.ts';
import { fadeFor, FADE_DAYS, groupReports, hitGroups } from './map/group.ts';
import { mountMap, type MapView, type SceneContent } from './mapview.ts';
import { effectiveToday, isStale, lastUpdated, nowFor, offeredYears, rangeFor, sortedLatest, weeklyCounts, type NowRow, type Range } from './now.ts';
import { reportItem } from './report.ts';
import { whaleLink } from './finder.ts';
import { joined, licenceName, longDay, plural, shortMonth, SOURCE_NAME } from './text.ts';

const QUIET = 12;
const CELL_PX = 10;
const REACH_PX = 22;
const LIST_MAX = 200;
const PLAY_MS = 70;
const AUSTRALIA: [number, number][] = [[112.5, -10], [155, -44]];
const NARROW = matchMedia('(max-width: 760px)');
const AREA_NAME: Record<Area['behaviour'], string> = { Migration: 'Migration', Resting: 'Resting', Reproduction: 'Breeding' };

export interface LiveMap {
  map: MapView;
  /** What the living map shows, at a strength from 0 to 1. */
  scene(camera: Camera, alpha?: number): SceneContent;
  ready: Promise<void>;
}

export function mountLiveMap(onScene?: (camera: Camera) => SceneContent): LiveMap {
  const canvas = byId<HTMLCanvasElement>('map');
  const slider = byId<HTMLInputElement>('day');
  const play = byId<HTMLButtonElement>('play');
  const year = byId<HTMLSelectElement>('year');
  const card = byId('card');
  const legend = byId('legend');
  const dialog = byId<HTMLDialogElement>('list');

  let land: Ring[] = [];
  let index: DataIndex | null = null;
  let incomplete = false;
  let sightings: Sighting[] = [];
  let today = todayInSydney(new Date());
  let range: Range = rangeFor('last12', today);
  let day = range.to;
  let current: Sighting[] = [];
  let latest: Sighting[] = [];
  const layers: { tracks: Track[] | null; areas: Area[] | null } = { tracks: null, areas: null };

  /** The part of the map that no panel covers. */
  function freeFrame({ w, h }: { w: number; h: number }): Frame {
    const stage = byId('stage').getBoundingClientRect();
    const box = (id: string) => byId(id).getBoundingClientRect();
    const bottom = box('time').top - stage.top;
    if (NARROW.matches) {
      const under = legend.childElementCount ? box('legend').top : box('layers').top;
      const top = box('now').bottom - stage.top;
      return { left: 6, right: w - 6, top, bottom: Math.max(top + 160, under - stage.top) };
    }
    return { left: box('now').right - stage.left + 12, right: w - 76, top: 12, bottom: Math.max(200, Math.min(h, bottom)) };
  }

  function home(size: { w: number; h: number }): Camera {
    const points = [...AUSTRALIA];
    for (const t of layers.tracks ?? []) for (const [, lon, lat] of t.days) points.push([lon, lat]);
    return fitCamera(points, freeFrame(size));
  }

  function scene(camera: Camera, alpha = 1): SceneContent {
    const list = groupReports(current, camera, CELL_PX);
    canvas.dataset.groups = String(list.length);
    canvas.dataset.rings = String(latest.length);
    canvas.dataset.tracks = String(layers.tracks?.length ?? 0);
    canvas.dataset.areas = String(layers.areas?.length ?? 0);
    return {
      dark: 1, land,
      ...(layers.areas ? { areas: layers.areas } : {}),
      ...(layers.tracks ? { tracks: layers.tracks } : {}),
      groups: { list, day, alpha },
      latest: { list: latest, alpha },
    };
  }

  const map = mountMap(canvas, { home, scene: onScene ?? scene, onTap: openCardAt });

  function describe(): void {
    const isToday = day === today;
    const row = nowFor(day, nowRows as NowRow[]);
    byId('now-heading').textContent = !isToday ? longDay(day) : row.sentence ?? 'What people have reported lately';
    byId('now-note').replaceChildren(...(row.sentence ? [
      isToday ? '' : `${row.sentence} `, 'A general pattern from research, not live tracking. ',
      el('a', { href: `#fact-${row.cite}` }, 'See the source'),
    ] : []));

    const by = (source: Source) => current.filter((s) => s.source === source).length;
    const counts = (['inat', 'happywhale'] as const).filter((s) => by(s) > 0).map((s) => plural(by(s), `${SOURCE_NAME[s]} report`));
    const when = isToday ? 'the past three weeks' : 'the three weeks before';
    say(byId('counts'), !index || incomplete ? '' : counts.length > 0 ? `In ${when}: ${joined(counts)}.` : `No reports in ${when}.`);
    const newest = incomplete ? undefined : sortedLatest(sightings, day, 1)[0];
    say(byId('latest'), newest ? `The latest was on ${longDay(newest.date)}, ${areaName(newest)}.${latest.length ? ` Rings mark the ${latest.length} latest reports.` : ''}` : '');
    slider.setAttribute('aria-valuetext', longDay(day));
  }

  function refresh(): void {
    current = sightings.filter((s) => fadeFor(s.date, day) !== null);
    latest = current.length < QUIET ? sortedLatest(sightings, day, QUIET) : [];
    describe();
    map.paint();
  }

  function showDay(next: string): void {
    day = next;
    slider.value = String(daysBetween(range.from, day));
    closeCard();
    refresh();
  }

  function drawTimeline(): void {
    const days = daysBetween(range.from, range.to);
    slider.max = String(days);
    slider.dataset.from = range.from;
    const weeks = weeklyCounts(sightings, range);
    const most = Math.max(1, ...weeks);
    const x = (i: number) => Math.min(1000, (i * 7000) / Math.max(1, days)).toFixed(1);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M0 46${weeks.map((n, i) => `L${x(i)} ${(46 - (45 * n) / most).toFixed(1)}`).join('')}L1000 46Z`);
    byId<SVGElement>('weeks').replaceChildren(path);
    const months: HTMLElement[] = [];
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
      if (!d.endsWith('-01') || Number(d.slice(5, 7)) % 2 === 0) continue;
      const left = (daysBetween(range.from, d) / Math.max(1, days)) * 100;
      if (left < 94) months.push(el('span', { style: `left:${left.toFixed(2)}%` }, shortMonth(d)));
    }
    byId('months').replaceChildren(...months);
  }

  async function choose(choice: 'last12' | number): Promise<void> {
    stop();
    canvas.dataset.ready = 'false';
    range = rangeFor(choice, today);
    // The first days of the range still show the three weeks before it.
    const from = addDays(range.from, 1 - FADE_DAYS);
    const years = Object.keys(index?.years ?? {}).map(Number).filter((y) => y >= Number(from.slice(0, 4)) && y <= Number(range.to.slice(0, 4)));
    const asked = range;
    const replies = await Promise.allSettled(years.map(loadYear));
    if (asked !== range) return;
    sightings = replies.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((s) => s.date >= from && s.date <= range.to);
    incomplete = !index || replies.some((r) => r.status === 'rejected');
    say(byId('problem'), incomplete ? 'Sightings could not be loaded. The rest of this page still works. Reload the page to try again.' : '');
    drawTimeline();
    showDay(range.to);
    canvas.dataset.ready = 'true';
  }

  let timer = 0;
  function stop(): void {
    clearInterval(timer);
    timer = 0;
    play.textContent = 'Play';
  }
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (day >= range.to) showDay(range.from);
    play.textContent = 'Pause';
    timer = window.setInterval(() => {
      showDay(addDays(day, 1));
      if (day >= range.to) stop();
    }, PLAY_MS);
  });
  slider.addEventListener('input', () => { stop(); showDay(addDays(range.from, Number(slider.value))); });
  year.addEventListener('change', () => void choose(year.value === 'last12' ? 'last12' : Number(year.value)));

  function closeCard(): void {
    if (card.hidden) return;
    const inside = card.contains(document.activeElement);
    card.hidden = true;
    if (inside) canvas.focus({ preventScroll: true });
  }
  function openCardAt(x: number, y: number): void {
    const known = new Set(current);
    const groups = groupReports([...current, ...latest.filter((s) => !known.has(s))], map.camera(), CELL_PX);
    const hit = hitGroups(groups, x, y, REACH_PX).flatMap((g) => g.reports);
    if (hit.length === 0) return closeCard();
    stop();
    const reports = sortedLatest(hit, day, LIST_MAX);
    const total = hit.length;
    const close = el('button', { type: 'button', class: 'close' }, 'Close');
    close.addEventListener('click', closeCard);
    card.replaceChildren(
      el('div', { class: 'card-top' }, el('h3', {}, total === 1 ? 'One report' : `${plural(total, 'report')} here`), close),
      total > LIST_MAX && el('p', { class: 'small' }, `Showing the latest ${LIST_MAX}.`) || '',
      el('ul', { class: 'reports', ...(total > 1 ? { tabindex: '0', 'aria-label': 'Reports' } : {}) }, ...reports.map((s) => reportItem(s))));
    card.hidden = false;
    card.focus({ preventScroll: true });
  }
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(); });

  function drawLegend(failed = ''): void {
    const swatch = (colour: string) => el('i', { style: `background:${colour}` });
    const parts: HTMLElement[] = [];
    if (layers.tracks) {
      const season = (from: string, to: string) => layers.tracks!.filter((t) => t.start >= from && t.start < to).length;
      parts.push(el('p', {}, swatch(TRACK_COLOUR), `Past journeys, not live positions. ${season('2008', '2010')} whales from 2008–09, ${season('2010', '2012')} from 2010–11.`));
    }
    if (layers.areas) {
      parts.push(el('p', {}, ...(Object.keys(AREA_NAME) as Area['behaviour'][]).flatMap((b) => [swatch(AREA_COLOUR[b]), `${AREA_NAME[b]}  `]),
        'Areas the government lists as important. Mapped in 2012–2013.'));
    }
    if (failed) parts.push(el('p', { class: 'warn' }, failed));
    legend.replaceChildren(...parts);
  }

  function layerButton(id: string, name: 'tracks' | 'areas', label: string): void {
    const button = byId<HTMLButtonElement>(id);
    button.addEventListener('click', async () => {
      const on = !layers[name];
      if (!on) layers[name] = null;
      else {
        button.disabled = true;
        try {
          if (name === 'tracks') layers.tracks = await loadLayer('tracks'); else layers.areas = await loadLayer('areas');
        } catch {
          drawLegend(`${label} could not be loaded. Choose the button to try again.`);
          return;
        } finally {
          button.disabled = false;
          button.focus({ preventScroll: true });
        }
      }
      button.setAttribute('aria-pressed', String(on));
      drawLegend();
      if (name === 'tracks') map.reset(); else map.refit();
      map.paint();
    });
  }
  layerButton('show-tracks', 'tracks', 'Tagged whales');
  layerButton('show-areas', 'areas', 'Important areas');

  byId('show-list').addEventListener('click', () => {
    stop();
    const quiet = current.length === 0;
    const all = quiet ? latest : current;
    const shown = sortedLatest(all, day, LIST_MAX);
    const close = el('button', { type: 'button', class: 'close' }, 'Close');
    close.addEventListener('click', () => dialog.close());
    const summary = incomplete
      ? shown.length > 0 ? 'Some sightings could not be loaded, so this list is not complete.' : 'Sightings could not be loaded, so there is no list to show.'
      : quiet
      ? `There are no reports from the three weeks to ${longDay(day)}. These are the latest before then.`
      : `${plural(all.length, 'report')} from the three weeks to ${longDay(day)}.${all.length > LIST_MAX ? ` Showing the latest ${LIST_MAX}.` : ''}`;
    dialog.replaceChildren(
      el('div', { class: 'card-top' }, el('h2', { id: 'list-title' }, 'Reports as a list'), close),
      el('p', {}, summary),
      el('div', { class: 'table', tabindex: '0', role: 'group', 'aria-labelledby': 'list-title' }, el('table', {},
        el('thead', {}, el('tr', {}, ...['Date', 'Where', 'Whale', 'Source', 'Licence'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, ...shown.map((s) => el('tr', {},
          el('td', {}, longDay(s.date)), el('td', {}, areaName(s)),
          el('td', {}, s.whale ? el('a', { href: whaleLink(s.whale) }, `Whale ${s.whale}`) : ''),
          el('td', {}, el('a', { href: sourceUrl(s.source, s.id) }, SOURCE_NAME[s.source])),
          el('td', {}, el('a', { href: licenceUrl(s.licence) }, licenceName(s.licence)))))))));
    dialog.showModal();
  });

  byId('zoom-in').addEventListener('click', () => map.zoom(1.5));
  byId('zoom-out').addEventListener('click', () => map.zoom(1 / 1.5));
  byId('zoom-reset').addEventListener('click', () => map.reset());

  async function start(): Promise<void> {
    const gotLand = loadLayer('land').then((rings) => { land = rings; map.draw(); }, () => {});
    try {
      index = await loadIndex();
    } catch {
      index = null;
    }
    if (index) {
      const { status } = index;
      today = effectiveToday(today, Object.values(status.sources).map((s) => s.newestRecord).sort().at(-1) ?? today);
      year.append(...offeredYears(index).map((y) => el('option', { value: String(y) }, String(y))));
      const updated = lastUpdated(status);
      if (updated) byId('updated').textContent = `Data last updated ${longDay(updated)}.`;
      say(byId('stale'), isStale(status, today).map((s) => `${SOURCE_NAME[s]} sightings have not updated since ${longDay(status.sources[s]!.lastSuccess)}.`).join(' '));
    }
    await Promise.all([gotLand, choose('last12')]);
    map.reset();
    map.paint();
  }

  return { map, scene, ready: start() };
}
