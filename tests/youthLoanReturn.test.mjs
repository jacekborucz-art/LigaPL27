// Wychowanek do 21 lat wraca z wypożyczenia: nadal nie zmienił klubu na stałe, więc zachowuje status (limit kadry, akademia).
// Zawodnik z wcześniejszym stałym transferem traci go, a stały ruch po powrocie też go znosi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { applySeasonState } from '../src/season/rollover.js';
import { completeTransfer } from '../src/career/transfers.js';
import { createLoan, endLoan, loanTerms } from '../src/career/loans.js';
import { isExempt } from '../src/career/squadLimit.js';
import '../src/season/dailySystems.js';

function newGame(seed = 21) {
  applySeasonState({});
  const g = { seed, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 });
  ensureCareer(g);
  return g;
}

// Młody zawodnik klubu AI, który nigdy nie zmienił klubu, oraz dwa inne kluby AI
function youthCase(g) {
  const p = Object.values(g.world.players).find((x) => x.clubId && x.clubId !== 'widzew' && (x.age ?? 99) <= 21 && !x.lastMove && !x.loan);
  assert.ok(p, 'w świecie testowym jest młody zawodnik bez ruchu');
  const others = Object.keys(g.world.clubs).filter((c) => c !== p.clubId && c !== 'widzew');
  return { p, parent: p.clubId, to: others[0], other: others[1] };
}

test('wychowanek wypożyczony i wracający zachowuje status (limit kadry, wychowanek)', () => {
  const g = newGame();
  const { p, to } = youthCase(g);
  assert.equal(isExempt(p), true, 'przed wypożyczeniem wychowanek jest zwolniony z limitu');
  createLoan(g, p.id, to, loanTerms(g, p, { share: 100, fee: 0 }));
  assert.equal(isExempt(p), false, 'w trakcie wypożyczenia zawodnik nie jest zwolniony (jest wypożyczony)');
  endLoan(g, p, '2027-02-01', { quiet: true });
  assert.equal(p.clubId, g.world.players[p.id].clubId);
  assert.equal(isExempt(p), true, 'po powrocie z wypożyczenia wychowanek nadal jest zwolniony');
});

test('wychowanek wracający z wypożyczenia po raz drugi nadal jest zwolniony', () => {
  const g = newGame();
  const { p, to, other } = youthCase(g);
  createLoan(g, p.id, to, loanTerms(g, p, { share: 100, fee: 0 }));
  endLoan(g, p, '2027-02-01', { quiet: true });
  createLoan(g, p.id, other, loanTerms(g, p, { share: 100, fee: 0 }));
  endLoan(g, p, '2027-06-30', { quiet: true });
  assert.equal(isExempt(p), true);
});

test('stały transfer po powrocie z wypożyczenia znosi status wychowanka', () => {
  const g = newGame();
  const { p, to, other } = youthCase(g);
  createLoan(g, p.id, to, loanTerms(g, p, { share: 100, fee: 0 }));
  endLoan(g, p, '2027-02-01', { quiet: true });
  completeTransfer(g, { playerId: p.id, to: other, fee: 0, kind: 'transfer', contract: { wage: 5000, until: '2029-06-30' }, date: '2027-03-01' });
  assert.equal(isExempt(p), false, 'po stałym transferze zawodnik liczy się do limitu');
});

test('zawodnik z wcześniejszym stałym transferem nie odzyskuje statusu po wypożyczeniu', () => {
  const g = newGame();
  const { p, to, other } = youthCase(g);
  completeTransfer(g, { playerId: p.id, to: other, fee: 0, kind: 'transfer', contract: { wage: 5000, until: '2029-06-30' }, date: '2026-08-01' });
  assert.equal(isExempt(p), false, 'po transferze wychowanek nie jest już zwolniony');
  createLoan(g, p.id, to, loanTerms(g, p, { share: 100, fee: 0 }));
  endLoan(g, p, '2027-02-01', { quiet: true });
  assert.equal(p.loanOnlyMove, undefined, "flaga wychowanka nie jest ustawiana po wcześniejszym transferze");
  assert.equal(isExempt(p), false);
});
