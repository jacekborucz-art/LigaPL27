// Prototyp pełnego meczu 2D (etap 1, docs/plan-prototyp-mecz.md): jeden mecz od rozpoczęcia do końca (2 x 45 min
// + stałe 2 min w każdej połowie), statystyki, czas liczenia i plik podglądu tools/mecz2d-mecz.json (klipy kluczowych
// akcji i cały mecz co 1 s; otwierać w tools/podglad-ruchu.html).
// Użycie: node tools/mecz2d.mjs [ziarno] [klub-gospodarzy] [klub-gości] [formacja-gosp.] [formacja-gości]
//   domyślnie: ziarno 1, legia - lech, 4231 - 433 (kadry ze świata gry generateWorld(7), skład asystenta).
import fs from 'node:fs';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { clubById } from '../src/data/clubs_pl.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { toViewerJSON } from '../src/engine/match2d/viewer.js';

const [seedArg, hId = 'legia', aId = 'lech', hF = '4231', aF = '433'] = process.argv.slice(2);
const seed = Number.isFinite(Number(seedArg)) ? Number(seedArg) : 1;
const W = generateWorld(7);
const name = (id) => clubById(id)?.name ?? id;
const squad = (id) => {
  const s = squadOf(W, id);
  if (!s || s.length < 11) throw new Error(`Brak kadry klubu ${id}`);
  return s;
};
const home = teamFromSquad(name(hId), squad(hId), hF);
const away = teamFromSquad(name(aId), squad(aId), aF);

const t0 = performance.now();
const res = playMatch({ home, away, seed });
const tSim = performance.now() - t0;
const t1 = performance.now();
const out = toViewerJSON(res);
const txt = JSON.stringify(out);
const tOut = performance.now() - t1;
const file = new URL('./mecz2d-mecz.json', import.meta.url);
fs.writeFileSync(file, txt);

const [S0, S1] = res.stats;
const row = (label, k, f = (v) => v) => console.log(`${label.padEnd(26)}${String(f(S0[k])).padStart(8)}${String(f(S1[k])).padStart(8)}`);
console.log(`Mecz 2D, ziarno ${seed}: ${home.name} (${res.teams[0].formation}) ${res.score[0]}:${res.score[1]} ${away.name} (${res.teams[1].formation})`);
console.log(`${''.padEnd(26)}${'gosp.'.padStart(8)}${'goście'.padStart(8)}`);
row('Gole', 'goals');
row('Strzały', 'shots');
row('Strzały celne', 'onTarget');
row('Strzały zablokowane', 'blocked');
row('Obrony bramkarza', 'saves');
row('Faule', 'fouls');
row('Rzuty rożne', 'corners');
row('Auty (wykonane)', 'throwIns');
row('Rzuty od bramki', 'goalKicks');
row('Rzuty wolne', 'freeKicks');
row('Spalone', 'offsides');
row('Mury (rywala)', 'walls');
row('Strzały z wolnego przy murze', 'fkShots');
row('Strzały w mur', 'wallBlocked');
row('Rzuty karne', 'penalties');
row('Gole z karnych', 'penGoals');
row('Gole ze stałych fragmentów', 'spGoals');
row('Posiadanie %', 'possession');
row('Podania', 'passes');
row('Podania celne', 'passesOk');
console.log(`${'Celność podań %'.padEnd(26)}${String(Math.round(100 * S0.passesOk / Math.max(1, S0.passes))).padStart(8)}${String(Math.round(100 * S1.passesOk / Math.max(1, S1.passes))).padStart(8)}`);
row('Podania długie', 'longPasses');
row('Dośrodkowania', 'crosses');
row('Przechwyty', 'intercepts');
row('Próby odbioru', 'tackles');
console.log(`Czas: symulacja ${(tSim / 1000).toFixed(2)} s, zapis ${(tOut / 1000).toFixed(2)} s; plik ${fileURLToPathSafe(file)} ${(txt.length / 1e6).toFixed(1)} MB, ${out.scenarios.length} scenariuszy (${out.scenarios.length - 1} klipów + pełny mecz)`);

function fileURLToPathSafe(u) { return decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, '$1'); }
