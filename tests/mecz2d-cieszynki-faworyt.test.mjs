// Radość po golu w meczu 2D: wielki faworyt (Legia z Sandecją) prowadzący 2+ bramkami nie świętuje pełną radością.
// Test odsetka na 100 meczach (ziarna 1-100), zamiast sprawdzenia na ziarnach 1-6 w tests/mecz2d-cieszynki.test.mjs,
// które zależało od tego, czy w tych meczach padł samobój (dziennik Dec 17, 2026). Ok. 1-2 s na mecz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch, celebrationKind } from '../src/engine/match2d/match.js';
import { ACT } from '../src/engine/actions/config.js';

const W = generateWorld(7);
const LEGIA = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const SANDECJA = teamFromSquad('Sandecja', squadOf(W, 'sandecja'), '4231');
const CE = ACT.match2d.ce;

test('radość po golu: faworyt prowadzący 2+ bramkami świętuje cicho (odsetek na 100 meczach)', () => {
  const old = ACT.match2d.cieszynki;
  ACT.match2d.cieszynki = true;
  let fav = [];
  try {
    for (let seed = 1; seed <= 100; seed++) {
      const r = playMatch({ home: LEGIA, away: SANDECJA, seed, record: false });
      fav = fav.concat(r.celebrations.filter((c) => c.side === 0));
    }
  } finally { ACT.match2d.cieszynki = old; }
  assert.ok(fav.length >= 100, `za mało goli faworyta: ${fav.length}`);
  assert.ok(fav.every((c) => c.fav), 'Legia to wielki faworyt z Sandecją');
  for (const c of fav) assert.equal(c.kind, celebrationKind(c, CE), JSON.stringify(c));
  // Przy prowadzeniu 2+ bramkami (bez hat-tricka): gol strzelca faworyta cichy, samobój rywala o stopień niżej (brak).
  const lead = fav.filter((c) => c.diff >= CE.favLead && c.goals !== 3);
  assert.ok(lead.length >= 30, `za mało goli faworyta przy prowadzeniu: ${lead.length}`);
  const quiet = lead.filter((c) => c.kind === 'cicha' || c.kind === 'brak').length;
  assert.equal(quiet, lead.length, `pełna radość przy prowadzeniu faworyta: ${lead.length - quiet} z ${lead.length}`);
  const real = lead.filter((c) => !c.own);
  assert.ok(real.length / lead.length >= 0.8, `samobójów rywala za dużo: ${lead.length - real.length} z ${lead.length}`);
  for (const c of real) assert.equal(c.kind, 'cicha', JSON.stringify(c));
});
