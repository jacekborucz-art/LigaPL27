// Płaska koszulka (SVG) kompletu z src/career/kits.js: wzór, kołnierz i długość rękawa. Miniatura w Kadrze, obraz zastępczy
// podglądu 3D (src/ui/kitView.js) i miniatury w demie (tools/stroje/app.js).
import { esc } from './dom.js';

let uid = 0;
export function kitSvg(k, title = '') {
  const sh = k.shirt, id = 'kit-p' + uid++, long = k.cut.sleeve === 'long';
  const body = long
    ? 'M23 7 L41 7 L55 13 L63 47 L55 50 L49 25 L49 58 L15 58 L15 25 L9 50 L1 47 L9 13 Z'
    : 'M23 7 L41 7 L55 13 L61 27 L52 31 L49 24 L49 58 L15 58 L15 24 L12 31 L3 27 L9 13 Z';
  let pat = '';
  if (sh.pattern === 'vstripes') pat = `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" x="0"><rect x="4" width="4" height="8" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'hoops') pat = `<pattern id="${id}" width="8" height="9" patternUnits="userSpaceOnUse" y="2"><rect width="8" height="4.5" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'checker') pat = `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse" x="2"><rect width="5" height="5" fill="${sh.c2}"/><rect x="5" y="5" width="5" height="5" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'diagonal') pat = `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.5" height="7" fill="${sh.c2}"/></pattern>`;
  const fillPat = pat ? `<rect width="64" height="64" fill="url(#${id})" clip-path="url(#c${id})"/>` : '';
  const halves = sh.pattern === 'halves' ? `<rect x="32" width="32" height="64" fill="${sh.c2}" clip-path="url(#c${id})"/>` : '';
  const neck = k.cut.collar === 'v' ? 'M24 7 L32 17 L40 7' : k.cut.collar === 'polo' ? 'M24 7 L32 12 L40 7' : 'M24 7 Q32 14 40 7';
  const cuffs = long ? `<path d="M55 50 L63 47 M9 50 L1 47" stroke="${sh.trim}" stroke-width="3"/>` : `<path d="M52 31 L61 27 M12 31 L3 27" stroke="${sh.trim}" stroke-width="3"/>`;
  const polo = k.cut.collar === 'polo' ? `<path d="M23 6 L31 13 L27 15 Z M41 6 L33 13 L37 15 Z" fill="${sh.trim}"/>` : '';
  return `<svg class="kit-svg" viewBox="0 0 64 64" role="img" aria-label="${esc(title)}"><defs>${pat}<clipPath id="c${id}"><path d="${body}"/></clipPath></defs>
    <path d="${body}" fill="${sh.c1}"/>${fillPat}${halves}${cuffs}
    <path d="${body}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
    <path d="${neck}" fill="none" stroke="${sh.trim}" stroke-width="3" stroke-linecap="round"/>${polo}</svg>`;
}
