import './fonts.ts';
import './styles.css';
import './dive.css';
import { byId, el } from './dom.ts';
import { newHome } from './links.ts';
import { mountStory } from './story.ts';

/** Shorter screens, and visitors who prefer less motion, get each depth as an ordinary block. */
const DEEP_PX = 600;

function start(): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dive = byId('dive');
  byId('trip').classList.toggle('tall', !calm);

  const probe = el('div', { style: 'position:absolute;visibility:hidden;height:100vh;height:100svh' });
  document.body.append(probe);
  // The probe ignores a phone's address bar, so only a real change of screen changes the layout.
  let broken = false;
  const choose = () => dive.classList.toggle('deep', !calm && !broken && probe.offsetHeight >= DEEP_PX);
  choose();
  addEventListener('resize', choose);

  // The page has just grown, so a linked depth is no longer where the browser looked for it.
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const goToLinked = () => { if (location.hash.length > 1 && visit?.type === 'navigate') document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); };
  goToLinked();

  void mountStory(calm)
    .then(() => { if (calm) goToLinked(); return import('./dive/dive.ts'); })
    .then(({ mountDive }) => mountDive(calm))
    .catch(() => {
      // The words are still worth reading without the games.
      broken = true;
      choose();
      dive.classList.add('broken');
      byId('broken').hidden = false;
    });
}

const moved = newHome(location.hash);
if (moved) location.replace(moved); else start();
addEventListener('hashchange', () => {
  const to = newHome(location.hash);
  if (to) location.replace(to);
});
