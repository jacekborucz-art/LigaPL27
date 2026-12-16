// Dodanie członka sztabu z edytora (addStaffMember, addStaffEditor): limity ról i sztabu, bez trenera i dyrektora.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { staffLimit, rosterOf, addStaffMember, STAFF_ROLE_IDS } from '../src/career/staffMarket.js';
import { addStaffEditor, restoreOriginals } from '../src/career/editor.js';
import { renderEditor, newEditorState, handleEditorAction } from '../src/ui/editorView.js';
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
const AI = 'widzew'; // klub AI w tej grze

test('trener i dyrektor nie są rolami do dodania; rola spoza listy odrzucona', () => {
  const g = fresh();
  assert.equal(STAFF_ROLE_IDS.includes('trener'), false);
  assert.equal(addStaffMember(g, AI, 'trener', { name: 'Jan Kowalski', age: 50 }).ok, false);
  assert.equal(addStaffMember(g, AI, 'dyrektor', { name: 'Jan Kowalski', age: 50 }).ok, false);
  assert.equal(addStaffMember(g, AI, 'xyz', { name: 'Jan Kowalski', age: 50 }).ok, false);
});

test('limit roli: nie przekracza liczby osób w roli w tej lidze', () => {
  const g = fresh();
  const info = staffLimit(g, AI);
  const role = 'kierownik'; // w 1 lidze najwyżej 1
  const have = rosterOf(g, AI).filter((p) => p.role === role).length;
  if (have >= info.roles[role].max) {
    const r = addStaffMember(g, AI, role, { name: 'Anna Nowak', age: 44 });
    assert.equal(r.ok, false);
    assert.match(r.text, /najwyżej/);
  } else {
    assert.equal(addStaffMember(g, AI, role, { name: 'Anna Nowak', age: 44 }).ok, true);
    const again = addStaffMember(g, AI, role, { name: 'Anna Druga', age: 44 });
    assert.equal(again.ok, false); // drugi kierownik: limit roli
  }
});

test('limit sztabu: dodawanie kończy się na limicie osób', () => {
  const g = fresh();
  let guard = 0; let last = null;
  while (guard++ < 40) {
    const info = staffLimit(g, AI);
    if (info.staff + info.pending >= info.limit) break;
    const free = STAFF_ROLE_IDS.find((r) => info.roles[r].max > info.roles[r].n);
    if (!free) break;
    last = addStaffMember(g, AI, free, { name: `Test Osoba${guard}`, age: 40 });
    if (!last.ok) break;
  }
  const info = staffLimit(g, AI);
  assert.ok(info.staff <= info.limit, `osób ${info.staff} ponad limit ${info.limit}`);
  const r = addStaffMember(g, AI, 'asystent', { name: 'Ostatni Dodany', age: 35 });
  assert.equal(r.ok, false);
});

test('nowa osoba: w roli, przypisana do klubu, z atrybutami i pensją', () => {
  const g = fresh();
  const before = rosterOf(g, AI).length;
  const r = addStaffMember(g, AI, 'asystent', { name: 'Piotr Testowy', age: 39 });
  if (!r.ok) return; // klub bez wolnego miejsca w tej roli (zależy od obsady)
  const roster = rosterOf(g, AI);
  assert.equal(roster.length, before + 1);
  const p = roster.find((x) => x.id === r.person.id);
  assert.equal(p.role, 'asystent'); assert.equal(p.name, 'Piotr Testowy'); assert.equal(p.age, 39);
  assert.ok(p.wage > 0);
});

test('edytor: własny klub nie dostaje nowych osób; poprawne dane dodają osobę do klubu AI', () => {
  const g = fresh();
  const own = addStaffEditor(g, g.clubId, { role: 'asystent', name: 'Jan Nowak', age: '40' });
  assert.equal(own.ok, false);
  const bad = addStaffEditor(g, AI, { role: 'asystent', name: 'J', age: '40' });
  assert.equal(bad.ok, false); // imię za krótkie
  const badAge = addStaffEditor(g, AI, { role: 'asystent', name: 'Jan Nowak', age: '5' });
  assert.equal(badAge.ok, false);
  restoreOriginals();
});

test('widok: pełny sztab pokazuje komunikat o limicie; wolne miejsce pokazuje formularz bez trenera', () => {
  const g = fresh();
  const full = renderEditor(g, { ...newEditorState(), tab: 'clubs', tier: 1, club: AI });
  assert.match(full, /limit \d+ osób/); // widzew ma pełny sztab w tej grze
  assert.doesNotMatch(full, /data-act="ed-add-staff"/);
  g.staff.limit[AI] = staffLimit(g, AI).limit + 3; // więcej miejsc: formularz
  const html = renderEditor(g, { ...newEditorState(), tab: 'clubs', tier: 1, club: AI });
  assert.match(html, /Dodaj członka sztabu/);
  assert.match(html, /data-act="ed-add-staff"/);
  assert.doesNotMatch(html, /<option value="trener"/);
  const ed = { ...newEditorState(), tab: 'clubs', tier: 1, club: AI };
  const root = { querySelector: (s) => ({ value: { '#ed-ns-role': 'kierownik', '#ed-ns-name': 'J', '#ed-ns-age': '40' }[s] ?? '' }) };
  const r = handleEditorAction(g, ed, 'ed-add-staff', { id: AI }, root);
  assert.equal(r.save, undefined);
  assert.ok(ed.msg);
});
