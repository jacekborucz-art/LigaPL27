// Przesunięcie do budżetu sztabu (budgetShift.js, decyzja właściciela Dec 16, 2026): z budżetu transferowego
// do budżetu sztabu i z powrotem; limity: wolny budżet transferowy, pensje sztabu i wolne oferty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { staffBudget } from '../src/career/staffMarket.js';
import { shiftStaff, staffShiftLimits, staffPerYear, SHIFT } from '../src/career/budgetShift.js';
import { staffShiftBlock, handleStaffShift } from '../src/ui/budgetShiftView.js';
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
const BASE = newGame('legia');
const fresh = () => structuredClone(BASE);
const T = SHIFT.WAGE_STEP * SHIFT.WEEKS; // 10 400 zł: najmniejszy krok

test('1 mln zł budżetu transferowego to 500 000 zł rocznie w budżecie sztabu', () => {
  assert.equal(staffPerYear(1e6), 500000);
  assert.equal(staffPerYear(T), 5200);
});

test('przesunięcie do sztabu zmniejsza budżet transferowy, podnosi budżet sztabu i wpisuje się w historię', () => {
  const g = fresh();
  const c = g.finance.clubs[g.clubId];
  const lim = staffShiftLimits(g);
  assert.ok(lim.toStaff >= T, 'klub ma wolny budżet transferowy do przesunięcia');
  const tb = c.transferBudget; const before = staffBudget(g, g.clubId).budget;
  const r = shiftStaff(g, T);
  assert.equal(r.ok, true, r.text);
  assert.equal(c.transferBudget, tb - T);
  assert.equal(c.staffShift, 5200);
  assert.ok(staffBudget(g, g.clubId).budget > before, 'budżet sztabu rośnie');
  assert.equal(c.shifts[0].to, 'staff');
  assert.match(r.text, /budżetu sztabu/);
});

test('z powrotem: nie więcej niż dodano, nie poniżej pensji i wolnych ofert', () => {
  const g = fresh();
  const c = g.finance.clubs[g.clubId];
  shiftStaff(g, T * 2);
  assert.equal(c.staffShift, 10400);
  const back = shiftStaff(g, -T * 3); // więcej niż dodano
  assert.equal(back.ok, false);
  const ok = shiftStaff(g, -T * 2);
  assert.equal(ok.ok, true, ok.text);
  assert.equal(c.staffShift, 0);
  assert.equal(staffShiftLimits(g).backMax, 0);
});

test('brak pieniędzy w budżecie transferowym blokuje przesunięcie do sztabu', () => {
  const g = fresh();
  g.finance.clubs[g.clubId].transferBudget = 0;
  const r = shiftStaff(g, T);
  assert.equal(r.ok, false);
  assert.equal(g.finance.clubs[g.clubId].staffShift ?? 0, 0);
});

test('zerowa i nieprawidłowa kwota nic nie zmienia', () => {
  const g = fresh();
  assert.equal(shiftStaff(g, 0).ok, false);
  assert.equal(shiftStaff(g, 'x').ok, false);
  assert.equal(g.finance.clubs[g.clubId].staffShift ?? 0, 0);
});

test('widok: blok z gotowymi kwotami i obsługa akcji bs-staff', () => {
  const g = fresh();
  const html = staffShiftBlock(g);
  assert.match(html, /data-act="bs-staff" data-v="\d+"/);
  assert.match(html, /Do budżetu sztabu/);
  const ds = { v: String(T) };
  const r = handleStaffShift(g, ds);
  assert.equal(r.save, true);
  assert.equal(g.finance.clubs[g.clubId].staffShift, 5200);
  assert.match(r.ui.bsMsg, /budżetu sztabu/);
  assert.doesNotMatch(staffShiftBlock(g), /undefined|NaN/);
});
