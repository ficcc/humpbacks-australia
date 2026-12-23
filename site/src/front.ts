import whale from '../../content/whale.json' with { type: 'json' };
import type { WhaleContent } from '../../content/schema.ts';
import './fonts.ts';
import './styles.css';
import './front.css';
import { byId, el } from './dom.ts';
import { mountExplore } from './front/explore.ts';
import { graphicsFor } from './front/graphics.ts';
import { STACKED } from './front/screen.ts';
import { mountSpin } from './front/spin.ts';
import { newHome } from './links.ts';
import { mountNow } from './now-line.ts';
import { mountWhys } from './why.ts';

/** Links to parts of the site that used to be on this page still work. */
function forward(): boolean {
  const to = newHome(location.hash);
  if (to) location.replace(to);
  return to !== null;
}

function start(): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  mountWhys(whale as WhaleContent);
  mountNow();
  const explore = mountExplore(calm);

  const canvas = el('canvas', { id: 'whale-sea', role: 'img', tabindex: '0', 'aria-label': 'A humpback whale in 3D. The left and right arrow keys spin it.' });
  const covered = () => {
    const [stage, words] = [byId('whale-stage'), document.querySelector('#parts li.on') ?? byId('intro')].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect];
    return { right: STACKED.matches ? 0 : (words.right - stage.left + 24) / stage.width, top: (words.top - stage.top) / stage.height, bottom: (words.bottom - stage.top) / stage.height };
  };
  const without = () => { explore.detach(); canvas.remove(); };
  // Asked for here, so a device without 3D never has to fetch the code for it.
  const graphics = graphicsFor(canvas);
  if (!graphics) { without(); return; }
  byId('whale-still').after(canvas);
  import('./front/scene.ts').then(({ mountScene }) => {
    const scene = mountScene(canvas, graphics.context, { calm, weak: graphics.weak, covered, onLost: without });
    mountSpin(canvas, scene);
    explore.attach(scene);
  }).catch(without);
}

if (!forward()) start();
addEventListener('hashchange', forward);
