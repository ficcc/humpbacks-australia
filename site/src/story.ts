import type { Ring, Track } from '../../shared/types.ts';
import { loadLayer } from './data.ts';
import { byId, el } from './dom.ts';
import { journeyAt, keyPoints, type Moment } from './journey.ts';
import { fitCamera } from './map/camera.ts';
import { mountMap } from './mapview.ts';

const ORIGIN = 'A past journey, October 2010 to January 2011. Satellite tag 98129, Australian Antarctic Program and SCAR.';

const pathOf = (track: Track) => track.days.map(([, lon, lat]): [number, number] => [lon, lat]);

/** One still map with the whole path, and the journey as a list. */
function still(track: Track, land: Promise<Ring[]>): void {
  const map = el('canvas', { role: 'img', 'aria-label': 'Map of the whale’s path from Queensland to Antarctic waters. The list beside it gives the same journey in words.' });
  byId('trip').before(el('section', { id: 'still', 'aria-label': 'One whale’s journey' },
    el('div', {},
      el('h1', {}, 'This whale left Queensland in October 2010.'),
      el('p', {}, 'Scientists tagged it off the Sunshine Coast and followed it by satellite.'),
      el('ul', {}, ...keyPoints(track).map((line) => el('li', {}, line))),
      el('p', { class: 'small' }, ORIGIN),
      byId('skip')),
    map));
  const points = pathOf(track);
  let rings: Ring[] = [];
  const view = mountMap(map, {
    home: ({ w, h }) => fitCamera(points, { left: 0, top: 0, right: w, bottom: h }),
    scene: () => ({ dark: 1, land: rings, path: { points, upTo: points.length - 1, head: points.at(-1)!, alpha: 1 } }),
  });
  void land.then((got) => { rings = got; view.draw(); });
}

/** The opening: one real whale, followed by scrolling. Settles once it is on the screen, or cannot be. */
export async function mountStory(calm: boolean): Promise<void> {
  const trip = byId('trip');
  const stage = byId('stage');
  const canvas = byId<HTMLCanvasElement>('path');
  const land = loadLayer('land').catch((): Ring[] => []);
  let track: Track;
  try {
    track = await loadLayer('opening-track');
  } catch {
    trip.hidden = true;
    // The first depth's title becomes the page's main heading.
    const title = byId('size-title');
    title.replaceWith(el('h1', { id: title.id }, ...title.childNodes));
    return;
  }
  if (calm) {
    trip.hidden = true;
    still(track, land);
    return;
  }

  const points = pathOf(track);
  const rings = await land;
  let p = 0;
  let now: Moment;
  const length = () => trip.offsetHeight - stage.offsetHeight;
  const read = () => {
    p = Math.min(1, Math.max(0, (scrollY - trip.offsetTop) / Math.max(1, length())));
    now = journeyAt(p, track, { w: canvas.clientWidth, h: canvas.clientHeight });
  };
  read();
  const map = mountMap(canvas, {
    home: () => now.camera,
    scene: () => ({ dark: now.dark, land: rings, path: { points, upTo: now.step, head: now.whale, alpha: 1 } }),
  });
  let flooded = false;
  let tall = trip.offsetHeight;
  const follow = () => {
    read();
    // Nothing on the map changes while the water rises over it.
    if (now.phase === 'water' && flooded) return;
    flooded = now.phase === 'water';
    map.override = now.camera;
    stage.classList.toggle('light', now.dark < 0.5);
    byId('story-title').textContent = now.title;
    byId('story-text').textContent = now.text;
    // The rising water covers these, so they must not stay clickable underneath it.
    byId('origin').hidden = byId('skip').hidden = now.phase === 'water';
    map.draw();
  };
  addEventListener('scroll', () => { if (trip.offsetHeight === tall && (p < 1 || scrollY < trip.offsetTop + trip.offsetHeight)) follow(); }, { passive: true });
  // Turning a phone changes how far there is to scroll, so go back to the same moment.
  addEventListener('resize', () => {
    if (trip.offsetHeight !== tall && p < 1) scrollTo({ top: trip.offsetTop + length() * p, behavior: 'instant' });
    tall = trip.offsetHeight;
    flooded = false;
    follow();
  });
  follow();
  canvas.dataset.story = 'ready';
}
