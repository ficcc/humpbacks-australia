import whale from '../../content/whale.json' with { type: 'json' };
import type { WhaleContent } from '../../content/schema.ts';
import './fonts.ts';
import './styles.css';
import './front.css';
import { mountExplore } from './front/explore.ts';
import { newHome } from './links.ts';
import { mountNow } from './now-line.ts';
import { mountWhys } from './why.ts';

/** Links to parts of the site that used to be on this page still work. */
function forward(): boolean {
  const to = newHome(location.hash);
  if (to) location.replace(to);
  return to !== null;
}

if (!forward()) {
  mountWhys(whale as WhaleContent);
  mountNow();
  const explore = mountExplore(matchMedia('(prefers-reduced-motion: reduce)').matches);
  explore.detach();
}
addEventListener('hashchange', forward);
