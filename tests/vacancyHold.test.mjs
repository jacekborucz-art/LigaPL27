// Wakat latem i po odejściu trenera do innego klubu (decyzja właściciela Dec 5, 2026; docs/kariera-trenera.md rozdz. 14,
// MARKET.vacancy w src/career/coachMarket.js): zmiana po sezonie i odejście gracza za odstępne dają trenera tymczasowego,
// wakat w Rynku pracy z terminem, aplikację gracza; po terminie klub wybiera trenera. Latem termin przed 1. kolejką.
// Wyłącznik off: od razu nowy trener (jak przed zmianą).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { addDays } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer, switchClub } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { applySeasonState } from '../src/season/rollover.js';
import { coachOf } from '../src/career/coaches.js';
import { LEAGUE_COMPS } from '../src/season/leagueComps.js';
import { ownerOf } from '../src/career/owners.js';
import { MARKET, fireCoach, summerReview, summerCap, coachMarketDay } from '../src/career/coachMarket.js';
import { vacancyList, jobState, applyJob, enterUnemployment, JOB } from '../src/career/jobMarket.js';
import '../src/season/dailySystems.js';

const newGame = (seed = 5, clubId = 'widzew') => {
  applySeasonState({});
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [], manager: { profile: { firstName: 'Jan', lastName: 'Testowy' } } };
  g.world = generateWorld(seed); g.season = createSeason(seed, { playerClub: clubId }); g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 12 });
  ensureTraining(g); ensureCareer(g);
  g.manager.rep = 60;
  return g;
};
/** Przegląd po sezonie, w którym każdy właściciel zmienia trenera (tylko na czas wywołania). */
const reviewAll = (g, date) => {
  const keep = { ...MARKET.summer };
  Object.assign(MARKET.summer, { base: 9, relegated: 9, gapFrom: 99, promoted: 9, caretaker: 1 });
  try { return summerReview(g, date); } finally { Object.assign(MARKET.summer, keep); }
};

test('Lato: zmiana po sezonie to wakat z trenerem tymczasowym, termin z MARKET.caretaker, aplikacja gracza, po terminie nowy trener', () => {
  const g = newGame();
  const date = '2027-06-02';
  g.date = date;
  const old = coachOf(g, 'lech');
  const msgs = reviewAll(g, date);
  const ct = coachOf(g, 'lech');
  assert.ok(ct.caretaker && ct.since === date, 'Lech: trener tymczasowy');
  const [d0, d1] = MARKET.caretaker[ownerOf(g, 'lech').type];
  assert.ok(ct.until >= addDays(date, d0) && ct.until <= addDays(date, d1), `termin ${ct.until} w przedziale ${d0}-${d1} dni`);
  assert.ok(g.coachMarket.pool.some((c) => c.name === old.name), 'zwolniony trener w puli wolnych trenerów');
  const log = g.coachLog.find((e) => e.club === 'lech');
  assert.ok(log.caretaker && log.summer && log.why === 'po sezonie' && log.out === old.name && log.in === ct.name, 'log: trener odchodzi, tymczasowo asystent');
  // Wiadomość: karuzela z trenerami tymczasowymi i terminem
  const car = msgs.find((m) => /Karuzela/.test(m.subject));
  assert.ok(car && /tymczasowo/.test(car.body) && /klub zdecyduje do/.test(car.body) && !car.body.includes('—'), 'karuzela: wakaty z terminem');
  // Wakaty w Rynku pracy z datą decyzji; każdy termin przed 1. kolejką nowego sezonu
  const vac = vacancyList(g);
  assert.ok(vac.length >= 30, `wakaty: ${vac.length}`);
  assert.ok(vac.every((v) => v.closes <= `2027-${MARKET.vacancy.latest}`), 'termin najpóźniej przed startem sezonu');
  const row = jobState(g).vacancies.find((v) => v.clubId === 'lech');
  assert.equal(row.closes, ct.until);
  // Gracz z klubem aplikuje (JOB.poach); klub czeka do dnia decyzji
  const r = applyJob(g, 'lech');
  assert.ok(r.ok, r.text);
  assert.ok(/Klub wybierze trenera do/.test(r.text));
  // Po terminie: klub, do którego gracz nie aplikował, zatrudnia nowego trenera (wiadomość: po okresie trenera tymczasowego)
  const other = vac.find((v) => v.clubId !== 'lech' && v.clubId !== g.clubId && v.club.tier === 1).clubId;
  const until = coachOf(g, other).until;
  g.date = until;
  const out = coachMarketDay(g, until);
  const now = coachOf(g, other);
  assert.ok(!now.caretaker && now.from === until, `${other}: nowy trener po terminie`);
  const e = g.coachLog.find((x) => x.club === other);
  assert.ok(e.outCt && e.why === 'zatrudnienie', 'log: po zastępstwie nowy trener');
  assert.ok(out.some((m) => m.subject.includes('nowy trener') && /po okresie, w którym drużynę prowadził/.test(m.body)), 'wiadomość: nowy trener po trenerze tymczasowym');
});

test('Lato: termin wakatu najpóźniej 5 dni przed 1. meczem ligowym (lipiec), nie bliżej niż 3 dni od dziś', () => {
  const g = newGame();
  const first = g.fixtures.filter((f) => LEAGUE_COMPS.includes(f.comp) && (f.home === 'lech' || f.away === 'lech')).map((f) => f.date).sort()[0];
  assert.equal(summerCap(g, 'lech', '2026-07-01', '2026-07-31'), addDays(first, -MARKET.vacancy.lead));
  assert.equal(summerCap(g, 'lech', '2026-07-01', '2026-07-08'), '2026-07-08', 'krótki termin bez zmian');
  assert.equal(summerCap(g, 'lech', addDays(first, -4), addDays(first, 20)), addDays(first, -4 + MARKET.vacancy.minDays), 'tuż przed startem: najmniej 3 dni');
  assert.equal(summerCap(g, 'lech', '2026-10-01', '2026-10-30'), '2026-10-30', 'w trakcie sezonu bez ograniczenia');
  // Czerwiec bez terminarza nowego sezonu: najpóźniej MARKET.vacancy.latest
  assert.equal(summerCap(g, 'lech', '2027-06-25', '2027-07-25'), `2027-${MARKET.vacancy.latest}`);
});

test('Podebrany trener: klub czeka z trenerem tymczasowym (wakat), przegląd po sezonie nie zatrudnia od razu', () => {
  const g = newGame();
  const date = '2027-06-02';
  g.date = date;
  // Trener Arki odchodzi do innego klubu za odstępne (ścieżka hireCoach: fireCoach z poached)
  fireCoach(g, 'arka', date, { why: 'odejście', quiet: true, poached: true, summer: true });
  const ct = coachOf(g, 'arka');
  assert.ok(ct.caretaker && ct.until > date);
  reviewAll(g, date);
  assert.equal(coachOf(g, 'arka'), ct, 'przegląd po sezonie zostawia wakat');
  assert.ok(vacancyList(g).some((v) => v.clubId === 'arka' && v.closes === ct.until), 'wakat w Rynku pracy');
  assert.ok(applyJob(g, 'arka').ok, 'gracz może aplikować');
});

test('Odejście gracza za odstępne w trakcie sezonu: dawny klub ma wakat w Rynku pracy, po terminie wybiera trenera', () => {
  const g = newGame(9, 'gks-katowice');
  switchClub(g, 'korona', '2026-10-10');
  const ct = g.coaches['gks-katowice'];
  assert.ok(ct.caretaker && ct.until > '2026-10-10');
  const [d0, d1] = MARKET.caretaker[ownerOf(g, 'gks-katowice').type];
  assert.ok(ct.until >= addDays('2026-10-10', d0) && ct.until <= addDays('2026-10-10', d1));
  g.date = '2026-10-10';
  assert.ok(jobState(g).vacancies.some((v) => v.clubId === 'gks-katowice' && v.closes === ct.until), 'wakat w widoku Rynek pracy');
  // Po terminie klub wybiera trenera AI
  g.date = ct.until;
  coachMarketDay(g, ct.until);
  const now = g.coaches['gks-katowice'];
  assert.ok(now && (!now.caretaker || now.until == null), 'po terminie nowy trener (albo tymczasowy na stałe)');
});

test('Trener gracza bez klubu: oferta po sezonie przedłuża ten sam wakat (jeden trener tymczasowy, jeden wpis w dzienniku)', () => {
  const g = newGame(5, 'widzew');
  enterUnemployment(g, '2027-06-01', 'zwolnienie');
  g.manager.rep = 75;
  const date = '2027-06-02';
  g.date = date;
  reviewAll(g, date);
  const bids = g.manager.job.apps.filter((a) => a.agent && a.date === date);
  assert.ok(bids.length >= 1, 'klub proponuje pracę trenerowi bez klubu');
  for (const a of bids) {
    const p = coachOf(g, a.clubId);
    assert.ok(p.caretaker && p.since === date && p.until >= a.offerUntil, `${a.clubId}: klub czeka na odpowiedź`);
    assert.equal(g.coachLog.filter((e) => e.club === a.clubId && e.date === date).length, 1, `${a.clubId}: jeden wpis`);
  }
  assert.ok(vacancyList(g).length >= 30, 'wakaty widoczne dla trenera bez klubu');
});

test('Wyłącznik MARKET.vacancy.on = false: po sezonie od razu nowy trener, bez wakatów', () => {
  const g = newGame();
  const date = '2027-06-02';
  g.date = date;
  MARKET.vacancy.on = false;
  try {
    reviewAll(g, date);
    assert.ok(!coachOf(g, 'lech').caretaker, 'Lech: od razu nowy trener');
    assert.equal(vacancyList(g).length, 0, 'bez wakatów');
    assert.ok(!g.coachLog.some((e) => e.summer));
    assert.equal(summerCap(g, 'lech', '2026-07-01', '2026-07-31'), '2026-07-31', 'off: bez ograniczenia lata');
  } finally { MARKET.vacancy.on = true; }
  assert.ok(JOB.poach.on);
});
