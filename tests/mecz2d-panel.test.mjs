// Panel testów meczów 2D (tools/mecz2d-panel.html): logika bez DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listaKlubow, listaFormacji, zagraj, tabelaStatystyk, normalizujTaktyke, TAKTYKI } from '../tools/mecz2d-panel-logika.js';

test('panel: lista klubów z kadrą i formacje z gry', () => {
  const kluby = listaKlubow(7);
  assert.ok(kluby.length >= 18, `klubów ${kluby.length}`);
  assert.ok(kluby.every((k) => k.id && k.name));
  const f = listaFormacji();
  assert.ok(f.some((x) => x.id === '4231') && f.some((x) => x.id === '433'));
});

test('panel: mecz z dwóch klubów gry, wynik i plik podglądu', () => {
  const kluby = listaKlubow(7);
  const [a, b] = kluby;
  const { res, home, away, plik } = zagraj({ gosp: a.id, gosc: b.id, ziarno: 1 });
  assert.equal(home.name, a.name);
  assert.equal(away.name, b.name);
  assert.equal(res.score.length, 2);
  assert.ok(plik.scenarios.length > 1);
  assert.deepEqual(plik.pitch, { w: 105, h: 68 });
});

test('panel: taktyka gracza przechodzi do meczu, wartości spoza listy są zamieniane na domyślne', () => {
  const t = normalizujTaktyke({ line: 'high', pressing: 'nieznany', tempo: 'fast' });
  assert.equal(t.line, 'high');
  assert.equal(t.tempo, 'fast');
  assert.equal(t.pressing, 'mid');
  assert.ok(TAKTYKI.passing.includes(normalizujTaktyke({}).passing));
  const [a, b] = listaKlubow(7);
  const r1 = zagraj({ gosp: a.id, gosc: b.id, ziarno: 2, taktGosp: { line: 'low' } });
  const r2 = zagraj({ gosp: a.id, gosc: b.id, ziarno: 2, taktGosp: { line: 'high' } });
  assert.equal(r1.home.tactics.line, 'low');
  assert.equal(r2.home.tactics.line, 'high');
});

test('panel: ten sam klub po obu stronach i brak kadry dają błąd, nie wynik', () => {
  const [a] = listaKlubow(7);
  assert.throws(() => zagraj({ gosp: a.id, gosc: a.id }), /dwa różne kluby/);
  assert.throws(() => zagraj({ gosp: 'nie-ma-takiego', gosc: a.id }), /Nie znam/);
});

test('panel: tabela statystyk ma stałe wiersze dla obu drużyn', () => {
  const [a, b] = listaKlubow(7);
  const { res } = zagraj({ gosp: a.id, gosc: b.id, ziarno: 3 });
  const tab = tabelaStatystyk(res);
  assert.ok(tab.length >= 10);
  assert.ok(tab.every(([et, x, y]) => typeof et === 'string' && Number.isFinite(x) && Number.isFinite(y)));
});
