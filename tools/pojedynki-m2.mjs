// Krok M2 (docs/plan-krok-m2.md): serie pojedynków 1 na 1 i scenariusze do podglądu 2D.
// Liczy serie runDuel (src/engine/actions/duel.js) dla par profili i wypisuje tabele odsetków wyników, potem zapisuje
// kilka pojedynków do tools/pojedynki-m2-scenariusze.json (czyta go podgląd tools/podglad-ruchu.html). Format jak M1
// (tools/ruch-m1.mjs) z dodatkiem piłki i zdarzeń:
//   { version: 2, pitch: { w: 105, h: 68 }, dt: 0.2, scenarios: [ { id, title, desc,
//     players: [ { id, label, color, frames: [ [t, x, y, v, face], ... ] } ], targets: [ [x, y], ... ],
//     ball: [ [t, x, y], ... ], events: [ [t, "typ", "tekst"], ... ] } ] }
// Zawodnicy i piłka jednego scenariusza mają tyle samo klatek co 0,2 s. Typy zdarzeń: odbior, wybicie, miniecie, faul,
// doskok, dystans, drybling.
// Scenariusze do podglądu: dla każdego opisu bierzemy pierwsze ziarno 1, 2, 3, ..., którego przebieg pokazuje opisane
// zdarzenie (wybór przykładu do obejrzenia, silnik liczy każdy pojedynek tak samo, bez wiedzy o wyniku).
// Uruchomienie: node tools/pojedynki-m2.mjs [liczba pojedynków na parę, domyślnie 1000]. Nie jest częścią npm test.
// Gra bez zmian: duel.js nie jest używany w meczu.
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { ACT } from '../src/engine/actions/config.js';
import { runDuel } from '../src/engine/actions/duel.js';

const DT = ACT.step;
const OUT = new URL('./pojedynki-m2-scenariusze.json', import.meta.url);
const N = Math.max(1, Math.floor(Number(process.argv[2]) || 1000));
const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI'.split(' ');

/** Zawodnik z atrybutami base (domyślnie wszystkie 10) i zmianami attr; extra: cond, fatigue, pozycja. */
const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });

/** Pary profili do serii: [id, opis, napastnik, obrońca, opcje]. */
const PAIRS = [
  ['rowni-10', 'Równi, wszystkie atrybuty 10', pl(), pl(), {}],
  ['rowni-12', 'Równi, wszystkie 12 (mediana Ekstraklasy)', pl({}, {}, 12), pl({}, {}, 12), {}],
  ['odb18-dry8', 'Obrońca ODB 18 na dryblera DRY 8', pl({ DRY: 8 }), pl({ ODB: 18 }), {}],
  ['dry18-odb8', 'Odwrotnie: DRY 18 na ODB 8', pl({ DRY: 18 }), pl({ ODB: 8 }), {}],
  ['szybki-wolny', 'Szybki skrzydłowy SZY 18 na wolnego ŚO SZY 7', pl({ SZY: 18, DRY: 13, ZWI: 13 }), pl({ SZY: 7, ODB: 13, SIL: 14 }), {}],
  ['obr-szybki', 'Napastnik 10 na szybkiego obrońcę SZY 16', pl(), pl({ SZY: 16 }), {}],
  ['obr-wolny', 'Napastnik 10 na wolnego obrońcę SZY 6', pl(), pl({ SZY: 6 }), {}],
  ['zmeczony', 'Obrońca zmęczony (zmęczenie 0,8, kondycja 60)', pl(), pl({}, { fatigue: 0.8, cond: 60 }), {}],
  ['zm-kondycja', 'Obrońca tylko z niską kondycją meczową (kondycja 60)', pl(), pl({}, { cond: 60 }), {}],
  ['zm-chwilowe', 'Obrońca tylko po serii sprintów (zmęczenie chwilowe 0,8)', pl(), pl({}, { fatigue: 0.8 }), {}],
  ['agresywny', 'Obrońca agresywny AGR 18', pl(), pl({ AGR: 18 }), {}],
  ['spokojny', 'Obrońca spokojny AGR 4', pl(), pl({ AGR: 4 }), {}],
  ['tec-slaba', 'Napastnik szybki, słaba technika (SZY 16, TEC 4)', pl({ SZY: 16, TEC: 4 }), pl(), {}],
  ['tec-dobra', 'Napastnik szybki, dobra technika (SZY 16, TEC 16)', pl({ SZY: 16, TEC: 16 }), pl(), {}],
  ['deszcz', 'Równi, deszcz', pl(), pl(), { weather: 'deszcz' }],
];

const pct = (a, b) => (b > 0 ? `${((100 * a) / b).toFixed(1)}` : '-');

/** Seria n pojedynków od ziarna s0 (ziarna s0, s0 + 1, ...), bez klatek. */
function series(att, def, opts, n, s0) {
  const c = { miniecie: 0, odbior: 0, faul: 0, aut: 0, pole: 0, czas: 0 };
  const by = { feint: 0, pace: 0, miss: 0, carry: 0 };
  let tk = 0; let fl = 0; let sl = 0; let win = 0; let fe = 0; let fo = 0; let jt = 0; let et = 0; let dj = 0; let de = 0;
  let riskN = 0; let riskSum = 0; let kn = 0;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const r = runDuel(att, def, { ...opts, record: false }, s0 + i);
    c[r.outcome]++;
    if (r.outcome === 'miniecie') by[r.stats.beatBy] = (by[r.stats.beatBy] ?? 0) + 1;
    const s = r.stats;
    kn += s.knocks; tk += s.tackleN; fl += s.foulN; sl += s.slideN; fe += s.feints; fo += s.feintOk;
    win += s.tackles.filter((x) => x.win).length;
    jt += s.defTime.jockey; et += s.defTime.engage; dj += s.defDecisions.jockey; de += s.defDecisions.engage;
    for (const rk of s.risk) { riskN++; riskSum += rk[3]; }
  }
  const ms = (performance.now() - t0) / n;
  const decided = c.miniecie + c.odbior + c.faul + c.aut;
  return { c, by, n, decided, kn, tk, fl, sl, win, fe, fo, jt, et, dj, de, ms, riskAvg: riskN ? riskSum / riskN : 1 };
}

console.log(`Pojedynki 1 na 1 (krok M2): ${N} pojedynków na parę, ziarna 1-${N} (seria A) i 100001-${100000 + N} (seria B).`);
console.log('Wyniki w % wszystkich pojedynków; drybl. = minięcia / rozstrzygnięte (minięcie, odbiór, faul, aut);');
console.log('faul/odb. = faule na 100 prób odbioru; dystans = % decyzji obrońcy „trzymaj dystans” wobec doskoku;');
console.log('szybk.%poj. = minięcia szybkością w % wszystkich pojedynków; wypuszcz. = wypuszczenia piłki na pojedynek.');
const head = ['para', 'mini.', 'odb.', 'faul', 'aut', 'pole', 'czas', 'drybl.', 'drybl.B', 'odb./poj.', 'faul/odb.', 'wślizg', 'odb.udany', 'zwód ok', 'przez zwód/szybk./chyb.', 'szybk.%poj.', 'wypuszcz.', 'dystans', 'ryzyko', 'ms/poj.'];
const rows = [];
let totalMs = 0;
for (const [id, , att, def, opts] of PAIRS) {
  const a = series(att, def, opts, N, 1);
  const b = series(att, def, opts, N, 100001);
  totalMs += a.ms;
  const m = a.c.miniecie;
  rows.push([
    id, pct(a.c.miniecie, a.n), pct(a.c.odbior, a.n), pct(a.c.faul, a.n), pct(a.c.aut, a.n), pct(a.c.pole, a.n), pct(a.c.czas, a.n),
    pct(a.c.miniecie, a.decided), pct(b.c.miniecie, b.decided), (a.tk / a.n).toFixed(2), pct(a.fl, a.tk), pct(a.sl, a.tk),
    pct(a.win, a.tk - a.fl), pct(a.fo, a.fe), `${pct(a.by.feint, m)}/${pct(a.by.pace, m)}/${pct(a.by.miss, m)}`,
    pct(a.by.pace, a.n), (a.kn / a.n).toFixed(2), pct(a.dj, a.dj + a.de), a.riskAvg.toFixed(3), a.ms.toFixed(3),
  ]);
}
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const line = (r) => r.map((v, i) => String(v).padStart(w[i])).join(' ');
console.log(line(head));
for (const r of rows) console.log(line(r));
console.log('Opisy par:');
for (const [id, desc] of PAIRS) console.log(`  ${id.padEnd(13)} ${desc}`);
console.log(`Średnio ${(totalMs / PAIRS.length).toFixed(3)} ms na pojedynek (seria A, bez klatek).`);

// ---- Scenariusze do podglądu ----
const COL = { att: '#e33', def: '#36c' };

/** Pierwsze ziarno 1..maxSeed, którego pojedynek spełnia warunek; zwraca wynik z klatkami. */
function firstSeed(att, def, opts, pred, maxSeed = 2000) {
  for (let s = 1; s <= maxSeed; s++) {
    const r = runDuel(att, def, { ...opts, record: false }, s);
    if (pred(r)) return { seed: s, r: runDuel(att, def, { ...opts, record: true }, s) };
  }
  const r = runDuel(att, def, { ...opts, record: true }, 1);
  return { seed: 1, r };
}

const SC = [
  {
    id: 'rowni-zwod', title: 'Równi zawodnicy: minięcie zwodem',
    desc: 'Napastnik i obrońca z atrybutami 10. Obrońca podchodzi i trzyma dystans półbokiem; napastnik robi zwód, obrońca reaguje z opóźnieniem i zostaje z tyłu.',
    att: pl(), def: pl(), labels: ['Napastnik 10', 'Obrońca 10'],
    pred: (r) => r.outcome === 'miniecie' && r.stats.beatBy === 'feint',
  },
  {
    id: 'mocny-obronca', title: 'Mocny obrońca (ODB 18) na słabego dryblera (DRY 8)',
    desc: 'Obrońca czeka na moment, w którym piłka odskoczy od nogi napastnika, i odbiera ją czysto.',
    att: pl({ DRY: 8 }), def: pl({ ODB: 18 }), labels: ['Napastnik DRY 8', 'Obrońca ODB 18'],
    pred: (r) => r.outcome === 'odbior' && r.stats.tackles.some((t) => t.win && t.clean),
  },
  {
    id: 'skrzydlowy-szybkosc', title: 'Szybki skrzydłowy (SZY 18) na wolnego środkowego obrońcę (SZY 7)',
    desc: 'Skrzydłowy zaczyna bliżej linii bocznej; przy wyraźnej przewadze szybkości wypuszcza piłkę obok obrońcy i wygrywa wyścig do niej (czasy dotarcia z M1).',
    att: pl({ SZY: 18, DRY: 13, ZWI: 13 }, { y: 14 }), def: pl({ SZY: 7, ODB: 13, SIL: 14 }, { y: 20 }),
    labels: ['Skrzydłowy SZY 18', 'ŚO SZY 7'],
    pred: (r) => r.outcome === 'miniecie' && r.stats.beatBy === 'pace',
  },
  {
    id: 'zmeczony-obronca', title: 'Zmęczony obrońca (zmęczenie 0,8, kondycja 60)',
    desc: 'Zmęczony obrońca jest wolniejszy i słabszy w odbiorze: spóźnia się z wejściem i zostaje minięty.',
    att: pl(), def: pl({}, { fatigue: 0.8, cond: 60 }), labels: ['Napastnik 10', 'Obrońca zmęczony'],
    pred: (r) => r.outcome === 'miniecie' && r.stats.tackleN > 0,
  },
  {
    id: 'wslizg-z-tylu', title: 'Wślizg z tyłu i faul',
    desc: 'Minięty obrońca goni napastnika i wchodzi wślizgiem z tyłu: duże ryzyko faulu.',
    att: pl({ SZY: 14 }), def: pl({ AGR: 14 }), labels: ['Napastnik SZY 14', 'Obrońca AGR 14'],
    pred: (r) => r.outcome === 'faul' && r.stats.tackles.some((t) => t.slide && t.behind > 0.6 && t.foul),
  },
  {
    id: 'obronca-czeka', title: 'Obrońca trzyma dystans i czeka',
    desc: 'Szybszy napastnik, więc obrońca długo cofa się półbokiem (bieg tyłem i bokiem z kroku M1), zanim wejdzie w piłkę.',
    att: pl({ SZY: 15 }), def: pl({ SZY: 9, UST: 15 }), labels: ['Napastnik SZY 15', 'Obrońca UST 15'],
    pred: (r) => r.stats.defTime.jockey >= 4 && (r.outcome === 'odbior' || r.outcome === 'pole'),
  },
  {
    id: 'wybicie-luzna', title: 'Piłka wybita spod nóg i wyścig do luźnej piłki',
    desc: 'Obrońca trafia w piłkę, ale jej nie zatrzymuje: piłka toczy się (hamowanie na trawie z ball.js), obaj biegną do niej, obrońca jest pierwszy.',
    att: pl(), def: pl(), labels: ['Napastnik 10', 'Obrońca 10'],
    pred: (r) => r.events.some((e) => e[1] === 'wybicie') && r.events.some((e) => e[2].includes('luźną piłkę')),
  },
  {
    id: 'agresywny-faul', title: 'Agresywny obrońca (AGR 18): faul przy odbiorze z przodu',
    desc: 'Agresja podnosi szansę faulu także przy wejściu z przodu.',
    att: pl(), def: pl({ AGR: 18 }), labels: ['Napastnik 10', 'Obrońca AGR 18'],
    pred: (r) => r.outcome === 'faul' && r.stats.tackles.some((t) => t.foul && t.behind < 0.34 && !t.slide),
  },
  {
    id: 'deszcz-prowadzenie', title: 'Deszcz: słaba technika przy szybkim prowadzeniu',
    desc: 'Napastnik SZY 16 z TEC 4 prowadzi piłkę daleko od nogi; na mokrej murawie piłka toczy się dalej po wybiciu.',
    att: pl({ SZY: 16, TEC: 4 }), def: pl(), labels: ['Napastnik TEC 4', 'Obrońca 10'], opts: { weather: 'deszcz' },
    pred: (r) => r.stats.tackles.some((t) => t.win && t.sep > 0.8),
  },
];

const scenarios = [];
for (const sc of SC) {
  const { seed, r } = firstSeed(sc.att, sc.def, sc.opts ?? {}, sc.pred);
  scenarios.push({
    id: sc.id, title: sc.title, desc: `${sc.desc} Wynik: ${r.outcome} (ziarno ${seed}).`,
    players: [
      { id: 'nap', label: sc.labels[0], color: COL.att, frames: r.frames.att },
      { id: 'obr', label: sc.labels[1], color: COL.def, frames: r.frames.def },
    ],
    targets: [],
    ball: r.ball,
    events: r.events,
    // Rekordy fauli dla sędziego (krok D, docs/przeglad-sedzia-m2.md); podgląd ich nie czyta.
    fouls: r.stats.fouls,
  });
  const nf = r.frames.att.length;
  const same = r.frames.def.length === nf && r.ball.length === nf;
  console.log(`  ${sc.id.padEnd(20)} ziarno ${String(seed).padStart(4)}, wynik ${r.outcome.padEnd(8)} ${r.events.length} zdarzeń, ${nf} klatek${same ? '' : ' BŁĄD: różna liczba klatek'}`);
}
fs.writeFileSync(OUT, `${JSON.stringify({ version: 2, pitch: { w: 105, h: 68 }, dt: DT, scenarios })}\n`);
console.log(`Zapisano ${OUT.pathname.split('/').slice(-2).join('/')}: ${scenarios.length} scenariuszy`);
