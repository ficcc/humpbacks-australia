import './fonts.ts';
import './styles.css';
import { mountLiveMap } from './livemap.ts';
import { mountMeet } from './meet.ts';
import { mountStory } from './story.ts';

const story = mountStory();
const live = mountLiveMap((camera) => story.scene(camera));
void story.start(live);
void mountMeet();
