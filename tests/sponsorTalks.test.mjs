// Rozmowy ze sponsorami, tryb automatyczny, bandy, gwarancja frekwencji i wpływ stadionu (docs/sponsoring.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay, addDays } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { Rng } from '../src/core/rng.js';
import { clubById } from '../src/data/clubs_pl.js';
import { SEASON_YEAR } from '../src/config/calendar2026.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { FIN_LABELS } from '../src/career/finance.js';
import { compOfClub } from '../src/season/leagueComps.js';
import { SPONSOR, makeBids, askMore, activeBids, directorTalks, lengthFactor, estimateSd, sizeFit, sizeFactor, boardFill, boardSpots, sellChance } from '../src/career/sponsorTalks.js';
import {
  ensureSponsors, slotShares, stadiumRate, boardsOf, sponsorPrefs, setSponsorPrefs, setTerms, askBid, signBid, bidDraft,
  attendanceGoal, sponsorsDay, sponsorSummary, defaultYears, delegateOffer, signOffer, aiVariant, makeOffer, firmSize, firmKind, FIRMS as GAME_FIRMS,
} from '../src/career/sponsors.js';
import { sponsorsView, handleSponsorAction } from '../src/ui/sponsorsView.js';
import '../src/season/dailySystems.js';

function newGame(clubId = 'widzew', seed = 5) {
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: clubId });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 12 });
  ensureCareer(g);
  processDay(g);
  return g;
}
const step = (g, n = 1) => { for (let i = 0; i < n; i++) { g.date = addDays(g.date, 1); processDay(g); } };
const clubS = (g, id = g.clubId) => g.sponsors.clubs[id];
/** Umowy podanych miejsc wygasły i jutro jest przegląd umów jak 1 lipca. */
function expire(g, slots, id = g.clubId) {
  const S = clubS(g, id);
  for (const slot of slots) S.contracts.find((c) => c.slot === slot).end = '2026-06-30';
  S.season = SEASON_YEAR - 1;
  return S;
}
const FIRMS = [['A', 'x'], ['B', 'x'], ['C', 'x']];

test('Żądania: do limitu zgoda, trochę ponad limit kontra, dużo ponad limit firma odchodzi, liczba rozmów ograniczona', () => {
  const b = (max, talks = 3) => ({ id: 'b1', price: 1000000, max, talks, out: false, said: null });
  const ok = b(1200000);
  assert.equal(askMore(ok, 0.1), 'ok'); assert.equal(ok.price, 1100000); assert.equal(ok.talks, 2);
  const counter = b(1020000);
  assert.equal(askMore(counter, 0.03), 'counter'); assert.equal(counter.price, 1010000);
  const left = b(1020000);
  assert.equal(askMore(left, 0.1), 'left'); assert.ok(left.out);
  assert.equal(askMore(left, 0.03), null);
  assert.equal(askMore(b(1200000, 0), 0.03), null);
  assert.equal(askMore(b(1200000), 0.5), null, 'tylko kroki z listy');
});

test('Dyrektor: nie zostaje bez firmy, lepsze Negocjacje dają więcej, średnia blisko wartości miejsca', () => {
  const mean = (neg) => {
    let s = 0;
    for (let i = 0; i < 4000; i++) {
      const rng = new Rng(`t${i}`); const bids = makeBids(rng, 1e6, FIRMS, [2, 5]);
      const b = directorTalks(bids, neg, rng);
      assert.ok(b && !b.out && b.price <= b.max);
      s += b.price;
    }
    return s / 4000 / 1e6;
  };
  const [lo, mid, hi] = [mean(1), mean(10), mean(20)];
  assert.ok(lo < mid && mid < hi, `${lo} ${mid} ${hi}`);
  assert.ok(mid > 0.99 && mid < 1.03 && hi - lo < 0.08, `${lo} ${mid} ${hi}`);
  assert.ok(estimateSd(1) > estimateSd(10) && estimateSd(10) > estimateSd(20));
  assert.equal(lengthFactor(3, 3, [2, 5]), 1);
  assert.ok(Math.abs(lengthFactor(2, 5, [2, 5]) - (1 - SPONSOR.LEN_MAX)) < 1e-9);
});

test('Tryb ręczny: warunki, żądanie, podpis; ukryty limit firmy nie trafia do widoku', () => {
  const g = newGame('legia', 11);
  const S = expire(g, ['main']);
  step(g);
  assert.equal(sponsorPrefs(g).mode, 'manual');
  const o = S.offers.find((x) => x.slot === 'main');
  assert.equal(new Set(o.bids.map((b) => b.name)).size, 3);
  const base = bidDraft(g, 'legia', o, o.bids[0], o.terms);
  setTerms(g, o.id, { expo: true });
  const withExpo = bidDraft(g, 'legia', o, o.bids[0], o.terms);
  assert.ok(Math.abs(withExpo.annual / base.annual - 1 - SPONSOR.EXPO.up) < 0.001);
  assert.equal(setTerms(g, o.id, { v: 'long' }).years, defaultYears('main', 'long'));
  assert.equal(setTerms(g, o.id, { years: 99 }).years, 5);
  assert.equal(setTerms(g, o.id, { v: 'nic' }), null);
  o.bids[0].max = o.bids[0].price * 1.5; o.bids[0].talks = 2;
  const price = o.bids[0].price;
  assert.match(handleSponsorAction(g, 'sp-ask', { o: o.id, b: 'b1', s: '0.1' }).ui.kMsg, /zgodziła się/);
  assert.ok(o.bids[0].price > price);
  const html = sponsorsView(g, {});
  assert.ok(!/undefined|NaN|\u2014/.test(html) && !html.includes(String(o.bids[1].max)));
  const c = signBid(g, o.id, 'b1');
  assert.equal(c.years, 5); assert.equal(c.variant, 'long'); assert.equal(c.expo.min, attendanceGoal(g, 'legia'));
  assert.ok(!S.offers.length && /Gwarancja frekwencji/.test(sponsorsView(g, {})));
});

test('Wszystkie firmy odeszły: miejsce puste, wiadomość zamknięta, nowe rozmowy po 30-45 dniach', () => {
  const g = newGame('widzew', 12);
  const S = expire(g, ['kit']);
  step(g);
  const o = S.offers.find((x) => x.slot === 'kit');
  for (const b of o.bids) { b.max = b.price; b.talks = 4; }
  for (const b of o.bids.slice(0, 2)) assert.equal(askBid(g, o.id, b.id, 0.1).retry, null);
  const r = askBid(g, o.id, o.bids[2].id, 0.1);
  assert.ok(r.retry >= addDays(g.date, 30) && r.retry <= addDays(g.date, 45));
  assert.ok(!activeBids(o).length && !S.offers.length && !S.contracts.some((c) => c.slot === 'kit'));
  assert.ok(g.inbox.find((m) => m.refs?.offerId === o.id).resolved);
  step(g, 46);
  assert.ok(S.offers.some((x) => x.slot === 'kit') || S.contracts.some((c) => c.slot === 'kit'));
});

test('Tryb automatyczny: dyrektor podpisuje w dniu oferty według priorytetu, zmiana trybu zostawia umowy, zapis przenosi tryb', () => {
  const g = newGame('widzew', 13);
  assert.equal(setSponsorPrefs(g, { mode: 'zly' }), null);
  handleSponsorAction(g, 'sp-mode', { m: 'auto' });
  handleSponsorAction(g, 'sp-prio', { p: 'stable' });
  const S = expire(g, ['main']);
  step(g);
  const c = S.contracts.find((x) => x.slot === 'main');
  assert.ok(c && c.variant === 'long' && !S.offers.length);
  const m = g.inbox.find((x) => x.key === `sponsor-umowa:${c.id}`);
  assert.ok(m && !m.actions?.length && /długa i bezpieczna/.test(m.body));
  assert.ok(/data-act="sp-prio"/.test(sponsorsView(g, {})));
  const g2 = JSON.parse(JSON.stringify({ sponsors: g.sponsors }));
  assert.deepEqual(sponsorPrefs(g2), { mode: 'auto', prio: 'stable' });
  handleSponsorAction(g, 'sp-mode', { m: 'manual' });
  assert.equal(S.contracts.find((x) => x.slot === 'main'), c);
  assert.ok(!/data-act="sp-prio"/.test(sponsorsView(g, {})));
  // Otwarte rozmowy po przejściu na tryb automatyczny zamyka dyrektor następnego dnia
  expire(g, ['kit']); step(g);
  assert.ok(S.offers.some((o) => o.slot === 'kit'));
  setSponsorPrefs(g, { mode: 'auto', prio: 'results' }); step(g);
  assert.equal(S.offers.length, 0);
  assert.equal(S.contracts.find((x) => x.slot === 'kit').variant, 'bonus');
});

test('Gwarancja frekwencji: kara poniżej progu, spełniona bez kary, umowa z wiosny liczy się od nowego sezonu', () => {
  const g = newGame('korona', 14);
  assert.ok(FIN_LABELS.sponsorFine);
  const S = clubS(g); const comp = compOfClub(clubById('korona'));
  const main = S.contracts.find((c) => c.slot === 'main');
  g.date = '2027-05-24';
  for (const f of g.fixtures) if (f.comp === comp) Object.assign(f, { played: true, attendance: 5000, fin: true, result: { score: [1, 0] } });
  g.finance.merit = { [comp]: g.date };
  const fine = () => g.finance.clubs.korona.ledger['2027-05']?.out?.sponsorFine ?? 0;
  main.expo = { min: 4900, fine: 0.15 };
  sponsorsDay(g, g.date);
  assert.equal(fine(), 0);
  main.expo.min = 5100; main.start = '2027-02-01';
  sponsorsDay(g, g.date);
  assert.equal(fine(), 0, 'podpisana wiosną');
  main.start = '2026-07-01';
  const out = sponsorsDay(g, g.date);
  assert.equal(fine(), Math.round(main.annual * 0.15 / 1000) * 1000);
  assert.ok(out.some((m) => m.key.startsWith('sponsor-kara:')));
});

test('Stadion: wyższy standard daje więcej miejsc i wyższą stawkę, zapełnia się wolniej; próg 15 tys. dodaje nazwę stadionu', () => {
  const g = newGame('korona', 15);
  const I = g.infra.clubs.korona; const plan = g.finance.clubs.korona.plan; const club = clubById('korona');
  assert.equal(stadiumRate(g, 'korona'), 1);
  assert.equal(boardsOf(g, 'korona').spots, boardsOf(g, 'korona').spots0);
  const before = slotShares(club, plan, g);
  I.stadium = 7; I.fans = 1000;
  assert.ok(stadiumRate(g, 'korona') > 1.2 && boardsOf(g, 'korona').spots === boardSpots(7));
  assert.ok(sellChance(13, 9) < sellChance(9, 9));
  if (!before.naming) {
    I.seats = 16000;
    const after = slotShares(club, plan, g);
    assert.ok(after.naming > 0 && after.partners === before.partners, 'nowe miejsce bez zabierania partnerom');
  }
  assert.ok(Math.abs(boardFill() - 5 / 6) < 0.001);
  for (let L = 2; L <= 10; L++) assert.ok(boardSpots(L) >= boardSpots(L - 1));
});

test('Bandy: do lipca bez zmian, potem część reklamodawców zostaje, a wolne miejsca sprzedają się od sierpnia', () => {
  const g = newGame('widzew', 16);
  const S = clubS(g);
  const b0 = S.contracts.find((c) => c.slot === 'boards');
  assert.ok(b0.fixed && b0.spots === Math.round(boardFill() * boardsOf(g, 'widzew').spots0));
  step(g, 31);
  assert.equal(S.contracts.find((c) => c.slot === 'boards').spots, b0.spots);
  S.season = SEASON_YEAR - 1; step(g);
  const b1 = S.contracts.find((c) => c.slot === 'boards');
  assert.ok(!b1.fixed && b1.spots <= b0.spots && b1.annual === b1.spots * b1.rate);
  b1.spots = 0; b1.annual = 0; step(g, 62);
  assert.ok(b1.spots > 0 && b1.spots <= boardsOf(g, 'widzew').spots && b1.annual === b1.spots * b1.rate);
});

test('Stary zapis (v1): bandy wydzielone z pakietu partnerów bez zmiany sumy, otwarte oferty dostają firmy', () => {
  SPONSOR.on = false;
  let g;
  try {
    g = newGame('widzew', 17); expire(g, ['main']); step(g);
    assert.equal(g.sponsors.v, 1);
    assert.ok(clubS(g).offers[0].variants && /data-act="sp-pick"/.test(sponsorsView(g, {})) && !/data-act="sp-mode"/.test(sponsorsView(g, {})));
    assert.ok(!Object.values(g.sponsors.clubs).some((S) => S.contracts.some((c) => c.slot === 'boards')));
  } finally { SPONSOR.on = true; }
  g = JSON.parse(JSON.stringify(g));
  const sum = (S) => S.contracts.reduce((s, c) => s + c.annual, 0);
  const before = Object.fromEntries(Object.entries(g.sponsors.clubs).map(([id, S]) => [id, sum(S)]));
  ensureSponsors(g);
  assert.equal(g.sponsors.v, 3);
  assert.equal(clubS(g).contracts.find((c) => c.slot === 'partners').firms.length, 3);
  for (const [id, S] of Object.entries(g.sponsors.clubs)) assert.equal(sum(S), before[id], id);
  const S = clubS(g);
  assert.equal(S.offers[0].bids.length, 3);
  assert.ok(S.contracts.some((c) => c.slot === 'boards' && c.paid === S.contracts.find((x) => x.slot === 'partners').paid));
  const again = JSON.stringify(g.sponsors); ensureSponsors(g);
  assert.equal(JSON.stringify(g.sponsors), again, 'przejście raz');
  assert.ok(sponsorSummary(g).boards && /data-act="sp-sign"/.test(sponsorsView(g, {})));
  // Wyłącznik po przejściu: gra dalej działa
  SPONSOR.on = false;
  try { step(g, 40); assert.ok(sponsorsView(g, {})); } finally { SPONSOR.on = true; }
});

test('Gwarancja u dyrektora 1 lipca: decyduje zakończony sezon, a nie stare I.fill; budowa blokuje, zmiana wyglądu nie', () => {
  // Klub AI ze stałą kwotą, umowa główna kończy się 30 czerwca; infra (55) zamyka licznik po sponsorach (51)
  const run = (mod) => {
    const g = newGame('korona', 18);
    const id = Object.keys(g.finance.clubs).find((x) => x !== 'korona' && clubById(x).tier === 1 && aiVariant(clubById(x)) === 'fixed');
    const I = g.infra.clubs[id];
    g.date = '2027-06-30';
    const S = clubS(g, id);
    S.contracts.find((c) => c.slot === 'main').end = '2027-06-30'; S.season = SEASON_YEAR - 1;
    I.proj.stadium = null; if (I.req) delete I.req.stadium;
    mod(I);
    step(g);
    assert.equal(g.date, '2027-07-01');
    assert.equal(I.fillN, 0, 'infra zamknęła sezon tego samego dnia');
    const c = S.contracts.find((x) => x.slot === 'main');
    assert.ok(c.variant === 'fixed' && c.start === '2027-07-01');
    return !!c.expo;
  };
  const full = (I) => { I.fillSum = 15; I.fillN = 15; I.fill = 0.01; };
  assert.equal(run(full), true, 'pełny ostatni sezon, stare zapełnienie niskie');
  assert.equal(run((I) => { I.fillSum = 0.15; I.fillN = 15; I.fill = 1; }), false, 'pusty ostatni sezon, stare zapełnienie wysokie');
  const build = (kind) => (I) => { full(I); I.proj.stadium = { kind, element: 'roofForm', variant: 'cushion', label: 'test', start: '2027-06-01', end: '2027-12-01', cost: 0, months: 6, paid: 6 }; };
  assert.equal(run(build('level')), false);
  assert.equal(run(build('look')), true);
});

test('Tylko dozwolone tryby, priorytety i rodzaje umów, także w uszkodzonym zapisie', () => {
  const g = newGame('widzew', 19);
  const S = expire(g, ['main']); step(g);
  const o = S.offers.find((x) => x.slot === 'main'); const before = JSON.stringify(o);
  for (const bad of ['toString', 'constructor', '__proto__', '', null]) {
    assert.equal(setSponsorPrefs(g, { prio: bad }), null, `prio ${bad}`);
    assert.equal(setSponsorPrefs(g, { mode: bad }), null, `mode ${bad}`);
    assert.equal(setTerms(g, o.id, { v: bad }), null, `v ${bad}`);
    assert.equal(signOffer(g, 'widzew', o.id, bad, g.date), null, `podpis ${bad}`);
  }
  assert.equal(JSON.stringify(o), before);
  assert.equal(g.sponsors.prefs, undefined);
  g.sponsors.prefs = { mode: 'auto', prio: 'toString' };
  assert.deepEqual(sponsorPrefs(g), { mode: 'auto', prio: 'goal' });
  step(g);
  assert.ok(!S.offers.length && S.contracts.some((c) => c.slot === 'main'));
});

test('„Zleć dyrektorowi” zachowuje rodzaj, lata i gwarancję gracza', () => {
  const g = newGame('widzew', 20);
  const S = expire(g, ['main']); step(g);
  const o = S.offers.find((x) => x.slot === 'main');
  setTerms(g, o.id, { v: 'fixed' }); setTerms(g, o.id, { years: 3, expo: true });
  for (const b of o.bids) b.pref = 4;
  assert.equal(handleSponsorAction(g, 'sp-dir', { o: o.id }).save, true);
  const c = S.contracts.find((x) => x.slot === 'main');
  assert.deepEqual([c.variant, c.years, c.expo?.min], ['fixed', 3, attendanceGoal(g, 'widzew')]);
  assert.equal(delegateOffer(g, o.id), null, 'oferta już podpisana');
});

const ALL_FIRMS = Object.values(GAME_FIRMS).flat();
const packOf = (S) => S.contracts.find((c) => c.slot === 'partners');

test('Wielkość firm: każda z 39 ma jedną, producenci strojów nie mają', () => {
  assert.equal(ALL_FIRMS.length, 39);
  const n = {};
  for (const f of ALL_FIRMS) n[firmSize(f)] = (n[firmSize(f)] ?? 0) + 1;
  assert.deepEqual(n, { local: 10, regional: 12, national: 10, big: 7 });
  assert.equal(firmSize('Tarvo'), null);
  assert.equal(firmKind({ name: 'Telekom Fala', industry: 'telekomunikacja' }), 'telekomunikacja, firma duża');
  assert.equal(firmKind({ name: 'Tarvo', industry: 'odzież sportowa' }), 'odzież sportowa');
});

test('Wielkość firm: większa daje więcej, rzadziej siada do rozmów i mocniej trzyma się długości; średnia bez zmian', () => {
  const counts = { local: 10, regional: 12, national: 10, big: 7 }; const Z = SPONSOR.SIZES; const keys = Object.keys(Z);
  for (const v of [1000, 30000, 250000, 1500000, 7000000, 27000000]) {
    const f = keys.map((k) => sizeFactor(k, v, counts));
    assert.ok(f.every((x, i) => i === 0 || x > f[i - 1]), `${v}`);
    const w = keys.map((k) => counts[k] * sizeFit(k, v)); const sum = w.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(f.reduce((s, x, i) => s + x * w[i], 0) / sum - 1) < 1e-9, `średnia ${v}`);
  }
  assert.equal(sizeFactor(null, 1e6, counts), 1);
  assert.ok(sizeFit('local', 60000) > sizeFit('big', 60000) && sizeFit('big', 8e6) > sizeFit('local', 8e6));
  const mean = (size) => { let m = 0; let t = 0; for (let i = 0; i < 2000; i++) { const [b] = makeBids(new Rng(`w${i}`), 1e6, [['A', 'x', size, Z[size].limit], ['B', 'x'], ['C', 'x']], [2, 5]); m += b.price; t += b.talks; assert.equal(b.len, Z[size].len); } return [m / 2000, t / 2000]; };
  const [l, b] = [mean('local'), mean('big')];
  assert.ok(b[0] > l[0] * 1.15 && b[1] < l[1] - 1);
  assert.ok(lengthFactor(2, 5, [2, 5], Z.big.len) < lengthFactor(2, 5, [2, 5], Z.local.len));
});

test('Duże kluby przyciągają duże firmy, małe kluby lokalne', () => {
  const g = newGame('widzew', 21);
  const share = (tier, size) => { let n = 0; let all = 0; for (const [id, S] of Object.entries(g.sponsors.clubs)) if (clubById(id).tier === tier) for (const c of S.contracts) if (c.slot === 'main') { all += 1; n += firmSize(c.name) === size ? 1 : 0; } return n / all; };
  assert.ok(share(1, 'big') > share(4, 'big') && share(4, 'local') > share(1, 'local'));
  assert.ok(share(1, 'big') + share(1, 'national') > 0.6, 'Ekstraklasa');
  const o = makeOffer(g, 'widzew', 'main', g.date, 'Test.', new Rng('w'));
  assert.ok(o.bids.every((b) => b.len === SPONSOR.SIZES[firmSize(b.name)].len));
  clubS(g).offers.push(o);
  assert.match(sponsorsView(g, {}), /firma (lokalna|regionalna|krajowa|duża), najchętniej/);
});

test('Pakiet partnerów: 3 firmy od startu bez powtórzeń w klubie, różne między klubami, kwota bez zmian, odnowienie 1 lipca', () => {
  const g = newGame('widzew', 22); const sets = [];
  for (const [id, S] of Object.entries(g.sponsors.clubs)) {
    const names = [...S.contracts.filter((c) => ALL_FIRMS.includes(c.name)).map((c) => c.name), ...packOf(S).firms];
    assert.equal(packOf(S).firms.length, 3, id); assert.equal(new Set(names).size, names.length, `${id}: powtórzona firma`);
    assert.ok(packOf(S).firms.every((f) => ALL_FIRMS.includes(f)), id);
    assert.equal(S.contracts.reduce((s, c) => s + c.annual, 0), Math.round((g.finance.clubs[id].plan.sponsor ?? 0) / 1000) * 1000, id);
    if (clubById(id).tier === 1) sets.push([...packOf(S).firms].sort().join('|'));
  }
  assert.equal(new Set(sets).size, sets.length, 'Ekstraklasa: każdy klub ma inny zestaw');
  const S = clubS(g); const old = packOf(S);
  assert.ok(sponsorsView(g, {}).includes(`Firmy: ${old.firms.join(', ')}`));
  old.end = '2026-06-30'; S.season = SEASON_YEAR - 1; step(g);
  const now = packOf(S);
  assert.notEqual(now, old); assert.equal(new Set(now.firms).size, 3);
  assert.ok(!now.firms.some((f) => S.contracts.some((c) => c.name === f)));
});

test('Zapis v2 bez firm w pakiecie: firmy dochodzą, kwoty i umowy bez zmian, przejście raz; wyłącznik bez wielkości i firm', () => {
  const g = newGame('widzew', 23);
  g.sponsors.v = 2; for (const S of Object.values(g.sponsors.clubs)) delete packOf(S).firms;
  const strip = () => JSON.stringify(Object.values(g.sponsors.clubs).map((S) => S.contracts.map(({ firms, ...c }) => c)));
  const before = strip();
  ensureSponsors(g);
  assert.equal(g.sponsors.v, 3); assert.equal(strip(), before);
  assert.ok(Object.values(g.sponsors.clubs).every((S) => packOf(S).firms.length === 3));
  const again = JSON.stringify(g.sponsors); ensureSponsors(g); assert.equal(JSON.stringify(g.sponsors), again);
  // Otwarta oferta sprzed wielkości firm (bez pola len) dalej działa
  const o = makeOffer(g, 'widzew', 'main', g.date, 'Test.', new Rng('v')); for (const b of o.bids) delete b.len;
  clubS(g).offers.push(o); assert.ok(signBid(g, o.id, 'b1').annual > 0);
  SPONSOR.on = false;
  try { const h = newGame('widzew', 23); assert.equal(h.sponsors.v, 1); assert.ok(!packOf(clubS(h)).firms); } finally { SPONSOR.on = true; }
});
