// Silnik akcji (Etap 3, krok 0, docs/silnik-akcje.md rozdz. 5): wyłącznik ACTIONS.on domyślnie false, M.phases
// i ctx.actions nie zmieniają dzisiejszego przebiegu meczu, geometria boiska i sektorów zgodna z rozdz. 2.1-2.2.
// Złote skróty (tests/bitGolden.test.mjs, tests/engine2.test.mjs) pilnują, że krok 0 nie zmienił wyniku żadnego meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, ACTIONS_OFF, ACT, setActions } from '../src/engine/actions/config.js';
import { PITCH, slotToMeters, bandOf, corridorOf, sectorOf, ZONE_OF_BAND, THREAT_TABLE, threatAt } from '../src/engine/actions/pitch.js';
import { createMatch, PHASES, runPhases } from '../src/engine/match/core.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { clubById } from '../src/data/clubs_pl.js';

test('ACTIONS.on domyślnie false (wyłącznik główny silnika akcji)', () => {
  assert.equal(ACTIONS.on, false);
  assert.deepEqual(ACTIONS_OFF, { on: false, shadowPoz: false });
  const keep = { ...ACTIONS };
  try {
    setActions({ on: true });
    assert.equal(ACTIONS.on, true);
  } finally { setActions(keep); }
});

const world = generateWorld(11);
const side = (id, pre) => {
  const sq = squadOf(world, id).map((p) => ({ ...p, id: pre + p.id }));
  return { club: { ...clubById(id), id: pre + id }, squad: sq, tactics: createTactics(sq), ai: true };
};

test('M.phases istnieje, jest tą samą listą co PHASES, i runPhases() działa jak dotąd (bez wyłącznika)', () => {
  const M = createMatch({ seed: 'akcje-k0:1', home: side('lech', 'h'), away: side('legia', 'a'), ctx: { refStrict: 1 } });
  assert.equal(M.phases, PHASES, 'M.phases to ta sama referencja co globalna PHASES');
  assert.equal(M.ctx.actions, false, 'ctx.actions domyślnie false, krok 0 jeszcze go nie czyta w logice meczu');
  const before = M.tick;
  runPhases(M);
  assert.ok(M.tick === before, 'runPhases sam nie zmienia tick (robi to step() w match.js), tylko woła fazy');
});

test('Geometria: sektor z punktu (6 pasów x 5 korytarzy) i sloty formacji w granicach boiska', () => {
  assert.equal(bandOf(0), 1); assert.equal(bandOf(17.4), 1); assert.equal(bandOf(17.6), 2);
  assert.equal(bandOf(PITCH.length), 6); assert.equal(bandOf(-5), 1); assert.equal(bandOf(1000), 6);
  assert.equal(corridorOf(0), 1); assert.equal(corridorOf(13.84), 1); assert.equal(corridorOf(13.9), 2);
  assert.equal(corridorOf(34), 3); assert.equal(corridorOf(PITCH.width), 5);
  const s = sectorOf(90, 34); // tercja ataku, środkowy korytarz
  assert.equal(s.band, 6); assert.equal(s.corridor, 3); assert.equal(s.index, 27);
  assert.equal(ZONE_OF_BAND[s.band], 'ATT');
  assert.equal(THREAT_TABLE.length, 30);
  assert.ok(THREAT_TABLE.every((v) => v >= 0 && v <= 0.3));
  assert.ok(threatAt(90, 34) > threatAt(5, 34), 'zagrożenie rośnie w stronę bramki rywala');
  // Sloty formacji (0-100) mieszczą się w boisku po przeliczeniu na metry
  const slot = { x: 50, y: 5 }; // bramkarz: szerokość środek, głębia blisko własnej bramki
  const m = slotToMeters(slot);
  assert.ok(m.ax >= 0 && m.ax <= PITCH.length);
  assert.ok(m.ay >= 0 && m.ay <= PITCH.width);
  assert.ok(m.ax < 10, 'bramkarz blisko własnej bramki (ax małe)');
  for (const x of [0, 25, 50, 75, 100]) for (const y of [0, 25, 50, 75, 100]) {
    const mm = slotToMeters({ x, y });
    assert.ok(mm.ax >= 0 && mm.ax <= PITCH.length && mm.ay >= 0 && mm.ay <= PITCH.width);
  }
});

test('ACT: stałe silnika akcji [SZAC], jeszcze nieczytane w logice meczu (krok 0)', () => {
  assert.ok(ACT.step > 0);
  assert.ok(ACT.speed.sprint[0] < ACT.speed.sprint[1]);
  assert.ok(ACT.chainLen[0] <= ACT.chainLen[1]);
});
