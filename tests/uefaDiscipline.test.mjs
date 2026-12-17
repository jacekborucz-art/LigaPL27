// Dyscyplina w pucharach UEFA i gwałtowne zachowanie (docs/ekspert_sedzia.md, A2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { yellowSuspension, uefaStage, uefaWipeMatch, VIOLENT_BAN, suspKey } from '../src/season/season.js';

test('Eliminacje UEFA: pauza po 3. żółtej, potem 5., 7.', () => {
  const got = [2, 3, 4, 5, 6, 7].map((n) => yellowSuspension('uefa', n, 'qualifying'));
  assert.deepEqual(got, [0, 1, 0, 1, 0, 1]);
});

test('Faza ligowa i dalej UEFA: pauza po 4. żółtej, potem 6., 8., 10.', () => {
  const got = [3, 4, 5, 6, 7, 8, 9, 10].map((n) => yellowSuspension('uefa', n, 'main'));
  assert.deepEqual(got, [0, 1, 0, 1, 0, 1, 0, 1]);
});

test('Etap kartek: baraże PO to eliminacje, fazy od ligi wzwyż to faza główna', () => {
  for (const round of ['Q1', 'Q2', 'Q3', 'PO']) assert.equal(uefaStage({ comp: 'uefa', round }), 'qualifying', round);
  for (const round of ['league', 'KPO', 'R16', 'QF', 'SF', 'F']) assert.equal(uefaStage({ comp: 'uefa', round }), 'main', round);
});

test('Wygaśnięcie żółtych: po ostatnim meczu baraży i ćwierćfinału, nie po pierwszym meczu pary', () => {
  assert.equal(uefaWipeMatch({ comp: 'uefa', round: 'PO', leg: 1 }), false, 'pierwszy mecz baraży');
  assert.equal(uefaWipeMatch({ comp: 'uefa', round: 'PO', leg: 2 }), true, 'rewanż baraży');
  assert.equal(uefaWipeMatch({ comp: 'uefa', round: 'QF', leg: 1 }), false, 'pierwszy mecz ćwierćfinału');
  assert.equal(uefaWipeMatch({ comp: 'uefa', round: 'QF', leg: 2 }), true, 'rewanż ćwierćfinału');
  assert.equal(uefaWipeMatch({ comp: 'uefa', round: 'league' }), false, 'faza ligowa nie wygasza');
  assert.equal(uefaWipeMatch({ comp: 'ekstraklasa', round: 'PO', leg: 2 }), false, 'poza UEFA nie');
});

test('Klucz kartek UEFA to „uefa”, więc wygaszanie działa na właściwym liczniku', () => {
  assert.equal(suspKey('uefa', null), 'uefa');
});

test('Gwałtowne zachowanie: 3, 4 albo 5 meczów', () => {
  assert.deepEqual(VIOLENT_BAN, [3, 4, 5]);
});
