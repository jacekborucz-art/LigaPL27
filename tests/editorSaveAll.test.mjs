// Jeden przycisk „Zapisz zmiany” dla całego klubu: sztab, trener i klub zapisują się razem (albo żadna zmiana nie wchodzi).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { restoreOriginals } from '../src/career/editor.js';
import { renderEditor, newEditorState, handleEditorAction } from '../src/ui/editorView.js';
import '../src/season/dailySystems.js';

// Ten sam widok i formularz co w gracza: pola czytane z HTML, wybrane pola nadpisane
function formRoot(html, overrides = {}) {
  const base = {};
  for (const [tag] of html.matchAll(/<input[^>]*>/g)) { const id = tag.match(/id="([^"]+)"/)?.[1]; if (id) base[id] = tag.match(/ value="([^"]*)"/)?.[1] ?? ''; }
  for (const [, id, body] of html.matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    base[id] = body.match(/<option value="([^"]*)"[^>]*selected/)?.[1] ?? body.match(/<option value="([^"]*)"/)?.[1] ?? '';
  }
  return { querySelector: (sel) => { const id = sel.slice(1); if (!(id in base) && !(id in overrides)) return null; return { value: id in overrides ? overrides[id] : base[id] }; } };
}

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
const G = newGame('legia');
const CLUB = 'widzew'; // klub AI z sztabem

test('zmiana nazwiska w sztabie zapisuje się przy „Zapisz zmiany” klubu', () => {
  const g = structuredClone(G);
  const ed = { ...newEditorState(), tab: 'clubs', tier: 1, club: CLUB };
  const html = renderEditor(g, ed);
  const nameId = html.match(/id="(ed-st-[^"]+-name)"/)[1];
  const root = formRoot(html, { [nameId]: 'Jan Testowy' });
  const r = handleEditorAction(g, ed, 'ed-save-club', { id: CLUB }, root);
  assert.equal(r.save, true);
  assert.match(renderEditor(g, ed), /value="Jan Testowy"/, 'po zapisie pole pokazuje nową nazwę');
  restoreOriginals();
});

test('zmiana nazwy klubu i sztabu zapisuje się razem jednym przyciskiem', () => {
  const g = structuredClone(G);
  const ed = { ...newEditorState(), tab: 'clubs', tier: 1, club: CLUB };
  const html = renderEditor(g, ed);
  const nameId = html.match(/id="(ed-st-[^"]+-name)"/)[1];
  const root = formRoot(html, { 'ed-name': 'Widzew Testowy', [nameId]: 'Adam Razem' });
  assert.equal(handleEditorAction(g, ed, 'ed-save-club', { id: CLUB }, root).save, true);
  const after = renderEditor(g, ed);
  assert.match(after, /value="Widzew Testowy"/);
  assert.match(after, /value="Adam Razem"/);
  restoreOriginals();
});

test('błąd w sztabie blokuje cały zapis: nazwa klubu nie zmienia się, a wpisane wartości zostają', () => {
  const g = structuredClone(G);
  const ed = { ...newEditorState(), tab: 'clubs', tier: 1, club: CLUB };
  const html = renderEditor(g, ed);
  const nameId = html.match(/id="(ed-st-[^"]+-name)"/)[1];
  const ageId = nameId.replace(/-name$/, '-age');
  const root = formRoot(html, { 'ed-name': 'Nie Ma Zapisu', [nameId]: 'Zostaje Wpisane', [ageId]: '999' });
  const r = handleEditorAction(g, ed, 'ed-save-club', { id: CLUB }, root);
  assert.equal(r.save, undefined);
  assert.ok(ed.bundle?.[`staff:${CLUB}`]?.e, 'błąd przypięty do sekcji sztabu');
  const shown = renderEditor(g, ed);
  assert.match(shown, /value="Zostaje Wpisane"/, 'wpisana nazwa zostaje w polu');
  assert.equal(g.editor?.clubs?.[CLUB]?.name, undefined, 'nazwa klubu nie trafiła do danych gry');
  restoreOriginals();
});
