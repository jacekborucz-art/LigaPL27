// Rozmowy ze sponsorami, tryb automatyczny, bandy, gwarancja frekwencji i wpływ stadionu (docs/sponsoring.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay, addDays } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { applySeasonState } from '../src/season/rollover.js';
import { Rng } from '../src/core/rng.js';
import { clubById } from '../src/data/clubs_pl.js';
import { SEASON_YEAR } from '../src/config/calendar2026.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { FIN_LABELS } from '../src/career/finance.js';
import { compOfClub } from '../src/season/leagueComps.js';
import { SPONSOR, satisfactionOf, renewChance, turnOdds, askRenewal, directorRenewal, makeBids, askMore, activeBids, directorTalks, lengthFactor, estimateSd, sizeFit, sizeFactor, boardFill, boardSpots, sellChance } from '../src/career/sponsorTalks.js';
import {
  ensureSponsors, slotShares, stadiumRate, boardsOf, sponsorPrefs, setSponsorPrefs, setTerms, askBid, signBid, bidDraft,
  attendanceGoal, sponsorsDay, sponsorSummary, defaultYears, delegateOffer, signOffer, aiVariant, makeOffer, guaranteeBonus, makeRenewal, lastAttendance, autumnShortfall, leagueAttendance, firmSize, firmKind, FIRMS as GAME_FIRMS,
} from '../src/career/sponsors.js';
import { sponsorsView, handleSponsorAction } from '../src/ui/sponsorsView.js';
import '../src/season/dailySystems.js';

function newGame(clubId = 'widzew', seed = 5) {
  applySeasonState({}); // rok sezonu jest wspólny dla modułu, a wcześniejszy test mógł przejść na nowy sezon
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
  assert.equal(withExpo.annual, base.annual, 'premia dopiero po sezonie');
  assert.deepEqual(withExpo.expo, { min: attendanceGoal(g, 'legia'), up: SPONSOR.EXPO.up, miss: 0 });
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
  assert.ok(!S.offers.length && /Próg frekwencji: średnio .* widzów/.test(sponsorsView(g, {})));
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

test('Umowa sprzed zmiany zasad (expo.fine): kara poniżej progu, spełniona bez kary, umowa z wiosny liczy się od nowego sezonu', () => {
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

/** Koniec ligi z podaną średnią u siebie: rozliczenie progu frekwencji umowy na miejsce slot. */
function seasonOf(avg, contract = {}, clubId = 'korona', seed = 14) {
  const g = newGame(clubId, seed); const S = clubS(g); const comp = compOfClub(clubById(clubId));
  const c = Object.assign(S.contracts.find((x) => x.slot === 'main'), { expo: { min: 5000, up: 0.04, miss: 0 } }, contract);
  g.date = '2027-05-24';
  for (const f of g.fixtures) if (f.comp === comp) Object.assign(f, { played: true, attendance: avg, fin: true, result: { score: [1, 0] } });
  g.finance.merit = { [comp]: g.date };
  const L = () => g.finance.clubs[clubId].ledger['2027-05'];
  const before = L()?.in?.sponsor ?? 0;
  const mails = sponsorsDay(g, g.date);
  return { g, S, c, mails, fine: L()?.out?.sponsorFine ?? 0, got: (L()?.in?.sponsor ?? 0) - before };
}

test('Próg frekwencji: premia 4 % po sezonie z progiem, bez progu tylko brak premii; dobry sezon zeruje licznik', () => {
  const base = seasonOf(4999, { start: '2027-02-01' }); // umowa z wiosny: nie liczy się, wpływ to sama rata
  assert.equal(base.c.expo.miss, 0);
  const good = seasonOf(5000, { expo: { min: 5000, up: 0.04, miss: 1, deep: true } });
  assert.equal(good.fine, 0); assert.equal(good.got - base.got, guaranteeBonus(good.c));
  assert.equal(guaranteeBonus(good.c), Math.round(good.c.annual * 0.04 / 1000) * 1000);
  assert.equal(good.c.expo.miss, 0); assert.ok(!good.c.expo.deep);
  assert.ok(good.mails.some((m) => m.key.startsWith('sponsor-premia:frekwencja:')));
  assert.deepEqual(good.S.att, { [SEASON_YEAR]: 5000 });
  const near = seasonOf(4300); // 14 % pod progiem
  assert.deepEqual([near.fine, near.got - base.got, near.c.expo.miss, !!near.c.expo.deep], [0, 0, 1, false]);
  assert.ok(near.mails.some((m) => m.key.startsWith('sponsor-frekwencja:') && /o 10 % mniej/.test(m.body) && /Kary nie ma/.test(m.body)));
  const deep = seasonOf(4200, { expo: { min: 5000, up: 0.04, miss: 1 } }); // 16 % pod progiem, drugi raz
  assert.deepEqual([deep.fine, deep.c.expo.miss, deep.c.expo.deep], [0, 2, true]);
  assert.match(sponsorsView(deep.g, {}), /firma zrobi sezon przerwy/);
  assert.equal(guaranteeBonus({ annual: 1200000, start: `${SEASON_YEAR}-10-05`, expo: { up: 0.04 } }), 36000, 'od października: 9 z 12 miesięcy');
});

test('Zadowolenie firmy: wyniki, frekwencja, próg i wielkość firmy; szansa propozycji rośnie z zadowoleniem', () => {
  assert.equal(satisfactionOf(), 50); assert.ok(Math.abs(renewChance(50) - 0.5) < 1e-9);
  assert.ok(satisfactionOf({ places: 3 }) > 50 && satisfactionOf({ places: -3 }) < 50);
  assert.ok(satisfactionOf({ att: 0.9 }) < 50 && satisfactionOf({ met: true }) > 50);
  assert.deepEqual([satisfactionOf({ miss: 1 }), satisfactionOf({ miss: 2 })], [30, 10]);
  assert.ok(satisfactionOf({ size: 'local' }) > satisfactionOf({ size: 'big' }));
  assert.ok(satisfactionOf({ places: 17, trophy: true, att: 2, met: true, size: 'local' }) <= 100 && satisfactionOf({ places: -17, att: 0, miss: 2, size: 'big' }) >= 0);
  assert.ok(renewChance(85) > 0.9 && renewChance(30) < 0.25);
});

test('Tury przedłużenia: najwyżej trzy, zgoda, odmowa albo wycofanie; ziarno daje tę samą decyzję, zadowolenie zmienia szanse', () => {
  const bid = (i) => makeBids(new Rng(`r${i}`), 1e6, [['Test', '']], [2, 5], true)[0];
  const run = (sat, step, tag = '') => {
    const n = { ok: 0, no: 0, left: 0 };
    for (let i = 0; i < 600; i++) {
      const b = bid(i); const rng = new Rng(`t${tag}${i}`); let turns = 0; let r;
      assert.equal(b.talks, 3);
      for (;;) {
        const was = b.price; r = askRenewal(b, step, sat, rng);
        if (!r) break;
        turns += 1; n[r] += 1;
        if (r !== 'ok') assert.equal(b.price, was); else assert.ok(b.price > was);
      }
      assert.ok(turns <= 3 && (b.out || turns === 3));
      assert.equal(askRenewal(b, step, sat, rng), null, 'koniec tur');
    }
    return n;
  };
  const mid = run(50, 0.06); assert.ok(mid.ok > 0 && mid.no > 0 && mid.left > 0);
  assert.deepEqual(run(50, 0.06), mid);
  assert.ok(run(80, 0.06).left < mid.left && run(20, 0.06).left > mid.left && run(50, 0.1).left > mid.left);
  const b = bid(1); const first = turnOdds(b, 0.03, 50); b.talks = 1;
  assert.ok(turnOdds(b, 0.03, 50).ok < first.ok, 'dalsza tura jest trudniejsza');
  assert.equal(askRenewal(b, 0.5, 50, new Rng('x')), null);
});

/** Klub z umową na main, która wygasła, i z podanym zeszłym sezonem. want: szukaj ziarna, przy którym firma proponuje przedłużenie. */
function renewal(want, { last = {}, expo = null, id = 'widzew' } = {}) {
  for (let seed = 40; seed < 80; seed++) {
    const g = newGame('widzew', seed); const S = expire(g, ['main'], id); const c = S.contracts.find((x) => x.slot === 'main');
    if (expo) c.expo = expo; S.last = { year: SEASON_YEAR - 1, places: 0, att: 1, ...last };
    if (!!makeRenewal(g, id, c, addDays(g.date, 1)) === want) return { g, S, c };
  }
  return assert.fail('brak ziarna');
}

test('Firma sama proponuje przedłużenie albo nie; po słabym sezonie daje o 10 % mniej i licznik przechodzi na nową umowę', () => {
  const { g, S, c } = renewal(true); step(g);
  const o = S.offers.find((x) => x.slot === 'main');
  assert.ok(o.renew && o.bids.length === 1 && o.bids[0].name === c.name && o.bids[0].talks === 3);
  assert.ok(g.inbox.some((m) => m.key === `sponsor-przedluzenie:${o.id}` && /najwyżej 3 tury/.test(m.body)));
  const html = sponsorsView(g, {}); assert.match(html, /Zostało: 3 tury/); assert.match(html, /sp-decline/); assert.ok(!/undefined|NaN|\u2014/.test(html));
  const no = renewal(false); step(no.g);
  const other = no.S.offers.find((x) => x.slot === 'main'); assert.ok(!other.renew && other.bids.length === 3 && other.bids.every((b) => b.name !== no.c.name));
  const weak = renewal(true, { expo: { min: 9000, up: 0.04, miss: 1 } }); const day = addDays(weak.g.date, 1);
  const low = makeRenewal(weak.g, 'widzew', weak.c, day); weak.c.expo = null; const full = makeRenewal(weak.g, 'widzew', weak.c, day);
  assert.equal(full.sat - low.sat, 20); assert.ok(Math.abs(low.bids[0].max / full.bids[0].max - 0.9) < 0.001);
  clubS(weak.g).offers = [low]; setTerms(weak.g, low.id, { expo: true });
  assert.match(sponsorsView(weak.g, {}), /Po słabej frekwencji daje o 10 % mniej/);
  assert.equal(signBid(weak.g, low.id, 'b1').expo.miss, 1);
});

test('Przedłużenie u gracza: tury z zapisem w środku, wycofanie firmy i odrzucenie otwierają rozmowy z innymi firmami', () => {
  const { g, S } = renewal(true); step(g); const o = S.offers.find((x) => x.slot === 'main');
  const copy = JSON.parse(JSON.stringify(g.sponsors)); const seq = [];
  const play = () => { const out = []; for (let i = 0; i < 4; i++) { const r = askBid(g, o.id, 'b1', 0.1); out.push(r && [r.result, r.price]); if (!r) break; } return out; };
  seq.push(play()); g.sponsors = copy; seq.push(play());
  assert.deepEqual(seq[1], seq[0], 'wczytanie zapisu daje te same decyzje'); assert.equal(seq[0].at(-1), null);
  let left = null;
  for (let i = 0; !left && i < 60; i++) {
    const T = clubS(g); T.offers = [{ ...JSON.parse(JSON.stringify(o)), id: `spoT${i}`, sat: 10, bids: [{ ...o.bids[0], talks: 3, out: false, said: null }] }]; T.queue = [];
    const r = askBid(g, `spoT${i}`, 'b1', 0.1); if (r.result === 'left') left = r;
  }
  const T = clubS(g); assert.ok(left && left.retry > g.date && !T.offers.length);
  assert.deepEqual([T.queue[0].skip, T.queue[0].slot], [o.name, 'main']);
  const d = renewal(true); step(d.g); const od = d.S.offers.find((x) => x.slot === 'main');
  const r = handleSponsorAction(d.g, 'sp-decline', { o: od.id });
  assert.ok(r.save && /Rozmowy z innymi firmami/.test(r.ui.kMsg)); assert.ok(!d.S.offers.some((x) => x.slot === 'main'));
  assert.equal(handleSponsorAction(d.g, 'sp-decline', { o: od.id }).save, undefined);
  step(d.g, 15);
  const next = d.S.offers.find((x) => x.slot === 'main'); assert.ok(next && !next.renew && next.bids.every((b) => b.name !== od.name));
});

test('Dyrektor i kluby AI prowadzą te same tury: umowa z tą samą firmą albo wycofanie i inne firmy', () => {
  const ai = renewal(true, { id: 'cracovia', last: { places: 6 } }); step(ai.g);
  const c = ai.S.contracts.find((x) => x.slot === 'main'); const q = ai.S.queue.find((x) => x.slot === 'main');
  assert.ok(c ? c.name === ai.c.name && c.start === ai.g.date : q.skip === ai.c.name);
  const me = renewal(true); setSponsorPrefs(me.g, { mode: 'auto' }); step(me.g);
  assert.ok(!me.S.offers.some((o) => o.slot === 'main'));
  assert.ok(me.g.inbox.some((m) => /^sponsor-(umowa|wycofanie):/.test(m.key)));
  let left = 0; let sum = 0; const N = 2000;
  for (let i = 0; i < N; i++) { const r = new Rng(`d${i}`); const [b] = makeBids(r, 1e6, [['T', '']], [2, 5], true); if (directorRenewal(b, 10, 55, r, () => r)) sum += b.price / 1e6; else left += 1; }
  assert.ok(left / N < 0.25); assert.ok(Math.abs(sum / (N - left) - 1) < 0.03, 'średnio wartość miejsca');
});

test('Dwa słabe sezony, drugi daleko pod progiem: firma pauzuje sezon, potem rozmowy z innymi; po spadku licznik się zeruje', () => {
  for (const id of ['widzew', 'cracovia']) { // gracz i klub AI
    const g = newGame('widzew', 25); const S = expire(g, ['main'], id); const c = S.contracts.find((x) => x.slot === 'main');
    c.expo = { min: 9000, up: 0.04, miss: 2, deep: true };
    step(g);
    assert.equal(S.pause[c.name], SEASON_YEAR); assert.ok(!S.offers.some((o) => o.slot === 'main') && !S.contracts.some((x) => x.slot === 'main'));
    assert.equal(g.inbox.some((m) => m.key === `sponsor-przerwa:${c.id}`), id === 'widzew');
    const q = S.queue.find((x) => x.slot === 'main'); assert.ok(q.date >= addDays(g.date, 30) && q.date <= addDays(g.date, 45));
    assert.equal(S.queue.filter((x) => x.slot === 'main').length, 1);
    for (let i = 0; i < 40; i++) assert.ok(makeOffer(g, id, 'main', g.date, 'Test.', new Rng(`p${i}`)).bids.every((b) => b.name !== c.name));
    step(g, 46);
    assert.ok(S.offers.some((o) => o.slot === 'main') || S.contracts.some((x) => x.slot === 'main'));
  }
  const near = newGame('widzew', 25); const N = expire(near, ['main']); N.contracts.find((x) => x.slot === 'main').expo = { min: 9000, up: 0.04, miss: 2 };
  step(near); assert.ok(!N.pause && N.offers.some((o) => o.slot === 'main'), 'drugi sezon blisko progu: rozmowy zostają');
  const down = newGame('lks', 25); const D = expire(down, ['main'], 'lks'); const old = D.contracts.find((x) => x.slot === 'main'); old.expo = { min: 9000, up: 0.04, miss: 2, deep: true };
  const kit = D.contracts.find((x) => x.slot === 'kit'); kit.end = '2028-06-30'; kit.expo = { min: 9000, up: 0.04, miss: 1 };
  D.tier = clubById('lks').tier - 1; step(down);
  assert.ok(!D.pause && D.offers.find((o) => o.slot === 'main').bids.every((b) => !b.miss)); assert.equal(kit.expo.miss, 0);
});

test('Ostrzeżenie po rundzie jesiennej: próg, średnia jesieni i potrzebna średnia wiosną; średnia z zeszłego sezonu', () => {
  const g = newGame('korona', 26); const S = clubS(g); const comp = compOfClub(clubById('korona'));
  const c = S.contracts.find((x) => x.slot === 'main'); c.expo = { min: 5000, up: 0.04, miss: 0 };
  assert.equal(lastAttendance(g, 'korona').est, true, 'pierwszy sezon: dane klubu');
  for (const f of g.fixtures) if (f.comp === comp && f.date < '2027-01-01') Object.assign(f, { played: true, attendance: 4000, fin: true, infF: 1, result: { score: [1, 0] } });
  g.date = '2026-12-31';
  assert.deepEqual(autumnShortfall(g, 'korona'), []);
  g.date = '2027-01-01';
  const m = sponsorsDay(g, g.date).find((x) => x.key.startsWith('sponsor-frekwencja:jesien'));
  const [x] = autumnShortfall(g, 'korona'); const home = g.fixtures.filter((f) => f.comp === comp && f.home === 'korona'); const played = home.filter((f) => f.played).length;
  assert.equal(x.avg, 4000); assert.equal(x.need, Math.ceil((5000 * home.length - 4000 * played) / (home.length - played)));
  assert.ok(m && m.body.includes(x.need.toLocaleString('pl-PL')));
  const html = sponsorsView(g, {});
  assert.match(html, /frekwencja poniżej progu\. Wiosną potrzeba średnio/); assert.ok(!/undefined|NaN|\u2014/.test(html));
  assert.equal(leagueAttendance(g, 'korona').avg, 4000);
  S.att = { [SEASON_YEAR - 1]: 7123 };
  assert.deepEqual(lastAttendance(g, 'korona'), { avg: 7123, est: false });
  c.expo.min = 3000; assert.ok(!sponsorsDay(g, g.date).some((y) => y.key.startsWith('sponsor-frekwencja:jesien')));
});
