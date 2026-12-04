// Swobodne przesunięcia między budżetem transferowym a budżetem płac (src/career/budgetShift.js, src/ui/budgetShiftView.js),
// decyzja właściciela Dec 4, 2026 (opcja A), oraz rezerwacje transakcji w toku (odstępne i pensje) w limitach gracza i AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { REQ, ensureRequests, wageRevenue, requestScore } from '../src/career/boardRequests.js';
import { wageBill, spendable, wageRoom } from '../src/career/finance.js';
import {
  SHIFT, shiftLimits, shiftBudget, shiftPreview, snapShift, freeTransfer, freeWageRoom, pendingWages, reservedFees,
  budgetRatio, aiShiftBase, aiShiftRoom, aiShiftFor, contractMoneyLimits,
} from '../src/career/budgetShift.js';
import { pendingFees } from '../src/career/transferDeals.js';
import { submitClubOffer } from '../src/career/clubOffers.js';
import { aiShiftOnAccept } from '../src/career/proposals.js';
import { negotiationLimits } from '../src/ui/transfersView.js';
import { startNegotiation, handleNegotiationAction } from '../src/ui/negotiationView.js';
import { budgetShiftPanel, shiftValueText, shiftStopText, handleShiftAction } from '../src/ui/budgetShiftView.js';
import { boardRequestsPanel, boardRequestDialogHtml, handleBoardAction } from '../src/ui/boardRequestsView.js';
import { renderClubHub, handleClubAction } from '../src/ui/klubView.js';
import { CLUBS_PL } from '../src/data/clubs_pl.js';
import '../src/season/dailySystems.js';

function newGame(clubId, seed = 21) {
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: clubId });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 12 });
  ensureCareer(g);
  processDay(g);
  return g;
}
const BASE = { legia: newGame('legia'), widzew: newGame('widzew') };
const fresh = (club = 'legia') => structuredClone(BASE[club]);
const STEP = SHIFT.WAGE_STEP * SHIFT.WEEKS;
const clean = (html) => !/—|·|undefined|NaN/.test(html);
/** Budżet płac ustawiony tak, żeby wskaźnik płac był równy ratio (pełny budżet płac). */
const setRatio = (g, ratio) => { const c = g.finance.clubs[g.clubId]; c.wageBudget = Math.max(wageBill(g.world, g.clubId), Math.round(ratio * wageRevenue(c) / 52)); };

test('Stałe: ten sam przelicznik i granica co dawna prośba do zarządu, wyłącznik włączony', () => {
  assert.equal(SHIFT.on, true);
  assert.equal(SHIFT.WEEKS, REQ.WAGE_WEEKS_PER_ZL);
  assert.equal(SHIFT.W_MAX, REQ.W_MAX);
  assert.equal(STEP, 10400);
  assert.equal(snapShift(1_000_000), 998_400); // krok 10 400 zł, w stronę zera
  assert.equal(snapShift(-15_000), -10_400);
});

test('Przesunięcie do płac: 1,04 mln zł = 10 000 zł tygodniowo, wpis w historii klubu', () => {
  const g = fresh();
  const c = g.finance.clubs.legia;
  const tb = c.transferBudget; const wb = c.wageBudget;
  const r = shiftBudget(g, 1_040_000);
  assert.ok(r.ok, r.text);
  assert.equal(c.transferBudget, tb - 1_040_000);
  assert.equal(c.wageBudget, wb + 10_000);
  assert.deepEqual(c.shifts[0], { date: g.date, amount: 1_040_000, weekly: 10_000, by: 'user' });
  assert.match(r.text, /Przesunięto 1,04 mln zł z budżetu transferowego do płac/);
});

test('Przesunięcie do transferów: tylko wolne miejsce w budżecie płac, przelicznik w drugą stronę', () => {
  const g = fresh();
  const c = g.finance.clubs.legia;
  const lim = shiftLimits(g);
  assert.equal(lim.toTransfersW, Math.floor(wageRoom(g.finance, g.world, 'legia') / 100) * 100);
  const tb = c.transferBudget; const wb = c.wageBudget;
  const r = shiftBudget(g, -lim.toTransfers);
  assert.ok(r.ok, r.text);
  assert.equal(c.wageBudget, wb - lim.toTransfersW);
  assert.equal(c.transferBudget, tb + lim.toTransfersW * 104);
  assert.ok(c.wageBudget >= wageBill(g.world, 'legia')); // pensje podpisanych kontraktów zostają
  const again = shiftBudget(g, -STEP);
  assert.equal(again.ok, false);
  assert.match(again.text, /wolne miejsce w budżecie płac/);
});

test('Tam i z powrotem bez zysku: przelicznik symetryczny, bez zaokrągleń na korzyść gracza', () => {
  const g = fresh();
  const c = g.finance.clubs.legia;
  const tb = c.transferBudget; const wb = c.wageBudget;
  for (const a of [1_000_000, 123_456, 2_500_001, 10_399]) {
    const there = shiftBudget(g, a);
    if (a < STEP) { assert.equal(there.ok, false); continue; }
    assert.ok(there.ok);
    const back = shiftBudget(g, -there.amount);
    assert.ok(back.ok, back.text);
    assert.equal(c.transferBudget, tb);
    assert.equal(c.wageBudget, wb);
  }
  // Odwrotnie: najpierw do transferów, potem z powrotem
  const out = shiftBudget(g, -snapShift(shiftLimits(g).toTransfers / 2));
  assert.ok(out.ok);
  assert.ok(shiftBudget(g, -out.amount).ok);
  assert.equal(c.transferBudget, tb);
  assert.equal(c.wageBudget, wb);
});

test('Granica 80 %: suwak staje na granicy wskaźnika płac i mówi dlaczego', () => {
  const g = fresh();
  setRatio(g, 0.75);
  const c = g.finance.clubs.legia;
  c.transferBudget = 50_000_000; c.balance = 80_000_000;
  const lim = shiftLimits(g);
  assert.equal(lim.whyWages, 'ratio');
  assert.ok(lim.toWages > 0);
  assert.ok(budgetRatio(g, 'legia', c.wageBudget + lim.toWagesW) <= SHIFT.W_MAX + 1e-9);
  assert.ok(budgetRatio(g, 'legia', c.wageBudget + lim.toWagesW + SHIFT.WAGE_STEP) > SHIFT.W_MAX);
  const over = shiftBudget(g, lim.toWages + STEP);
  assert.equal(over.ok, false);
  assert.match(over.text, /80 % przychodów/);
  assert.match(shiftStopText(lim.toWages, lim), /80 % przychodów/);
  assert.equal(shiftStopText(STEP, lim), '');
  assert.ok(shiftBudget(g, lim.toWages).ok);
  assert.equal(shiftLimits(g).toWages, 0);
  // Ponad 80 % już dziś: do płac nic, do transferów wolne miejsce nadal można
  setRatio(g, 0.9);
  assert.equal(shiftLimits(g).toWages, 0);
});

test('Zero: pusty budżet transferowy i pełny budżet płac nic nie przesuwają, budżety nie schodzą poniżej zera', () => {
  const g = fresh();
  const c = g.finance.clubs.legia;
  c.transferBudget = 0;
  c.wageBudget = wageBill(g.world, 'legia');
  const lim = shiftLimits(g);
  assert.equal(lim.toWages, 0);
  assert.equal(lim.toTransfers, 0);
  assert.equal(shiftBudget(g, STEP).ok, false);
  assert.equal(shiftBudget(g, -STEP).ok, false);
  assert.equal(shiftBudget(g, 0).ok, false);
  assert.equal(c.transferBudget, 0);
  const html = budgetShiftPanel(g, {});
  assert.match(html, /Teraz nie można niczego przesunąć/);
  assert.doesNotMatch(html, /bsRange/);
  // Budżet ponad saldem: liczy się saldo (spendable)
  c.transferBudget = 5_000_000; c.balance = 1_000_000; c.wageBudget = wageBill(g.world, 'legia');
  assert.ok(shiftLimits(g).toWages <= 1_000_000);
});

test('Obejście: uzgodnione odstępne zostaje w budżecie, całego budżetu nie da się przesunąć do płac', () => {
  const g = fresh();
  const c = g.finance.clubs.legia;
  const pid = g.market.free[0];
  const fee = Math.round(spendable(g.finance, 'legia') * 0.6 / 10000) * 10000;
  g.market.deals ??= [];
  g.market.deals.push({ id: 'dx', pid, to: 'legia', from: null, fee, contract: { wage: 30_000, years: 3 }, kind: 'transfer', end: null });
  assert.equal(pendingFees(g, 'legia'), fee);
  assert.equal(reservedFees(g, 'legia'), fee);
  assert.equal(freeTransfer(g, 'legia'), spendable(g.finance, 'legia') - fee);
  const lim = shiftLimits(g);
  assert.ok(lim.toWages <= spendable(g.finance, 'legia') - fee);
  const all = shiftBudget(g, c.transferBudget);
  assert.equal(all.ok, false);
  assert.ok(shiftBudget(g, lim.toWages).ok);
  assert.ok(spendable(g.finance, 'legia') - pendingFees(g, 'legia') >= 0); // odstępne nadal pokryte
  // Pensja z transakcji w toku jest zarezerwowana w budżecie płac
  assert.equal(pendingWages(g, 'legia'), 30_000);
  assert.equal(pendingWages(g, 'legia', pid), 0); // rozmowa o tym samym zawodniku
  assert.equal(freeWageRoom(g, 'legia'), Math.max(0, wageRoom(g.finance, g.world, 'legia') - 30_000));
  const html = budgetShiftPanel(g, {});
  assert.match(html, /zarezerwowane na transfery w toku/);
  assert.match(html, /zarezerwowane w transakcjach w toku/);
});

test('Obejście: propozycja w toku rezerwuje pensję, do transferów wraca tylko reszta', () => {
  const g = fresh();
  const before = shiftLimits(g).toTransfersW;
  g.market.pending ??= [];
  g.market.pending.push({ id: 'px', pid: g.market.free[1], to: 'legia', status: 'open', fee: 0, contract: { wage: 20_000 } });
  const after = shiftLimits(g).toTransfersW;
  assert.equal(after, Math.max(0, Math.floor((wageRoom(g.finance, g.world, 'legia') - 20_000) / 100) * 100));
  assert.ok(after < before);
  assert.equal(shiftBudget(g, -(before * 104)).ok, false);
});

test('Obejście: kilka ofert naraz ponad budżet, druga odrzucona; potem przesunięcie nie rusza rezerwacji', () => {
  const g = fresh();
  g.date = '2026-07-15';
  const c = g.finance.clubs.legia;
  c.transferBudget = 3_000_000; c.balance = 50_000_000;
  // Dwóch zawodników klubów AI wartych ok. 2 mln zł: każda oferta mieści się w budżecie, obie razem nie
  const cands = Object.values(g.world.players).filter((p) => p.clubId && p.clubId !== 'legia' && !p.loan && (p.value ?? 0) >= 1_600_000 && (p.value ?? 0) <= 2_200_000 && !p.lastMove);
  assert.ok(cands.length >= 2);
  const [a, b] = cands;
  const r1 = submitClubOffer(g, a.id, { fee: 2_000_000 }, { dirOk: true, date: g.date });
  assert.ok(['sent', 'accept'].includes(r1.result), r1.text);
  assert.ok(pendingFees(g, 'legia') >= 2_000_000);
  const r2 = submitClubOffer(g, b.id, { fee: 2_000_000 }, { dirOk: true, date: g.date });
  assert.equal(r2.result, 'reject');
  // Wolne do przesunięcia: najwyżej budżet minus zarezerwowana oferta
  const lim = shiftLimits(g);
  assert.ok(lim.toWages <= 1_000_000);
  assert.equal(shiftBudget(g, 3_000_000).ok, false);
});

test('Obejście: przesunięcie w trakcie rozmów od razu zmienia limit pensji w ofercie', () => {
  const g = fresh();
  g.date = '2026-07-10';
  const free = g.market.free.map((id) => g.world.players[id]).filter((p) => p && (p.ovr ?? 0) >= 8);
  let ng = null; let p = null;
  for (const x of free) {
    const r = startNegotiation(g, { kind: 'sign', playerId: x.id, fee: 0, limits: negotiationLimits(g, 'sign', x) });
    if (r.ok) { ng = r.ng; p = x; break; }
  }
  assert.ok(ng, 'brak wolnego zawodnika do rozmowy');
  assert.equal(ng.limits.maxWage, freeWageRoom(g, 'legia', p.id));
  // Gracz przesuwa całe wolne miejsce z płac do transferów
  assert.ok(shiftBudget(g, -shiftLimits(g).toTransfers).ok);
  const room = freeWageRoom(g, 'legia', p.id);
  assert.ok(room < SHIFT.WAGE_STEP);
  ng.draft = { ...ng.draft, wage: room + 5000 };
  const res = handleNegotiationAction(g, ng, 'ng-propose', {}, null);
  assert.match(res.ng.error ?? '', /limit klubu/);
  assert.equal(res.ng.limits.maxWage, contractMoneyLimits(g, 'sign', p).maxWage);
});

test('Kluby AI: przesuwają tylko brakującą kwotę, w granicach 80 %, 40 % wolnych pieniędzy i raz na 30 dni', () => {
  const g = fresh();
  const ai = CLUBS_PL.find((c) => c.id !== 'legia' && g.finance.clubs[c.id] && g.world.clubs[c.id] && shiftLimits(g, c.id)?.toWagesW > 2000);
  assert.ok(ai, 'brak klubu AI z miejscem w granicy 80 %');
  const c = g.finance.clubs[ai.id];
  const base = aiShiftBase(g, ai.id, g.date);
  assert.ok(base?.maxW > 0);
  const money = freeTransfer(g, ai.id);
  const room = aiShiftRoom(base, money, 0);
  assert.ok(room * 104 <= SHIFT.AI_SHARE * money + 1);
  assert.equal(aiShiftRoom(base, money, money), 0); // odstępne zjada wolne pieniądze: bez przesunięcia
  assert.equal(aiShiftRoom(null, money, 0), 0);
  const tb = c.transferBudget; const wb = c.wageBudget;
  const moved = aiShiftFor(g, ai.id, 1_234, g.date);
  assert.equal(moved, 1_300); // w górę do 100 zł
  assert.equal(c.wageBudget, wb + 1_300);
  assert.equal(c.transferBudget, tb - 1_300 * 104);
  assert.equal(c.shifts[0].by, 'ai');
  assert.ok(budgetRatio(g, ai.id, c.wageBudget) <= SHIFT.W_MAX + 1e-9);
  assert.equal(aiShiftBase(g, ai.id, '2026-07-20'), null); // przerwa 30 dni
  assert.ok(aiShiftBase(g, ai.id, '2026-08-01'));
  // Klub gracza bez zmian
  assert.equal(g.finance.clubs.legia.shifts, undefined);
});

test('Wyłącznik: SHIFT.on = false przywraca prośbę do zarządu i dawne wolne kwoty', () => {
  const g = fresh();
  g.date = '2026-07-10';
  g.market.pending ??= [];
  g.market.pending.push({ id: 'py', pid: g.market.free[2], to: 'legia', status: 'open', fee: 500_000, contract: { wage: 20_000 } });
  SHIFT.on = false;
  try {
    assert.equal(pendingWages(g, 'legia'), 0);
    assert.equal(freeWageRoom(g, 'legia'), wageRoom(g.finance, g.world, 'legia'));
    assert.equal(freeTransfer(g, 'legia'), spendable(g.finance, 'legia'));
    assert.equal(shiftBudget(g, STEP).ok, false);
    assert.equal(aiShiftBase(g, 'widzew', g.date), null);
    assert.equal(budgetShiftPanel(g, {}), '');
    assert.doesNotMatch(renderClubHub(g, { kTab: 'finanse' }), /bsRange/);
    assert.match(boardRequestDialogHtml(g, { step: 'pick' }), /data-t="shift"/);
    const p = g.world.players[g.market.free[0]];
    assert.equal(negotiationLimits(g, 'sign', p).maxWage, wageRoom(g.finance, g.world, 'legia'));
  } finally { SHIFT.on = true; }
});

test('Stary zapis z prośbą o przesunięcie: historia i panel działają, nowa prośba tego typu kieruje do Finansów', () => {
  const g = fresh();
  g.date = '2026-09-20';
  const R = ensureRequests(g);
  R.log.unshift({ id: '2026-09-01:shift', date: '2026-09-01', type: 'shift', amount: 1_040_000, verdict: 'yes', granted: 1_040_000, S: 0, trust: 0, text: 'Przyznano: 1,04 mln zł.' });
  R.log.unshift({ id: '2026-09-10:shift', date: '2026-09-10', type: 'shift', amount: 2_080_000, verdict: 'no', granted: 0, S: 0, trust: 0, text: 'Odmowa.' });
  const html = boardRequestsPanel(g, {});
  assert.match(html, /Przesunięcie do budżetu płac/);
  assert.ok(clean(html));
  const pick = boardRequestDialogHtml(g, { step: 'pick' });
  assert.doesNotMatch(pick, /data-t="shift"/);
  const r = handleBoardAction(g, 'br-ask', { t: 'shift', a: 1_040_000 }, null);
  assert.ok(!r.save);
  assert.match(r.ui.kMsg, /Klub, Finanse/);
});

test('Widok Finanse: suwak z etykietą, wartością tekstową, gotowymi kwotami i podglądem; akcja bs-apply', () => {
  const g = fresh();
  const hub = renderClubHub(g, { kTab: 'finanse' });
  assert.match(hub, /<label for="bsRange">Kwota przesunięcia<\/label>/);
  assert.match(hub, /<input type="range" id="bsRange" min="-\d+" max="\d+" step="10400" value="0"[^>]*aria-valuetext="Bez przesunięcia"/);
  assert.match(hub, /<output class="bs__out" id="bsOut" for="bsRange">/);
  assert.match(hub, /data-act="bs-preset" data-v="-\d+"/);
  assert.match(hub, /data-act="bs-preset" data-v="\d+"/);
  assert.match(hub, /Płace do przychodów/);
  assert.match(hub, /data-act="bs-apply" disabled/);
  assert.ok(clean(hub));
  assert.match(shiftValueText(1_040_000), /Do płac: 1\u00a0040\u00a0000\u00a0zł z budżetu transferowego, czyli \+10\u00a0000\u00a0zł tygodniowo/);
  assert.match(hub, /Wolny budżet transferowy po/);
  assert.match(shiftValueText(-1_040_000), /Do transferów: 10 000 zł tygodniowo/);
  const r = handleClubAction(g, 'bs-apply', { v: String(1_040_000) }, null);
  assert.ok(r.save);
  assert.match(r.ui.bsMsg, /Przesunięto/);
  const after = renderClubHub(g, { kTab: 'finanse', ...r.ui });
  assert.match(after, /class="bs__msg" role="status"/);
  assert.match(after, /Ostatnie przesunięcia/);
  assert.ok(clean(after));
  assert.equal(handleShiftAction(g, 'bs-apply', { v: '0' }).save, false);
  // Trener bez klubu: brak panelu i bez błędu
  assert.equal(budgetShiftPanel({ clubId: null, finance: { clubs: {} } }, {}), '');
  assert.equal(shiftBudget({ clubId: null, finance: { clubs: {} }, world: { clubs: {} } }, STEP).ok, false);
  // Podgląd nie zmienia stanu
  const c = g.finance.clubs.legia; const tb = c.transferBudget;
  assert.equal(shiftPreview(g, 'legia', 2 * STEP).weekly, 200);
  assert.equal(c.transferBudget, tb);
});

// ------------------------------------------------------------ Poprawki po QA (Dec 4, 2026)
/** Zawodnik klubu AI wypożyczony do Legii ze zgłoszonym wykupem z opcji (fee, nowa pensja wage, dziś płacimy part). */
function exercisedLoan(g, { fee = 2_000_000, wage = 25_000, part = 10_000 } = {}) {
  const p = Object.values(g.world.players).find((x) => x.clubId && x.clubId !== 'legia' && !x.loan && g.world.clubs[x.clubId]);
  const from = p.clubId;
  g.world.clubs[from].squad = g.world.clubs[from].squad.filter((id) => id !== p.id);
  g.world.clubs.legia.squad.push(p.id);
  p.clubId = 'legia';
  p.contract = { ...p.contract, wage: part };
  p.loan = { from, until: '2027-06-30', start: g.date, wage: 18_000, option: { fee }, exercised: { date: g.date, contract: { wage, years: 3, until: '2030-06-30' } } };
  return p;
}

test('Obejście: zgłoszony wykup rezerwuje różnicę pensji, całego wolnego miejsca nie da się przesunąć do transferów', () => {
  const g = fresh();
  const before = shiftLimits(g);
  exercisedLoan(g); // wykup 25 000 zł przy 10 000 zł płaconych dziś: 15 000 zł tygodniowo zarezerwowane
  assert.equal(pendingWages(g, 'legia'), 15_000);
  const lim = shiftLimits(g);
  assert.equal(lim.toTransfersW, Math.floor((wageRoom(g.finance, g.world, 'legia') - 15_000) / 100) * 100);
  assert.ok(lim.toTransfersW < before.toTransfersW);
  const r = shiftBudget(g, -snapShift(wageRoom(g.finance, g.world, 'legia') * SHIFT.WEEKS));
  assert.equal(r.ok, false);
  assert.match(r.text, /wolne miejsce w budżecie płac/);
  assert.ok(shiftBudget(g, -lim.toTransfers).ok);
});

test('Obejście: odstępne zgłoszonego wykupu zarezerwowane we wszystkich ścieżkach (oferta klub-klub odrzucona)', () => {
  const g = fresh();
  g.date = '2026-07-15';
  const c = g.finance.clubs.legia;
  c.transferBudget = 3_000_000; c.balance = 50_000_000;
  const loanee = exercisedLoan(g, { fee: 2_000_000 });
  assert.equal(pendingFees(g, 'legia'), 2_000_000);
  assert.equal(freeTransfer(g, 'legia'), 1_000_000);
  const target = Object.values(g.world.players).find((p) => p.clubId && p.clubId !== 'legia' && p.id !== loanee.id && !p.loan && (p.value ?? 0) >= 1_600_000 && (p.value ?? 0) <= 2_200_000 && !p.lastMove);
  const r = submitClubOffer(g, target.id, { fee: 2_000_000 }, { dirOk: true, date: g.date });
  assert.equal(r.result, 'reject');
  assert.match(r.text, /przekracza budżet transferowy/);
  assert.ok(shiftLimits(g).toWages <= 1_000_000);
  SHIFT.on = false; // wyłącznik: jak przed zmianą, wykup nie jest rezerwowany
  try { assert.equal(pendingFees(g, 'legia'), 0); } finally { SHIFT.on = true; }
});

test('Prośba do zarządu: przesunięcie do płac nie poprawia oceny salda (liczy się jak wydany budżet)', () => {
  const g = fresh();
  g.date = '2026-07-10';
  const score = () => requestScore(g, 'legia', 'transfer', 1_000_000, g.date, { noRand: true }).parts.money;
  const m0 = score();
  assert.ok(shiftBudget(g, 5_200_000).ok);
  assert.equal(score(), m0);
  assert.ok(shiftBudget(g, -5_200_000).ok); // z powrotem: tak samo
  assert.equal(score(), m0);
});

test('Kluby AI: przesunięcie dopiero przy zgodzie zawodnika, tylko brakująca kwota', () => {
  const g = fresh();
  const ai = CLUBS_PL.find((c) => c.id !== 'legia' && g.finance.clubs[c.id] && g.world.clubs[c.id] && shiftLimits(g, c.id)?.toWagesW > 3000);
  const c = g.finance.clubs[ai.id];
  const pid = g.market.free[3];
  const x = { id: 'pa', pid, to: ai.id, status: 'open', fee: 0, contract: { wage: freeWageRoom(g, ai.id, pid) + 1_250 } };
  g.market.pending ??= [];
  g.market.pending.push(x);
  assert.equal(c.shifts, undefined); // złożenie propozycji nic nie przesuwa
  const wb = c.wageBudget;
  assert.equal(aiShiftOnAccept(g, x, g.date), 1_300);
  assert.equal(c.wageBudget, wb + 1_300);
  assert.equal(c.shifts[0].by, 'ai');
  // Gdy brak zapasu (przerwa 30 dni), kontrakt wchodzi jak dawniej, bez przesunięcia
  const y = { ...x, id: 'pb', contract: { wage: freeWageRoom(g, ai.id, pid) + 50_000 } };
  assert.equal(aiShiftOnAccept(g, y, g.date), 0);
  // Gracz i propozycje gracza: nigdy
  assert.equal(aiShiftOnAccept(g, { ...x, to: 'legia' }, g.date), 0);
});
