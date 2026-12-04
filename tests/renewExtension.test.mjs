// Przedłużenie kontraktu (Dec 4, 2026, paczka 1): wybór to okres przedłużenia („o 1 rok”), nie długość całej umowy.
// Umowa kończąca się w tym sezonie przedłużona jesienią o rok kończy się rok później (dawniej zostawała ta sama data).
// Limit zarządu dla starszych zawodników to najdłuższe przedłużenie. Sprawa kierownika „Przedłuż kontrakt” znika
// po przedłużeniu i po odmowie zawodnika.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { buildContract, normalizeOffer, aiNegotiate, applyOutcome } from '../src/career/negotiation.js';
import { boardCaps, contractIssues } from '../src/career/boardRequests.js';
import { collectTodo, ensureWeeklyTodo } from '../src/career/weeklyTodo.js';
import { clubById } from '../src/data/clubs_pl.js';
import { Rng } from '../src/core/rng.js';
import '../src/season/dailySystems.js';

const offer = (years) => normalizeOffer({ wage: 10000, years, role: 'rotacja' });

test('buildContract: przedłużenie liczone od końca obecnej umowy, podpisanie bez zmian', () => {
  // jesień: umowa do 30 cze 2027, przedłużenie o rok -> 30 cze 2028 (bez extendFrom zostałby 2027)
  assert.equal(buildContract(offer(1), '2026-10-20').until, '2027-06-30', 'podpisanie: długość umowy jak dawniej');
  assert.equal(buildContract(offer(1), '2026-10-20', { extendFrom: '2027-06-30' }).until, '2028-06-30');
  assert.equal(buildContract(offer(2), '2026-10-20', { extendFrom: '2027-06-30' }).until, '2029-06-30');
  // wiosna: to samo przedłużenie (dawniej też +1)
  assert.equal(buildContract(offer(1), '2027-03-10', { extendFrom: '2027-06-30' }).until, '2028-06-30');
  // umowa do 2028 (18 miesięcy przed końcem): +1 -> 2029
  assert.equal(buildContract(offer(1), '2027-01-15', { extendFrom: '2028-06-30' }).until, '2029-06-30');
  // najwyżej 5 lat od dziś
  assert.equal(buildContract(offer(5), '2026-10-20', { extendFrom: '2027-06-30' }).until, '2031-06-30');
  // umowa już wygasła (np. stary zapis): liczone od końca sezonu
  assert.equal(buildContract(offer(1), '2026-10-20', { extendFrom: '2026-06-30' }).until, '2028-06-30');
});

function newGame() {
  const g = { seed: 21, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(21);
  g.season = createSeason(21, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 9 });
  ensureTraining(g);
  ensureCareer(g);
  processDay(g);
  ensureWeeklyTodo(g);
  return g;
}

test('Przedłużenie jesienią o rok: nowa data końca, limit zarządu wyrażony w przedłużeniu, sprawa kierownika znika', () => {
  const g = newGame();
  g.date = '2026-10-20';
  const p = squadOf(g.world, g.clubId).find((x) => !x.loan && !x.retiring && x.pos !== 'BR');
  p.age = 34; p.contract = { ...p.contract, until: '2027-06-30' }; p.renewRefused = false; delete p.preContract;
  const caps = boardCaps(g, g.clubId, p, 'renew');
  assert.equal(caps.years, 1, '34 lata: przedłużenie najwyżej o rok');
  const iss = contractIssues(caps, { wage: Math.min(caps.wage, p.contract.wage), years: 2, signOn: 0, agentFee: 0 });
  assert.match(iss.find((x) => x.code === 'years')?.text ?? '', /przedłuży kontrakt najwyżej o 1 rok/);
  assert.ok(collectTodo(g).some((x) => x.key === `kontrakt:${p.id}:2027-06-30`), 'przed przedłużeniem: sprawa „Przedłuż kontrakt”');
  const r = aiNegotiate({ kind: 'renew', player: p, club: clubById(g.clubId), date: g.date, rng: new Rng('test-przedluzenie'), ctx: { forceRenew: true }, budget: { wage: p.contract.wage * 3, maxYears: caps.years, total: Infinity } });
  assert.equal(r.result, 'signed');
  assert.equal(r.contract.years, 1);
  assert.equal(r.contract.until, '2028-06-30', 'umowa przedłużona o rok, a nie do końca tego sezonu');
  applyOutcome(p, r.outcome);
  assert.equal(p.contract.until, '2028-06-30');
  assert.ok(!collectTodo(g).some((x) => x.type === 'contract' && x.pid === p.id), 'po przedłużeniu sprawa znika');
});

test('Odmowa zawodnika zamyka sprawę kierownika „Przedłuż kontrakt”', () => {
  const g = newGame();
  g.date = '2026-10-20';
  const p = squadOf(g.world, g.clubId).find((x) => !x.loan && !x.retiring);
  p.contract = { ...p.contract, until: '2027-06-30' }; delete p.preContract;
  p.renewRefused = false;
  assert.ok(collectTodo(g).some((x) => x.type === 'contract' && x.pid === p.id));
  p.renewRefused = true;
  assert.ok(!collectTodo(g).some((x) => x.type === 'contract' && x.pid === p.id));
});

test('Okno rozmów: przedłużenie opisane jako okres („przedłużenie o 1 rok”) z nową datą końca umowy', async () => {
  const { offerSummary, renewUntil, offerYearsText } = await import('../src/ui/negotiationView.js');
  assert.equal(offerYearsText(1, 'renew'), 'przedłużenie o 1 rok');
  assert.equal(offerYearsText(2, 'sign'), '2 lata');
  assert.match(offerSummary(offer(1), 'renew'), /przedłużenie o 1 rok/);
  assert.equal(renewUntil({ kind: 'renew', curUntil: '2027-06-30', date: '2026-10-20', draft: offer(1) }), '2028-06-30');
  assert.equal(renewUntil({ kind: 'sign', curUntil: null, date: '2026-10-20', draft: offer(1) }), null);
});

test('Zawodnik 33+: przedłużenie tylko w ostatnich 12 miesiącach umowy (gracz i AI), wcześniej powód zarządu', async () => {
  const { oldRenewBlock, OLD_RENEW, openNegotiation } = await import('../src/career/negotiation.js');
  const { playerMenu, flattenMenu } = await import('../src/ui/playerMenus.js');
  const g = newGame();
  g.date = '2027-01-15'; // 17 miesięcy do końca: w oknie rozmów (18), ale poza ostatnim rokiem
  const p = squadOf(g.world, g.clubId).find((x) => !x.loan && !x.retiring && x.pos !== 'BR');
  p.age = 34; p.contract = { ...p.contract, until: '2028-06-30' }; p.renewRefused = false; delete p.preContract;
  assert.equal(OLD_RENEW.months, 12);
  const b = oldRenewBlock(p, g.date);
  assert.match(b.text, /33\+ dopiero w ostatnim roku kontraktu/);
  assert.equal(b.from, '2027-06-01');
  const neg = openNegotiation({ kind: 'renew', player: p, club: clubById(g.clubId), date: g.date, mode: 'ai', ctx: { forceRenew: true } });
  assert.equal(neg.ok, false);
  assert.equal(neg.reason, 'oldRenew');
  const r = aiNegotiate({ kind: 'renew', player: p, club: clubById(g.clubId), date: g.date, rng: new Rng('stary'), ctx: { forceRenew: true }, budget: { wage: p.contract.wage * 3, maxYears: 1, total: Infinity } });
  assert.notEqual(r.result, 'signed', 'klub AI też nie przedłuża (kontrakcja, prośba o transfer)');
  const item = flattenMenu(playerMenu(g, p.id, { view: 'squad', ui: {} }).items).find((x) => x.label === 'Przedłuż kontrakt');
  assert.match(item.disabled ?? '', /ostatnim roku kontraktu/);
  // 12 miesięcy przed końcem: wolno; młodszy zawodnik: wolno zawsze w oknie rozmów
  assert.equal(oldRenewBlock(p, '2027-06-15'), null);
  assert.equal(oldRenewBlock({ ...p, age: 32 }, g.date), null);
  p.contract.until = '2027-06-30';
  assert.equal(oldRenewBlock(p, g.date), null);
  assert.equal(aiNegotiate({ kind: 'renew', player: p, club: clubById(g.clubId), date: g.date, rng: new Rng('stary2'), ctx: { forceRenew: true }, budget: { wage: p.contract.wage * 3, maxYears: 1, total: Infinity } }).contract?.until ?? '2028-06-30', '2028-06-30');
});

test('Przedłużenie: zawodnik ocenia okres przedłużenia (idealna długość minus reszta obecnej umowy)', async () => {
  const { openNegotiation } = await import('../src/career/negotiation.js');
  const { elementPrefs } = await import('../src/career/personality.js');
  const g = newGame();
  g.date = '2026-10-20';
  const p = squadOf(g.world, g.clubId).find((x) => !x.loan && !x.retiring && x.age <= 26);
  p.contract = { ...p.contract, until: '2027-06-30' }; p.renewRefused = false; delete p.preContract;
  const r = openNegotiation({ kind: 'renew', player: p, club: clubById(g.clubId), date: g.date, mode: 'ai', ctx: { forceRenew: true } });
  assert.ok(r.ok);
  const total = r.session.d.prefs.idealYears;
  const sign = openNegotiation({ kind: 'sign', player: { ...p, clubId: null, contract: null }, club: clubById('legia'), date: g.date, mode: 'ai' });
  const ideal = sign.ok ? sign.session.d.prefs.idealYears : null;
  if (ideal) assert.equal(total, Math.max(1, Math.min(5, Math.round(ideal - 8 / 12))), 'idealne przedłużenie = idealna umowa minus 8 miesięcy');
  assert.ok(total >= 1 && total <= 5);
});

test('Okno przedłużenia: ostrzeżenie, gdy nowy koniec umowy równa się obecnemu (granica 5 lat)', async () => {
  const { renewUntil, renewUntilText } = await import('../src/ui/negotiationView.js');
  const ng = { kind: 'renew', curUntil: '2031-06-30', date: '2026-10-20', draft: offer(1) };
  const u = renewUntil(ng);
  assert.equal(u, '2031-06-30', 'nie dłużej niż 5 lat i nigdy krócej niż obecna umowa');
  assert.match(renewUntilText(ng, u), /nie zmieni końca umowy/);
  assert.match(renewUntilText({ ...ng, curUntil: '2027-06-30' }, '2028-06-30'), /Nowy koniec umowy/);
});
