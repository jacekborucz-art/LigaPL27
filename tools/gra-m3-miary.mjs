// Krok M3: wspólne zestawy, cele i miary serii 2 na 2 dla tools/gra-m3.mjs i tools/gra-m3-kalibracja.mjs.
// Zestawy i cele [SZAC] z tabeli znawcy futbolu (docs/przeglad-znawca-m3.md); definicje miar takie same jak
// w tests/m3.test.mjs (jeden-dwa: pole oneTwo w rekordzie podania z play2v2.js, ACT.offball.oneTwoT).
// Gra bez zmian: play2v2.js nie jest używany w meczu.
import { runTwoVsTwo } from '../src/engine/actions/play2v2.js';

const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI WIZ RUC SKO'.split(' ');

/** Zawodnik z atrybutami base (domyślnie wszystkie 10) i zmianami attr; extra: cond, fatigue, pozycja. */
export const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });
const two = (a = {}, base = 10) => [pl(a, {}, base), pl(a, {}, base)];

/** Miary (kolumny): nazwa w tabeli i opis. Wszystkie w %. */
export const COLS = [
  ['strzal', 'strzał', 'akcje zakończone pozycją strzelecką (tylko zapis, bez bramkarza), % akcji'],
  ['przechwyt', 'przech.', 'akcje zakończone przechwytem podania, % akcji'],
  ['odbior', 'odbiór', 'akcje zakończone odbiorem albo przejęciem luźnej piłki przez obrońcę, % akcji'],
  ['faul', 'faul', 'akcje zakończone faulem, % akcji'],
  ['aut', 'aut', 'akcje zakończone wyjściem piłki poza boisko, % akcji'],
  ['krotkie', 'krótkie', 'celność podań po ziemi do 25 m (podanie przejęte przez atakujących), %'],
  ['dlugie', 'długie', 'celność podań ponad 25 m albo górą, %'],
  ['zle', 'złe prz.', 'złe przyjęcia: kontakty atakującego z podaniem bez opanowania piłki, % kontaktów'],
  ['jedendwa', 'jeden-dwa', 'podania, po których podający w ciągu 3 s przyjął udane podanie zwrotne, % podań'],
  ['wolny', 'wolny', 'czas partnera nosiciela bez obrońcy w 5 m i z bezpieczną linią podania, % czasu'],
];

const FAUL = [6, 9];
const AUT = [4, 7];
const ZONE = [55, 70];
const MAN = [25, 40];
/**
 * Zestawy: [id, opis, atakujący, obrońcy, opcje, cele { miara: [od, do] }]. Cele z tabeli znawcy; faul 6-9 % i aut
 * 4-7 % akcji dla wszystkich, wolny 55-70 % przy kryciu strefą i 25-40 % przy kryciu człowieka.
 */
export const SETS = [
  ['wszyscy-10', 'Wszyscy 10', two(), two(), {},
    { strzal: [24, 30], przechwyt: [9, 13], odbior: [32, 40], krotkie: [79, 85], dlugie: [48, 57], zle: [8, 12], jedendwa: [5, 9], wolny: ZONE }],
  ['wszyscy-12', 'Wszyscy 12 (Ekstraklasa)', two({}, 12), two({}, 12), {},
    { strzal: [27, 33], przechwyt: [9, 13], odbior: [32, 40], krotkie: [83, 88], dlugie: [52, 62], zle: [6, 10], jedendwa: [6, 10], wolny: ZONE }],
  ['dobry-pod', 'Dobry podający (POD/WIZ 18)', two({ POD: 18, WIZ: 18 }), two(), {},
    { strzal: [30, 36], przechwyt: [8, 11], odbior: [33, 40], krotkie: [86, 91], dlugie: [62, 72], zle: [6, 9], jedendwa: [8, 14], wolny: ZONE }],
  ['slaby-pod', 'Słaby podający (POD/WIZ 8)', two({ POD: 8, WIZ: 8 }), two(), {},
    { strzal: [22, 28], przechwyt: [11, 15], odbior: [33, 40], krotkie: [74, 80], dlugie: [46, 54], zle: [8, 12], jedendwa: [3, 6], wolny: ZONE }],
  ['dobry-obr', 'Dobry obrońca (UST/DEC 18)', two(), two({ UST: 18, DEC: 18 }), {},
    { strzal: [20, 26], przechwyt: [13, 17], odbior: [40, 47], krotkie: [77, 81], dlugie: [50, 56], zle: [9, 12], jedendwa: [4, 7], wolny: ZONE }],
  ['slaba-tec', 'Słaba technika (TEC 5)', two({ TEC: 5 }), two(), {},
    { strzal: [22, 27], przechwyt: [9, 12], odbior: [40, 46], krotkie: [77, 82], dlugie: [47, 54], zle: [12, 17], jedendwa: [3, 6], wolny: ZONE }],
  ['strefa', 'Strefa (RUC 10, asekuracja)', two(), two(), { marking: 'zone' },
    { strzal: [25, 31], przechwyt: [10, 14], odbior: [33, 41], krotkie: [80, 85], dlugie: [50, 58], zle: [8, 12], jedendwa: [5, 9], wolny: ZONE }],
  ['czlowiek', 'Człowiek (RUC 10, bez asekuracji)', two(), two(), { marking: 'man' },
    { strzal: [30, 36], przechwyt: [6, 10], odbior: [36, 44], krotkie: [76, 82], dlugie: [50, 58], zle: [8, 12], jedendwa: [5, 9], wolny: MAN }],
].map((s) => { s[5] = { faul: FAUL, aut: AUT, ...s[5] }; return s; });

/** Pary do celu RUC 16 kontra 6 (+8-10 p.p. „wolny” w obu trybach krycia): [id, opis, opcje]. */
export const RUC_PAIRS = [
  ['ruc-strefa', 'RUC 16 kontra 6, strefa', { marking: 'zone' }],
  ['ruc-czlowiek', 'RUC 16 kontra 6, człowiek', { marking: 'man' }],
];
export const RUC_GAIN = [8, 10];
export const ruc = (v) => [pl({ RUC: v }), pl({ RUC: v })];

/** Seria n akcji od ziarna s0 (bez klatek): miary z COLS w % i czas na akcję. */
export function series(att, def, opts, n, s0) {
  const c = { strzal: 0, przechwyt: 0, odbior: 0, aut: 0, faul: 0, czas: 0 };
  let s = 0; let sOk = 0; let l = 0; let lOk = 0; let all = 0; let one = 0; let recv = 0; let bad = 0; let free = 0; let off = 0;
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const r = runTwoVsTwo(att, def, { ...opts, record: false }, s0 + i);
    c[r.outcome]++;
    const st = r.stats;
    for (const p of st.passes) {
      all++;
      if (p.oneTwo) one++;
      if (p.long) { l++; if (p.result === 'ok') lOk++; } else { s++; if (p.result === 'ok') sOk++; }
    }
    recv += st.recv; bad += st.recvBad;
    free += st.freeT.a1 + st.freeT.a2; off += st.offT.a1 + st.offT.a2;
  }
  const pc = (a, b) => (b > 0 ? (100 * a) / b : NaN);
  return {
    strzal: pc(c.strzal, n), przechwyt: pc(c.przechwyt, n), odbior: pc(c.odbior, n), faul: pc(c.faul, n), aut: pc(c.aut, n),
    czas: pc(c.czas, n), krotkie: pc(sOk, s), dlugie: pc(lOk, l), zle: pc(bad, recv + bad), jedendwa: pc(one, all),
    wolny: pc(free, off), podania: all / n, ms: (Date.now() - t0) / n,
  };
}

/** Odległość wartości od przedziału celu (0 w przedziale), p.p. */
export const miss = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);
