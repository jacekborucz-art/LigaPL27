// Logika panelu testowania meczów 2D: wybór klubów, formacji i taktyki, uruchomienie meczu i przygotowanie pliku
// podglądu (tools/podglad-ruchu.html). Bez DOM, dzięki czemu da się ją sprawdzić w Node (tests/mecz2d-panel.test.mjs).
// Świat gry: generateWorld(ziarno), te same kadry i atrybuty co w grze. Tylko odczyt, nic nie zapisuje.
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { CLUBS_PL, clubById } from '../src/data/clubs_pl.js';
import { FORMATIONS } from '../src/data/formations.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { toViewerJSON } from '../src/engine/match2d/viewer.js';

// Dozwolone wartości taktyki (zgodne z ACT.match2d.tac w src/engine/actions/config.js).
export const TAKTYKI = {
  line: ['low', 'mid', 'high'],
  pressing: ['low', 'mid', 'high'],
  tempo: ['slow', 'normal', 'fast'],
  passing: ['short', 'mixed', 'long'],
  width: ['narrow', 'normal', 'wide'],
};
export const DOMYSLNA_TAKTYKA = { line: 'mid', pressing: 'mid', tempo: 'normal', passing: 'mixed', width: 'normal' };

let swiat = null;
let swiatZiarno = null;
export function swiatGry(ziarno = 7) {
  if (!swiat || swiatZiarno !== ziarno) { swiat = generateWorld(ziarno); swiatZiarno = ziarno; }
  return swiat;
}

// Kluby, które mają kadrę (min. 11 zawodników) w wybranym świecie.
export function listaKlubow(ziarno = 7) {
  const W = swiatGry(ziarno);
  return CLUBS_PL.filter((c) => squadOf(W, c.id).length >= 11).map((c) => ({ id: c.id, name: c.name }));
}

export function listaFormacji() {
  return FORMATIONS.map((f) => ({ id: f.id, name: f.name }));
}

// Czyści taktykę z pustych pól i wpisuje domyślne dla brakujących.
export function normalizujTaktyke(t = {}) {
  const out = { ...DOMYSLNA_TAKTYKA };
  for (const k of Object.keys(TAKTYKI)) if (TAKTYKI[k].includes(t[k])) out[k] = t[k];
  return out;
}

export function zagraj({ gosp, gosc, formGosp = '4231', formGosc = '433', taktGosp, taktGosc, ziarno = 1, swiatZiarno = 7 } = {}) {
  const W = swiatGry(swiatZiarno);
  const cGosp = clubById(gosp); const cGosc = clubById(gosc);
  if (!cGosp || !cGosc) throw new Error('Nie znam wybranego klubu.');
  if (gosp === gosc) throw new Error('Wybierz dwa różne kluby.');
  const sGosp = squadOf(W, gosp); const sGosc = squadOf(W, gosc);
  if (sGosp.length < 11 || sGosc.length < 11) throw new Error('Klub nie ma kadry w tym świecie.');
  const home = teamFromSquad(cGosp.name, sGosp, formGosp, normalizujTaktyke(taktGosp));
  const away = teamFromSquad(cGosc.name, sGosc, formGosc, normalizujTaktyke(taktGosc));
  const res = playMatch({ home, away, seed: Number(ziarno) || 1 });
  return { res, home, away, plik: toViewerJSON(res) };
}

// Najważniejsze statystyki do tabeli: [etykieta, klucz, sposób pokazania].
export const STATYSTYKI = [
  ['Gole', 'goals'], ['Strzały', 'shots'], ['Strzały celne', 'onTarget'], ['Strzały zablokowane', 'blocked'],
  ['Rzuty rożne', 'corners'], ['Faule', 'fouls'], ['Spalone', 'offsides'], ['Auty', 'throwIns'],
  ['Rzuty od bramki', 'goalKicks'], ['Podania', 'passes'], ['Podania celne', 'passesOk'], ['Posiadanie %', 'possession'],
];
export function tabelaStatystyk(res) {
  const [A, B] = res.stats;
  return STATYSTYKI.map(([etykieta, k]) => [etykieta, A?.[k] ?? 0, B?.[k] ?? 0]);
}
