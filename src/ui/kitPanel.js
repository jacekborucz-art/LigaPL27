// Koszulka w widokach gry: kontener na moduł 3D i płaski rysunek zastępczy w barwach klubu (tylko do odczytu).
// Barwy zmienia się wyłącznie w Edytorze. Moduł 3D (src/career/kits.js, src/ui/kitView.js) wstawia się w kontenery
// [data-kit-mount]: #kit3d w Klub > Sponsorzy (atrybuty data-kit i data-zone) i miniatura w Składzie.
import { esc } from './dom.js';
import { anyClub } from '../season/season.js';
import { logoHtml } from './sponsorLogos.js';

export const KIT_SETS = [['home', 'Główny'], ['away', 'Wyjazdowy'], ['third', 'Alternatywny'], ['gk', 'Bramkarz główny'], ['gkAway', 'Bramkarz wyjazdowy'], ['gkThird', 'Bramkarz alternatywny']];
const HEX = /^#[0-9a-f]{3,8}$/i;

/** Barwy klubu do rysunku zastępczego albo null, gdy klub ich nie ma. */
export function clubColors(clubId) {
  const c = (anyClub(clubId)?.colors ?? []).filter((x) => HEX.test(x));
  return c.length ? [c[0], c[1] ?? c[0]] : null;
}

/** Płaska koszulka: korpus w pierwszej barwie, wykończenia w drugiej. */
export function shirtSvg([a, b], label) {
  return `<svg class="kit-svg" viewBox="0 0 100 100" role="img" aria-label="${esc(label)}">
      <path d="M34 8 L16 16 L4 40 L19 47 L24 38 V92 H76 V38 L81 47 L96 40 L84 16 L66 8 C62 18 38 18 34 8 Z" fill="${a}" stroke="var(--text-muted)" stroke-width="1"/>
      <path d="M34 8 C38 18 62 18 66 8" fill="none" stroke="${b}" stroke-width="4"/>
      <path d="M4 40 L19 47 M96 40 L81 47" fill="none" stroke="${b}" stroke-width="5"/>
    </svg>`;
}

/** Miniatura w Składzie: tylko do oglądania, z odnośnikiem do umów. */
export function kitMini(game, cls = '') {
  const colors = clubColors(game.clubId);
  if (!colors) return '';
  const main = game.sponsors?.clubs?.[game.clubId]?.contracts?.find((c) => c.slot === 'main');
  return `<section class="kit-mini ${cls}" aria-label="Koszulka klubu">
      <div class="kit-mini__img" data-kit-mount="mini" data-kit="home"><!-- miniatura z modułu 3D (kitView.js) -->${shirtSvg(colors, 'Koszulka główna w barwach klubu')}</div>
      <div class="kit-mini__sp">${main ? logoHtml(main.name) : '<span>Pierś: wolne miejsce</span>'}</div>
      <button class="dash-link" data-act="tab" data-tab="klub" data-sub="sponsorzy">Umowy sponsorskie</button>
    </section>`;
}
