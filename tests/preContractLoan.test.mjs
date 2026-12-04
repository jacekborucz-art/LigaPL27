// Umowa od 1 lipca (prekontrakt) a wypożyczenie (Dec 4, 2026, paczka 1): klub może wypożyczyć zawodnika z umową
// od 1 lipca z innym klubem tylko do końca sezonu, bez opcji i obowiązku wykupu oraz pierwokupu; umowa przetrwa
// wypożyczenie, zawodnik wraca 30 czerwca i 1 lipca przechodzi do nowego klubu. Te same zasady dla gracza i AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { clubById } from '../src/data/clubs_pl.js';
import { signUserPre, applyPreContracts, earlyBuy } from '../src/career/preContracts.js';
import { createLoan, loanTerms, loanBlockers, returnLoansAtRollover } from '../src/career/loans.js';
import { applySeasonState } from '../src/season/rollover.js';
import '../src/season/dailySystems.js';

function newGame(date) {
  applySeasonState({});
  const g = { seed: 49, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(49);
  g.season = createSeason(49, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 });
  ensureCareer(g);
  processDay(g);
  g.date = date;
  return g;
}

test('Prekontrakt gracza przetrwa wypożyczenie zawodnika przez jego klub; 1 lipca zawodnik przechodzi do gracza', () => {
  const g = newGame('2027-02-05');
  const ends = Object.values(g.world.players).filter((p) => p.clubId && p.clubId !== 'widzew' && clubById(p.clubId)?.tier <= 2 && p.contract?.until === '2027-06-30' && !p.loan && !p.preContract);
  const [p, q] = ends.filter((x) => signUserPre(g, x.id, { wage: 6000, years: 2, signOn: 0, agentFee: 0 }).ok);
  assert.ok(p && q, 'dwa prekontrakty gracza');
  const parent = p.clubId;
  const to = ['lech', 'legia', 'rakow', 'pogon', 'gornik'].find((id) => id !== parent && g.world.clubs[id]);
  // Wypożyczenie z opcją wykupu albo pierwokupem: zablokowane; zwykłe do końca sezonu: dozwolone
  const withOption = loanTerms(g, p, { type: 'runda', share: 100, optionFee: 2e6 });
  assert.match(loanBlockers(g, p, to, withOption) ?? '', /umowę od 1 lipca/);
  assert.match(loanBlockers(g, p, to, loanTerms(g, p, { type: 'runda', share: 100, firstRefusal: true })) ?? '', /pierwokupu/);
  const plain = loanTerms(g, p, { type: 'runda', share: 100 });
  assert.equal(loanBlockers(g, p, to, plain), null);
  createLoan(g, p.id, to, plain);
  assert.equal(p.clubId, to);
  assert.ok(p.loan && p.loan.until <= '2027-06-30');
  assert.equal(p.preContract?.club, 'widzew', 'umowa od 1 lipca nie znika po wypożyczeniu');
  // Wcześniejszy transfer zimą: nie w trakcie wypożyczenia
  const eb = earlyBuy(g, p.id);
  assert.equal(eb.ok, false);
  assert.match(eb.text, /wypożyczony/);
  // Koniec sezonu: powrót z wypożyczenia, potem umowa od 1 lipca
  returnLoansAtRollover(g, '2027-06-30', '2027-07-01');
  const rep = applyPreContracts(g, '2027-07-01');
  assert.equal(p.clubId, 'widzew');
  assert.ok(!p.loan && !p.preContract);
  assert.ok(g.world.clubs.widzew.squad.includes(p.id));
  assert.ok(!g.world.clubs[to].squad.includes(p.id) && !g.world.clubs[parent].squad.includes(p.id));
  assert.ok(!(g.world.clubs[parent].loaned ?? []).includes(p.id));
  assert.equal(p.contract.until, '2029-06-30');
  assert.ok(rep.in.some((x) => x.startsWith(p.name)));
});

test('Wypożyczenie trwające 1 lipca (stary zapis): umowa od 1 lipca kończy je i przenosi zawodnika', () => {
  const g = newGame('2027-02-05');
  const p = Object.values(g.world.players).find((x) => x.clubId && x.clubId !== 'widzew' && clubById(x.clubId)?.tier <= 2 && x.contract?.until === '2027-06-30' && !x.loan && !x.preContract && signUserPre(g, x.id, { wage: 6000, years: 2, signOn: 0, agentFee: 0 }).ok);
  const to = ['lech', 'legia', 'rakow'].find((id) => id !== p.clubId);
  createLoan(g, p.id, to, loanTerms(g, p, { type: 'runda', share: 100 }));
  applyPreContracts(g, '2027-07-01');
  assert.equal(p.clubId, 'widzew');
  assert.ok(!p.loan);
  assert.ok(!g.world.clubs[to].squad.includes(p.id));
});

test('W toku, „odchodzą od 1 lipca”: zawodnicy gracza (także wypożyczeni z klubu), bez wypożyczonych do klubu gracza', async () => {
  const { preOutList } = await import('../src/ui/transferDealsView.js');
  const g = newGame('2027-02-05');
  const start = '2027-07-01';
  const mine = squadOf(g.world, 'widzew').filter((x) => !x.loan && x.contract?.until === '2027-06-30');
  const own = mine[0];
  own.preContract = { club: 'legia', foreign: null, start, signedOn: g.date, contract: { wage: 5000, until: '2029-06-30', years: 2 } };
  // zawodnik innego klubu wypożyczony do klubu gracza, z umową od 1 lipca gdzie indziej
  const guest = Object.values(g.world.players).find((x) => x.clubId && x.clubId !== 'widzew' && clubById(x.clubId)?.tier <= 2 && x.contract?.until === '2027-06-30' && !x.loan && (x.age ?? 30) <= 21)
    ?? Object.values(g.world.players).find((x) => x.clubId && x.clubId !== 'widzew' && x.contract?.until === '2027-06-30' && !x.loan);
  createLoan(g, guest.id, 'widzew', loanTerms(g, guest, { type: 'runda', share: 100 }));
  guest.preContract = { club: 'lech', foreign: null, start, signedOn: g.date, contract: { wage: 5000, until: '2029-06-30', years: 2 } };
  // zawodnik gracza wypożyczony do innego klubu, z umową od 1 lipca
  const out = mine.find((x) => x !== own);
  createLoan(g, out.id, 'rakow', loanTerms(g, out, { type: 'runda', share: 100 }));
  out.preContract = { club: 'pogon', foreign: null, start, signedOn: g.date, contract: { wage: 5000, until: '2029-06-30', years: 2 } };
  const ids = preOutList(g).map((p) => p.id);
  assert.ok(ids.includes(own.id));
  assert.ok(ids.includes(out.id), 'wypożyczony z klubu gracza');
  assert.equal(guest.clubId, 'widzew');
  assert.ok(!ids.includes(guest.id), 'wypożyczony do klubu gracza nie odchodzi od nas');
});
