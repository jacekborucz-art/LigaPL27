// Osłona zapisu (Dec 4, 2026): trener klubu AI bez atrybutów (p.a) albo bez imienia w starym zapisie dostaje dane
// z generatora przy pierwszym odczycie (coachOf), zamiast wywracać widok meczu („reading 'SKL'”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/world/worldGen.js';
import { coachOf, COACH_VERSION, COACH_KEYS } from '../src/career/coaches.js';

test('Trener bez atrybutów i bez imienia: coachOf uzupełnia a, name, age, style; istniejące dane zostają', () => {
  const g = { seed: 7, clubId: 'widzew', date: '2026-10-20', world: generateWorld(7) };
  g.coaches = { legia: { v: COACH_VERSION, n: 0, since: '2025-07-01', from: '2025-07-01' }, lech: { v: COACH_VERSION, name: 'Jan Testowy', age: 50, n: 0 } };
  const a = coachOf(g, 'legia');
  assert.ok(a.a && COACH_KEYS.every((k) => Number.isFinite(a.a[k])), 'atrybuty z generatora');
  assert.ok(Number.isFinite(a.a.SKL));
  assert.ok(a.name && a.age && a.style, 'imię, wiek i styl');
  const b = coachOf(g, 'lech');
  assert.ok(b.a && Number.isFinite(b.a.SKL));
  assert.equal(b.name, 'Jan Testowy', 'imię z zapisu zostaje');
  assert.equal(b.age, 50);
});
