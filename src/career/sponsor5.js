// Hojny sponsor w IV lidze (decyzja E8, docs/iv-liga.md): rzadki lokalny sponsor klubu grywalnej grupy IV ligi.
// Ta sama zasada dla gracza i klubów AI, losowanie z ziarna gry, klubu i roku. Umowa mnoży przychody komercyjne
// w planie sezonu (src/career/finance.js, initClub opts.comMul) i kończy się po kilku sezonach, wcześniej, gdy sponsor
// się wycofa, albo gdy klub opuści grupę. Stałe i wyłącznik: SPONSOR5 w src/config/fourthLeaguePlay.js.
// Stan: game.sponsor5 = { [clubId]: { mul, from, to, kind } } (rok startu sezonu), tylko w karierach z grywalną grupą.

import { Rng } from '../core/rng.js';
import { createMessage } from '../core/inbox.js';
import { CLUBS_PL, inPlayGroup } from '../data/clubs_pl.js';
import { SPONSOR5 } from '../config/fourthLeaguePlay.js';

const KINDS = ['firma transportowa', 'hurtownia budowlana', 'zakład mięsny', 'producent okien', 'deweloper', 'sieć stacji paliw', 'tartak', 'firma budowlana'];
const sname = (d) => `lokalny przedsiębiorca (${d.kind})`;
const fmtMul = (m) => String(m).replace('.', ',');

/**
 * Początek sezonu (year: rok startu, date: 1 lipca): umowy wygasają albo sponsor się wycofuje, kluby grupy bez umowy
 * losują nową. Zwraca wiadomości dla klubu gracza. Bez grywalnej grupy albo z wyłącznikiem: nic (zapis bez zmian).
 */
export function sponsor5Season(game, year, date) {
  if (!SPONSOR5.on || !game?.leagueState?.l4play) { if (game?.sponsor5) delete game.sponsor5; return []; }
  const S = (game.sponsor5 ??= {});
  const out = [];
  const me = game.clubId;
  for (const [id, d] of Object.entries(S)) {
    const quit = d.from < year && new Rng(`hojny-sponsor-koniec:${game.seed}:${id}:${year}`).chance(SPONSOR5.quit);
    if (!inPlayGroup(id) || !game.world?.clubs?.[id] || year > d.to || quit) {
      delete S[id];
      if (id === me && inPlayGroup(id)) out.push(createMessage({ date, key: `hojny-sponsor-koniec:${id}:${year}`, category: 'club', from: 'Dyrektor finansowy', priority: 'important',
        subject: quit ? 'Sponsor wycofuje się wcześniej' : 'Koniec umowy z hojnym sponsorem',
        body: `${quit ? `${sname(d)} kończy wsparcie przed terminem.` : `Umowa z ${sname(d)} wygasła.`} Przychody komercyjne wracają do zwykłego poziomu IV ligi. Plan sezonu w zakładce Transfery, Finanse.` }));
    }
  }
  for (const c of CLUBS_PL) {
    if (!inPlayGroup(c.id) || !game.world?.clubs?.[c.id] || S[c.id]) continue;
    const rng = new Rng(`hojny-sponsor:${game.seed}:${c.id}:${year}`);
    if (!rng.chance(SPONSOR5.chance)) continue;
    const d = { mul: rng.int(SPONSOR5.mul[0] * 2, SPONSOR5.mul[1] * 2) / 2, from: year, to: year + rng.int(SPONSOR5.seasons[0], SPONSOR5.seasons[1]) - 1, kind: rng.pick(KINDS) };
    S[c.id] = d;
    if (c.id === me) out.push(createMessage({ date, key: `hojny-sponsor:${c.id}:${year}`, category: 'club', from: 'Dyrektor finansowy', priority: 'important',
      subject: 'Hojny sponsor wspiera klub',
      body: `${sname(d)} podpisuje umowę z klubem do końca sezonu ${d.to}/${String(d.to + 1).slice(2)}. Przychody komercyjne rosną ${fmtMul(d.mul)} razy. Sponsor może wycofać się wcześniej (co sezon ok. ${Math.round(SPONSOR5.quit * 100)} %). Plan sezonu w zakładce Transfery, Finanse.` }));
  }
  if (!Object.keys(S).length) delete game.sponsor5;
  return out;
}

/** Mnożnik przychodów komercyjnych klubu w planie sezonu (1 bez umowy). */
export const sponsor5Mul = (game, id) => (game?.sponsor5?.[id] && inPlayGroup(id) ? game.sponsor5[id].mul : 1);
