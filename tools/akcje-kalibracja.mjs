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
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Rng } from '../src/core/rng.js';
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

/** Jeden mecz z dzisiejszego silnika (ACTIONS.on z parametru, dziś bez wpływu — krok 0 jeszcze nic nim nie steruje). */
function playOne(world, seed, actionsOn) {
  setActions({ on: actionsOn });
  const M = createMatch({
    seed: `akcje-kalibracja:${seed}`,
    home: side(world, 'lech', 'h'), away: side(world, 'legia', 'a'),
    ctx: { refStrict: 1, attendance: 0.7 },
  });
  const t0 = performance.now();
  runToEnd(M);
  const ms = performance.now() - t0;
  return { ms, stats: statsFromEvents(M.events), minute: M.minute };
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
  on.push(playOne(world, i, true)); // dziś identyczne co off: ACTIONS.on jeszcze nigdzie nie czytany w logice meczu
}

const mOff = avgMetrics(off); const mOn = avgMetrics(on);
const budget = stepBudget(mOff.minuteAvg);

console.log('\nMetryki (ACTIONS.on = false, dzisiejszy silnik, punkt odniesienia rozdz. 1.4/4.1):');
console.log(`  Czas meczu: ${mOff.msAvg} ms, długość z doliczonym czasem: ${mOff.minuteAvg} min`);
console.log(`  Gole/mecz: ${mOff.goalsAvg}, strzały/mecz: ${mOff.shotsAvg}, xG/mecz: ${mOff.xgAvg}, posiadanie gospodarza: ${mOff.possessionHome} %`);

console.log('\nTo samo z ACTIONS.on = true (krok 0: musi wyjść identyczne, bo wyłącznik jeszcze nic nie zmienia):');
const same = ['msAvg', 'goalsAvg', 'shotsAvg', 'xgAvg', 'possessionHome'].every((k) => Math.abs(mOn[k] - mOff[k]) < (k === 'msAvg' ? Infinity : 1e-9));
console.log(`  Gole/mecz: ${mOn.goalsAvg}, strzały/mecz: ${mOn.shotsAvg}, xG/mecz: ${mOn.xgAvg}, posiadanie gospodarza: ${mOn.possessionHome} % -> ${same ? 'ZGODNE (poza czasem)' : 'RÓŻNE! regresja w kroku 0'}`);

console.log('\nBudżet obliczeń kinematyki ruchu (rozdz. 2.8, 3.7) — projekcja, ruch 2D jeszcze nie istnieje (krok B):');
console.log(`  Krok całkowania ACT.step = ${ACT.step} s, mecz ${budget.seconds} s`);
console.log(`  Kroków całkowania na zawodnika: ${budget.stepsPerPlayer}`);
console.log(`  Kroków-zawodnik na mecz (22 na boisku, bez separacji i zapytań kontrola()): ${budget.stepsPerMatch22}`);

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
setActions(ACTIONS_OFF); // porządek: narzędzie zostawia wyłącznik w stanie domyślnym
