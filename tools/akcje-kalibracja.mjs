// Silnik akcji (Etap 3, krok 0; docs/silnik-akcje.md rozdz. 5 "Krok 0" i rozdz. 8 "Ryzyka"). Narzędzie z dwiema
// częściami:
//   1. Metryki dzisiejszego silnika (rozdz. 1.4, 4.1: strzały, gole, posiadanie, celność) jako punkt odniesienia
//      dla kolejnych kroków (A i dalej) — czy ciąg akcji w sektorach zmienia te liczby, i jak bardzo.
//   2. Budżet obliczeń kinematyki ruchu (rozdz. 2.8 i 3.7): krok 0 ma to zmierzyć jako pierwszą rzecz, zanim
//      powstanie reszta silnika akcji. Ruch 2D jeszcze nie istnieje (to dopiero krok B), więc tu liczymy
//      PROJEKCJĘ kroków całkowania z ACT.step i długości meczu — ten sam rachunek co w dzienniku (ok. 627 000
//      kroków-zawodnik na mecz), tak żeby każdy kolejny krok mógł porównać realny koszt z tą projekcją.
// Uruchomienie: node tools/akcje-kalibracja.mjs [liczba meczów]
//   --save   zapisuje wynik jako punkt odniesienia (tools/akcje-kalibracja-baseline.json)
// Bez --save porównuje z punktem odniesienia, jeśli istnieje. Nie jest częścią npm test (czasy zależą od komputera).
// Krok A.1 (docs/plan-krok-a1.md): drugi przebieg z włączonym cieniem ataku pozycyjnego (ACTIONS.on, ACTIONS.shadowPoz
// i ctx.actions) musi dać mecz bit w bit taki sam (skrót zdarzeń, M.rng, wyniku i zawodników); narzędzie podaje też
// metryki cienia z M.shadow (ciągi na mecz, strzały na ciąg, xG na strzał, oczekiwane gole, końce ciągów).
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Rng, hashString } from '../src/core/rng.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { clubById } from '../src/data/clubs_pl.js';
import { createMatch, runToEnd } from '../src/engine/match/match.js';
import { statsFromEvents } from '../src/engine/matchStats.js';
import { ACT, ACTIONS_OFF, setActions } from '../src/engine/actions/config.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const save = process.argv.includes('--save');
const N = Number(args[0] ?? 30);
const BASE = new URL('./akcje-kalibracja-baseline.json', import.meta.url);

function side(world, id, pre) {
  const sq = squadOf(world, id).map((p) => ({ ...p, id: pre + p.id }));
  return { club: { ...clubById(id), id: pre + id }, squad: sq, tactics: createTactics(sq), ai: true };
}

/** Skrót meczu do porównania wyłączony-włączony: zdarzenia, stan M.rng, wynik, stan zawodników. */
function digest(M) {
  const fin = M.teams.map((T) => T.players.concat(T.bench).map((x) => [x.id, x.base, x.cond, x.Z, x.ev, x.g, x.ast, x.sh, x.tk, x.on, x.sentOff]));
  return [hashString(JSON.stringify(M.events)), M.rng.state, `${M.score[0]}:${M.score[1]}`, hashString(JSON.stringify(fin))].join('|');
}

/** Jeden mecz z dzisiejszego silnika; actionsOn: wyłącznik główny, cień ataku pozycyjnego (krok A.1) i ctx.actions. */
function playOne(world, seed, actionsOn) {
  setActions({ on: actionsOn, shadowPoz: actionsOn });
  const M = createMatch({
    seed: `akcje-kalibracja:${seed}`,
    home: side(world, 'lech', 'h'), away: side(world, 'legia', 'a'),
    ctx: { refStrict: 1, attendance: 0.7, actions: actionsOn },
  });
  const t0 = performance.now();
  runToEnd(M);
  const ms = performance.now() - t0;
  return { ms, stats: statsFromEvents(M.events), minute: M.minute, digest: digest(M), shadow: M.shadow?.poz ?? [], M };
}

function avgMetrics(rows) {
  const n = rows.length;
  const sum = (f) => rows.reduce((s, r) => s + f(r), 0) / n;
  return {
    msAvg: Math.round(sum((r) => r.ms) * 10) / 10,
    minuteAvg: Math.round(sum((r) => r.minute) * 10) / 10,
    goalsAvg: Math.round(sum((r) => r.stats[0].goals + r.stats[1].goals) * 100) / 100,
    shotsAvg: Math.round(sum((r) => r.stats[0].shots + r.stats[1].shots) * 100) / 100,
    xgAvg: Math.round(sum((r) => r.stats[0].xg + r.stats[1].xg) * 1000) / 1000,
    possessionHome: Math.round(sum((r) => r.stats[0].possession) * 10) / 10,
  };
}

/** Projekcja kroków całkowania (rozdz. 2.8, 3.7): minuty meczu (z doliczonym czasem) x 60 s / ACT.step, x 22. */
function stepBudget(minuteAvg) {
  const seconds = minuteAvg * 60;
  const stepsPerPlayer = Math.round(seconds / ACT.step);
  return { seconds: Math.round(seconds), stepsPerPlayer, stepsPerMatch22: stepsPerPlayer * 22 };
}

const world = generateWorld(7);
console.log(`Kalibracja silnika akcji, krok 0: ${N} meczów Lech-Legia (metryki dzisiejszego silnika + projekcja kroków).`);

const off = []; const on = [];
for (let i = 0; i < N; i++) {
  off.push(playOne(world, i, false));
  on.push(playOne(world, i, true)); // krok A.1: cień tylko zapisuje M.shadow, mecz musi wyjść identyczny co off
}

const mOff = avgMetrics(off); const mOn = avgMetrics(on);
const budget = stepBudget(mOff.minuteAvg);

console.log('\nMetryki (ACTIONS.on = false, dzisiejszy silnik, punkt odniesienia rozdz. 1.4/4.1):');
console.log(`  Czas meczu: ${mOff.msAvg} ms, długość z doliczonym czasem: ${mOff.minuteAvg} min`);
console.log(`  Gole/mecz: ${mOff.goalsAvg}, strzały/mecz: ${mOff.shotsAvg}, xG/mecz: ${mOff.xgAvg}, posiadanie gospodarza: ${mOff.possessionHome} %`);

console.log('\nTo samo z ACTIONS.on, ACTIONS.shadowPoz i ctx.actions = true (krok A.1: cień nie może zmienić meczu):');
const same = ['msAvg', 'goalsAvg', 'shotsAvg', 'xgAvg', 'possessionHome'].every((k) => Math.abs(mOn[k] - mOff[k]) < (k === 'msAvg' ? Infinity : 1e-9));
const diffMatches = off.filter((r, i) => r.digest !== on[i].digest).length;
console.log(`  Gole/mecz: ${mOn.goalsAvg}, strzały/mecz: ${mOn.shotsAvg}, xG/mecz: ${mOn.xgAvg}, posiadanie gospodarza: ${mOn.possessionHome} % -> ${same ? 'ZGODNE (poza czasem)' : 'RÓŻNE! regresja'}`);
console.log(`  Skrót meczu (zdarzenia, M.rng, wynik, zawodnicy): ${diffMatches ? `RÓŻNY w ${diffMatches} z ${N} meczów! regresja` : `identyczny w ${N} z ${N} meczów`}`);
console.log(`  Czas meczu: bez cienia ${mOff.msAvg} ms, z cieniem ${mOn.msAvg} ms`);
console.log(shadowReport(on));

console.log('\nBudżet obliczeń kinematyki ruchu (rozdz. 2.8, 3.7) — projekcja, ruch 2D jeszcze nie istnieje (krok B):');
console.log(`  Krok całkowania ACT.step = ${ACT.step} s, mecz ${budget.seconds} s`);
console.log(`  Kroków całkowania na zawodnika: ${budget.stepsPerPlayer}`);
console.log(`  Kroków-zawodnik na mecz (22 na boisku, bez separacji i zapytań kontrola()): ${budget.stepsPerMatch22}`);

/** Metryki cienia ataku pozycyjnego (krok A.1) z M.shadow.poz meczów z włączonym cieniem. */
function shadowReport(rows) {
  const recs = rows.flatMap((r) => r.shadow);
  const n = recs.length; const shots = recs.filter((r) => r.end === 'shot');
  const xg = shots.reduce((s, r) => s + r.xg, 0);
  const pct = (v, d) => (d ? `${Math.round((v / d) * 1000) / 10} %` : '-');
  const ends = {}; const kinds = {}; const lens = {}; const pos = {};
  for (const r of recs) { ends[r.end] = (ends[r.end] ?? 0) + 1; lens[r.n] = (lens[r.n] ?? 0) + 1; if (r.kind) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1; }
  for (const row of rows) {
    const byId = new Map(row.M.teams.flatMap((T) => T.players.concat(T.bench)).map((x) => [x.id, x.p.pos]));
    for (const r of row.shadow) if (r.end === 'shot') pos[byId.get(r.shooter)] = (pos[byId.get(r.shooter)] ?? 0) + r.xg;
  }
  // Czułość na różnicę siły: strzały na ciąg przy delta dodatniej i ujemnej
  const up = recs.filter((r) => r.delta > 0); const dn = recs.filter((r) => r.delta <= 0);
  const sh = (xs) => (xs.length ? Math.round((xs.filter((r) => r.end === 'shot').length / xs.length) * 1000) / 1000 : 0);
  const fmt = (o, d) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, d)}`).join(', ');
  return [
    '\nCień ataku pozycyjnego (krok A.1, M.shadow, tylko pomiar):',
    `  Ciągi POZ na mecz: ${Math.round((n / rows.length) * 100) / 100}, strzały na ciąg: ${n ? Math.round((shots.length / n) * 1000) / 1000 : 0}, xG na strzał cienia: ${shots.length ? Math.round((xg / shots.length) * 1000) / 1000 : 0}`,
    `  Oczekiwane gole z cienia (suma xG) na mecz: ${Math.round((xg / rows.length) * 100) / 100}, strzały cienia na mecz: ${Math.round((shots.length / rows.length) * 100) / 100}`,
    `  Końce ciągów: ${fmt(ends, n)}`,
    `  Rodzaje strat i strzałów: ${fmt(kinds, n)}`,
    `  Długość ciągu (akcje): ${Object.entries(lens).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}: ${pct(v, n)}`).join(', ')}`,
    `  Strzały na ciąg przy delta > 0: ${sh(up)} (${up.length} ciągów), przy delta <= 0: ${sh(dn)} (${dn.length} ciągów)`,
    `  Udział xG cienia wg pozycji strzelca: ${fmt(pos, xg)}`,
  ].join('\n');
}

let base = null;
try { base = JSON.parse(fs.readFileSync(BASE, 'utf8')); } catch { /* brak punktu odniesienia */ }
const result = { date: new Date().toISOString().slice(0, 10), n: N, off: mOff, on: mOn, budget };
if (base) {
  const d = (now, was) => (was ? ` (${now >= was ? '+' : ''}${Math.round(((now - was) / was) * 100)} % wobec ${was})` : '');
  console.log('\nWobec zapisanego punktu odniesienia:');
  console.log(`  Czas meczu: ${mOff.msAvg} ms${d(mOff.msAvg, base.off?.msAvg)}`);
  console.log(`  Kroków-zawodnik na mecz: ${budget.stepsPerMatch22}${d(budget.stepsPerMatch22, base.budget?.stepsPerMatch22)}`);
}
if (save) { fs.writeFileSync(BASE, `${JSON.stringify(result, null, 2)}\n`); console.log(`\nZapisano punkt odniesienia: ${BASE.pathname}`); }
setActions({ ...ACTIONS_OFF, shadowPoz: false }); // porządek: narzędzie zostawia wyłączniki w stanie domyślnym
