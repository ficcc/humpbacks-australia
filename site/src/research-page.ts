import './fonts.ts';
import './styles.css';
import { mountResearch } from './research.ts';

mountResearch();
// The facts are not in the page when the browser first looks for a linked one.
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
