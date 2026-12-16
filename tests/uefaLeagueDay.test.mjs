import test from 'node:test';
import assert from 'node:assert/strict';
import { rescheduleAround } from '../src/season/season.js';

// Mecz ligowy kolidujący z meczem UEFA we wtorek-czwartek przenosimy na niedzielę albo poniedziałek, jeśli to możliwe.
const dow = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

test('Mecz ligowy po czwartkowym meczu UEFA trafia na niedzielę, nie na sobotę', () => {
  const uefa = { id: 'uefa-1', comp: 'uefa', home: 'lech', away: 'x', date: '2026-10-15', time: '18:00', played: false };
  const liga = { id: 'L-1', comp: 'ekstraklasa', home: 'lech', away: 'y', date: '2026-10-16', time: '18:00', played: false };
  const moved = rescheduleAround([uefa, liga], uefa);
  assert.equal(moved.length, 1);
  assert.equal(liga.date, '2026-10-18');
  assert.equal(dow(liga.date), 0); // niedziela
});

test('Po meczu UEFA w poniedziałek (nie wt-czw) przesunięcie działa jak dawniej: najbliższy wolny dzień', () => {
  const uefa = { id: 'uefa-2', comp: 'uefa', home: 'lech', away: 'x', date: '2026-10-19', time: '18:00', played: false };
  const liga = { id: 'L-2', comp: 'ekstraklasa', home: 'lech', away: 'y', date: '2026-10-20', time: '18:00', played: false };
  rescheduleAround([uefa, liga], uefa);
  assert.equal(liga.date, '2026-10-21'); // +1 dzień, wtorek; poniedziałek i niedziela bez preferencji
});

test('Mecz pucharu krajowego (nie UEFA) nie dostaje preferencji niedzieli', () => {
  const pp = { id: 'pp-1', comp: 'pp', home: 'lech', away: 'x', date: '2026-10-15', time: '18:00', played: false };
  const liga = { id: 'L-3', comp: 'ekstraklasa', home: 'lech', away: 'y', date: '2026-10-16', time: '18:00', played: false };
  rescheduleAround([pp, liga], pp);
  assert.equal(liga.date, '2026-10-17'); // zwykła kolejność: +1 dzień
});
