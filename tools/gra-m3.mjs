// Krok M3 (docs/plan-krok-m3.md): serie gry 2 na 2 i scenariusze do podglądu 2D.
// Liczy serie runTwoVsTwo (src/engine/actions/play2v2.js) dla zestawów z tabeli celów znawcy, wypisuje odsetki wyników,
// celność podań, złe przyjęcia, jeden-dwa i „wolny” partner (dwie serie ziaren i rozrzut), kontrolowane podania (jedno podanie w ustawieniu
// scenariusza, z rozrzutem startu) i zapisuje kilka akcji do tools/gra-m3-scenariusze.json (czyta go podgląd
// tools/podglad-ruchu.html). Format jak M2 (tools/pojedynki-m2.mjs) z dodatkami M3:
//   { version: 3, pitch: { w: 105, h: 68 }, dt: 0.2, scenarios: [ { id, title, desc,
//     players: [ { id, label, color, frames: [ [t, x, y, v, face], ... ] } ], targets: [],
//     ball: [ [t, x, y, z], ... ] (z: wysokość piłki w m; stare pliki z klatkami [t, x, y] dalej poprawne),
//     events: [ [t, "typ", "tekst"], ... ], passes: [ [t0, x0, y0, t1, x1, y1, "rodzaj"], ... ] } ] }
// Typy zdarzeń M3: podanie, przechwyt, tracenie (obrońca trąca podanie albo piłkę, piłka luźna), przyjecie,
// zle-przyjecie, podaj-i-biegnij oraz z M2: odbior, wybicie, faul,
// doskok, dystans, drybling, aut, pole, czas. Rodzaje podań: krotkie, dlugie, prostopadle, gora.
// Scenariusze: dla każdego opisu pierwsze ziarno 1, 2, 3, ..., którego przebieg pokazuje opisane zdarzenie (wybór
// przykładu do obejrzenia; silnik liczy każdą akcję tak samo, bez wiedzy o wyniku).
// Uruchomienie: node tools/gra-m3.mjs [liczba akcji na zestaw, domyślnie 3000]. Nie jest częścią npm test.
// Zestawy, cele i miary: tools/gra-m3-miary.mjs (te same w tools/gra-m3-kalibracja.mjs).
// Gra bez zmian: play2v2.js nie jest używany w meczu.
import fs from 'node:fs';
import { ACT } from '../src/engine/actions/config.js';
import { runTwoVsTwo } from '../src/engine/actions/play2v2.js';
import { pl, SETS, COLS, RUC_PAIRS, RUC_GAIN, ruc, series } from './gra-m3-miary.mjs';

const DT = ACT.step;
const OUT = new URL('./gra-m3-scenariusze.json', import.meta.url);
const N = Math.max(1, Math.floor(Number(process.argv[2]) || 3000));
const two = (a = {}, b = a) => [pl(a), pl(b)];
const POD = (v) => ({ POD: v, WIZ: v });
const pct = (a, b) => (b > 0 ? ((100 * a) / b).toFixed(1) : '-');

console.log(`Gra 2 na 2 (krok M3): ${N} akcji na zestaw, ziarna 1-${N} (seria A) i 100001-${100000 + N} (seria B).`);
console.log('W komórce: wartość serii A ± różnica serii B (rozrzut). Zestawy i cele [SZAC]: docs/przeglad-znawca-m3.md.');
for (const [, name, desc] of COLS) console.log(`  ${name.padEnd(9)} ${desc}`);
const head = ['zestaw', ...COLS.map((c) => c[1]), 'pod./ak.', 'ms/ak.'];
const rows = [];
const cell = (a, b) => (Number.isFinite(a) ? `${a.toFixed(1)}±${Math.abs(a - b).toFixed(1)}` : '-');
for (const [id, , att, def, opts] of SETS) {
  const a = series(att, def, opts, N, 1);
  const b = series(att, def, opts, N, 100001);
  rows.push([id, ...COLS.map(([k]) => cell(a[k], b[k])), a.podania.toFixed(2), a.ms.toFixed(2)]);
}
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const line = (r) => r.map((v, i) => String(v).padStart(w[i])).join(' ');
console.log(line(head));
for (const r of rows) console.log(line(r));
console.log('Opisy zestawów:');
for (const [id, desc] of SETS) console.log(`  ${id.padEnd(11)} ${desc}`);
console.log(`
RUC partnerów 16 kontra 6 (cel: +${RUC_GAIN[0]}-${RUC_GAIN[1]} p.p. „wolny”), seria A:`);
for (const [id, desc, opts] of RUC_PAIRS) {
  const hi = series(ruc(16), two(), opts, N, 1);
  const lo = series(ruc(6), two(), opts, N, 1);
  console.log(`  ${id.padEnd(13)} ${desc}: wolny ${hi.wolny.toFixed(1)} wobec ${lo.wolny.toFixed(1)} (${(hi.wolny - lo.wolny).toFixed(1)} p.p.), jeden-dwa ${hi.jedendwa.toFixed(1)} wobec ${lo.jedendwa.toFixed(1)}`);
}

// ---- Kontrolowane podania: jedno podanie w ustawieniu (podający x 40, odbiorca 15 albo 30 m dalej, obrońca przy linii
// podania w połowie drogi, drugi obrońca daleko), rozrzut startu +-2 m i +-1,5 m dla każdego zawodnika. ----
function passTest({ len = 15, lat = 1.5, kind = 'feet', pas = {}, rec = {}, def = {}, n = N }) {
  const r = { ok: 0, przechwyt: 0, tracenie: 0, 'zle-przyjecie': 0, aut: 0 };
  let k = 0;
  for (let s = 1; s <= n; s++) {
    const q = runTwoVsTwo(
      [pl(pas, { x: 40, y: 34, face: 0, v: 0 }), pl(rec, { x: 40 + len, y: 34, face: Math.PI, v: 0 })],
      [pl(def, { x: 40 + len / 2, y: 34 + lat, face: -Math.PI / 2, v: 0 }), pl({}, { x: 10, y: 5, face: 0, v: 0 })],
      { record: false, forcePass: kind, endAfterPass: true, startJitter: true }, s);
    const p = q.stats.passes[0];
    if (!p) continue;
    k++;
    if (Object.hasOwn(r, p.result)) r[p.result]++;
  }
  return [pct(r.ok, k), pct(r.przechwyt, k), pct(r.tracenie, k), pct(r['zle-przyjecie'], k), pct(r.aut, k)];
}
const CT = [
  ['krótkie 15 m przez linię obrońcy (1,5 m)', { len: 15, lat: 1.5 }],
  ['krótkie 15 m obok obrońcy (6 m)', { len: 15, lat: 6 }],
  ['  podający POD/WIZ 18', { len: 15, lat: 1.5, pas: POD(18) }],
  ['  podający POD/WIZ 8', { len: 15, lat: 1.5, pas: POD(8) }],
  ['  obrońca UST/DEC 18', { len: 15, lat: 1.5, def: { UST: 18, DEC: 18 } }],
  ['  obrońca UST/DEC 6', { len: 15, lat: 1.5, def: { UST: 6, DEC: 6 } }],
  ['  odbiorca TEC 4', { len: 15, lat: 6, rec: { TEC: 4 } }],
  ['  odbiorca TEC 16', { len: 15, lat: 6, rec: { TEC: 16 } }],
  ['długie 30 m po ziemi obok obrońcy (6 m)', { len: 30, lat: 6 }],
  ['długie 30 m górą nad obrońcą (0,5 m)', { len: 30, lat: 0.5, kind: 'loft' }],
  ['długie 30 m po ziemi przez obrońcę (0,5 m)', { len: 30, lat: 0.5 }],
];
console.log(`\nKontrolowane podania (${N} prób na wiersz): celność / przechwyt / trącenie / złe przyjęcie / aut w %.`);
for (const [lab, o] of CT) console.log(`  ${lab.padEnd(44)} ${passTest(o).join(' / ')}`);

// ---- Scenariusze do podglądu ----
const COL = { a1: '#e33', a2: '#f90', d1: '#36c', d2: '#3aa' };

/** Pierwsze ziarno 1..maxSeed, którego akcja spełnia warunek; zwraca wynik z klatkami. */
function firstSeed(att, def, opts, pred, maxSeed = 3000) {
  for (let s = 1; s <= maxSeed; s++) {
    const r = runTwoVsTwo(att, def, { ...opts, record: false }, s);
    if (pred(r)) return { seed: s, r: runTwoVsTwo(att, def, { ...opts, record: true }, s) };
  }
  return { seed: 1, r: runTwoVsTwo(att, def, { ...opts, record: true }, 1) };
}
const has = (r, type) => r.events.some((e) => e[1] === type);
/** Jeden-dwa po „podaj i biegnij” (jedna definicja: pole oneTwo rekordu podania z play2v2.js). */
const oneTwo = (r) => r.stats.oneTwo > 0 && r.stats.passes.some((p) => p.pm && p.oneTwo);

const SC = [
  {
    id: 'podanie-i-strzal', title: 'Podanie po ziemi, przyjęcie i pozycja strzelecka',
    desc: 'Wszyscy z atrybutami 10. Nosiciel prowadzi piłkę, partner szuka wolnego miejsca; krótkie podanie, czyste przyjęcie i wyjście na pozycję strzelecką.',
    att: two(), def: two(), labels: ['Napastnik 10', 'Partner 10', 'Obrońca 10', 'Obrońca 10'],
    pred: (r) => r.outcome === 'strzal' && r.stats.passes.some((p) => p.result === 'ok' && !p.long),
  },
  {
    id: 'podaj-i-biegnij', title: 'Podaj i biegnij: podanie zwrotne',
    desc: 'Podający (RUC 16) po podaniu wbiega w wolne miejsce przed sobą i dostaje piłkę z powrotem (jeden-dwa).',
    att: [pl({ RUC: 16 }), pl({ RUC: 16 })], def: two(), labels: ['Napastnik RUC 16', 'Partner RUC 16', 'Obrońca 10', 'Obrońca 10'],
    pred: (r) => oneTwo(r),
  },
  {
    id: 'przechwyt-na-linii', title: 'Przechwyt podania na linii obrońcy',
    desc: 'Obrońcy z dobrym ustawianiem się (UST 16). Podanie przechodzi blisko obrońcy, który szybciej odczytuje tor i przecina go.',
    att: two(), def: two({ UST: 16, DEC: 14 }), labels: ['Napastnik 10', 'Partner 10', 'Obrońca UST 16', 'Obrońca UST 16'],
    pred: (r) => r.outcome === 'przechwyt',
  },
  {
    id: 'gora-nad-obronca', title: 'Podanie górą nad obrońcą',
    desc: 'Linia po ziemi zamknięta, więc podający (POD/WIZ 15) gra górą; piłka leci nad obrońcą (wysokość w klatkach piłki), partner przyjmuje ją po koźle.',
    att: two(POD(15)), def: two(), labels: ['Napastnik POD 15', 'Partner POD 15', 'Obrońca 10', 'Obrońca 10'],
    pred: (r) => r.stats.passes.some((p) => p.kind === 'loft' && p.result === 'ok'),
  },
  {
    id: 'prostopadle', title: 'Podanie prostopadłe na wolne pole',
    desc: 'Partner wybiega do przodu, podanie trafia w wolne miejsce przed nim (siła dobrana tak, żeby zdążył), przyjęcie w biegu.',
    att: two({ RUC: 14, WIZ: 14 }), def: two(), labels: ['Napastnik WIZ 14', 'Partner RUC 14', 'Obrońca 10', 'Obrońca 10'],
    pred: (r) => r.stats.passes.some((p) => p.kind === 'space' && p.result === 'ok') && r.outcome === 'strzal',
  },
  {
    id: 'zle-przyjecie', title: 'Złe przyjęcie słabego technika',
    desc: 'Atakujący z techniką 5: mocne podanie odskakuje od nogi, luźną piłkę przejmuje obrońca.',
    att: two({ TEC: 5 }), def: two(), labels: ['Napastnik TEC 5', 'Partner TEC 5', 'Obrońca 10', 'Obrońca 10'],
    pred: (r) => has(r, 'zle-przyjecie') && r.outcome === 'odbior',
  },
  {
    id: 'krycie-czlowieka', title: 'Krycie człowieka: partner z dobrym RUC uwalnia się',
    desc: 'Drugi obrońca kryje partnera (tryb „człowiek”) i widzi go z opóźnieniem zależnym od RUC rywala i swojego UST; partner RUC 17 odrywa się i dostaje podanie.',
    att: [pl(), pl({ RUC: 17 })], def: two(), opts: { marking: 'man' }, labels: ['Napastnik 10', 'Partner RUC 17', 'Obrońca 10', 'Kryjący 10'],
    pred: (r) => r.stats.passes.some((p) => p.to === 'a2' && p.result === 'ok'),
  },
  {
    id: 'asekuracja-odbior', title: 'Asekuracja: naciskający doskakuje i odbiera',
    desc: 'Drugi obrońca asekuruje za naciskającym (strefa), więc naciskający śmielej doskakuje i odbiera piłkę (odbiór z pojedynku M2).',
    att: two(), def: two({ ODB: 14 }), labels: ['Napastnik 10', 'Partner 10', 'Obrońca ODB 14', 'Asekurujący ODB 14'],
    pred: (r) => r.outcome === 'odbior' && r.stats.tackles.some((t) => t.win && t.clean && t.cover > 0.5),
  },
  {
    id: 'faul-2na2', title: 'Faul przy odbiorze w 2 na 2',
    desc: 'Agresywny obrońca (AGR 16) wchodzi w nosiciela piłki: faul (rekord dla sędziego w stats.fouls).',
    att: two(), def: two({ AGR: 16 }), labels: ['Napastnik 10', 'Partner 10', 'Obrońca AGR 16', 'Obrońca AGR 16'],
    pred: (r) => r.outcome === 'faul',
  },
];

const scenarios = [];
for (const sc of SC) {
  // Etykiety zawodników trafiają do silnika, więc teksty zdarzeń mówią „Napastnik 10 podaje…”, a nie „a1 podaje…”.
  const att = sc.att.map((p, i) => ({ ...p, label: sc.labels[i] }));
  const def = sc.def.map((p, i) => ({ ...p, label: sc.labels[2 + i] }));
  const { seed, r } = firstSeed(att, def, sc.opts ?? {}, sc.pred);
  const ids = ['a1', 'a2', 'd1', 'd2'];
  scenarios.push({
    id: sc.id, title: sc.title, desc: `${sc.desc} Wynik: ${r.outcome} (ziarno ${seed}).`,
    players: ids.map((id, i) => ({ id, label: sc.labels[i], color: COL[id], frames: r.frames[id] })),
    targets: [],
    ball: r.ball,
    events: r.events,
    passes: r.passes,
    // Rekordy fauli dla sędziego (krok D); podgląd ich nie czyta.
    fouls: r.stats.fouls,
  });
  const nf = r.frames.a1.length;
  const same = ids.every((id) => r.frames[id].length === nf) && r.ball.length === nf;
  console.log(`  ${sc.id.padEnd(20)} ziarno ${String(seed).padStart(4)}, wynik ${r.outcome.padEnd(9)} ${r.events.length} zdarzeń, ${r.passes.length} podań, ${nf} klatek${same ? '' : ' BŁĄD: różna liczba klatek'}`);
}
fs.writeFileSync(OUT, `${JSON.stringify({ version: 3, pitch: { w: 105, h: 68 }, dt: DT, scenarios })}\n`);
console.log(`Zapisano ${OUT.pathname.split('/').slice(-2).join('/')}: ${scenarios.length} scenariuszy`);
