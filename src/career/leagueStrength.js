// Siła polskiej ekstraklasy do przesunięcia klubów zagranicznych (B1). Miara jak w szybkiej symulacji: średnia top 14
// ovr klubu, bez najsilniejszego i najsłabszego klubu. Przesunięcie = siła teraz minus siła na starcie gry (game.leagueS0).
import { CLUBS_PL } from '../data/clubs_pl.js';
import { squadOf } from '../world/worldGen.js';
import { setForeignDrift } from '../season/foreignDrift.js';

const ovrTop14 = (world, cid) => {
  const p = squadOf(world, cid).map((x) => x.ovr ?? 0).sort((a, b) => b - a).slice(0, 14);
  return p.length ? p.reduce((a, b) => a + b, 0) / p.length : 0;
};

/** Średnia siła ekstraklasy bez najsilniejszego i najsłabszego klubu. */
export function ekstraStrength(world) {
  const v = CLUBS_PL.filter((c) => c.tier === 1 && world.clubs[c.id]).map((c) => ovrTop14(world, c.id)).sort((a, b) => a - b);
  const t = v.length > 2 ? v.slice(1, -1) : v;
  return t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
}

/** Start sezonu: przelicza przesunięcie i zapisuje je w grze (game.leagueDrift); pierwszy raz zapamiętuje siłę startową. */
export function updateLeagueDrift(game) {
  const now = ekstraStrength(game.world);
  game.leagueS0 ??= now;
  game.leagueDrift = Math.round((now - game.leagueS0) * 1000) / 1000;
  setForeignDrift(game.leagueDrift);
  return game.leagueDrift;
}

/** Wczytanie zapisu albo start gry: ustawia przesunięcie klubów zagranicznych z zapisanej gry. */
export function restoreLeagueDrift(game) {
  if (game.world && game.leagueS0 == null) game.leagueS0 = ekstraStrength(game.world);
  setForeignDrift(game.leagueDrift ?? 0);
}
