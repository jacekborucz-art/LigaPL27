// Krok M2, kalibracja pojedynku 1 na 1 (docs/kalibracja-m2.md): odsetki z serii runDuel (src/engine/actions/duel.js)
// dla par z tabeli celów znawcy futbolu (docs/przeglad-znawca-m2.md), dwie serie ziaren na parę, rozrzut między
// seriami i odchyłka od celu. Bez zapisu plików. Gra bez zmian (duel.js nie jest używany w meczu).
// Uruchomienie: node tools/pojedynki-m2-kalibracja.mjs [pojedynków na serię, domyślnie 2000] [nadpisanie JSON]
// Nadpisanie (tylko w pamięci, do prób bez zmiany config.js): '{"duel":{"bStand":0.9},"ball":{"roll":1.1}}'
// albo krótko '{"bStand":0.9}' (= ACT.duel).
//
// Miary (definicje jak w tools/pojedynki-m2.mjs i tests/duel.m2.test.mjs):
//   min.   minięcia w % pojedynków rozstrzygniętych (minięcie, odbiór, faul, aut);
//   odb.   udane odbiory (czyste albo piłka wybita) w % prób odbioru bez faulu;
//   faul   faule w % prób odbioru;
//   dyst.  decyzje „trzymaj dystans” w % decyzji dystans albo doskok;
//   wśl.   wślizgi w % prób odbioru;
//   szyb.  minięcia szybkością (przyspieszenie lub wypuszczenie piłki) w % wszystkich pojedynków (cel tylko dla pary
//          szybki skrzydłowy na wolnego ŚO);
//   pole/czas  pojedynki bez rozstrzygnięcia (napastnik doszedł do pola karnego albo koniec czasu), % wszystkich.
// Odchyłka: suma po miarach odległości od przedziału celu (0 w przedziale), w punktach procentowych.
import { ACT } from '../src/engine/actions/config.js';
import { runDuel } from '../src/engine/actions/duel.js';

const N = Math.max(1, Math.floor(Number(process.argv[2]) || 2000));
if (process.argv[3]) {
  const o = JSON.parse(process.argv[3]);
  if (o.duel || o.ball) { Object.assign(ACT.duel, o.duel ?? {}); Object.assign(ACT.ball, o.ball ?? {}); } else Object.assign(ACT.duel, o);
}
const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI'.split(' ');
const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });

// Pary i cele [SZAC] z tabeli znawcy: [min. lo, hi], [odb.], [faul], [dyst.], [wśl.], opcjonalnie [szyb.].
const PAIRS = [
  ['Równi 10', pl(), pl(), { min: [44, 52], odb: [55, 65], faul: [11, 15], dyst: [65, 80], wsl: [8, 15] }],
  ['Równi 12', pl({}, {}, 12), pl({}, {}, 12), { min: [44, 52], odb: [55, 65], faul: [11, 15], dyst: [65, 80], wsl: [8, 15] }],
  ['ODB 18 na DRY 8', pl({ DRY: 8 }), pl({ ODB: 18 }), { min: [25, 35], odb: [65, 72], faul: [10, 14], dyst: [65, 80], wsl: [10, 18] }],
  ['DRY 18 na ODB 8', pl({ DRY: 18 }), pl({ ODB: 8 }), { min: [68, 74], odb: [40, 50], faul: [12, 16], dyst: [70, 85], wsl: [12, 20] }],
  ['Szybki SZY 18 na wolnego SZY 7', pl({ SZY: 18, DRY: 13, ZWI: 13 }), pl({ SZY: 7, ODB: 13, SIL: 14 }),
    { min: [62, 70], odb: [35, 45], faul: [10, 15], dyst: [70, 85], wsl: [15, 25], szyb: [8, 15] }],
  ['Zmęczony (zm. 0,8, kond. 60)', pl(), pl({}, { fatigue: 0.8, cond: 60 }), { min: [58, 65], odb: [40, 50], faul: [14, 18], dyst: [70, 85], wsl: [15, 25] }],
  ['Agresywny AGR 18', pl(), pl({ AGR: 18 }), { min: [40, 48], odb: [55, 65], faul: [15, 18], dyst: [60, 75], wsl: [10, 18] }],
  ['Spokojny AGR 4', pl(), pl({ AGR: 4 }), { min: [50, 56], odb: [55, 65], faul: [6, 8], dyst: [70, 85], wsl: [5, 12] }],
];
const COLS = ['min', 'odb', 'faul', 'dyst', 'wsl', 'szyb'];

function series(att, def, n, s0) {
  const c = { miniecie: 0, odbior: 0, faul: 0, aut: 0, pole: 0, czas: 0 };
  let tk = 0; let fl = 0; let sl = 0; let win = 0; let dj = 0; let de = 0; let pace = 0;
  for (let i = 0; i < n; i++) {
    const r = runDuel(att, def, { record: false }, s0 + i);
    c[r.outcome]++;
    const s = r.stats;
    tk += s.tackleN; fl += s.foulN; sl += s.slideN;
    for (const x of s.tackles) if (x.win) win++;
    dj += s.defDecisions.jockey; de += s.defDecisions.engage;
    if (r.outcome === 'miniecie' && s.beatBy === 'pace') pace++;
  }
  const dec = c.miniecie + c.odbior + c.faul + c.aut;
  return {
    min: 100 * c.miniecie / dec, odb: 100 * win / (tk - fl), faul: 100 * fl / tk, dyst: 100 * dj / (dj + de),
    wsl: 100 * sl / tk, szyb: 100 * pace / n, open: 100 * (c.pole + c.czas) / n,
  };
}

const off = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);
let total = 0;
let maxSpread = 0;
console.log(`Kalibracja M2: ${N} pojedynków na serię, serie A (ziarna 1-${N}) i B (100001-${100000 + N}); wartość = średnia A i B, w nawiasie |A - B|.`);
if (process.argv[3]) console.log(`Nadpisane w pamięci: ${process.argv[3]}`);
console.log('| Para | Minięcie % rozstrz. | Odbiór % prób | Faul % prób | Dystans % decyzji | Wślizg % prób | Szybkością % poj. | Bez rozstrz. % | Odchyłka p.p. |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [name, att, def, goal] of PAIRS) {
  const a = series(att, def, N, 1);
  const b = series(att, def, N, 100001);
  let dev = 0;
  const cells = COLS.map((k) => {
    const v = (a[k] + b[k]) / 2;
    const sp = Math.abs(a[k] - b[k]);
    if (k !== 'szyb') maxSpread = Math.max(maxSpread, sp);
    const g = goal[k];
    if (g) dev += off(v, g);
    const mark = g ? (off(v, g) === 0 ? ' ok' : ` CEL ${g[0]}-${g[1]}`) : '';
    return `${v.toFixed(1)} (${sp.toFixed(1)})${mark}`;
  });
  total += dev;
  console.log(`| ${name} | ${cells.join(' | ')} | ${((a.open + b.open) / 2).toFixed(1)} | ${dev.toFixed(1)} |`);
}
console.log(`Suma odchyłek od celów: ${total.toFixed(1)} p.p.; największy rozrzut między seriami (bez szyb.): ${maxSpread.toFixed(1)} p.p.`);
