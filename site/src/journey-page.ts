import dive from '../../content/dive.json' with { type: 'json' };
import story from '../../content/story.json' with { type: 'json' };
import type { DiveContent, StoryContent } from '../../content/schema.ts';
import './fonts.ts';
import './styles.css';
import './tale.css';
import './dive.css';
import { mountNow } from './now-line.ts';
import { mountStory } from './story.ts';
import { mountWhys } from './why.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
mountWhys({ ...(story as StoryContent), ...(dive as DiveContent) });
mountNow();
const spine = mountStory(calm);
// The words are still worth reading without the games.
void spine.track.then(() => import('./dive/dive.ts')).then(({ mountDive }) => mountDive(spine, calm)).catch(() => spine.broken());
