// Krok M3 (docs/plan-krok-m3.md): serie gry 2 na 2 i scenariusze do podglądu 2D.
// Liczy serie runTwoVsTwo (src/engine/actions/play2v2.js) dla zestawów profili, wypisuje tabele odsetków wyników,
// celności podań, przechwytów, przyjęć, wybiegów i asekuracji, kontrolowane podania (jedno podanie w ustawieniu
// scenariusza, z rozrzutem startu) i zapisuje kilka akcji do tools/gra-m3-scenariusze.json (czyta go podgląd
// tools/podglad-ruchu.html). Format jak M2 (tools/pojedynki-m2.mjs) z dodatkami M3:
//   { version: 3, pitch: { w: 105, h: 68 }, dt: 0.2, scenarios: [ { id, title, desc,
//     players: [ { id, label, color, frames: [ [t, x, y, v, face], ... ] } ], targets: [],
//     ball: [ [t, x, y, z], ... ] (z: wysokość piłki w m; stare pliki z klatkami [t, x, y] dalej poprawne),
//     events: [ [t, "typ", "tekst"], ... ], passes: [ [t0, x0, y0, t1, x1, y1, "rodzaj"], ... ] } ] }
// Typy zdarzeń M3: podanie, przechwyt, przyjecie, zle-przyjecie, podaj-i-biegnij oraz z M2: odbior, wybicie, faul,
// doskok, dystans, drybling, aut, pole, czas. Rodzaje podań: krotkie, dlugie, prostopadle, gora.
// Scenariusze: dla każdego opisu pierwsze ziarno 1, 2, 3, ..., którego przebieg pokazuje opisane zdarzenie (wybór
// przykładu do obejrzenia; silnik liczy każdą akcję tak samo, bez wiedzy o wyniku).
// Uruchomienie: node tools/gra-m3.mjs [liczba akcji na zestaw, domyślnie 1000]. Nie jest częścią npm test.
// Gra bez zmian: play2v2.js nie jest używany w meczu.
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { ACT } from '../src/engine/actions/config.js';
import { runTwoVsTwo } from '../src/engine/actions/play2v2.js';

const DT = ACT.step;
const OUT = new URL('./gra-m3-scenariusze.json', import.meta.url);
const N = Math.max(1, Math.floor(Number(process.argv[2]) || 1000));
const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI WIZ RUC SKO'.split(' ');

/** Zawodnik z atrybutami base (domyślnie wszystkie 10) i zmianami attr; extra: cond, fatigue, pozycja. */
const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });
const two = (a = {}, b = a) => [pl(a), pl(b)];
const POD = (v) => ({ POD: v, WIZ: v });

/** Zestawy do serii: [id, opis, atakujący, obrońcy, opcje]. */
const SETS = [
  ['rowni-10', 'Wszyscy z atrybutami 10, asekuracja strefą', two(), two(), {}],
  ['rowni-12', 'Wszyscy 12 (mediana Ekstraklasy)', [pl({}, {}, 12), pl({}, {}, 12)], [pl({}, {}, 12), pl({}, {}, 12)], {}],
  ['pod-18', 'Podający POD i WIZ 18 (obaj atakujący)', two(POD(18)), two(), {}],
  ['pod-8', 'Podający POD i WIZ 8 (obaj atakujący)', two(POD(8)), two(), {}],
  ['ust-18', 'Obrońcy UST i DEC 18', two(), two({ UST: 18, DEC: 18 }), {}],
  ['ust-6', 'Obrońcy UST i DEC 6', two(), two({ UST: 6, DEC: 6 }), {}],
  ['tec-5', 'Atakujący z techniką 5', two({ TEC: 5 }), two(), {}],
  ['ruc-16-czl', 'Partner RUC 16, krycie człowieka', [pl(), pl({ RUC: 16 })], two(), { marking: 'man' }],
  ['ruc-6-czl', 'Partner RUC 6, krycie człowieka', [pl(), pl({ RUC: 6 })], two(), { marking: 'man' }],
  ['krycie-czl', 'Krycie człowieka (bez asekuracji)', two(), two(), { marking: 'man' }],
  ['szybcy', 'Atakujący SZY 16', two({ SZY: 16 }), two(), {}],
  ['deszcz', 'Wszyscy 10, deszcz', two(), two(), { weather: 'deszcz' }],
];

const pct = (a, b) => (b > 0 ? ((100 * a) / b).toFixed(1) : '-');

/** Seria n akcji od ziarna s0, bez klatek. */
function series(att, def, opts, n, s0) {
  const c = { strzal: 0, przechwyt: 0, odbior: 0, aut: 0, faul: 0, czas: 0 };
  const P = { s: 0, sOk: 0, l: 0, lOk: 0, int: 0, all: 0, loft: 0, loftOk: 0 };
  let recv = 0; let bad = 0; let pm = 0; let pmOk = 0; let free = 0; let off = 0; let eng = 0; let jo = 0; let tk = 0;
  let fl = 0; let sw = 0;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const r = runTwoVsTwo(att, def, { ...opts, record: false }, s0 + i);
    c[r.outcome]++;
    const st = r.stats;
    for (const p of st.passes) {
      P.all++;
      if (p.result === 'przechwyt') P.int++;
      if (p.long) { P.l++; if (p.result === 'ok') P.lOk++; } else { P.s++; if (p.result === 'ok') P.sOk++; }
      if (p.kind === 'loft') { P.loft++; if (p.result === 'ok') P.loftOk++; }
    }
    recv += st.recv; bad += st.recvBad; pm += st.passMove; pmOk += st.passMoveOk;
    free += st.freeT.a1 + st.freeT.a2; off += st.offT.a1 + st.offT.a2;
    eng += st.defDecisions.engage; jo += st.defDecisions.jockey; tk += st.tackles.length; fl += st.fouls.length;
    sw += st.roleSwitch;
  }
  const ms = (performance.now() - t0) / n;
  return { c, P, n, recv, bad, pm, pmOk, free, off, eng, jo, tk, fl, sw, ms };
}

console.log(`Gra 2 na 2 (krok M3): ${N} akcji na zestaw, ziarna 1-${N} (seria A) i 100001-${100000 + N} (seria B).`);
console.log('Wyniki w % akcji (strzał = pozycja strzelecka, tylko zapis); celność = podania przejęte przez atakujących;');
console.log('krótkie: po ziemi do 25 m (z prostopadłymi), długie: ponad 25 m albo górą [cele SZAC: 80-88 % i 50-65 %];');
console.log('przechw. = % podań, których pierwszy dotknął obrońca; złe prz. = % kontaktów atakującego z podaniem bez');
console.log('opanowania; pib = podaj i biegnij na akcję (udane podanie zwrotne); wolny = % czasu partnera nosiciela bez rywala');
console.log('w 5 m i z bezpieczną linią; doskok = % decyzji naciskającego „doskok” wobec „dystans”.');
const head = ['zestaw', 'strzał', 'przech.', 'odbiór', 'aut', 'faul', 'czas', 'pod./ak.', 'krótkie', 'krótkieB', 'długie',
  'długieB', 'górą', 'przechw.', 'złe prz.', 'pib (udane)', 'wolny', 'doskok', 'odb./ak.', 'zmiana ról', 'ms/ak.'];
const rows = [];
let totalMs = 0;
for (const [id, , att, def, opts] of SETS) {
  const a = series(att, def, opts, N, 1);
  const b = series(att, def, opts, N, 100001);
  totalMs += a.ms;
  rows.push([
    id, pct(a.c.strzal, a.n), pct(a.c.przechwyt, a.n), pct(a.c.odbior, a.n), pct(a.c.aut, a.n), pct(a.c.faul, a.n),
    pct(a.c.czas, a.n), (a.P.all / a.n).toFixed(2), pct(a.P.sOk, a.P.s), pct(b.P.sOk, b.P.s), pct(a.P.lOk, a.P.l),
    pct(b.P.lOk, b.P.l), pct(a.P.loftOk, a.P.loft), pct(a.P.int, a.P.all), pct(a.bad, a.recv + a.bad),
    `${(a.pm / a.n).toFixed(2)} (${(a.pmOk / a.n).toFixed(2)})`, pct(a.free, a.off), pct(a.eng, a.eng + a.jo),
    (a.tk / a.n).toFixed(2), (a.sw / a.n).toFixed(2), a.ms.toFixed(2),
  ]);
}
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const line = (r) => r.map((v, i) => String(v).padStart(w[i])).join(' ');
console.log(line(head));
for (const r of rows) console.log(line(r));
console.log('Opisy zestawów:');
for (const [id, desc] of SETS) console.log(`  ${id.padEnd(12)} ${desc}`);
console.log(`Średnio ${(totalMs / SETS.length).toFixed(2)} ms na akcję (seria A, bez klatek).`);

// ---- Kontrolowane podania: jedno podanie w ustawieniu (podający x 40, odbiorca 15 albo 30 m dalej, obrońca przy linii
// podania w połowie drogi, drugi obrońca daleko), rozrzut startu +-2 m i +-1,5 m dla każdego zawodnika. ----
function passTest({ len = 15, lat = 1.5, kind = 'feet', pas = {}, rec = {}, def = {}, n = N }) {
  const r = { ok: 0, przechwyt: 0, 'zle-przyjecie': 0, aut: 0 };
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
  return [pct(r.ok, k), pct(r.przechwyt, k), pct(r['zle-przyjecie'], k), pct(r.aut, k)];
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
console.log(`\nKontrolowane podania (${N} prób na wiersz): celność / przechwyt / złe przyjęcie / aut w %.`);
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
/** Podanie zwrotne po „podaj i biegnij”: podający biegł i dostał piłkę z powrotem. */
const oneTwo = (r) => r.stats.passes.some((p, i) => p.pm && r.stats.passes.slice(i + 1).some((q) => q.to === p.from && q.result === 'ok'));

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
  const { seed, r } = firstSeed(sc.att, sc.def, sc.opts ?? {}, sc.pred);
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
