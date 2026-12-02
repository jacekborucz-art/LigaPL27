// Krok M3, kalibracja gry 2 na 2: miary z serii runTwoVsTwo (src/engine/actions/play2v2.js) dla zestawów z tabeli
// celów znawcy futbolu (docs/przeglad-znawca-m3.md), dwie serie ziaren na zestaw, rozrzut między seriami i odchyłka
// od celu (wzorem tools/pojedynki-m2-kalibracja.mjs). Zestawy, cele i definicje miar: tools/gra-m3-miary.mjs (te same
// w tools/gra-m3.mjs i tests/m3.test.mjs). Bez zapisu plików. Gra bez zmian (play2v2.js nie jest używany w meczu).
// Uruchomienie: node tools/gra-m3-kalibracja.mjs [akcji na serię, domyślnie 3000] [nadpisanie JSON]
// Nadpisanie (tylko w pamięci, do prób bez zmiany config.js):
//   '{"pass":{"bRecv":3.2},"offball":{"uCoverEng":0.3},"duel":{"f0":-2.7}}' albo krótko '{"lossK":1.2}' (= ACT.offball).
// Odchyłka: suma po miarach odległości od przedziału celu (0 w przedziale), w punktach procentowych, osobno na zestaw
// i łącznie; do tego cel RUC 16 kontra 6 (+8-10 p.p. „wolny” przy kryciu strefą i człowieka).
import { ACT } from '../src/engine/actions/config.js';
import { SETS, COLS, RUC_PAIRS, RUC_GAIN, ruc, pl, series, miss } from './gra-m3-miary.mjs';

const N = Math.max(1, Math.floor(Number(process.argv[2]) || 3000));
if (process.argv[3]) {
  const o = JSON.parse(process.argv[3]);
  if (o.pass || o.offball || o.duel || o.ball) {
    for (const k of ['pass', 'offball', 'duel', 'ball']) Object.assign(ACT[k], o[k] ?? {});
  } else Object.assign(ACT.offball, o);
}
const two = () => [pl(), pl()];

console.log(`Kalibracja 2 na 2 (krok M3): ${N} akcji na serię, seria A ziarna 1-${N}, seria B 100001-${100000 + N}.`);
if (process.argv[3]) console.log(`Nadpisanie w pamięci: ${process.argv[3]}`);
console.log('Komórka: średnia serii A i B [cel] (odchyłka p.p., gdy poza celem); rozrzut = największa różnica A i B.');
let total = 0;
for (const [id, desc, att, def, opts, goal] of SETS) {
  const a = series(att, def, opts, N, 1);
  const b = series(att, def, opts, N, 100001);
  let dev = 0; let spread = 0;
  const cells = [];
  for (const [k, name] of COLS) {
    const v = (a[k] + b[k]) / 2;
    spread = Math.max(spread, Math.abs(a[k] - b[k]));
    const g = goal[k];
    const d = g ? miss(v, g) : 0;
    dev += d;
    cells.push(`${name} ${v.toFixed(1)}${g ? ` [${g[0]}-${g[1]}]` : ''}${d > 0 ? ` (${d.toFixed(1)})` : ''}`);
  }
  total += dev;
  console.log(`\n${id} (${desc}): odchyłka ${dev.toFixed(1)} p.p., rozrzut do ${spread.toFixed(1)} p.p.`);
  console.log(`  ${cells.join('; ')}`);
}
for (const [id, desc, opts] of RUC_PAIRS) {
  const g = [0, 1].map((k) => series(ruc(16), two(), opts, N, 1 + k * 100000).wolny - series(ruc(6), two(), opts, N, 1 + k * 100000).wolny);
  const v = (g[0] + g[1]) / 2;
  const d = miss(v, RUC_GAIN);
  total += d;
  console.log(`\n${id} (${desc}): różnica „wolny” ${v.toFixed(1)} p.p. [${RUC_GAIN[0]}-${RUC_GAIN[1]}]${d > 0 ? ` (${d.toFixed(1)})` : ''}, serie ${g.map((x) => x.toFixed(1)).join(' i ')}`);
}
console.log(`\nOdchyłka łączna: ${total.toFixed(1)} p.p.`);
