import './fonts.ts';
import './styles.css';
import { mountLiveMap } from './livemap.ts';
import { mountMeet } from './meet.ts';
import { mountResearch } from './research.ts';
import { mountStory } from './story.ts';

const story = mountStory();
const live = mountLiveMap((camera) => story.scene(camera));
void story.start(live);
mountResearch();

// Sections above fill in as their data arrives, which can push a linked section out of view.
let moved = false;
for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, () => { moved = true; }, { once: true, passive: true });
const goToLinked = () => {
  const target = location.hash.length > 1 && location.hash !== '#map' ? document.getElementById(location.hash.slice(1)) : null;
  if (!moved) target?.scrollIntoView();
};
goToLinked();
// The whale cards wait until the opening and the map have what they need.
void live.ready.then(mountMeet).then(goToLinked);
