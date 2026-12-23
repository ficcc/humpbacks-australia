import './fonts.ts';
import './styles.css';
import { newHome } from './links.ts';

/** Links to parts of the site that used to be on this page still work. */
function forward(): boolean {
  const to = newHome(location.hash);
  if (to) location.replace(to);
  return to !== null;
}

forward();
addEventListener('hashchange', forward);
