// Budżet płac z przychodów (decyzje eksperta, Dec 15, 2026): nagrody i wynik na transferach z 3 sezonów, granica 80 % R,
// podłoga płac x 1,05, gotówka K ponad roczne płace i brak cofania budżetu przy zerowych przychodach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIN, revenueExtra, revenueExtraLive, wageRevenueOf, wageBudgetAnnual, seasonSummary, book, financeDay } from '../src/career/finance.js';

const season = (prize = 0, sales = 0, transfers = 0, agents = 0) => ({ in: { prize, sales }, out: { transfers, agents } });
const plan = { wages: 10_000_000, ops: 2_000_000, domestic: 20_000_000, skarbiec: 0 };

test('Przychód E: średnia nagród i wyniku netto z 3 sezonów, brakujący sezon = 0', () => {
  assert.equal(revenueExtra([]), 0);
  assert.equal(revenueExtra([season(3_000_000)]), 1_000_000); // jeden sezon, dzielnik 3
  assert.equal(revenueExtra([season(0, 9_000_000, 3_000_000, 0), season(), season()]), 2_000_000); // netto 6 mln / 3
});
test('Wynik netto na transferach nie zmniejsza E poniżej zera', () => {
  assert.equal(revenueExtra([season(0, 0, 9_000_000)]), 0); // same zakupy
});
test('Przychód R do wskaźnika płac: plan krajowy plus E', () => {
  assert.equal(wageRevenueOf({ plan, history: [season(3_000_000)] }), 21_000_000);
  assert.equal(wageRevenueOf({ plan, history: [] }), 20_000_000);
});
test('Brak przychodów i salda: budżet to płace x 1,05 (jak dawniej)', () => {
  const annual = wageBudgetAnnual(plan, 0, 0, 0);
  assert.equal(Math.round(annual), Math.round(plan.wages * FIN.WAGE_BUDGET_X));
});
test('Budżet nie przekracza 80 % R, chyba że płace już tyle wynoszą (podłoga płac x 1,05)', () => {
  const big = wageBudgetAnnual(plan, 500_000_000, 0, 0);
  assert.ok(big <= Math.max(plan.wages * FIN.WAGE_BUDGET_X, FIN.WAGE_RATIO_MAX * plan.domestic) + 1);
});
test('Nie mniej niż obecne płace x 1,05 (przy wysokich płacach bieżących)', () => {
  const annual = wageBudgetAnnual(plan, 0, 0, 2_000_000);
  assert.ok(annual >= 2_000_000 * 52 * FIN.WAGE_BUDGET_X - 1);
});
test('Więcej nagród UEFA zwiększa budżet, ale część tylko do 70 %', () => {
  const a = wageBudgetAnnual(plan, 0, 0, 0);
  const b = wageBudgetAnnual(plan, 0, 10_000_000, 0);
  assert.ok(b > a);
  assert.ok(b - a <= FIN.WAGE_EXTRA_SHARE * 10_000_000 + 1 || b === Math.max(plan.wages * FIN.WAGE_BUDGET_X, FIN.WAGE_RATIO_MAX * (plan.domestic + 10_000_000)));
});

// Opcja D (decyzja eksperta, Dec 15, 2026): bieżący sezon wchodzi do R od razu, przegląd po nagrodzie, brak skoku na przełomie sezonów.
const liveClub = (extra = {}) => ({ plan: { ...plan, owner: 0 }, history: [], ledger: {}, log: [], balance: 0, transferBudget: 0, bonusDue: 0, ...extra });
test('Nagroda w bieżącym sezonie od razu podnosi R (E na żywo)', () => {
  const c = liveClub({ ledger: { '2027-03': { in: { prize: 3_000_000 }, out: {} } } });
  assert.equal(wageRevenueOf(c), 21_000_000); // 20 mln plan + 3 mln / 3
});
test('E na żywo nie spada poniżej E z zakończonych sezonów (max)', () => {
  const h = (p) => seasonSummary({ ledger: { m: { in: { prize: p }, out: {} } } });
  const c = liveClub({ history: [h(9_000_000), h(9_000_000), h(9_000_000)], ledger: {} });
  assert.equal(revenueExtraLive(c), 9_000_000);
});
test('Ciągłość 30 czerwca i 1 lipca: przeniesienie sezonu do historii nie zmienia E', () => {
  const before = liveClub({ ledger: { '2027-05': { in: { prize: 9_000_000 }, out: {} } } });
  const after = liveClub({ history: [seasonSummary(before)], ledger: {} });
  assert.equal(revenueExtraLive(before), revenueExtraLive(after));
});
test('Nagroda w trakcie sezonu uruchamia przegląd budżetu płac następnego dnia', () => {
  const c = liveClub();
  c.wageFormula = wageBudgetAnnual(c.plan, 0, 0, 0);
  c.wageBudget = Math.round(c.wageFormula / 52 / 100) * 100;
  const before = c.wageBudget;
  const F = { clubs: { A: c } };
  const world = { clubs: { A: { squad: [] } }, players: {} };
  book(F, 'A', '2027-03-09', 'in', 'prize', 46_800_000, 'test');
  assert.equal(c.wageReviewDue, true);
  financeDay(F, world, '2027-03-10');
  assert.ok(c.wageBudget > before);
  assert.equal(c.wageReviewDue, false);
});
test('Przegląd płac nie obniża budżetu, gdy E spada', () => {
  const c = liveClub({ history: [seasonSummary({ ledger: { m: { in: { prize: 9_000_000 }, out: {} } } })] });
  c.wageFormula = wageBudgetAnnual(c.plan, 0, revenueExtraLive(c), 0);
  c.wageBudget = Math.round(c.wageFormula / 52 / 100) * 100;
  const before = c.wageBudget;
  financeDay({ clubs: { A: c } }, { clubs: { A: { squad: [] } }, players: {} }, '2027-03-10');
  assert.equal(c.wageBudget, before);
});
