// Narzędzie „liga” meczu 2D (faza 0 z docs/silnik-2d-braki.md): pomiar na macierzy ustawień i par drużyn naraz.
// Mierzy wszystkie miary z tools/mecz2d-diag.mjs (funkcja measure skopiowana bez zmian) oraz kartki, rozkład wyników,
// gole ze stałych fragmentów i minuty goli; porównuje z pasmami celów z tools/data/mecz2d-cele.json.
// Grupy (29): każda para ustawień 4-2-3-1, 4-3-3, 4-4-2, 3-5-2, 5-3-2 gospodarzy i gości (Legia - Lech, 25 par) oraz
// pary siły, oba 4-2-3-1, u siebie i na wyjeździe: Legia - Radomiak, Radomiak - Legia, Legia - Sandecja, Sandecja - Legia.
// Bloki ziaren: robocze 1-100 (do pracy) i kontrolne 10001-10100 (do sprawdzenia, że wynik nie jest dopasowany do ziaren).
// Strażnik: przy wyłączonym przepływie (ACT.match2d.flow false, tylko w wątku strażnika) ziarna 1-5 muszą dać te same
// skróty zdarzeń co wzorzec w tools/data/mecz2d-wzorzec.json (osobno dla każdego środowiska, jak tools/wzorzec-lokalny.mjs).
// Narzędzie tylko mierzy: nie stroi liczb, nie zapisuje do ACT, nie zmienia ustawień domyślnych ani ziaren.
// Mecze liczą wątki robocze (node:worker_threads), ok. 2,9 s na mecz; blok 2900 meczów na 8 rdzeniach ok. 15-18 min [SZAC].
//
// Użycie:
//   node tools/mecz2d-liga.mjs [--blok robocze|kontrolne] [--watki N] [--wyjscie ścieżka-bez-rozszerzenia]
//                              [--grupy f-4231-433,s-legia-radomiak] [--ziarna 1-2] [--bez-straznika]
//     pisze <wyjscie>.md i <wyjscie>.json (domyślnie w katalogu tymczasowym systemu, ścieżka na końcu wydruku)
//     --ziarna: własny zakres ziaren tylko do próby narzędzia (blok „wlasne”, nie do oceny celów)
//   node tools/mecz2d-liga.mjs --straznik             tylko strażnik (wynik 0 zgodny, 1 różnica, 2 brak wzorca)
//   node tools/mecz2d-liga.mjs --zapisz-wzorzec       zapis wzorca strażnika dla tego środowiska (gdy go brak)
//   node tools/mecz2d-liga.mjs --porownaj A.json B.json [--wyjscie ścieżka]   porównanie dwóch przebiegów
//   --strzaly plik.jsonl   zapis strzałów, jeden wiersz JSON na strzał (playMatch shotInfo); bez opcji bez zmian
//   --pokretla plik.json   (kalibracja, tools/mecz2d-kalibracja.mjs) przed meczami każdego wątku wpisuje wartości pokręteł
//     (lista „pokretla”: sciezka w ACT, np. match2d.fl.kXg, i wartosc, jak tools/data/mecz2d-pokretla.json) do ACT
//     tego wątku; plik config.js bez zmian. Strażnik wtedy pominięty (pokrętła celowo zmieniają mecz). Bez opcji bez zmian.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
export const CELE_FILE = path.join(ROOT, 'tools', 'data', 'mecz2d-cele.json');
export const WZORZEC_FILE = path.join(ROOT, 'tools', 'data', 'mecz2d-wzorzec.json');
export const ENV_ID = `${process.platform}-${process.arch}-node${process.versions.node}`;

export const FORMS = ['4231', '433', '442', '352', '532'];
export const BLOKI = { robocze: [1, 100], kontrolne: [10001, 10100] };
const STRAZNIK = { home: 'legia', hF: '4231', away: 'lech', aF: '433', world: 7, seeds: [1, 2, 3, 4, 5] };

/** Grupy meczów: macierz ustawień (Legia - Lech) i pary siły (oba 4-2-3-1). */
export const GROUPS = [
  ...FORMS.flatMap((h) => FORMS.map((a) => ({ id: `f-${h}-${a}`, kind: 'formacje', home: 'legia', away: 'lech', hF: h, aF: a }))),
  { id: 's-legia-radomiak', kind: 'sila', home: 'legia', away: 'radomiak', hF: '4231', aF: '4231' },
  { id: 's-radomiak-legia', kind: 'sila', home: 'radomiak', away: 'legia', hF: '4231', aF: '4231' },
  { id: 's-legia-sandecja', kind: 'sila', home: 'legia', away: 'sandecja', hF: '4231', aF: '4231' },
  { id: 's-sandecja-legia', kind: 'sila', home: 'sandecja', away: 'legia', hF: '4231', aF: '4231' },
];

// Miary jednego meczu (średnia z meczów w grupie): klucze measure z diagnozy (tablice rozbite na dwa klucze) i liczniki.
export const DIAG_KEYS = ['pingPong', 'passes', 'acc', 'recvMoving', 'through', 'long', 'crosses', 'offsides', 'goals',
  'shots', 'possSwitch', 'stopsPerMin', 'stand', 'km', 'vMax', 'aMax', 'crowd4', 'crowd4DefHome', 'crowd4DefAway',
  'overlap2', 'lineOk', 'centroidCorr', 'blockDef', 'blockAtt', 'pressAfter', 'pressAfterGt2', 'ballJumps', 'ownGoals',
  'blocks'];
export const COUNT_KEYS = ['onTarget', 'corners', 'fouls', 'throwIns', 'goalKicks', 'freeKicks', 'penalties', 'penGoals',
  'spGoals', 'headers', 'blocked', 'saves', 'yellow', 'red'];
// Miary z całej grupy (odsetki z sumy meczów, nie średnia odsetków).
// Udziały strzałów wg miejsca (bez rzutów karnych; zablokowane i rzuty wolne liczone): spoza pola karnego (miejsce
// strzału poza prostokątem pola, pole box zapisu strzału), z 20 m i dalej, z 25 m i dalej (odległość od środka bramki);
// obrony bramkarza: celne nie-gole / celne, bez karnych (strzał w słupek niecelny). Ekspert piłkarski, Dec 18, 2026.
export const RATE_KEYS = ['onTargetPct', 'spGoalsPct', 'homeWin', 'draws', 'awayWin', 'nil', 'goals2ndHalfPct',
  'goalsAfter75Pct', 'shotsOutBoxPct', 'shots20Pct', 'shots25Pct', 'savePct'];
// Liczniki wiersza meczu do udziałów strzałów (sumowane w grupie, nie średnia odsetków).
export const SHOT_KEYS = ['shNP', 'shOut', 'sh20', 'sh25', 'onNP', 'savNP'];
export const METRIC_KEYS = [...DIAG_KEYS, ...COUNT_KEYS, ...RATE_KEYS];
const BUCKETS = ['1-15', '16-30', '31-45+', '46-60', '61-75', '76-90+'];

// ---------------------------------------------------------------------------------------------------------------
// Pomiar (kopia measure z tools/mecz2d-diag.mjs, bez zmian; diagnoza zostaje nietknięta).
const DEF = new Set(['ŚO', 'BO', 'WB']);
const MID = new Set(['DP', 'ŚP', 'OP', 'BP']);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const pct = (a, b) => (b ? 100 * a / b : 0);

function measure(res) {
  const { nf, nFrames, dt, ids } = res.meta;
  const R = res.rec; const ph = res.phase;
  const N = ids.length;
  const pos = res.teams.flatMap((T) => T.players.map((p) => p.pos));
  const side = (j) => (j < 11 ? 0 : 1);
  const X = (f, j) => R[f * nf + 4 + j * 4]; const Y = (f, j) => R[f * nf + 5 + j * 4]; const V = (f, j) => R[f * nf + 6 + j * 4];
  const T = (f) => R[f * nf];
  const out = {};
  // Podania: ping-pong (podanie wraca do podającego w 6 s), odbiorca w ruchu.
  const P = res.passes;
  let back = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1]; const b = P[i];
    if (b.from === a.to && b.to === a.from && b.t - a.t <= 6) back++;
  }
  out.pingPong = pct(back, P.length);
  out.passes = res.stats[0].passes + res.stats[1].passes;
  out.acc = pct(res.stats[0].passesOk + res.stats[1].passesOk, out.passes);
  const idIdx = new Map(ids.map((id, j) => [id, j]));
  let mov = 0; let nP = 0; let fwd = 0;
  for (const q of P) {
    const f = Math.min(nFrames - 1, Math.round(q.t / dt)); const j = idIdx.get(q.to);
    if (j === undefined) continue;
    nP++; if (V(f, j) > 3) mov++;
  }
  out.recvMoving = pct(mov, nP);
  out.through = res.stats[0].through + res.stats[1].through;
  out.long = res.stats[0].longPasses + res.stats[1].longPasses;
  out.crosses = res.stats[0].crosses + res.stats[1].crosses;
  out.offsides = res.stats[0].offsides + res.stats[1].offsides;
  out.goals = res.score[0] + res.score[1];
  out.shots = res.stats[0].shots + res.stats[1].shots;
  out.possSwitch = res.possSwitch;
  void fwd;
  // Ruch zawodników z pola (piłka w grze): zatrzymania, stanie, dystans, prędkość i przyspieszenie maks.
  let live = 0; let stand = 0; let stops = 0; let distSum = 0; let vMax = 0; let aMax = 0;
  const moving = new Array(N).fill(false);
  const outf = []; for (let j = 0; j < N; j++) if (pos[j] !== 'BR') outf.push(j);
  for (let f = 1; f < nFrames; f++) {
    const dtF = T(f) - T(f - 1);
    for (const j of outf) {
      const d = hyp(X(f, j) - X(f - 1, j), Y(f, j) - Y(f - 1, j));
      if (dtF > 1e-6) { distSum += d; if (d / dtF > vMax) vMax = d / dtF; const a = Math.abs(V(f, j) - V(f - 1, j)) / dtF; if (a > aMax) aMax = a; }
      if (!ph[f]) continue;
      const v = V(f, j);
      if (v > 1) moving[j] = true;
      else if (v < 0.2) { if (moving[j]) stops++; moving[j] = false; }
      if (v < 0.2) stand++;
    }
    if (ph[f]) live++;
  }
  const liveMin = live * dt / 60;
  out.stopsPerMin = stops / outf.length / liveMin;
  out.stand = pct(stand, live * outf.length);
  out.km = distSum / outf.length / 1000;
  out.vMax = vMax; out.aMax = aMax;
  // Tłok: klatki z parą partnerów (z pola) bliżej niż 4 m; pary bliżej niż 2 m poza walką o piłkę (obaj > 5 m od piłki).
  let crowd = [0, 0]; let crowdDef = [0, 0]; let defFr = [0, 0]; let ov2 = 0; let ovFr = 0;
  // Linia obrony (tw. 1), środek drużyny (tw. 2), długość bloku (tw. 3).
  let lineOk = 0; let lineN = 0;
  const cx = [[], []]; const bxs = [[], []];
  const blk = [[0, 0], [0, 0]]; // [suma, n] obrona, atak
  for (let f = 0; f < nFrames; f += 1) {
    if (!ph[f]) continue;
    const bx = R[f * nf + 1]; const by = R[f * nf + 2];
    for (let s = 0; s < 2; s++) {
      const js = outf.filter((j) => side(j) === s);
      let c4 = false; let c2 = false;
      for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) {
        const d = hyp(X(f, js[a]) - X(f, js[b]), Y(f, js[a]) - Y(f, js[b]));
        if (d < 4) c4 = true;
        if (d < 2 && hyp(X(f, js[a]) - bx, Y(f, js[a]) - by) > 5 && hyp(X(f, js[b]) - bx, Y(f, js[b]) - by) > 5) c2 = true;
      }
      const defending = ph[f] !== s + 1;
      if (c4) crowd[s]++;
      if (defending) { defFr[s]++; if (c4) crowdDef[s]++; }
      if (c2) ov2++; ovFr++;
      // Układ drużyny: oś ax w stronę bramki rywala (gospodarze w prawo).
      const ax = (x) => (s === 0 ? x : 105 - x);
      const defs = js.filter((j) => DEF.has(pos[j])); const mids = js.filter((j) => MID.has(pos[j]));
      const bax = ax(bx);
      if (defending && bax < 52.5 && defs.length) {
        const m = defs.reduce((u, j) => u + ax(X(f, j)), 0) / defs.length;
        lineN++; if (defs.every((j) => Math.abs(ax(X(f, j)) - m) <= 4)) lineOk++;
      }
      cx[s].push(js.reduce((u, j) => u + X(f, j), 0) / js.length); bxs[s].push(bx);
      if (defs.length && mids.length) {
        const last = Math.min(...defs.map((j) => ax(X(f, j)))); const top = Math.max(...mids.map((j) => ax(X(f, j))));
        blk[defending ? 0 : 1][0] += top - last; blk[defending ? 0 : 1][1]++;
      }
    }
  }
  out.crowd4 = pct(crowd[0] + crowd[1], 2 * live);
  out.crowd4Def = [pct(crowdDef[0], defFr[0]), pct(crowdDef[1], defFr[1])];
  out.overlap2 = pct(ov2, ovFr);
  out.lineOk = pct(lineOk, lineN);
  const corr = (a, b) => {
    const n = a.length; const ma = a.reduce((u, v) => u + v, 0) / n; const mb = b.reduce((u, v) => u + v, 0) / n;
    let sab = 0; let saa = 0; let sbb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
    return sab / Math.sqrt(saa * sbb);
  };
  out.centroidCorr = (corr(cx[0], bxs[0]) + corr(cx[1], bxs[1])) / 2;
  out.blockDef = blk[0][0] / blk[0][1]; out.blockAtt = blk[1][0] / blk[1][1];
  // Pressing po zmianie posiadania (tw. 6): 1,5 s po zmianie rywale w 6 m od piłki.
  let sw = 0; let ge1 = 0; let gt2 = 0;
  for (let f = 1; f + 8 < nFrames; f++) {
    if (!(ph[f] && ph[f - 1] && ph[f] !== ph[f - 1])) continue;
    const g = f + 8; if (ph[g] !== ph[f]) continue;
    const s = ph[f] === 1 ? 1 : 0; // drużyna broniąca
    const bx = R[g * nf + 1]; const by = R[g * nf + 2];
    let n = 0; for (const j of outf) if (side(j) === s && hyp(X(g, j) - bx, Y(g, j) - by) <= 6) n++;
    sw++; if (n >= 1) ge1++; if (n > 2) gt2++;
  }
  out.pressAfter = [pct(ge1, sw), pct(gt2, sw)];
  // Skoki piłki (> 8 m w jednym kroku 0,2 s, poza przerwą połowy).
  let jumps = 0;
  for (let f = 1; f < nFrames; f++) {
    if (T(f) - T(f - 1) < 1e-6) continue;
    if (hyp(R[f * nf + 1] - R[(f - 1) * nf + 1], R[f * nf + 2] - R[(f - 1) * nf + 2]) > 8) jumps++;
  }
  out.ballJumps = jumps;
  out.ownGoals = res.events.filter((e) => e[1] === 'gol' && e[2].includes('samobój')).length;
  out.blocks = res.events.filter((e) => e[1] === 'blok').length;
  return out;
}
// ---------------------------------------------------------------------------------------------------------------

const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null);

/** Wiersz jednego meczu: miary diagnozy, liczniki, kartki, gole z minutą i stroną. */
function matchRow(res, g, seed) {
  const m = measure(res);
  const S = res.stats;
  const sum = (k) => (S[0][k] ?? 0) + (S[1][k] ?? 0);
  const row = { g: g.id, s: seed, h: res.score[0], a: res.score[1] };
  for (const k of DIAG_KEYS) {
    if (k === 'crowd4DefHome') row[k] = r4(m.crowd4Def[0]);
    else if (k === 'crowd4DefAway') row[k] = r4(m.crowd4Def[1]);
    else if (k === 'pressAfter') row[k] = r4(m.pressAfter[0]);
    else if (k === 'pressAfterGt2') row[k] = r4(m.pressAfter[1]);
    else row[k] = r4(m[k]);
  }
  for (const k of ['onTarget', 'corners', 'fouls', 'throwIns', 'goalKicks', 'freeKicks', 'penalties', 'penGoals', 'spGoals',
    'headers', 'blocked', 'saves']) row[k] = sum(k);
  // Kartki: mecz 2D nie ma ich jeszcze (docs/silnik-2d-braki.md luka 3); liczone ze statystyk albo zdarzeń, gdy powstaną.
  const evN = (re) => res.events.filter((e) => re.test(e[1])).length;
  row.yellow = S[0].yellow !== undefined ? sum('yellow') : evN(/zolt|żółt/);
  row.red = S[0].red !== undefined ? sum('red') : evN(/czerwon/);
  // Strzały bez karnych wg miejsca i obrony bramkarza (zapis strzałów res.shots; bez pola box udział spoza pola brak).
  const np = (res.shots ?? []).filter((x) => !x.pen);
  row.shNP = np.length;
  row.shOut = np.every((x) => typeof x.box === 'boolean') ? np.filter((x) => !x.box).length : null;
  row.sh20 = np.filter((x) => x.dist >= 20).length;
  row.sh25 = np.filter((x) => x.dist >= 25).length;
  row.onNP = np.filter((x) => x.onTarget).length;
  row.savNP = np.filter((x) => x.onTarget && x.outcome !== 'gol').length;
  // Gole: [połowa, minuta, strona strzelca] (minuta jak w relacji: 45+ i 90+ w swojej połowie).
  const h2 = res.meta.half2;
  row.gm = (res.keyEvents ?? []).filter((e) => e[1] === 'gol').map((e) => {
    const t = e[0];
    return t < h2 ? [1, Math.floor(t / 60) + 1, e[3]] : [2, 45 + Math.floor((t - h2) / 60) + 1, e[3]];
  });
  return row;
}

const mean = (a) => { const v = a.filter(Number.isFinite); return v.length ? v.reduce((u, x) => u + x, 0) / v.length : null; };

/** Zbiorcze miary z listy wierszy meczów. */
export function aggregate(rows) {
  const n = rows.length;
  const o = { mecze: n };
  for (const k of [...DIAG_KEYS, ...COUNT_KEYS]) o[k] = r4(mean(rows.map((r) => r[k])));
  const tot = (k) => rows.reduce((u, r) => u + (r[k] ?? 0), 0);
  o.onTargetPct = r4(pct(tot('onTarget'), tot('shots')));
  o.spGoalsPct = r4(pct(tot('spGoals'), tot('goals')));
  o.homeWin = r4(pct(rows.filter((r) => r.h > r.a).length, n));
  o.draws = r4(pct(rows.filter((r) => r.h === r.a).length, n));
  o.awayWin = r4(pct(rows.filter((r) => r.h < r.a).length, n));
  o.nil = r4(pct(rows.filter((r) => r.h + r.a === 0).length, n));
  const gm = rows.flatMap((r) => r.gm);
  o.goals2ndHalfPct = r4(pct(gm.filter((x) => x[0] === 2).length, gm.length));
  o.goalsAfter75Pct = r4(pct(gm.filter((x) => x[0] === 2 && x[1] > 75).length, gm.length));
  // Udziały strzałów (null, gdy wiersze ich nie mają, np. zapis sprzed tej miary).
  const share = (k, d) => (rows.length && rows.every((r) => Number.isFinite(r[k]) && Number.isFinite(r[d])) && tot(d) > 0 ? r4(pct(tot(k), tot(d))) : null);
  o.shotsOutBoxPct = share('shOut', 'shNP');
  o.shots20Pct = share('sh20', 'shNP');
  o.shots25Pct = share('sh25', 'shNP');
  o.savePct = share('savNP', 'onNP');
  const bk = BUCKETS.map(() => 0);
  for (const [half, min] of gm) bk[half === 1 ? Math.min(2, Math.floor((Math.min(min, 45) - 1) / 15)) : 3 + Math.min(2, Math.floor((Math.min(min, 90) - 46) / 15))]++;
  o.goalMinutes = Object.fromEntries(BUCKETS.map((b, i) => [b, r4(pct(bk[i], gm.length))]));
  const sc = {}; const tg = {};
  for (const r of rows) {
    const k = `${r.h}:${r.a}`; sc[k] = (sc[k] ?? 0) + 1;
    const t = r.h + r.a >= 8 ? '8+' : String(r.h + r.a); tg[t] = (tg[t] ?? 0) + 1;
  }
  o.scores = Object.fromEntries(Object.entries(sc).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])));
  o.totalGoals = Object.fromEntries(['0', '1', '2', '3', '4', '5', '6', '7', '8+'].map((k) => [k, tg[k] ?? 0]));
  return o;
}

/** Ocena wartości wobec pasma celu: 'tak', 'nie' albo 'brak' (brak wartości). */
export function inBand(v, c) {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'brak';
  if (Number.isFinite(c.min) && v < c.min) return 'nie';
  if (Number.isFinite(c.max) && (c.maxScisle ? v >= c.max : v > c.max)) return 'nie';
  return 'tak';
}
export const loadTargets = () => JSON.parse(fs.readFileSync(CELE_FILE, 'utf8'));
const num = (v) => String(v).replace('.', ',');
const bandTxt = (c) => (Number.isFinite(c.min) && Number.isFinite(c.max) ? `${num(c.min)}-${num(c.max)}`
  : Number.isFinite(c.min) ? `>= ${num(c.min)}` : `${c.maxScisle ? '<' : '<='} ${num(c.max)}`);
const fmt = (v, d = 2) => (v === null || v === undefined ? '-' : Number(v).toFixed(d).replace('.', ','));

// ---------------------------------------------------------------------------------------------------------------
// Pokrętła kalibracji: ścieżka w ACT z kropkami (indeks tablicy jako liczba, np. match2d.gkD.0).
/** Wartość pod ścieżką w obiekcie (undefined, gdy jej brak). */
export const getPath = (obj, p) => p.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
/** Wpisuje liczbę pod istniejącą ścieżkę liczbową (inaczej błąd: literówka w pliku pokręteł nie przechodzi po cichu). */
export function setPath(obj, p, v) {
  const ks = p.split('.'); const last = ks.pop();
  const par = ks.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
  if (par === null || typeof par !== 'object' || typeof par[last] !== 'number') throw new Error(`Pokrętło: brak liczby pod ścieżką ACT.${p}`);
  if (!Number.isFinite(v)) throw new Error(`Pokrętło ACT.${p}: wartość ${v} nie jest liczbą`);
  par[last] = v;
}
/** Plik pokręteł ({ pokretla: [{ sciezka, wartosc, ... }] }) jako lista [ścieżka, wartość]. */
export function loadKnobValues(file) {
  const K = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(K.pokretla) || !K.pokretla.length) throw new Error(`Plik pokręteł ${file}: brak listy „pokretla”`);
  return K.pokretla.map((k) => [k.sciezka, k.wartosc]);
}
/** Wpisuje wartości [ścieżka, wartość] do ACT (sprawdza wszystkie przed pierwszym wpisem). */
export function applyKnobs(ACT, values) {
  for (const [p] of values) if (typeof getPath(ACT, p) !== 'number') throw new Error(`Pokrętło: brak liczby pod ścieżką ACT.${p}`);
  for (const [p, v] of values) setPath(ACT, p, v);
}

// ---------------------------------------------------------------------------------------------------------------
// Wątek roboczy: świat 7 raz na wątek, drużyny z pamięci, jeden mecz na zadanie.
async function workerMain() {
  const { generateWorld, squadOf } = await import('../src/world/worldGen.js');
  const { clubById } = await import('../src/data/clubs_pl.js');
  const { teamFromSquad } = await import('../src/engine/match2d/teams2d.js');
  const { playMatch } = await import('../src/engine/match2d/match.js');
  const { ACT } = await import('../src/engine/actions/config.js');
  const { hashString } = await import('../src/core/rng.js');
  // Pokrętła kalibracji (opcja --pokretla albo runTasks z setup): tylko ACT tego wątku, przed pierwszym meczem.
  if (workerData?.pokretla) applyKnobs(ACT, workerData.pokretla);
  const W = generateWorld(7);
  const teams = new Map();
  const team = (id, f) => {
    const k = `${id}|${f}`;
    if (!teams.has(k)) teams.set(k, teamFromSquad(clubById(id)?.name ?? id, squadOf(W, id), f));
    return teams.get(k);
  };
  parentPort.on('message', ({ i, task }) => {
    try {
      if (task.typ === 'straznik') {
        // Strażnik: przepływ wyłączony tylko na czas tego meczu, w tym wątku (ACT innych wątków i plik bez zmian).
        const old = ACT.match2d.flow;
        ACT.match2d.flow = false;
        let res;
        try { res = playMatch({ home: team(STRAZNIK.home, STRAZNIK.hF), away: team(STRAZNIK.away, STRAZNIK.aF), seed: task.seed, record: false }); } finally { ACT.match2d.flow = old; }
        const h = (s) => (hashString(s) >>> 0).toString(16);
        parentPort.postMessage({ i, out: { ziarno: task.seed, wynik: res.score.join(':'), zdarzenia: h(JSON.stringify(res.events)), statystyki: h(JSON.stringify(res.stats)), liczba: res.events.length } });
        return;
      }
      const g = task.g;
      const res = task.strzaly ? playMatch({ home: team(g.home, g.hF), away: team(g.away, g.aF), seed: task.seed, shotInfo: true })
        : playMatch({ home: team(g.home, g.hF), away: team(g.away, g.aF), seed: task.seed });
      parentPort.postMessage({ i, out: { ...matchRow(res, g, task.seed), flow: ACT.match2d.flow, ...(task.strzaly ? { strzaly: res.shots } : {}) } });
    } catch (e) {
      parentPort.postMessage({ i, err: String(e?.stack ?? e) });
    }
  });
  parentPort.postMessage({ ready: true });
}

/**
 * Rozdziela zadania na wątki (każdy bierze następne po skończeniu); wyniki w kolejności zadań.
 * setup (kalibracja): { pokretla: [[ścieżka, wartość], ...] } wpisywane do ACT każdego wątku przed meczami.
 */
export function runTasks(tasks, nThreads, onProgress = () => {}, setup = null) {
  return new Promise((resolve, reject) => {
    const out = new Array(tasks.length); let next = 0; let done = 0; let failed = false;
    const n = Math.max(1, Math.min(nThreads, tasks.length));
    const workers = [];
    const feed = (w) => { if (next < tasks.length) { const i = next++; w.postMessage({ i, task: tasks[i] }); } };
    for (let k = 0; k < n; k++) {
      const w = setup ? new Worker(SELF, { workerData: setup }) : new Worker(SELF);
      workers.push(w);
      w.on('message', (msg) => {
        if (failed) return;
        if (msg.ready) { feed(w); return; }
        if (msg.err) { failed = true; workers.forEach((x) => x.terminate()); reject(new Error(msg.err)); return; }
        out[msg.i] = msg.out; done++; onProgress(done, tasks.length);
        if (done === tasks.length) { workers.forEach((x) => x.terminate()); resolve(out); } else feed(w);
      });
      w.on('error', (e) => { if (!failed) { failed = true; workers.forEach((x) => x.terminate()); reject(e); } });
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Strażnik
function loadWzorzec() { try { return JSON.parse(fs.readFileSync(WZORZEC_FILE, 'utf8')); } catch { return null; } }

/** Porównuje mecze strażnika ze wzorcem tego środowiska. Zwraca { status: 'zgodny'|'roznica'|'brak wzorca', roznice }. */
export function checkGuard(now) {
  const base = loadWzorzec()?.wzorce?.[ENV_ID];
  if (!base) return { status: 'brak wzorca', env: ENV_ID, roznice: [] };
  const roznice = [];
  for (const m of now) {
    const b = base.mecze.find((x) => x.ziarno === m.ziarno);
    if (!b) { roznice.push(`ziarno ${m.ziarno}: brak we wzorcu`); continue; }
    const diff = ['wynik', 'zdarzenia', 'statystyki', 'liczba'].filter((k) => b[k] !== m[k]);
    if (diff.length) roznice.push(`ziarno ${m.ziarno}: inne ${diff.join(', ')} (wynik ${b.wynik} -> ${m.wynik})`);
  }
  return { status: roznice.length ? 'roznica' : 'zgodny', env: ENV_ID, roznice };
}
const guardTasks = () => STRAZNIK.seeds.map((seed) => ({ typ: 'straznik', seed }));

function gitHead() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return null; }
}

// ---------------------------------------------------------------------------------------------------------------
// Raport Markdown jednego przebiegu
function reportMd(J) {
  const L = [];
  const { meta: M, straznik: G, cele: C, ogolem: O, grupy: GR } = J;
  L.push(`# Mecz 2D, narzędzie liga: blok ${M.blok} (ziarna ${M.ziarna[0]}-${M.ziarna[1]})`, '');
  L.push(`Data ${M.data}, commit ${M.commit ?? '-'}, środowisko ${M.env}, przepływ ${M.przeplyw ? 'włączony' : 'wyłączony'}, ` +
    `${O.mecze} meczów w ${M.grupy.length} grupach, ${M.watki} wątków, ${fmt(M.czasS / 60, 1)} min.`, '');
  if (M.pokretla) L.push(`Pokrętła kalibracji (wpisane do ACT wątków): ${Object.entries(M.pokretla).map(([p, v]) => `${p} ${num(v)}`).join(', ')}.`, '');
  L.push(`Strażnik (przepływ wyłączony, Legia 4-2-3-1 - Lech 4-3-3, ziarna 1-5): ${G ? G.status : 'pominięty'}` +
    `${G?.roznice?.length ? `; ${G.roznice.join('; ')}` : ''}.`, '');
  L.push('## Cele (wszystkie mecze bloku)', '', '| Miara | Cel | Źródło | Rodzaj | Wynik | W paśmie |', '|---|---|---|---|---|---|');
  for (const [k, c] of Object.entries(C)) L.push(`| ${c.nazwa} (${k}) | ${c.pasmo} | ${c.zrodlo} | ${c.rodzaj} | ${fmt(c.wynik)} | ${c.wPasmie} |`);
  const tg = loadTargets().miary;
  const flag = (k, v) => (tg[k] ? (inBand(v, tg[k]) === 'tak' ? '' : ' (!)') : '');
  L.push('', '## Grupy', '', '(!) = poza pasmem celu dla gole, strzały, 0:0 (test wyjścia fazy 1).', '',
    '| Grupa | Mecze | Gole | Gosp. : goście | Strzały | Celne % | 0:0 % | Gosp. / remis / goście % | SFG % goli | Kartki ż. | Faule | Rożne |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const g of M.grupy) {
    const a = GR[g.id];
    const hg = J.mecze.filter((r) => r.g === g.id); const hs = mean(hg.map((r) => r.h)); const as = mean(hg.map((r) => r.a));
    L.push(`| ${g.id} | ${a.mecze} | ${fmt(a.goals)}${flag('goals', a.goals)} | ${fmt(hs)} : ${fmt(as)} | ${fmt(a.shots, 1)}${flag('shots', a.shots)} | ` +
      `${fmt(a.onTargetPct, 1)} | ${fmt(a.nil, 0)}${flag('nil', a.nil)} | ${fmt(a.homeWin, 0)} / ${fmt(a.draws, 0)} / ${fmt(a.awayWin, 0)} | ` +
      `${fmt(a.spGoalsPct, 0)} | ${fmt(a.yellow, 1)} | ${fmt(a.fouls, 1)} | ${fmt(a.corners, 1)} |`);
  }
  const sila = M.grupy.filter((g) => g.kind === 'sila');
  if (sila.length) {
    L.push('', '## Siła drużyny (Legia jako faworyt)', '', '| Grupa | Legia wygrywa % | Remis % | Legia przegrywa % |', '|---|---|---|---|');
    for (const g of sila) {
      const a = GR[g.id]; const lh = g.home === 'legia';
      L.push(`| ${g.id} | ${fmt(lh ? a.homeWin : a.awayWin, 0)} | ${fmt(a.draws, 0)} | ${fmt(lh ? a.awayWin : a.homeWin, 0)} |`);
    }
  }
  L.push('', '## Wyniki i minuty goli (wszystkie mecze)', '');
  L.push(`Gole w meczu: ${Object.entries(O.totalGoals).map(([k, v]) => `${k}: ${v}`).join(', ')}.`, '');
  L.push(`Najczęstsze wyniki: ${Object.entries(O.scores).slice(0, 12).map(([k, v]) => `${k} (${v})`).join(', ')}.`, '');
  L.push(`Gole wg kwadransów (% goli): ${Object.entries(O.goalMinutes).map(([k, v]) => `${k}: ${fmt(v, 1)}`).join(', ')}; ` +
    `w 2. połowie ${fmt(O.goals2ndHalfPct, 1)} %, po 75. min ${fmt(O.goalsAfter75Pct, 1)} %; ze stałych fragmentów ${fmt(O.spGoalsPct, 1)} %.`, '');
  L.push('## Wszystkie miary (średnio na mecz, wszystkie mecze)', '', '| Miara | Wartość |', '|---|---|');
  for (const k of METRIC_KEYS) L.push(`| ${k} | ${fmt(O[k])} |`);
  L.push('');
  return L.join('\n');
}

/** Ocena celów dla zbioru miar. */
function evalTargets(O) {
  const C = {};
  for (const [k, c] of Object.entries(loadTargets().miary)) {
    C[k] = { nazwa: c.nazwa, pasmo: bandTxt(c), zrodlo: c.zrodlo, rodzaj: c.rodzaj, wynik: O[k] ?? null, wPasmie: inBand(O[k], c) };
  }
  return C;
}

// ---------------------------------------------------------------------------------------------------------------
// Porównanie dwóch przebiegów
export function compareMd(A, B, nameA = 'A', nameB = 'B') {
  const L = [];
  const tg = loadTargets().miary;
  L.push(`# Mecz 2D, porównanie przebiegów`, '', `A: ${nameA} (blok ${A.meta.blok}, commit ${A.meta.commit ?? '-'}, ${A.ogolem.mecze} meczów)`, '',
    `B: ${nameB} (blok ${B.meta.blok}, commit ${B.meta.commit ?? '-'}, ${B.ogolem.mecze} meczów)`, '');
  L.push('## Cele', '', '| Miara | Cel | A | B | B - A | A w paśmie | B w paśmie |', '|---|---|---|---|---|---|---|');
  for (const [k, c] of Object.entries(tg)) {
    const a = A.ogolem[k]; const b = B.ogolem[k];
    L.push(`| ${c.nazwa} (${k}) | ${bandTxt(c)} ${c.zrodlo} | ${fmt(a)} | ${fmt(b)} | ${a !== null && b !== null && a !== undefined && b !== undefined ? fmt(b - a) : '-'} | ${inBand(a, c)} | ${inBand(b, c)} |`);
  }
  L.push('', '## Grupy wspólne (gole, strzały, 0:0 %)', '', '| Grupa | Gole A | Gole B | Strzały A | Strzały B | 0:0 A | 0:0 B |', '|---|---|---|---|---|---|---|');
  for (const id of Object.keys(A.grupy).filter((x) => B.grupy[x])) {
    const a = A.grupy[id]; const b = B.grupy[id];
    L.push(`| ${id} | ${fmt(a.goals)} | ${fmt(b.goals)} | ${fmt(a.shots, 1)} | ${fmt(b.shots, 1)} | ${fmt(a.nil, 0)} | ${fmt(b.nil, 0)} |`);
  }
  L.push('', '## Wszystkie miary', '', '| Miara | A | B | B - A |', '|---|---|---|---|');
  for (const k of METRIC_KEYS) {
    const a = A.ogolem[k]; const b = B.ogolem[k];
    L.push(`| ${k} | ${fmt(a)} | ${fmt(b)} | ${Number.isFinite(a) && Number.isFinite(b) ? fmt(b - a) : '-'} |`);
  }
  L.push('');
  return L.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
async function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const has = (name) => argv.includes(name);
  const nThreads = Number(opt('--watki')) || Math.max(1, Math.min(8, (os.availableParallelism?.() ?? os.cpus().length)));

  if (has('--porownaj')) {
    const i = argv.indexOf('--porownaj'); const fa = argv[i + 1]; const fb = argv[i + 2];
    const md = compareMd(JSON.parse(fs.readFileSync(fa, 'utf8')), JSON.parse(fs.readFileSync(fb, 'utf8')), fa, fb);
    const o = opt('--wyjscie');
    if (o) { fs.writeFileSync(`${o}.md`, md); console.log(`Zapisano: ${path.resolve(`${o}.md`)}`); } else console.log(md);
    return 0;
  }

  if (has('--straznik') || has('--zapisz-wzorzec')) {
    const now = await runTasks(guardTasks(), nThreads);
    if (has('--zapisz-wzorzec')) {
      const W = loadWzorzec() ?? {
        opis: 'Wzorzec strażnika narzędzia tools/mecz2d-liga.mjs: mecz 2D przy wyłączonym przepływie (ACT.match2d.flow false), '
          + 'Legia 4-2-3-1 - Lech 4-3-3, świat 7, ziarna 1-5; skróty FNV-1a zdarzeń i statystyk. Osobno dla każdego środowiska '
          + '(system, procesor, wersja Node), jak tools/wzorzec-lokalny.mjs. Zapis tylko gdy brak wzorca dla środowiska.',
        mecz: { gospodarze: STRAZNIK.home, ustawienieGosp: STRAZNIK.hF, goscie: STRAZNIK.away, ustawienieGosci: STRAZNIK.aF, swiat: STRAZNIK.world },
        wzorce: {},
      };
      if (W.wzorce[ENV_ID]) { console.log(`Wzorzec dla ${ENV_ID} już jest; nie nadpisuję.`); return 1; }
      W.wzorce[ENV_ID] = { data: new Date().toISOString().slice(0, 10), commit: gitHead(), mecze: now };
      fs.mkdirSync(path.dirname(WZORZEC_FILE), { recursive: true });
      fs.writeFileSync(WZORZEC_FILE, `${JSON.stringify(W, null, 1)}\n`);
      console.log(`Zapisano wzorzec strażnika dla ${ENV_ID}: tools/data/mecz2d-wzorzec.json`);
      return 0;
    }
    const G = checkGuard(now);
    console.log(`Strażnik (${ENV_ID}): ${G.status}`);
    for (const r of G.roznice) console.log(`  ${r}`);
    if (G.status === 'brak wzorca') console.log('Zapisz wzorzec na kodzie bez zmian silnika: node tools/mecz2d-liga.mjs --zapisz-wzorzec');
    return G.status === 'zgodny' ? 0 : G.status === 'roznica' ? 1 : 2;
  }

  let blok = opt('--blok') ?? 'robocze';
  if (!BLOKI[blok]) { console.error(`Nieznany blok: ${blok} (robocze albo kontrolne)`); return 2; }
  let [s0, s1] = BLOKI[blok];
  if (opt('--ziarna')) { [s0, s1] = opt('--ziarna').split('-').map(Number); if (!Number.isFinite(s1)) s1 = s0; blok = 'wlasne'; }
  const gsel = opt('--grupy') ? opt('--grupy').split(',') : null;
  const groups = gsel ? GROUPS.filter((g) => gsel.includes(g.id)) : GROUPS;
  if (!groups.length) { console.error(`Brak grup: ${gsel}`); return 2; }
  const seeds = Array.from({ length: s1 - s0 + 1 }, (_, i) => s0 + i);
  // Zapis strzałów (--strzaly plik.jsonl, dziennik Dec 18, 2026): jeden wiersz JSON na strzał (grupa, ziarno, pola zapisu
  // strzału z playMatch shotInfo: odległość, kąt, presja, rodzaj, celność, wynik gol / obrona / blok / niecelny).
  const shotFile = opt('--strzaly');
  const tasks = groups.flatMap((g) => seeds.map((seed) => (shotFile ? { typ: 'mecz', g, seed, strzaly: true } : { typ: 'mecz', g, seed })));
  // Pokrętła kalibracji: wartości z pliku do ACT wątków; strażnik pominięty (mecz celowo inny niż wzorzec).
  const knobs = opt('--pokretla') ? loadKnobValues(opt('--pokretla')) : null;
  const guard = !has('--bez-straznika') && !knobs;
  const all = guard ? [...guardTasks(), ...tasks] : tasks;
  const t0 = Date.now(); let lastP = -1;
  console.log(`Mecz 2D, liga: ${tasks.length} meczów (${groups.length} grup x ${seeds.length} ziaren, blok ${blok})${guard ? ' + strażnik 5 meczów' : ''}, ${nThreads} wątków`);
  if (knobs) console.log(`Pokrętła (${opt('--pokretla')}): ${knobs.map(([p, v]) => `${p} ${v}`).join(', ')}`);
  const res = await runTasks(all, nThreads, (d, n) => {
    const p = Math.floor(20 * d / n);
    if (p > lastP) { lastP = p; process.stdout.write(`  ${d}/${n} (${((Date.now() - t0) / 60000).toFixed(1)} min)\n`); }
  }, knobs ? { pokretla: knobs } : null);
  const gRes = guard ? res.slice(0, STRAZNIK.seeds.length) : null;
  const rows = guard ? res.slice(STRAZNIK.seeds.length) : res;
  const flow = rows[0]?.flow;
  for (const r of rows) delete r.flow;
  if (shotFile) {
    const L = [];
    for (const r of rows) { for (const s of r.strzaly) L.push(JSON.stringify({ g: r.g, s: r.s, ...s })); delete r.strzaly; }
    fs.mkdirSync(path.dirname(path.resolve(shotFile)), { recursive: true });
    fs.writeFileSync(shotFile, L.length ? `${L.join('\n')}\n` : '');
    console.log(`Zapis strzałów: ${L.length} wierszy w ${path.resolve(shotFile)}`);
  }
  const J = {
    wersja: 1,
    meta: {
      data: new Date().toISOString().slice(0, 10), commit: gitHead(), env: ENV_ID, przeplyw: flow, blok, ziarna: [s0, s1],
      grupy: groups, watki: nThreads, czasS: Math.round((Date.now() - t0) / 1000), swiat: 7,
      ...(knobs ? { pokretla: Object.fromEntries(knobs) } : {}),
    },
    straznik: gRes ? { ...checkGuard(gRes), mecze: gRes } : null,
    cele: null,
    ogolem: aggregate(rows),
    grupy: Object.fromEntries(groups.map((g) => [g.id, aggregate(rows.filter((r) => r.g === g.id))])),
    mecze: rows,
  };
  J.cele = evalTargets(J.ogolem);
  const outBase = opt('--wyjscie') ?? path.join(os.tmpdir(), `mecz2d-liga-${blok}`);
  fs.mkdirSync(path.dirname(path.resolve(outBase)), { recursive: true });
  fs.writeFileSync(`${outBase}.json`, `${JSON.stringify(J)}\n`);
  fs.writeFileSync(`${outBase}.md`, reportMd(J));
  const inn = Object.values(J.cele).filter((c) => c.wPasmie === 'tak').length;
  console.log(`Gotowe w ${(J.meta.czasS / 60).toFixed(1)} min. Cele w paśmie: ${inn} z ${Object.keys(J.cele).length}. ` +
    `Strażnik: ${J.straznik ? J.straznik.status : 'pominięty'}.`);
  console.log(`Zapisano: ${path.resolve(`${outBase}.md`)}`);
  console.log(`Zapisano: ${path.resolve(`${outBase}.json`)}`);
  return J.straznik && J.straznik.status === 'roznica' ? 1 : 0;
}

if (!isMainThread) workerMain();
else if (process.argv[1] && path.resolve(process.argv[1]) === SELF) process.exitCode = await main();
