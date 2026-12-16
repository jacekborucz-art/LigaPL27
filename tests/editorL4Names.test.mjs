// Klub IV ligi: nazwa, skrót i herb jak w ligach 1-3; zgodność wstecz z datapackami v1-v9 (docs/edytor.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { CLUBS_L4 } from '../src/data/clubs_l4.js';
import {
  applyPack, restoreOriginals, checkClub, editClub, exportPack, parsePack, importPack, resetClub, PACK_V, clubEditable,
} from '../src/career/editor.js';
import { renderEditor, newEditorState, handleEditorAction, editorL4Clubs } from '../src/ui/editorView.js';

function game(seed = 7, l4 = false) {
  const g = { seed, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: 'widzew', ...(l4 ? { l4Seed: seed } : {}) });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 });
  ensureTraining(g); ensureCareer(g);
  return g;
}
const G = game();
const GL4 = game(7, true);
const ID = 'piast-zmigrod';
const club = (id) => CLUBS_L4.find((c) => c.id === id);
const CREST = 'data:image/png;base64,iVBORw0KGgo=';
const check = (raw) => checkClub(raw, { form: true });

test('IV liga: nazwa, skrót i herb zapisują się w grze i w datapacku', () => {
  const g = structuredClone(G);
  const orig = { name: club(ID).name, short: club(ID).short };
  const r = check({ name: 'Piast Żmigród Nowy', short: 'PŻN', crest: CREST });
  assert.deepEqual(r.errors, {});
  assert.equal(editClub(g, ID, r.value), 3);
  assert.equal(club(ID).name, 'Piast Żmigród Nowy'); assert.equal(club(ID).short, 'PŻN'); assert.equal(club(ID).crest, CREST);
  assert.deepEqual(g.editor.clubs[ID], { name: 'Piast Żmigród Nowy', short: 'PŻN', crest: CREST });
  assert.match(renderEditor(GL4, { ...newEditorState(), tab: 'clubs', tier: 5, club: ID }), /Piast Żmigród Nowy/); // formularz tylko w karierze w IV lidze
  // wartość równa oryginałowi usuwa wpis nazwy
  assert.equal(editClub(g, ID, check({ name: orig.name, short: orig.short, crest: '' }).value), 3);
  assert.equal(g.editor.clubs[ID], undefined);
  assert.equal(club(ID).crest, undefined);
  restoreOriginals();
  assert.equal(club(ID).name, orig.name);
});

test('IV liga: eksport (zwykły i pełny), import do nowej gry, nałożenie przy wczytaniu', () => {
  const g = structuredClone(G);
  const orig = club(ID).name;
  editClub(g, ID, check({ name: 'Piast Nowy', short: 'PNW', crest: CREST }).value);
  for (const full of [false, true]) {
    const pack = exportPack(g, new Date('2026-12-16T10:00:00Z'), { full });
    assert.equal(pack.v, PACK_V);
    assert.deepEqual(pack.clubs[ID], { name: 'Piast Nowy', short: 'PNW', crest: CREST });
    restoreOriginals();
    assert.equal(club(ID).name, orig);
    const g2 = structuredClone(G);
    const res = importPack(g2, parsePack(JSON.stringify(pack)));
    assert.equal(res.clubsSkipped, 0);
    assert.equal(club(ID).name, 'Piast Nowy'); assert.equal(club(ID).crest, CREST);
    restoreOriginals();
    applyPack(g2); // wczytanie zapisu z datapackiem
    assert.equal(club(ID).name, 'Piast Nowy'); assert.equal(club(ID).short, 'PNW');
    restoreOriginals();
  }
});

test('IV liga: Przywróć oryginał wraca do nazwy i herbu z danych', () => {
  const g = structuredClone(G);
  const orig = club(ID).name;
  editClub(g, ID, check({ name: 'Piast Nowy', short: 'PNW', crest: CREST }).value);
  resetClub(g, ID);
  assert.equal(club(ID).name, orig); assert.equal(club(ID).crest, undefined);
  assert.equal(g.editor.clubs[ID], undefined);
  restoreOriginals();
});

test('IV liga: walidacja nazwy, skrótu i herbu', () => {
  assert.ok(check({ name: '   ', short: 'AB' }).errors.name);
  assert.ok(check({ name: 'Ok', short: 'X' }).errors.short);
  assert.ok(check({ name: 'Ok', short: 'AB', crest: 'data:image/svg+xml;base64,AAAA' }).errors.crest);
});

test('zgodność wstecz: datapacki v1-v9 wczytują się bez błędu, klub IV ligi bez nowych pól', () => {
  const g = structuredClone(G);
  const orig = club(ID).name;
  const v8 = { type: 'ligapl27-datapack', v: 8, seed: G.seed, clubs: { legia: { name: 'Legia Stara' }, [ID]: { colors: ['#112233', '#445566'], stadium: 'Stary Stadion' } }, players: {} };
  const v9 = { ...v8, v: 9 };
  const v1 = { type: 'ligapl27-datapack', v: 1, seed: G.seed, clubs: { [ID]: { name: 'Nazwa z v1', short: 'NV' } }, players: {} };
  for (const pack of [v8, v9]) {
    const p = parsePack(JSON.stringify(pack));
    assert.deepEqual(p.clubs[ID], { colors: ['#112233', '#445566'], stadium: 'Stary Stadion' }); // bez nazwy i herbu
    const r = importPack(g, p);
    assert.equal(r.clubsSkipped, 0);
    assert.equal(club(ID).name, orig); // brak nazwy w pliku: nazwa z danych gry
    assert.deepEqual(club(ID).colors, ['#112233', '#445566']);
    restoreOriginals();
  }
  // plik v1 z nazwą klubu IV ligi (format już był wtedy w pliku) wczytuje się i nakłada nazwę
  const p1 = parsePack(JSON.stringify(v1));
  assert.equal(p1.clubs[ID].name, 'Nazwa z v1');
  restoreOriginals();
});

test('format pliku bez zmian: v9 z nazwą i herbem klubu IV ligi', () => {
  assert.equal(PACK_V, 9); // nowe pola nie podnoszą wersji: starsza gra wczyta plik bez błędu
  const p = parsePack(JSON.stringify({ type: 'ligapl27-datapack', v: 9, clubs: { [ID]: { name: 'Piast Nowy', short: 'PNW', crest: CREST } } }));
  assert.deepEqual(p.clubs[ID], { name: 'Piast Nowy', short: 'PNW', crest: CREST });
});

test('plik v9 z nowszą wersją gry: nieznana wersja zgłaszana, nie psuje gry', () => {
  assert.throws(() => parsePack(JSON.stringify({ type: 'ligapl27-datapack', v: PACK_V + 1, clubs: {} })), /nowszej gry/);
  const bad = { type: 'ligapl27-datapack', v: PACK_V, clubs: { [ID]: { short: 'X' } } };
  assert.throws(() => parsePack(JSON.stringify(bad)), new RegExp(`Klub ${ID}: Nazwa skrócona`));
});

test('IV liga: formularz pokazuje nazwę, skrót i herb', () => {
  const g = structuredClone(GL4);
  const html = renderEditor(g, { ...newEditorState(), tab: 'clubs', tier: 5, club: ID });
  for (const id of ['ed-name', 'ed-short', 'ed-crest']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /data-act="ed-crest"/);
  const fields = { 'ed-name': 'Piast Nowy', 'ed-short': 'PNW', 'ed-l4-c1t': '#aa0000', 'ed-l4-c2t': '#0000bb', 'ed-l4-stadium': '', 'ed-l4-cap': '' };
  const root = { querySelector: (s) => (fields[s.slice(1)] !== undefined ? { value: fields[s.slice(1)] } : null) };
  const ed = { ...newEditorState(), tab: 'clubs', tier: 5, club: ID };
  assert.equal(handleEditorAction(g, ed, 'ed-save-l4', { id: ID }, root).save, true);
  assert.equal(club(ID).name, 'Piast Nowy'); assert.equal(club(ID).short, 'PNW');
  restoreOriginals();
});

test('IV liga: bez kariery w IV lidze edytor nie pokazuje klubów IV ligi ani ich nie zmienia', () => {
  const g = structuredClone(G);
  assert.equal(clubEditable(g, ID), false);
  assert.equal(clubEditable(GL4, ID), true);
  assert.equal(clubEditable(g, 'widzew'), true); // kluby z kadrą: zawsze
  const html = renderEditor(g, { ...newEditorState(), tab: 'clubs', tier: 1 });
  assert.doesNotMatch(html, />IV liga</); // brak zakładki IV liga
  assert.equal(editorL4Clubs(g).length, 0);
  const ed = { ...newEditorState(), tab: 'clubs', tier: 5, club: ID };
  assert.match(renderEditor(g, ed), /Kluby IV ligi edytujesz w karierze w IV lidze/);
  const before = club(ID).name;
  const root = { querySelector: (s) => ({ value: s === '#ed-name' ? 'Hack' : s === '#ed-short' ? 'HK' : '' }) };
  const r = handleEditorAction(g, ed, 'ed-save-l4', { id: ID }, root);
  assert.equal(r.save, undefined);
  assert.equal(club(ID).name, before); assert.equal(g.editor?.clubs?.[ID], undefined);
  assert.equal(handleEditorAction(g, ed, 'ed-crest-clear', { id: ID }, root).save, undefined);
  assert.equal(editorL4Clubs(GL4).length > 0, true); // w karierze w IV lidze lista jest
  assert.match(renderEditor(GL4, { ...newEditorState(), tab: 'clubs', tier: 1 }), />IV liga</);
  restoreOriginals();
});
