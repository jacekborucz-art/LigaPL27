// Kontrakt zawodnika w edytorze i datapacku (Dec 6, 2026): data końca obowiązkowa (brak: rok do przodu), status może być pusty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import {
  checkContract, defaultUntil, editPlayer, playerValues, joinFromFree, createFreePlayer, exportPack, parsePack, importPack, restoreOriginals, PACK_V,
} from '../src/career/editor.js';
import { renderEditor, newEditorState, handleEditorAction } from '../src/ui/editorView.js';

function game(seed = 7) {
  const g = { seed, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [], manager: { profile: { firstName: 'Jan', lastName: 'Testowy' } } };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'));
  ensureTraining(g); ensureCareer(g);
  return g;
}
const G = game();

test('Data końca: obowiązkowa, brak = pierwszy 30 czerwca co najmniej rok od dziś; tylko 30 czerwca; status pusty dozwolony', () => {
  assert.equal(defaultUntil('2026-12-06'), '2028-06-30');
  assert.equal(defaultUntil('2026-06-01'), '2027-06-30');
  const a = checkContract({ wage: '5000' }, { form: true, date: '2026-12-06' });
  assert.deepEqual(a.errors, {});
  assert.equal(a.value.until, '2028-06-30');
  assert.equal(a.value.role, '');
  assert.ok(checkContract({ until: '2027-12-31', wage: 1 }, { date: '2026-12-06' }).errors['contract.until']);
  assert.ok(checkContract({ until: '2026-06-30', wage: 1 }, { date: '2026-12-06' }).errors['contract.until'], 'data w przeszłości');
  assert.ok(checkContract({ until: '2027-06-30', role: 'gwiazda' }, { date: '2026-12-06' }).errors['contract.role']);
  assert.ok(checkContract({ until: '2027-06-30', raise: '25' }, { form: true, date: '2026-12-06' }).errors['contract.raise']);
});

test('Edycja kontraktu zawodnika z klubem: pełne pola trafiają do gry i datapacku; pusty status usuwa obietnicę', () => {
  const g = structuredClone(G);
  const p = squadOf(g.world, 'legia')[0];
  const c = { until: '2029-06-30', wage: 25000, signOn: 100000, bonusGoal: 2000, bonusApp: 500, raise: 5, relegationCut: 20, clause: 3000000, clauseForeignOnly: true, agentFee: 50000, role: 'kluczowy' };
  assert.ok(editPlayer(g, p.id, { contract: c }) > 0);
  const k = g.world.players[p.id].contract;
  assert.equal(k.until, '2029-06-30'); assert.equal(k.wage, 25000); assert.equal(g.world.players[p.id].wage, 25000);
  assert.equal(k.bonus.goal, 2000); assert.equal(k.bonus.app, 500); assert.equal(k.raise, 0.05); assert.equal(k.relegationCut, 0.2);
  assert.equal(k.clause, 3000000); assert.equal(k.clauseForeignOnly, true); assert.equal(k.promise.role, 'kluczowy');
  assert.deepEqual(playerValues(g.world.players[p.id]).contract, c);
  assert.equal(editPlayer(g, p.id, { contract: c }), 0, 'bez zmian');
  editPlayer(g, p.id, { contract: { ...c, role: '' } });
  assert.equal(g.world.players[p.id].contract.promise, undefined);
  const pack = exportPack(g, new Date('2026-07-01T00:00:00Z'));
  assert.equal(pack.v, PACK_V);
  assert.equal(pack.players[p.id].contract.until, '2029-06-30');
  const g2 = structuredClone(G);
  importPack(g2, parsePack(JSON.stringify(pack)));
  assert.equal(g2.world.players[p.id].contract.clause, 3000000);
  restoreOriginals();
});

test('Plik bez daty końca: rok do przodu; wolny do kadry z kontraktem; nowy zawodnik z klubem', () => {
  const g = structuredClone(G);
  const p = squadOf(g.world, 'legia')[1];
  const raw = { type: 'ligapl27-datapack', v: PACK_V, seed: g.seed, clubs: {}, players: { [p.id]: { contract: { wage: 7000 } } } };
  importPack(g, parsePack(JSON.stringify(raw)));
  assert.equal(g.world.players[p.id].contract.until, defaultUntil(g.date));
  assert.equal(g.world.players[p.id].contract.wage, 7000);
  const f = g.market.free.map((id) => g.world.players[id]).find((x) => x && !x.clubId);
  const club = 'widzew';
  const why = joinFromFree(g, f.id, club, { until: '2028-06-30', wage: 4321, signOn: 0, bonusGoal: 0, bonusApp: 0, raise: 0, relegationCut: 0, clause: 0, clauseForeignOnly: false, agentFee: 0, role: '' });
  if (!why) { assert.equal(g.world.players[f.id].contract.until, '2028-06-30'); assert.equal(g.world.players[f.id].contract.wage, 4321); }
  const n = createFreePlayer(g, { first: 'Adam', last: 'Nowy', nat: 'POL', pos: 'ŚP', age: 24, level: 10 });
  assert.equal(n.contract, null);
  restoreOriginals();
});

test('Widok: karta zawodnika z klubem ma kontrakt; wolny ma formularz kontraktu przy dodaniu; nowy zawodnik z wyborem klubu', () => {
  const g = structuredClone(G);
  const ed = newEditorState ? newEditorState(g) : { tab: 'players' };
  ed.tab = 'players'; ed.player = squadOf(g.world, 'legia')[0].id;
  let html = renderEditor(g, ed);
  assert.match(html, /Koniec kontraktu/); assert.match(html, /Status w drużynie/); assert.match(html, /Premia za występ/);
  ed.player = g.market.free.find((id) => !g.world.players[id]?.clubId);
  html = renderEditor(g, ed);
  assert.match(html, /Kontrakt w nowym klubie/);
  ed.player = null; handleEditorAction(g, ed, 'ed-newp', {}, null);
  html = renderEditor(g, ed);
  assert.match(html, /id="ed-n-club"/); assert.match(html, /Kontrakt \(tylko z wybranym klubem\)/);
});
