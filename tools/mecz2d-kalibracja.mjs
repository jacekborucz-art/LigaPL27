// Wspólna kalibracja meczu 2D: stała lista pokręteł (tools/data/mecz2d-pokretla.json), jedna kara za wszystkie cele
// (tools/data/mecz2d-cele.json), tabela wrażliwości i szukanie najlepszego wspólnego ruchu. Mecze liczy narzędzie liga
// (tools/mecz2d-liga.mjs: runTasks, aggregate, te same 29 grup); pokrętła trafiają tylko do ACT wątków roboczych.
// Narzędzie nie zmienia src/ ani plików celów; wybór wartości do config.js to decyzja właściciela.
//
// Kara (jedna liczba na przebieg): dla każdego celu odległość od środka pasma w połowach szerokości pasma, do kwadratu,
// razy waga; poza pasmem waga x 10. Wagi: źródło [POGLĄD] albo [LIGA] 3, strzały (shots) i obrony bramkarza (saves) 2,
// reszta 1; pole waga w pliku celów ma pierwszeństwo (udziały strzałów i obrony bramkarza, Dec 18, 2026). Pasmo jednostronne (tylko min albo tylko max): w paśmie 0, poza nim 1 + przekroczenie / (10 % granicy).
// Brak liczby w przebiegu: jak 2 połowy pasma poza pasmem.
//
// Bloki ziaren: strojenie 1-34 i 10001-10034 (razem, 1972 mecze, ok. 24 min na 11 wątkach [SZAC]); walidacja
// 20001-20100 tylko raz, na końcu, dla wybranego przebiegu.
//
// Użycie:
//   node tools/mecz2d-kalibracja.mjs czulosc [--katalog K] [--watki N] [--ziarna-na-blok N]
//     przebieg 0 (wszystkie pokrętła obecne) i każde pokrętło krok w górę i w dół (ok. 20 przebiegów);
//     pisze czulosc.md (tabela: które pokrętło rusza którą miarę) i czulosc.json
//   node tools/mecz2d-kalibracja.mjs ruch [--rundy 3] [--proby 8] [--czulosc plik.json] [--katalog K] [--watki N] [--ziarna-na-blok N]
//     z tabeli wrażliwości (model liniowy, tylko zmiany ponad szum) najlepszy wspólny ruch wszystkich pokręteł, rundy po ok. 8 przebiegów;
//     środek następnej rundy to najlepszy zmierzony przebieg; pisze ruch.md. --czulosc: tabela z innego katalogu (np. z krótszej
//     próby); kary zawsze z ziaren tego przebiegu, przebieg 0 liczony w tym katalogu, gdy go brak
//   node tools/mecz2d-kalibracja.mjs potwierdz [--ile 3] [--przebiegi a,b] [--katalog K] [--watki N]
//     n najlepszych przebiegów krótszej próby (--ziarna-na-blok) policzonych na pełnych blokach strojenia, jako p<i>-<id>
//   node tools/mecz2d-kalibracja.mjs walidacja [--przebieg ID] [--katalog K] [--watki N]
//     ziarna 20001-20100 raz dla najlepszego (albo wskazanego) przebiegu; drugi raz odmawia
//   node tools/mecz2d-kalibracja.mjs tabela [--katalog K]     odtwarza przebiegi.md, czulosc.md z zapisanych plików
// Każdy przebieg: <katalog>/<id>.json (pokrętła, wszystkie miary, kara i jej części) i <id>.md (wiersz tabeli);
// zbiorczo przebiegi.md. Zapisany przebieg z tymi samymi pokrętłami i ziarnami nie jest liczony drugi raz (wznowienie).
// --ziarna-na-blok N: tylko pierwsze N ziaren każdego bloku strojenia (krótsza próba; przebiegi z innym N się nie mieszają).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';
import { GROUPS, METRIC_KEYS, DIAG_KEYS, COUNT_KEYS, runTasks, aggregate, loadTargets, inBand } from './mecz2d-liga.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
export const POKRETLA_FILE = path.join(ROOT, 'tools', 'data', 'mecz2d-pokretla.json');
export const BLOKI_STROJENIA = [[1, 34], [10001, 10034]];
export const BLOK_WALIDACJI = [20001, 20100];
export const OUT_K = 10;

export const loadKnobs = () => JSON.parse(fs.readFileSync(POKRETLA_FILE, 'utf8')).pokretla;

// ---------------------------------------------------------------------------------------------------------------
// Kara
/** Waga celu: pole waga z pliku celów, inaczej [POGLĄD] albo [LIGA] 3, strzały i obrony bramkarza 2, reszta 1. */
export function targetWeight(key, c) {
  if (Number.isFinite(c.waga)) return c.waga;
  if (/\[(POGLĄD|LIGA)\]/.test(String(c.zrodlo ?? ''))) return 3;
  if (key === 'shots' || key === 'saves') return 2;
  return 1;
}

/** Odległość wyniku od środka pasma w połowach pasma (d) i czy poza pasmem. */
export function targetDistance(v, c) {
  if (v === null || v === undefined || !Number.isFinite(v)) return { d: 2, poza: true, brak: true };
  const poza = inBand(v, c) !== 'tak';
  const lo = Number.isFinite(c.min); const hi = Number.isFinite(c.max);
  if (lo && hi) {
    const half = (c.max - c.min) / 2;
    return { d: half > 0 ? (v - (c.min + c.max) / 2) / half : (v === c.min ? 0 : 2 * Math.sign(v - c.min)), poza };
  }
  if (!poza) return { d: 0, poza };
  const b = lo ? c.min : c.max; const s = Math.max(Math.abs(b) * 0.1, 0.1);
  return { d: Math.sign(v - b) * (1 + Math.abs(v - b) / s), poza };
}

/** Kara przebiegu: suma waga x (x 10 poza pasmem) x d^2 po wszystkich celach. */
export function penalty(O, targets = loadTargets().miary) {
  const czesci = {}; let kara = 0;
  for (const [k, c] of Object.entries(targets)) {
    const { d, poza } = targetDistance(O[k], c);
    const w = targetWeight(k, c) * (poza ? OUT_K : 1);
    const part = w * d * d;
    czesci[k] = { wynik: O[k] ?? null, d: r4(d), waga: w, poza, kara: r4(part) };
    kara += part;
  }
  return { kara: r4(kara), czesci };
}

const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null);
const num = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '-' : Number(v).toFixed(d).replace('.', ','));
const sgn = (v, d = 2) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${num(v, d)}` : '-');

// ---------------------------------------------------------------------------------------------------------------
// Błąd standardowy miar (do oznaczenia zmian większych niż szum w tabeli wrażliwości)
function stdErr(rows) {
  const se = {}; const n = rows.length;
  for (const k of [...DIAG_KEYS, ...COUNT_KEYS]) {
    const v = rows.map((r) => r[k]).filter(Number.isFinite);
    if (v.length < 2) { se[k] = null; continue; }
    const m = v.reduce((u, x) => u + x, 0) / v.length;
    se[k] = r4(Math.sqrt(v.reduce((u, x) => u + (x - m) ** 2, 0) / (v.length - 1) / v.length));
  }
  const tot = (k) => rows.reduce((u, r) => u + (r[k] ?? 0), 0);
  const goals = rows.reduce((u, r) => u + r.gm.length, 0);
  const bin = (p, m) => (m > 0 ? r4(100 * Math.sqrt(Math.max(p / 100 * (1 - p / 100), 1e-4) / m)) : null);
  const O = aggregate(rows);
  se.onTargetPct = bin(O.onTargetPct, tot('shots'));
  se.spGoalsPct = bin(O.spGoalsPct, tot('goals'));
  for (const k of ['homeWin', 'draws', 'awayWin', 'nil']) se[k] = bin(O[k], n);
  se.goals2ndHalfPct = bin(O.goals2ndHalfPct, goals);
  se.goalsAfter75Pct = bin(O.goalsAfter75Pct, goals);
  // Udziały strzałów i obrony bramkarza: błąd dwumianowy z liczby strzałów (celnych) bez karnych.
  for (const [k, d] of [['shotsOutBoxPct', 'shNP'], ['shots20Pct', 'shNP'], ['shots25Pct', 'shNP'], ['savePct', 'onNP']]) se[k] = Number.isFinite(O[k]) ? bin(O[k], tot(d)) : null;
  return se;
}

// ---------------------------------------------------------------------------------------------------------------
// Przebieg
function gitHead() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return null; }
}
const blocksOf = (perBlock) => BLOKI_STROJENIA.map(([a, b]) => [a, perBlock ? Math.min(b, a + perBlock - 1) : b]);
const seedsOf = (blocks) => blocks.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
const sameKnobs = (A, B) => Object.keys(A).length === Object.keys(B).length && Object.entries(A).every(([p, v]) => B[p] === v);
const fixStep = (v) => Math.round(v * 1e6) / 1e6;

/** Wartości pokręteł (sciezka -> wartosc) z przesunięciem o kroki { id: kroki } w granicach min-max. */
export function knobValues(K, steps = {}) {
  return Object.fromEntries(K.map((k) => [k.sciezka, fixStep(Math.min(k.max, Math.max(k.min, k.wartosc + (steps[k.id] ?? 0) * k.krok)))]));
}
/** Kroki od wartości obecnych dla zbioru wartości. */
const stepsOf = (K, vals) => Object.fromEntries(K.map((k) => [k.id, Math.round((vals[k.sciezka] - k.wartosc) / k.krok * 100) / 100]));

/**
 * Liczy (albo wczytuje zapisany) przebieg: wszystkie 29 grup na podanych blokach ziaren, pokrętła w ACT wątków.
 * Zapis <dir>/<id>.json i <id>.md; zwraca obiekt przebiegu.
 */
async function runOne(ctx, id, opis, vals, blocks) {
  const file = path.join(ctx.dir, `${id}.json`);
  if (fs.existsSync(file)) {
    const J = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (sameKnobs(J.pokretla, vals) && JSON.stringify(J.bloki) === JSON.stringify(blocks)) {
      console.log(`[${id}] już policzony (kara ${num(J.kara)}), pomijam`);
      return J;
    }
    throw new Error(`${file} istnieje z innymi pokrętłami albo ziarnami; użyj innego katalogu`);
  }
  const seeds = seedsOf(blocks);
  const tasks = GROUPS.flatMap((g) => seeds.map((seed) => ({ typ: 'mecz', g, seed })));
  const t0 = Date.now(); let lastP = -1;
  console.log(`[${id}] ${opis}: ${tasks.length} meczów, ${ctx.threads} wątków`);
  const rows = await runTasks(tasks, ctx.threads, (d, n) => {
    const p = Math.floor(10 * d / n);
    if (p > lastP) { lastP = p; console.log(`  [${id}] ${d}/${n} (${((Date.now() - t0) / 60000).toFixed(1)} min)`); }
  }, { pokretla: Object.entries(vals) });
  for (const r of rows) delete r.flow;
  const O = aggregate(rows);
  const T = loadTargets().miary;
  const P = penalty(O, T);
  const J = {
    wersja: 1, id, opis, data: new Date().toISOString(), commit: gitHead(), bloki: blocks, mecze: rows.length,
    czasS: Math.round((Date.now() - t0) / 1000), watki: ctx.threads,
    pokretla: vals, kroki: stepsOf(ctx.K, vals),
    kara: P.kara, wPasmie: Object.values(P.czesci).filter((c) => !c.poza).length, celow: Object.keys(T).length,
    czesci: P.czesci,
    ogolem: Object.fromEntries([...METRIC_KEYS, 'goalMinutes', 'totalGoals'].map((k) => [k, O[k]])),
    bladStd: stdErr(rows),
    blokami: Object.fromEntries(blocks.map(([a, b]) => {
      const B = aggregate(rows.filter((r) => r.s >= a && r.s <= b));
      return [`${a}-${b}`, { kara: penalty(B, T).kara, ...Object.fromEntries(Object.keys(T).map((k) => [k, B[k]])) }];
    })),
  };
  fs.writeFileSync(file, `${JSON.stringify(J)}\n`);
  fs.writeFileSync(path.join(ctx.dir, `${id}.md`), `${rowHeader(ctx.K, T)}\n${rowMd(J, ctx.K, T)}\n`);
  writeRunsMd(ctx);
  console.log(`[${id}] kara ${num(J.kara)}, cele w paśmie ${J.wPasmie} z ${J.celow}, ${(J.czasS / 60).toFixed(1)} min`);
  return J;
}

function rowHeader(K, T) {
  const cols = ['Przebieg', 'Kara', 'W paśmie', ...K.map((k) => k.id), ...Object.keys(T)];
  return `| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|`;
}
function rowMd(J, K, T) {
  const tg = Object.entries(T).map(([k]) => `${num(J.ogolem[k])}${J.czesci[k]?.poza ? ' (!)' : ''}`);
  return `| ${J.id} | ${num(J.kara)} | ${J.wPasmie}/${J.celow} | ${K.map((k) => num(J.pokretla[k.sciezka], 3)).join(' | ')} | ${tg.join(' | ')} |`;
}
function loadRuns(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^[a-z]\d.*\.json$/.test(f)).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((J) => J.wersja === 1 && J.id);
}
function writeRunsMd(ctx) {
  const T = loadTargets().miary; const runs = loadRuns(ctx.dir);
  const L = ['# Mecz 2D, kalibracja: wszystkie przebiegi', '',
    'Kara: suma po celach waga x d^2 (d: odległość od środka pasma w połowach pasma; poza pasmem waga x 10). (!) = poza pasmem.', '',
    rowHeader(ctx.K, T), ...runs.map((J) => rowMd(J, ctx.K, T)), ''];
  fs.writeFileSync(path.join(ctx.dir, 'przebiegi.md'), L.join('\n'));
}

// ---------------------------------------------------------------------------------------------------------------
// Wrażliwość
async function sensitivity(ctx) {
  const blocks = blocksOf(ctx.perBlock);
  const base = await runOne(ctx, 'c00-baza', 'przebieg 0, pokrętła obecne', knobValues(ctx.K), blocks);
  const runs = { base, up: {}, down: {} };
  for (const [i, k] of ctx.K.entries()) {
    const n = String(i + 1).padStart(2, '0');
    runs.up[k.id] = await runOne(ctx, `c${n}-${k.id}-gora`, `${k.id} krok w górę`, knobValues(ctx.K, { [k.id]: 1 }), blocks);
    runs.down[k.id] = await runOne(ctx, `c${n}-${k.id}-dol`, `${k.id} krok w dół`, knobValues(ctx.K, { [k.id]: -1 }), blocks);
  }
  return writeSensitivity(ctx, runs);
}

/** Tabela wrażliwości: zmiana miary na jeden krok (różnica centralna), oznaczenie zmian większych niż 2 błędy std. */
function writeSensitivity(ctx, runs) {
  const T = loadTargets().miary; const keys = Object.keys(T);
  const B = runs.base;
  const S = {};
  for (const k of ctx.K) {
    const u = runs.up[k.id]; const d = runs.down[k.id];
    const span = (u.kroki[k.id] ?? 0) - (d.kroki[k.id] ?? 0);
    S[k.id] = { karaDol: d.kara, karaGora: u.kara, kroki: span, miary: {} };
    for (const m of METRIC_KEYS) {
      const a = d.ogolem[m]; const b = u.ogolem[m];
      if (!Number.isFinite(a) || !Number.isFinite(b) || !span) { S[k.id].miary[m] = { naKrok: null, znaczaca: false }; continue; }
      const eff = (b - a) / span;
      const se = B.bladStd?.[m];
      // Dwa niezależne przebiegi: błąd różnicy sqrt(2) x se, na krok / span.
      const seEff = Number.isFinite(se) ? Math.SQRT2 * se / span : null;
      S[k.id].miary[m] = { naKrok: r4(eff), blad: r4(seEff), znaczaca: seEff !== null && Math.abs(eff) > 2 * seEff };
    }
  }
  const J = { data: new Date().toISOString(), bloki: B.bloki, baza: { id: B.id, kara: B.kara, ogolem: B.ogolem }, pokretla: ctx.K, S };
  fs.writeFileSync(path.join(ctx.dir, 'czulosc.json'), `${JSON.stringify(J)}\n`);
  const half = (c) => (Number.isFinite(c.min) && Number.isFinite(c.max) ? (c.max - c.min) / 2 : Math.max(Math.abs(c.min ?? c.max) * 0.1, 0.1));
  const L = ['# Mecz 2D, kalibracja: tabela wrażliwości', '',
    `Przebieg 0 (pokrętła obecne): kara ${num(B.kara)}, cele w paśmie ${B.wPasmie} z ${B.celow}; ziarna ${B.bloki.map((b) => b.join('-')).join(' i ')}, ` +
    `${B.mecze} meczów na przebieg.`, '',
    'Liczba w komórce: zmiana miary na jeden krok pokrętła ((góra - dół) / 2 kroki). * = większa niż 2 błędy standardowe ' +
    '(szum ziaren); bez gwiazdki zmiana mieści się w szumie.', '',
    '## Skrót: które pokrętło rusza którą miarę (cele, zmiana na krok, w połowach pasma; tylko zmiany ponad szum)', ''];
  for (const k of ctx.K) {
    const e = keys.map((m) => ({ m, ...S[k.id].miary[m], hb: S[k.id].miary[m].naKrok / half(T[m]) }))
      .filter((x) => x.znaczaca).sort((a, b) => Math.abs(b.hb) - Math.abs(a.hb));
    L.push(`- ${k.id} (${k.sciezka}, ${num(k.wartosc, 3)}, krok ${num(k.krok, 3)}): kara dół ${num(S[k.id].karaDol)} / baza ${num(B.kara)} / góra ${num(S[k.id].karaGora)}; ` +
      (e.length ? e.map((x) => `${x.m} ${sgn(x.naKrok)} (${sgn(x.hb, 2)} pasma)`).join(', ') : 'nic ponad szum'));
  }
  L.push('', '## Cele: zmiana na krok', '', `| Pokrętło | Kara dół | Kara góra | ${keys.join(' | ')} |`, `|---|---|---|${keys.map(() => '---').join('|')}|`);
  for (const k of ctx.K) {
    L.push(`| ${k.id} | ${num(S[k.id].karaDol)} | ${num(S[k.id].karaGora)} | ${keys.map((m) => { const x = S[k.id].miary[m]; return `${sgn(x.naKrok)}${x.znaczaca ? '*' : ''}`; }).join(' | ')} |`);
  }
  L.push(`| baza (wartość) | ${num(B.kara)} | | ${keys.map((m) => num(B.ogolem[m])).join(' | ')} |`);
  const rest = METRIC_KEYS.filter((m) => !keys.includes(m));
  L.push('', '## Pozostałe miary: zmiana na krok', '', `| Pokrętło | ${rest.join(' | ')} |`, `|---|${rest.map(() => '---').join('|')}|`);
  for (const k of ctx.K) L.push(`| ${k.id} | ${rest.map((m) => { const x = S[k.id].miary[m]; return `${sgn(x.naKrok)}${x.znaczaca ? '*' : ''}`; }).join(' | ')} |`);
  L.push('');
  fs.writeFileSync(path.join(ctx.dir, 'czulosc.md'), L.join('\n'));
  console.log(`Zapisano: ${path.join(ctx.dir, 'czulosc.md')}`);
  return J;
}

// ---------------------------------------------------------------------------------------------------------------
// Najlepszy wspólny ruch (model liniowy z tabeli wrażliwości)
/** Przewidywane miary celów przy krokach dk (od środka c) z macierzy S; tylko zmiany ponad szum (reszta 0). */
function predict(center, S, K, keys, dk) {
  const O = {};
  for (const m of keys) {
    let v = center.ogolem[m];
    if (!Number.isFinite(v)) { O[m] = v; continue; }
    for (const k of K) { const x = S[k.id].miary[m]; if (dk[k.id] && x?.znaczaca && Number.isFinite(x.naKrok)) v += x.naKrok * dk[k.id]; }
    O[m] = v;
  }
  return O;
}
/** Zejście po współrzędnych na siatce kroków: |krok - środek| <= R, w granicach min-max pokrętła. */
function descend(center, S, K, T, R, start = {}) {
  const keys = Object.keys(T);
  const c0 = center.kroki;
  const lim = (k) => [Math.max(-R, Math.ceil((k.min - k.wartosc) / k.krok - 1e-9) - (c0[k.id] ?? 0)),
    Math.min(R, Math.floor((k.max - k.wartosc) / k.krok + 1e-9) - (c0[k.id] ?? 0))];
  const dk = Object.fromEntries(K.map((k) => [k.id, start[k.id] ?? 0]));
  const f = (x) => penalty(predict(center, S, K, keys, x), T).kara;
  let best = f(dk);
  for (let it = 0; it < 50; it++) {
    let moved = false;
    for (const k of K) {
      const [lo, hi] = lim(k);
      for (const s of [1, -1]) {
        const v = dk[k.id] + s; if (v < lo || v > hi) continue;
        const x = { ...dk, [k.id]: v }; const p = f(x);
        if (p < best - 1e-9) { best = p; dk[k.id] = v; moved = true; }
      }
    }
    if (!moved) break;
  }
  return { dk, pred: best };
}

async function bestMove(ctx, rounds, tries, czFile = path.join(ctx.dir, 'czulosc.json')) {
  if (!fs.existsSync(czFile)) throw new Error(`Brak ${czFile}: najpierw node tools/mecz2d-kalibracja.mjs czulosc`);
  const CZ = JSON.parse(fs.readFileSync(czFile, 'utf8'));
  const T = loadTargets().miary; const K = ctx.K; const S = CZ.S;
  if (K.some((k) => !S[k.id])) throw new Error(`Tabela wrażliwości ${czFile} nie ma wszystkich pokręteł z ${POKRETLA_FILE}`);
  const blocks = blocksOf(ctx.perBlock);
  // Tabela z krótszej próby (inne ziarna) wolno: model daje tylko kierunek; środek i wszystkie kary z ziaren tego przebiegu.
  if (JSON.stringify(blocks) !== JSON.stringify(CZ.bloki)) console.log(`Uwaga: tabela wrażliwości z ziaren ${JSON.stringify(CZ.bloki)}, przebiegi na ${JSON.stringify(blocks)}`);
  await runOne(ctx, 'c00-baza', 'przebieg 0, pokrętła obecne', knobValues(K), blocks);
  // Kolejne wywołanie dopisuje rundy do ruch.md (numeracja od ostatniej zapisanej rundy).
  const ruchMd = path.join(ctx.dir, 'ruch.md');
  const r0 = Math.max(0, ...loadRuns(ctx.dir).map((J) => /^r(\d+)-/.exec(J.id)).filter(Boolean).map((m) => Number(m[1])));
  const L = fs.existsSync(ruchMd) ? fs.readFileSync(ruchMd, 'utf8').split('\n').filter((x) => !/^## Najlepszy|^- /.test(x)) : ['# Mecz 2D, kalibracja: najlepszy wspólny ruch', ''];
  L.push(`Tabela wrażliwości: ${czFile} (ziarna ${CZ.bloki.map((b) => b.join('-')).join(' i ')}); ` +
    `przebiegi na ziarnach ${blocks.map((b) => b.join('-')).join(' i ')}.`, '');
  for (let r = r0 + 1; r <= r0 + rounds; r++) {
    const runs = loadRuns(ctx.dir).filter((J) => JSON.stringify(J.bloki) === JSON.stringify(blocks));
    const center = runs.reduce((a, b) => (b.kara < a.kara ? b : a));
    console.log(`Runda ${r}: środek ${center.id} (kara ${num(center.kara)})`);
    const cand = [];
    const add = (dk, why, pred) => {
      const steps = Object.fromEntries(K.map((k) => [k.id, (center.kroki[k.id] ?? 0) + (dk[k.id] ?? 0)]));
      const vals = knobValues(K, steps);
      if (sameKnobs(vals, center.pokretla) || cand.some((c) => sameKnobs(c.vals, vals)) || runs.some((J) => sameKnobs(J.pokretla, vals))) return;
      cand.push({ vals, why, pred });
    };
    // Ruchy wspólne z modelu przy coraz szerszym obszarze zaufania, połowa najdalszego, potem najlepsze pojedyncze.
    const sol = [1, 2, 3].map((R) => ({ R, ...descend(center, S, K, T, R) }));
    for (const s of sol) add(s.dk, `model, do ${s.R} kroków na pokrętło`, s.pred);
    const far = sol[sol.length - 1].dk;
    add(Object.fromEntries(Object.entries(far).map(([k, v]) => [k, Math.trunc(v / 2)])), 'połowa ruchu z modelu (3 kroki)',
      penalty(predict(center, S, K, Object.keys(T), Object.fromEntries(Object.entries(far).map(([k, v]) => [k, Math.trunc(v / 2)]))), T).kara);
    const singles = K.flatMap((k) => [1, -1].map((s) => {
      const dk = { [k.id]: s }; return { dk, pred: penalty(predict(center, S, K, Object.keys(T), dk), T).kara, why: `samo ${k.id} ${s > 0 ? '+' : '-'}1 krok` };
    })).sort((a, b) => a.pred - b.pred);
    // Model z pominięciem jednego pokrętła (najbardziej ruszanego): sprawdza, czy ruch nie stoi na jednym pokrętle.
    const top = K.map((k) => k.id).sort((a, b) => Math.abs(sol[1].dk[b]) - Math.abs(sol[1].dk[a]))[0];
    const Kx = K.filter((k) => k.id !== top);
    const ex = descend(center, S, Kx, T, 2);
    add(ex.dk, `model bez ${top}, do 2 kroków`, ex.pred);
    for (const s of singles) { if (cand.length >= tries) break; add(s.dk, s.why, s.pred); }
    L.push(`## Runda ${r}: środek ${center.id}, kara ${num(center.kara)}`, '', '| Przebieg | Ruch | Kara przewidywana | Kara zmierzona | W paśmie | Kroki od obecnych |', '|---|---|---|---|---|---|');
    for (const [i, c] of cand.slice(0, tries).entries()) {
      const id = `r${r}-${String(i + 1).padStart(2, '0')}`;
      const J = await runOne(ctx, id, c.why, c.vals, blocks);
      L.push(`| ${id} | ${c.why} | ${num(c.pred)} | ${num(J.kara)} | ${J.wPasmie}/${J.celow} | ${K.filter((k) => J.kroki[k.id]).map((k) => `${k.id} ${sgn(J.kroki[k.id], 0)}`).join(', ') || '-'} |`);
      fs.writeFileSync(ruchMd, `${L.join('\n')}\n`);
    }
    L.push('');
  }
  const all = loadRuns(ctx.dir).filter((J) => JSON.stringify(J.bloki) === JSON.stringify(blocks));
  const best = all.reduce((a, b) => (b.kara < a.kara ? b : a));
  L.push(`## Najlepszy przebieg: ${best.id}, kara ${num(best.kara)} (przebieg 0: ${num(all.find((J) => J.id === 'c00-baza')?.kara)})`, '',
    ...K.map((k) => `- ${k.id} (${k.sciezka}): ${num(k.wartosc, 3)} -> ${num(best.pokretla[k.sciezka], 3)}`), '');
  fs.writeFileSync(ruchMd, `${L.join('\n')}\n`);
  console.log(`Najlepszy: ${best.id}, kara ${num(best.kara)}. Zapisano: ${path.join(ctx.dir, 'ruch.md')}`);
}

/**
 * Potwierdzenie na pełnych blokach strojenia (1-34 i 10001-10034): n najlepszych przebiegów z krótszej próby
 * (albo wskazane --przebiegi a,b), każdy jako p<i>-<id>. Zwycięzca z wielu przebiegów na 580 meczach jest zawyżony
 * przez szum, więc potwierdza się kilku (matematyk zespołu, Dec 18, 2026).
 */
async function confirm(ctx, n, ids) {
  const full = blocksOf(0);
  const runs = loadRuns(ctx.dir).filter((J) => JSON.stringify(J.bloki) !== JSON.stringify(full) && J.id !== 'v1-walidacja');
  const pick = ids ? ids.map((id) => runs.find((J) => J.id === id)) : runs.slice().sort((a, b) => a.kara - b.kara).slice(0, n);
  if (pick.some((J) => !J)) { console.error(`Brak przebiegu z listy ${ids}`); return 2; }
  for (const [i, P] of pick.entries()) {
    const J = await runOne(ctx, `p${i + 1}-${P.id}`, `potwierdzenie ${P.id} na pełnych blokach`, P.pokretla, full);
    console.log(`Potwierdzenie ${P.id}: kara ${num(J.kara)} (próba ${num(P.kara)}), cele w paśmie ${J.wPasmie} z ${J.celow}.`);
  }
  return 0;
}

async function validate(ctx, id) {
  const out = path.join(ctx.dir, 'walidacja.json');
  if (fs.existsSync(out)) { console.error(`Walidacja już była (${out}); ziarna 20001-20100 tylko raz.`); return 1; }
  const runs = loadRuns(ctx.dir).filter((J) => J.id !== 'v1-walidacja');
  const pick = id ? runs.find((J) => J.id === id) : runs.reduce((a, b) => (b.kara < a.kara ? b : a));
  if (!pick) { console.error(`Brak przebiegu ${id}`); return 2; }
  const J = await runOne(ctx, 'v1-walidacja', `walidacja ${pick.id}`, pick.pokretla, [BLOK_WALIDACJI]);
  fs.writeFileSync(out, `${JSON.stringify({ przebieg: pick.id, kara: J.kara, wPasmie: J.wPasmie, celow: J.celow, pokretla: J.pokretla })}\n`);
  console.log(`Walidacja ${pick.id}: kara ${num(J.kara)} (strojenie ${num(pick.kara)}), cele w paśmie ${J.wPasmie} z ${J.celow}.`);
  return 0;
}

// ---------------------------------------------------------------------------------------------------------------
async function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const cmd = argv[0];
  const ctx = {
    dir: path.resolve(opt('--katalog') ?? path.join(os.tmpdir(), 'mecz2d-kalibracja')),
    threads: Number(opt('--watki')) || Math.max(1, Math.min(11, (os.availableParallelism?.() ?? os.cpus().length) - 1)),
    perBlock: Number(opt('--ziarna-na-blok')) || 0,
    K: loadKnobs(),
  };
  fs.mkdirSync(ctx.dir, { recursive: true });
  if (cmd === 'czulosc') { await sensitivity(ctx); return 0; }
  if (cmd === 'ruch') { await bestMove(ctx, Number(opt('--rundy')) || 3, Number(opt('--proby')) || 8, opt('--czulosc') ? path.resolve(opt('--czulosc')) : undefined); return 0; }
  if (cmd === 'potwierdz') return confirm(ctx, Number(opt('--ile')) || 3, opt('--przebiegi') ? opt('--przebiegi').split(',') : null);
  if (cmd === 'walidacja') return validate(ctx, opt('--przebieg'));
  if (cmd === 'tabela') {
    writeRunsMd(ctx);
    const runs = loadRuns(ctx.dir); const base = runs.find((J) => J.id === 'c00-baza');
    if (base) {
      const up = {}; const down = {};
      for (const [i, k] of ctx.K.entries()) {
        const n = String(i + 1).padStart(2, '0');
        up[k.id] = runs.find((J) => J.id === `c${n}-${k.id}-gora`); down[k.id] = runs.find((J) => J.id === `c${n}-${k.id}-dol`);
      }
      if (ctx.K.every((k) => up[k.id] && down[k.id])) writeSensitivity(ctx, { base, up, down });
    }
    console.log(`Zapisano: ${path.join(ctx.dir, 'przebiegi.md')}`);
    return 0;
  }
  console.error('Użycie: node tools/mecz2d-kalibracja.mjs czulosc|ruch|walidacja|tabela [--katalog K] [--watki N] [--ziarna-na-blok N]');
  return 2;
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === SELF) process.exitCode = await main();
