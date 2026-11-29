// Pula punktów atrybutów własnego klubu (decyzja właściciela F6, Nov 29, 2026, docs/iv-liga.md rozdz. „Etap 3”).
// Uczciwość: gracz i AI grają tymi samymi zasadami, więc edytor nie może dać własnemu klubowi więcej punktów, niż
// wylosowała gra. game.customClub.attrPool = { players, people } to sumy startowe: players = suma wszystkich atrybutów
// zawodników klubu, people = suma atrybutów sztabu, trenera i prezesa. Zmiana z edytora jest dozwolona, gdy po niej
// suma nie przekracza puli albo nie rośnie (rozwój zawodników w grze może sam przekroczyć pulę, wtedy edycja
// może tylko przesuwać punkty albo je zabierać). Moduł bez importów gry poza ustawieniami własnego klubu.

import { ownClubId } from '../data/ownClub.js';

export const POOL_LABEL = { players: 'zawodników', people: 'sztabu, trenera i prezesa' };

/** Czy klub o tym id jest własnym klubem tej gry. */
export const isOwnClub = (game, clubId) => !!clubId && ownClubId(game) === clubId;

/** Suma wartości kluczy (brak = 0). */
export const sumKeys = (obj, keys) => keys.reduce((s, k) => s + (Number(obj?.[k]) || 0), 0);

/** Pula własnego klubu { players, people } albo null (brak własnego klubu albo puli jeszcze nie ustawiono). */
export const ownPoolOf = (game) => {
  const p = game?.customClub?.attrPool;
  return ownClubId(game) && p && Number.isFinite(p.players) && Number.isFinite(p.people) ? p : null;
};

/** Ustawia pulę z bieżących sum (nowa gra albo stary zapis bez puli). sums: { players, people }. Zwraca pulę albo null. */
export function ensureOwnPool(game, sums) {
  if (!ownClubId(game)) return null;
  if (!ownPoolOf(game)) game.customClub.attrPool = { players: Math.round(sums.players), people: Math.round(sums.people) };
  return game.customClub.attrPool;
}

/** Ile punktów zostało w puli (ujemne: suma jest już ponad pulą z rozwoju gry). */
export const poolLeft = (pool, sum) => pool - sum;

/**
 * Sprawdza zmianę sumy przy puli: po zmianie suma ma być w puli albo nie większa niż przed zmianą.
 * Zwraca '' (można) albo czytelny komunikat dla gracza.
 */
export function poolMessage(kind, pool, before, after) {
  if (after <= pool || after <= before) return '';
  const left = Math.max(0, pool - before);
  const add = after - before;
  return `Pula punktów atrybutów ${POOL_LABEL[kind]} jest za mała: ta zmiana dodaje ${add} ${pts(add)}, a zostało ${left}. Odbierz punkty innym atrybutom i spróbuj jeszcze raz.`;
}

/** „punkt” w odmianie do liczby. */
export const pts = (n) => (n === 1 ? 'punkt' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'punkty' : 'punktów');

/** Opis stanu puli do edytora: „Pozostało 12 punktów” albo „Suma jest ponad pulą o 5”. */
export function poolStatus(pool, sum) {
  const left = pool - sum;
  if (left >= 0) return `Pozostało ${left} ${pts(left)}`;
  return `Suma jest ponad pulą o ${-left}: edycja może tylko przesuwać punkty albo je zabierać`;
}
