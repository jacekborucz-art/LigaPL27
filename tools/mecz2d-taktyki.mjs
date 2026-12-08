// Porównanie taktyk w meczu 2D (docs/plan-mecz-mur-karne-taktyki.md krok 3): ten sam skład gospodarzy w dwóch
// ustawieniach (formacja i instrukcje) przeciw temu samemu rywalowi na tych samych ziarnach. Miary gospodarzy: podania,
// posiadanie, naciski (początki pressingu), strzały, długie podania, linia obrony bez piłki (średnio najgłębszy
// zawodnik z pola, m od własnej bramki), szerokość z piłką i bez (rozpiętość zawodników z pola w poprzek, m),
// długość drużyny bez piłki. Nic nie zapisuje.
// Użycie: node tools/mecz2d-taktyki.mjs [ziarna, np. 1-3] ['{"formation":"433","tactics":{...}}' dla A] [to samo dla B]
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';

const [seedArg = '1-3', jA, jB] = process.argv.slice(2);
const [s0, s1] = seedArg.includes('-') ? seedArg.split('-').map(Number) : [Number(seedArg), Number(seedArg)];
const W = generateWorld(7);
const SETUPS = {
  // A: posiadanie i wysoki pressing; B: niski blok i gra bezpośrednia (jak w tests/mecz2d.test.mjs).
  A: { formation: '433', tactics: { line: 'high', pressing: 'high', tempo: 'normal', passing: 'short', width: 'wide' } },
  B: { formation: '442', tactics: { line: 'low', pressing: 'low', tempo: 'fast', passing: 'long', width: 'narrow' } },
};
if (jA) SETUPS.A = JSON.parse(jA);
if (jB) SETUPS.B = JSON.parse(jB);
const away = teamFromSquad('Lech', squadOf(W, 'lech'), '433');

/** Miary kształtu gospodarzy z klatek (układ symulacji: gospodarze zawsze w prawo). */
function shape(res) {
  const { nf, nFrames } = res.meta; const R = res.rec;
  const outf = res.teams[0].players.map((p, j) => (p.pos === 'BR' ? -1 : j)).filter((j) => j >= 0);
  let nD = 0; let line = 0; let wD = 0; let len = 0; let nA = 0; let wA = 0;
  for (let f = 0; f < nFrames; f++) {
    const ph = res.phase[f]; if (!ph) continue;
    let xMin = Infinity; let xMax = -Infinity; let yMin = Infinity; let yMax = -Infinity;
    for (const j of outf) { const x = R[f * nf + 4 + j * 4]; const y = R[f * nf + 5 + j * 4]; xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
    if (ph === 2) { nD++; line += xMin; wD += yMax - yMin; len += xMax - xMin; } else { nA++; wA += yMax - yMin; }
  }
  return { line: line / nD, widthDef: wD / nD, length: len / nD, widthAtt: wA / nA };
}

const keys = ['passes', 'possession', 'presses', 'shots', 'longPasses', 'goals', 'tacklesWon', 'intercepts'];
const out = {};
for (const [id, S] of Object.entries(SETUPS)) {
  const home = teamFromSquad('Legia', squadOf(W, 'legia'), S.formation, S.tactics);
  const acc = {}; let n = 0;
  for (let s = s0; s <= s1; s++) {
    const r = playMatch({ home, away, seed: s });
    const m = { ...Object.fromEntries(keys.map((k) => [k, r.stats[0][k]])), ...shape(r), oppPasses: r.stats[1].passes, oppShots: r.stats[1].shots };
    for (const [k, v] of Object.entries(m)) acc[k] = (acc[k] ?? 0) + v;
    n++;
  }
  out[id] = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v / n]));
  console.log(`${id}: ${S.formation} ${JSON.stringify(S.tactics)}`);
}
console.log(`Legia (różne taktyki) - Lech (433), ziarna ${s0}-${s1}, średnio na mecz`);
console.log(`${'miara'.padEnd(14)}${'A'.padStart(9)}${'B'.padStart(9)}`);
for (const k of Object.keys(out.A)) console.log(`${k.padEnd(14)}${out.A[k].toFixed(1).padStart(9)}${out.B[k].toFixed(1).padStart(9)}`);
