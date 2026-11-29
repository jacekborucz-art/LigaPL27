// Pula punktów atrybutów własnego klubu (decyzje właściciela F6, Nov 29, 2026, docs/iv-liga.md rozdz. „Etap 3”).
// Uczciwość: gracz i AI grają tymi samymi zasadami, więc edytor tylko przesuwa punkty między atrybutami, nie dodaje ich.
// Licznik z edytora: game.customClub.attrPool = { players, people } to punkty pozostałe do przesunięcia (start 0). Zmiana
// atrybutów rozlicza się deltą (ujemna dodaje punkty do licznika, dodatnia odejmuje) i jest dozwolona tylko, gdy licznik nie spadnie
// poniżej 0. Licznik nie zależy od sumy kadry, więc sprzedaż, zwolnienie, odejście czy rozwój zawodników nie uwalniają punktów.
// players: zawodnicy klubu, people: sztab, trener i prezes. Moduł bez importów gry poza ustawieniami własnego klubu.

import { ownClubId } from '../data/ownClub.js';

export const POOL_LABEL = { players: 'zawodników', people: 'sztabu, trenera i prezesa' };

/** Czy klub o tym id jest własnym klubem tej gry. */
export const isOwnClub = (game, clubId) => !!clubId && ownClubId(game) === clubId;

/** Licznik puli własnego klubu (stary zapis i nowa gra: start od 0). */
export function ensureOwnPool(game) {
  if (!ownClubId(game)) return null;
  const p = game.customClub.attrPool;
  if (!p || typeof p !== 'object') game.customClub.attrPool = { players: 0, people: 0 };
  const a = game.customClub.attrPool;
  for (const k of ['players', 'people']) a[k] = Number.isFinite(a[k]) && a[k] > 0 ? a[k] : 0;
  return a;
}
/** Punkty pozostałe do przesunięcia (kind: players albo people). */
export const poolLeft = (game, kind) => ensureOwnPool(game)?.[kind] ?? 0;
/** Rozlicza zastosowaną zmianę atrybutów o deltę (dodatnia zabiera punkty z licznika, ujemna je dodaje). */
export function poolSpend(game, kind, delta) {
  const a = ensureOwnPool(game);
  if (a && delta) a[kind] = Math.max(0, a[kind] - delta);
}

/** Komunikat, gdy delta (suma zmian atrybutów w zapisie) przekracza licznik. '' = można. */
export function poolMessage(kind, left, delta) {
  if (delta <= left) return '';
  return `Pula punktów atrybutów ${POOL_LABEL[kind]} jest za mała: ta zmiana dodaje ${delta} ${pts(delta)}, a zostało ${left}. Odbierz punkty innym atrybutom (zapisz) i spróbuj jeszcze raz.`;
}

/** „punkt” w odmianie do liczby. */
export const pts = (n) => (n === 1 ? 'punkt' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'punkty' : 'punktów');

/** Opis stanu puli do edytora: „Pozostało 12 punktów”. */
export const poolStatus = (left) => `Pozostało ${left} ${pts(left)}`;
