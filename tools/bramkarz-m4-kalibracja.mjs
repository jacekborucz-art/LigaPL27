// Krok M4, kalibracja bramkarza: miary z serii runKeeperScene (src/engine/actions/keeper.js) dla profili z tabeli
// celów znawcy futbolu i trenera bramkarzy (docs/przeglad-znawca-m4.md), dwie serie ziaren na profil, rozrzut między
// seriami i odchyłka od celu (wzorem tools/gra-m3-kalibracja.mjs). Bez zapisu plików. Gra bez zmian (keeper.js nie jest
// używany w meczu).
// Uruchomienie: node tools/bramkarz-m4-kalibracja.mjs [prób na serię, domyślnie 3000] [nadpisanie JSON]
// Nadpisanie (tylko w pamięci, do prób bez zmiany config.js):
//   '{"keeper":{"rBody":0.95},"goal":{"postRest":0.4},"shot":{"sdDeg":2.8}}' albo krótko '{"rBody":0.95}' (= ACT.keeper).
// Miary (w %):
//   obrony    obrony celnych strzałów w mieszance meczowej (shots.js sampleShot, strzelcy 10 z rozrzutem),
//   6-11, 11-18, 18-30   to samo w przedziałach odległości,
//   1na1      obrony celnych strzałów w sam na sam (napastnik 10 z 31-39 m, start rozrzucony),
//   zlap      złapania w % dotkniętych piłek (mieszanka),
//   przed     odbicia przed siebie w % dotkniętych piłek (mieszanka),
//   bledy     błędy bramkarza na 100 łatwych strzałów (17 m w środek nisko, 22 m/s, sucho; seria x4).
// Wyjście w sam na sam (bez celu, kontrola planu docs/plan-bramkarz-wyjscie.md, średnia serii A i B): głębokość
// bramkarza przy strzale (m od linii) i odsetek strzałów przy bramkarzu bliżej linii niż 5 m, odstęp bramkarz-piłka
// przy strzale, odległość piłki od linii w chwili decyzji wyjścia (stats.ooGo) i odsetek lobów.
// Odchyłka: suma po miarach odległości od przedziału celu (0 w przedziale), w punktach procentowych (błędy w setnych
// częściach procentu x 10, żeby ważyły podobnie), osobno na profil i łącznie.
import { ACT } from '../src/engine/actions/config.js';
import { runKeeperScene } from '../src/engine/actions/keeper.js';
import { sampleShot } from '../src/engine/actions/shots.js';
import { Rng } from '../src/core/rng.js';

const N = Math.max(1, Math.floor(Number(process.argv[2]) || 3000));
if (process.argv[3]) {
  const o = JSON.parse(process.argv[3]);
  if (o.keeper || o.goal || o.shot) {
    Object.assign(ACT.keeper, o.keeper ?? {});
    const { shot, ...g } = o.goal ?? {};
    Object.assign(ACT.goal, g);
    Object.assign(ACT.goal.shot, o.shot ?? shot ?? {});
  } else Object.assign(ACT.keeper, o);
}

const all = (v) => ({ REF: v, CHW: v, UST: v, WYJ: v, JNJ: v, ZWI: v, SKO: v, OPA: v, DEC: v });
/** Profile i cele [SZAC] z docs/przeglad-znawca-m4.md (III liga: atrybuty ok. 5-7, tu 5,5). */
const PROFILES = [
  ['przeciętny (10)', all(10), { obrony: [68, 72], b0: [52, 60], b1: [70, 76], b2: [88, 92], oo: [40, 45], zlap: [60, 66], przed: [8, 12], bledy: [0.2, 0.4] }],
  ['świetny (16)', all(16), { obrony: [75, 79], b0: [60, 68], b1: [77, 82], b2: [92, 95], oo: [48, 54], zlap: [68, 74], przed: [4, 6], bledy: [0.05, 0.1] }],
  ['słaby (6)', all(6), { obrony: [63, 67], b0: [45, 52], b1: [64, 70], b2: [85, 89], oo: [33, 38], zlap: [52, 58], przed: [15, 20], bledy: [0.6, 1.0] }],
  ['III liga (5,5)', all(5.5), { obrony: [60, 66], b0: [42, 50], b1: [62, 68], b2: [83, 88], oo: [30, 36], zlap: [50, 56], przed: [16, 22], bledy: [1.0, 1.5] }],
];
const COLS = [['obrony', 'obrony'], ['b0', '6-11'], ['b1', '11-18'], ['b2', '18-30'], ['oo', '1na1'], ['zlap', 'zlap'], ['przed', 'przed'], ['bledy', 'bledy']];
const pct = (a, b) => (b > 0 ? (100 * a) / b : 0);
/** Odległość od przedziału celu (0 w przedziale). */
const miss = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);

/** Miary profilu z serii ziaren s0 + 1 .. s0 + n. */
function measure(attr, n, s0) {
  let on = 0; let sv = 0; let touched = 0; let caught = 0; let front = 0;
  const B = [[0, 0], [0, 0], [0, 0]];
  for (let s = s0 + 1; s <= s0 + n; s++) {
    const p = sampleShot(new Rng(s * 7919 + 13), { attr: {} });
    const r = runKeeperScene({ shot: { x: p.x, y: p.y, ty: p.ty, tz: p.tz, speed: p.speed }, keeper: { attr }, record: false }, s);
    if (r.touched) { touched++; if (r.save === 'catch') caught++; if (r.save === 'front') front++; }
    if (!r.onTarget) continue;
    on++; B[p.band][0]++;
    if (r.saved) { sv++; B[p.band][1]++; }
  }
  let ooOn = 0; let ooSv = 0;
  const ex = { dep: 0, d5: 0, gap: 0, go: 0, nGo: 0, chip: 0 };
  for (let s = s0 + 1; s <= s0 + n; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, record: false }, s);
    if (r.onTarget) { ooOn++; if (r.saved) ooSv++; }
    ex.dep += r.stats.depthAtShot; if (r.stats.depthAtShot < 5) ex.d5++;
    ex.gap += r.stats.gapAtShot ?? 0; if (r.stats.chip) ex.chip++;
    if (r.stats.ooGo) { ex.go += r.stats.ooGo.bu; ex.nGo++; }
  }
  let err = 0;
  const ne = 4 * n;
  for (let s = s0 + 1; s <= s0 + ne; s++) {
    const r = runKeeperScene({ shot: { x: 88, y: 34, zone: 'srodek-nisko', speed: 22 }, keeper: { attr }, record: false }, s);
    if (r.save === 'blad') err++;
  }
  return {
    obrony: pct(sv, on), b0: pct(B[0][1], B[0][0]), b1: pct(B[1][1], B[1][0]), b2: pct(B[2][1], B[2][0]),
    oo: pct(ooSv, ooOn), zlap: pct(caught, touched), przed: pct(front, touched), bledy: pct(err, ne),
    exit: { dep: ex.dep / n, d5: pct(ex.d5, n), gap: ex.gap / n, go: ex.nGo ? ex.go / ex.nGo : NaN, chip: pct(ex.chip, n) },
  };
}

console.log(`Kalibracja bramkarza (krok M4): ${N} prób na serię, seria A ziarna 1-${N}, seria B 100001-${100000 + N}.`);
if (process.argv[3]) console.log(`Nadpisanie w pamięci: ${process.argv[3]}`);
console.log('Komórka: średnia serii A i B [cel] (odchyłka, gdy poza celem); rozrzut = największa różnica A i B (p.p.).');
let total = 0;
const rows = [];
for (const [name, attr, goal] of PROFILES) {
  const a = measure(attr, N, 0);
  const b = measure(attr, N, 100000);
  let dev = 0; let spread = 0;
  const cells = [];
  for (const [k, label] of COLS) {
    const v = (a[k] + b[k]) / 2;
    spread = Math.max(spread, Math.abs(a[k] - b[k]));
    const d = miss(v, goal[k]) * (k === 'bledy' ? 10 : 1);
    dev += d;
    const dig = k === 'bledy' ? 2 : 1;
    cells.push(`${label} ${v.toFixed(dig)} [${goal[k][0]}-${goal[k][1]}]${d > 0 ? ` (${d.toFixed(1)})` : ''}`);
  }
  total += dev;
  rows.push([name, a.obrony, b.obrony]);
  console.log(`\n${name}: odchyłka ${dev.toFixed(1)}, rozrzut do ${spread.toFixed(1)} p.p.`);
  console.log(`  ${cells.join(', ')}`);
  const e = (k) => (a.exit[k] + b.exit[k]) / 2;
  console.log(`  wyjście 1na1: głębokość przy strzale ${e('dep').toFixed(2)} m (bliżej linii niż 5 m: ${e('d5').toFixed(1)} %), odstęp od piłki ${e('gap').toFixed(2)} m, decyzja wyjścia przy piłce ${e('go').toFixed(1)} m, loby ${e('chip').toFixed(1)} %`);
}
const avg = rows.find((r) => r[0].startsWith('przeciętny'));
const top = rows.find((r) => r[0].startsWith('świetny'));
const weak = rows.find((r) => r[0].startsWith('słaby'));
const gap = ((top[1] + top[2]) - (weak[1] + weak[2])) / 2;
console.log(`\nRozstęp świetny - słaby: ${gap.toFixed(1)} p.p. [cel ok. 8-10]; przeciętny ${((avg[1] + avg[2]) / 2).toFixed(1)} %.`);
console.log(`Odchyłka łączna: ${total.toFixed(1)}`);
