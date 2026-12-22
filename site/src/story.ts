import type { Track } from '../../shared/types.ts';
import { loadLayer } from './data.ts';
import { byId, el } from './dom.ts';
import { journeyAt, keyPoints, type Moment } from './journey.ts';
import type { LiveMap } from './livemap.ts';
import { fitCamera, type Camera } from './map/camera.ts';
import { mountMap, type SceneContent } from './mapview.ts';

const ORIGIN = 'A past journey, October 2010 to January 2011. Satellite tag 98129, Australian Antarctic Program and SCAR.';

export interface Story {
  scene(camera: Camera): SceneContent;
  start(live: LiveMap): Promise<void>;
}

const pathOf = (track: Track) => track.days.map(([, lon, lat]): [number, number] => [lon, lat]);

export function mountStory(): Story {
  const trip = byId('trip');
  const stage = byId('stage');
  const story = byId('journey');
  const livePanels = byId('live');
  const canvas = byId<HTMLCanvasElement>('map');
  let live: LiveMap | null = null;
  let track: Track | null = null;
  let now: Moment | null = null;
  let p = 0;

  const length = () => trip.offsetHeight - stage.offsetHeight;
  const goTo = (to: number, behavior: ScrollBehavior = 'instant') => scrollTo({ top: trip.offsetTop + length() * to, behavior });

  function openMap(): void {
    now = null;
    if (live) live.map.override = null;
    story.hidden = true;
    livePanels.classList.remove('off');
    stage.classList.remove('light');
    canvas.tabIndex = 0;
    byId('now-heading').setAttribute('aria-level', '1');
  }

  function follow(): void {
    if (!live || !track) return;
    p = Math.min(1, Math.max(0, (scrollY - trip.offsetTop) / Math.max(1, length())));
    const moment = journeyAt(p, track, { w: canvas.clientWidth, h: canvas.clientHeight, home: live.map.camera() });
    if (moment.phase === 'map') {
      if (now || !story.hidden) openMap();
      live.map.draw();
      return;
    }
    now = moment;
    live.map.override = moment.camera;
    story.hidden = false;
    livePanels.classList.add('off');
    canvas.tabIndex = -1;
    byId('now-heading').removeAttribute('aria-level');
    stage.classList.toggle('light', moment.dark < 0.5);
    byId('story-title').textContent = moment.title;
    byId('story-text').textContent = moment.text;
    const over = moment.phase === 'handover';
    byId('origin').hidden = over;
    byId('skip').hidden = over;
    live.map.draw();
  }

  function scene(camera: Camera): SceneContent {
    const { areas: _areas, tracks: _tracks, ...rest } = live!.scene(camera, now?.home ?? 1);
    if (!now || !track) return live!.scene(camera);
    if (rest.land.length > 0) canvas.dataset.story = 'ready';
    const points = pathOf(track);
    return { ...rest, dark: now.dark, path: { points, upTo: now.step, head: now.whale, alpha: 1 - now.home } };
  }

  /** One still map with the whole path, and the journey as a list. */
  async function still(path: Track): Promise<void> {
    const map = el('canvas', { role: 'img', 'aria-label': 'Map of the whale’s path from Queensland to Antarctic waters. The list beside it gives the same journey in words.' });
    trip.before(el('section', { id: 'still', 'aria-label': 'One whale’s journey' },
      el('div', {},
        el('h1', {}, 'This whale left Queensland in October 2010.'),
        el('p', {}, 'Scientists tagged it off the Sunshine Coast and followed it by satellite.'),
        el('ul', {}, ...keyPoints(path).map((line) => el('li', {}, line))),
        el('p', { class: 'small' }, ORIGIN)),
      map));
    const land = await loadLayer('land').catch(() => []);
    const points = pathOf(path);
    const view = mountMap(map, {
      home: ({ w, h }) => fitCamera(points, { left: 0, top: 0, right: w, bottom: h }),
      scene: () => ({ dark: 1, land, path: { points, upTo: points.length - 1, head: points.at(-1)!, alpha: 1 } }),
    });
    view.override = null;
  }

  async function start(mounted: LiveMap): Promise<void> {
    live = mounted;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      track = await loadLayer('opening-track');
    } catch {
      trip.classList.remove('tall');
      openMap();
      return;
    }
    if (calm) {
      const path = track;
      track = null;
      openMap();
      await still(path);
      if (location.hash === '#map') goTo(0);
      return;
    }
    if (location.hash === '#map') goTo(1);
    follow();
    byId('origin').textContent = ORIGIN;
    byId('skip').addEventListener('click', () => {
      goTo(1, 'smooth');
      canvas.focus({ preventScroll: true });
    });
    addEventListener('scroll', follow, { passive: true });
    // Turning a phone changes how far there is to scroll, so go back to the same moment.
    let width = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth !== width && p < 1) goTo(p);
      width = innerWidth;
      follow();
    });
    await mounted.ready;
    follow();
  }

  return { scene, start };
}
