// Ławka po wywiadzie zawodnika (docs/wywiady-zawodnikow.md): nie gra w najbliższym oficjalnym meczu klubu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason, playQuick, applyResult, squadFor, benchPending } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { ensureReserves } from '../src/career/reserves.js';

function newGame(clubId = 'widzew', seed = 3) {
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: clubId });
  g.fixtures = g.season.fixtures;
  processDay(g);
  ensureReserves(g).list = [];
  return g;
}

test('Ławka: pending tylko w meczach urzędowych i bez kontuzji', () => {
  const p = { id: 'x', punish: { since: '2026-08-01', why: 'wywiad' }, injuryDays: 0, susp: {} };
  assert.equal(benchPending(p, 'ekstraklasa'), true);
  assert.equal(benchPending(p, 'pp'), true, 'puchar też');
  assert.equal(benchPending(p, 'uefa'), true, 'UEFA też');
  assert.equal(benchPending(p, 'friendly'), false, 'sparing nie liczy się');
  assert.equal(benchPending({ ...p, injuryDays: 5 }, 'ekstraklasa'), false, 'kontuzjowany kary nie zużywa');
  assert.equal(benchPending({ ...p, punish: undefined }, 'ekstraklasa'), false);
});

test('Ławka: squadFor oznacza zawodnika jako niedostępnego w najbliższym meczu urzędowym', () => {
  const g = newGame();
  const p = squadOf(g.world, 'widzew')[0];
  p.punish = { since: '2026-08-01', why: 'wywiad' };
  p.injuryDays = 0; p.susp = {};
  const official = squadFor(g, 'widzew', 'ekstraklasa', null).find((x) => x.id === p.id);
  assert.equal(official.suspended, 1);
  assert.equal(official.benchPunish, true);
  const friendly = squadFor(g, 'widzew', 'friendly', null).find((x) => x.id === p.id);
  assert.notEqual(friendly.suspended, 1, 'sparing: bez kary');
});

test('Ławka: po meczu, w którym zawodnik został pominięty, znacznik znika', () => {
  const g = newGame();
  const f = g.fixtures.find((x) => !x.played && x.comp === 'ekstraklasa' && (x.home === 'widzew' || x.away === 'widzew'));
  const p = squadOf(g.world, 'widzew').find((x) => (x.injuryDays ?? 0) === 0 && !(x.susp && Object.values(x.susp).some((v) => v > 0)) && !x.loan);
  p.punish = { since: '2026-08-01', why: 'wywiad' };
  const rng = new Rng('ławka-mecz');
  const res = playQuick(g, f, rng);
  const side = f.home === 'widzew' ? 0 : 1;
  const played = res.players[side].some((x) => x.id === p.id);
  assert.equal(played, false, 'zawodnik z karą nie gra w meczu');
  applyResult(g, f, res, rng);
  assert.equal(p.punish, undefined, 'kara odbyta, znacznik zdjęty');
});

test('Opis dla gracza: lista nieobecności niesie znacznik ławki, a zwykła pauza go nie ma', async () => {
  const { absences } = await import('../src/match/studio.js');
  const { BENCH_LABEL } = await import('../src/season/season.js');
  assert.match(BENCH_LABEL, /Zawieszony przez klub/);
  const bench = { id: 'b', name: 'Bartek', pos: 'ŚO', punish: { since: '2026-08-01' }, injuryDays: 0, susp: {} };
  const suspended = { id: 's', name: 'Staś', pos: 'ŚO', injuryDays: 0, susp: { ekstraklasa: 2 } };
  const a = absences([bench, suspended], 'ekstraklasa');
  assert.equal(a.suspended.find((x) => x.id === 'b')?.punish, true);
  assert.equal(a.suspended.find((x) => x.id === 's')?.punish, false);
});
