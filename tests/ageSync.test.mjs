// Wiek w p.age trzyma się daty urodzenia każdego dnia (syncAge, src/training/state.js), a program dla młodych
// znika po 21. roku życia. Wcześniej p.age zmieniał się tylko przy zmianie sezonu, więc zawodnik po 22. urodzinach
// nadal był zwolniony z limitu kadry i miał program dla młodych w menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { applySeasonState } from '../src/season/rollover.js';
import { syncAge, ageAt } from '../src/training/state.js';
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

const young = (over = {}) => ({
  id: 't1', name: 'Test', birthDate: '2005-03-25', age: 21, clubId: 'widzew', pos: 'MID', ovr: 50,
  training: { prog: 'mlodzi' }, ...over,
});

test('syncAge: wiek rośnie z dniem urodzin, nie z początkiem sezonu', () => {
  const p = young();
  syncAge(p, '2027-03-24');
  assert.equal(p.age, 21, 'dzień przed urodzinami: nadal 21');
  syncAge(p, '2027-03-25');
  assert.equal(p.age, 22, 'w dniu urodzin: 22');
  assert.equal(ageAt(p, '2027-03-25'), 22);
});

test('syncAge: wiek nigdy nie maleje (generator: wiek na 1 lipca, data urodzenia później w roku)', () => {
  const p = young({ birthDate: '2005-12-27', age: 21 });
  syncAge(p, '2026-07-01');
  assert.equal(p.age, 21);
  syncAge(p, '2026-12-27');
  assert.equal(p.age, 21, 'w urodziny zostaje 21 (ageAt 21)');
});

test('syncAge: program dla młodych zostaje do 21 lat, znika po przekroczeniu', () => {
  const p = young();
  syncAge(p, '2027-03-24');
  assert.equal(p.training.prog, 'mlodzi', 'w wieku 21 program zostaje');
  syncAge(p, '2027-03-25');
  assert.equal(p.training.prog, null, 'po 22. urodzinach program znika');
});

test('syncAge: inny program (np. powrót po kontuzji) nie znika z wiekiem', () => {
  const p = young({ training: { prog: 'powrot' } });
  syncAge(p, '2027-03-25');
  assert.equal(p.training.prog, 'powrot');
});

test('syncAge: zawodnik bez daty urodzenia nie zmienia się', () => {
  const p = { id: 'x', age: 30, training: { prog: 'mlodzi' } };
  syncAge(p, '2027-03-25');
  assert.equal(p.age, 30);
  assert.equal(p.training.prog, 'mlodzi');
});

test('po 22. urodzinach zawodnik nie jest zwolniony z limitu kadry jako wychowanek', () => {
  const p = young();
  syncAge(p, '2026-07-01');
  assert.equal(isExempt(p), true, 'młody bez ruchu jest zwolniony');
  syncAge(p, '2027-03-25');
  assert.equal(isExempt(p), false, 'po 22. urodzinach nie jest zwolniony');
});

test('dzienny przebieg gry aktualizuje wiek i zeruje program po urodzinach', () => {
  const g = newGame();
  g.date = '2027-07-02'; // dzień urodzin
  const id = Object.keys(g.world.players).find((k) => g.world.players[k].clubId === 'widzew');
  const p = g.world.players[id];
  p.birthDate = '2005-07-02';
  p.age = 21;
  p.training = { ...(p.training ?? {}), prog: 'mlodzi' };
  processDay(g);
  assert.equal(p.age, 22, 'wiek w dniu urodzin');
  assert.equal(p.training.prog, null, 'program dla młodych zerowany');
});
