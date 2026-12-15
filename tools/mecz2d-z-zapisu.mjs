// Mecz 2D z zapisu gry (plik eksportu z menu Zapis): kadry i atrybuty zawodników z game.world,
// ustawienia gracza z game.tactics (tylko klub gracza), wynik zapisuje plik podglądu tools/podglad-ruchu.html.
// Tylko odczyt: nie zmienia zapisu ani stanu gry.
// Użycie: node tools/mecz2d-z-zapisu.mjs --zapis plik.json --gosp <id klubu> --gosc <id klubu>
//         [--formacja-gosp 4231] [--formacja-gosc 433] [--ziarno 1] [--wyjscie plik.json]
// Bez --zapis: świat testowy generateWorld(7) (ta sama kadra co tools/mecz2d.mjs), do sprawdzenia narzędzia.
import fs from 'node:fs';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { clubById } from '../src/data/clubs_pl.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { toViewerJSON } from '../src/engine/match2d/viewer.js';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const zapisPath = opt('--zapis', null);
const gosp = opt('--gosp', 'legia');
const gosc = opt('--gosc', 'lech');
const fGosp = opt('--formacja-gosp', null); // null: formacja z zapisu gracza, a dla innych klubów 4231
const fGosc = opt('--formacja-gosc', null);
const ziarno = Number(opt('--ziarno', '1'));
const wyjscie = opt('--wyjscie', 'tools/mecz2d-zapis.json');

let world; let owner = null;
if (zapisPath) {
  const rec = JSON.parse(fs.readFileSync(zapisPath, 'utf-8'));
  const game = rec.game ?? rec; // eksport zapisuje cały rekord: { slot, version, savedAt, summary, game }
  if (rec.version !== undefined && rec.version !== 1) throw new Error(`Zapis w wersji ${rec.version}, narzędzie obsługuje wersję 1.`);
  if (!game.world || !game.world.clubs) throw new Error('W zapisie brak świata (game.world). Wybierz plik eksportu z menu Zapis.');
  world = game.world;
  owner = { clubId: game.clubId ?? null, tactics: game.tactics ?? null };
} else {
  world = generateWorld(7);
}

const name = (id) => clubById(id)?.name ?? world.names?.[id] ?? id;
const squad = (id) => {
  const s = squadOf(world, id);
  if (!s || s.length < 11) throw new Error(`Brak kadry klubu ${id} w świecie (za mało zawodników: ${s?.length ?? 0}).`);
  return s;
};
const formOf = (id, arg, dflt) => {
  if (arg) return arg;
  if (owner?.clubId === id && owner.tactics?.formation) return owner.tactics.formation;
  return dflt;
};
const home = teamFromSquad(name(gosp), squad(gosp), formOf(gosp, fGosp, '4231'));
const away = teamFromSquad(name(gosc), squad(gosc), formOf(gosc, fGosc, '433'));
const res = playMatch({ home, away, seed: ziarno });
const out = toViewerJSON(res);
fs.writeFileSync(wyjscie, JSON.stringify(out));
const [S0, S1] = res.stats;
console.log(`Mecz 2D z ${zapisPath ? 'zapisu' : 'świata testowego'}, ziarno ${ziarno}: ${home.name} (${res.teams[0].formation}) ${res.score[0]}:${res.score[1]} ${away.name} (${res.teams[1].formation})`);
console.log(`Strzały ${S0.shots}:${S1.shots}, celne ${S0.onTarget}:${S1.onTarget}, rożne ${S0.corners}:${S1.corners}, faule ${S0.fouls}:${S1.fouls}`);
console.log(`Plik podglądu: ${wyjscie} (otwórz w tools/podglad-ruchu.html)`);
if (owner?.clubId) console.log(`Zapis gracza: klub ${owner.clubId}; formacja gracza z zapisu (jeśli nie podano --formacja-gosp).`);
