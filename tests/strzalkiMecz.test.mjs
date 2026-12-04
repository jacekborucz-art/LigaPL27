// Strzałki ruchu w oknie „Zmiany i taktyka” w meczu (docs/strzalki-ruchu.md, rozdz. 6): ten sam kod co w Składzie.
// Czysta arrowMenuItems, pozycja menu „Ruch w ataku” z akcjami arrow:<kierunek>, brak dawnego trybu i kompasu w meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrowMenuItems } from '../src/ui/playerMenus.js';
import { matchMenuItems } from '../src/ui/matchdayView.js';
import { mountArrowDraw } from '../src/ui/tacticsArrows.js';
import { arrowsFor, arrowLabel } from '../src/data/playerInstructions.js';

const SRC = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('arrowMenuItems: kierunki dozwolone na pozycji i „Bez ruchu”, zaznaczony obecny, podpowiedź', () => {
  const dirs = arrowsFor('SN', 20);
  assert.ok(dirs.length >= 2);
  const m = arrowMenuItems({ dirs, cur: dirs[0], pos: 'SN' });
  assert.equal(m.items.length, dirs.length + 1);
  assert.deepEqual(m.items.map((x) => x.d), [...dirs, '']);
  assert.equal(m.items.filter((x) => x.checked).length, 1);
  assert.equal(m.items.find((x) => x.checked).d, dirs[0]);
  assert.equal(m.items.at(-1).label, 'Bez ruchu');
  assert.equal(m.hint, `Teraz: ${arrowLabel(dirs[0]).toLowerCase()}`);
  const none = arrowMenuItems({ dirs, cur: null, pos: 'SN' });
  assert.equal(none.items.find((x) => x.checked).d, '');
  assert.equal(none.hint, 'SN: kierunek na boisku');
});

test('Menu zawodnika w meczu: „Ruch w ataku” z akcjami arrow:<kierunek>, tylko gdy podano dozwolone kierunki', () => {
  const dirs = arrowsFor('SN', 20);
  const items = matchMenuItems({ manage: true, mine: true, on: true, arrow: { dirs, cur: dirs[1], pos: 'SN' } });
  const a = items.find((x) => x.label === 'Ruch w ataku (strzałka)');
  assert.ok(a, 'jest pozycja Ruch w ataku');
  assert.deepEqual(a.items.map((x) => x.act), [...dirs, ''].map((d) => `arrow:${d}`));
  assert.equal(a.items.filter((x) => x.checked).length, 1);
  assert.equal(a.items.find((x) => x.checked).act, `arrow:${dirs[1]}`);
  assert.ok(items.findIndex((x) => x.label === 'Karta zawodnika') > items.indexOf(a), 'przed kartą zawodnika');
  assert.ok(!matchMenuItems({ manage: true, mine: true, on: true }).some((x) => x.label.startsWith('Ruch w ataku')));
  assert.ok(!matchMenuItems({ manage: true, mine: true, on: true, arrow: { dirs: [], pos: 'BR' } }).some((x) => x.label.startsWith('Ruch w ataku')));
});

test('Okno meczu: bez przycisku „Strzałki”, trybu i kompasu; jedno wywołanie mountArrowDraw z atrybutami .mm-tok', () => {
  const md = SRC('ui/matchdayView.js');
  for (const dead of ['arrToggle', 'arrPick', 'arrSet', 'arrClose', 'mmArrows', 'mmArrowPick', 'compassHtml', 'acomp']) assert.ok(!md.includes(dead), `martwy ślad: ${dead}`);
  assert.equal((md.match(/mountArrowDraw\(/g) ?? []).length, 1);
  for (const a of ['data-pid="', 'data-sx="', 'data-sy="', 'data-dirs="', 'data-adir="']) assert.ok(md.includes(a), a);
  assert.match(md, /itemSel: '#mdDlg \.mm-tok\[data-dirs\]'/);
  assert.equal(typeof mountArrowDraw, 'function');
});
