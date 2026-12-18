// Wspólna kalibracja meczu 2D (tools/mecz2d-kalibracja.mjs): plik pokręteł się wczytuje, każda ścieżka pokrętła istnieje
// w ACT (src/engine/actions/config.js) i ma tam obecną wartość, kara jest 0 przy miarach w środku pasm, w paśmie bez
// mnożnika x 10, a miara poza pasmem podnosi karę. Bez meczów (same funkcje), poniżej 1 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT } from '../src/engine/actions/config.js';
import { loadKnobs, penalty, targetWeight, knobValues, OUT_K } from '../tools/mecz2d-kalibracja.mjs';
import { getPath, applyKnobs, loadTargets } from '../tools/mecz2d-liga.mjs';

const centre = (c) => (Number.isFinite(c.min) && Number.isFinite(c.max) ? (c.min + c.max) / 2
  : Number.isFinite(c.min) ? c.min + 1 : c.max - (c.maxScisle ? 0.5 : 0));

test('kalibracja 2D: plik pokręteł się wczytuje (ok. 10 pokręteł, min <= wartość <= max, krok > 0)', () => {
  const K = loadKnobs();
  assert.ok(K.length >= 8 && K.length <= 12, `pokręteł ${K.length}`);
  const ids = new Set();
  for (const k of K) {
    assert.ok(typeof k.id === 'string' && !ids.has(k.id), `id ${k.id}`); ids.add(k.id);
    for (const f of ['wartosc', 'min', 'max', 'krok']) assert.ok(Number.isFinite(k[f]), `${k.id}: ${f}`);
    assert.ok(k.min <= k.wartosc && k.wartosc <= k.max, `${k.id}: wartość poza min-max`);
    assert.ok(k.krok > 0 && k.wartosc - k.krok >= k.min - 1e-9 && k.wartosc + k.krok <= k.max + 1e-9, `${k.id}: krok`);
  }
});

test('kalibracja 2D: każda ścieżka pokrętła istnieje w ACT i ma obecną wartość z config.js', () => {
  for (const k of loadKnobs()) {
    assert.ok(/^(match2d|keeper)\./.test(k.sciezka), `${k.id}: ścieżka ${k.sciezka} poza ACT.match2d i ACT.keeper`);
    const v = getPath(ACT, k.sciezka);
    assert.equal(typeof v, 'number', `${k.id}: brak liczby pod ACT.${k.sciezka}`);
    assert.equal(v, k.wartosc, `${k.id}: w pliku ${k.wartosc}, w config.js ${v}`);
  }
  // Wpis wartości obecnych nic nie zmienia; zła ścieżka to błąd.
  const before = JSON.stringify(ACT);
  applyKnobs(ACT, Object.entries(knobValues(loadKnobs())));
  assert.equal(JSON.stringify(ACT), before);
  assert.throws(() => applyKnobs(ACT, [['match2d.nieMaTakiego', 1]]));
});

test('kalibracja 2D: kara 0, gdy wszystkie miary są w środku pasm; w paśmie bez mnożnika poza pasmem', () => {
  const T = loadTargets().miary;
  const O = Object.fromEntries(Object.entries(T).map(([k, c]) => [k, centre(c)]));
  const P = penalty(O, T);
  assert.equal(P.kara, 0);
  for (const c of Object.values(P.czesci)) assert.equal(c.poza, false);
  // Na brzegu pasma dwustronnego: d = 1, kara = waga (bez x 10).
  const O2 = Object.fromEntries(Object.entries(T).map(([k, c]) => [k, Number.isFinite(c.min) ? c.min : centre(c)]));
  const P2 = penalty(O2, T);
  const sumW = Object.entries(T).filter(([, c]) => Number.isFinite(c.min) && Number.isFinite(c.max)).reduce((u, [k, c]) => u + targetWeight(k, c), 0);
  assert.ok(Math.abs(P2.kara - sumW) < 1e-3, `kara ${P2.kara}, suma wag ${sumW}`);
});

test('kalibracja 2D: miara poza pasmem podnosi karę (waga x 10)', () => {
  const T = loadTargets().miary;
  const O = Object.fromEntries(Object.entries(T).map(([k, c]) => [k, centre(c)]));
  const base = penalty(O, T).kara;
  for (const [k, c] of Object.entries(T)) {
    const out = Number.isFinite(c.max) ? c.max + Math.max(1, Math.abs(c.max) * 0.2) : c.min - Math.max(1, Math.abs(c.min) * 0.2);
    const P = penalty({ ...O, [k]: out }, T);
    assert.ok(P.kara > base, `${k}: kara ${P.kara} nie większa niż ${base}`);
    assert.equal(P.czesci[k].poza, true, `${k}: nie poza pasmem`);
    assert.ok(P.czesci[k].kara >= OUT_K * targetWeight(k, c) - 1e-9, `${k}: kara poza pasmem ${P.czesci[k].kara}`);
  }
  // Wagi: strzały 2, źródło [LIGA] albo [POGLĄD] 3, reszta 1.
  assert.equal(targetWeight('shots', { zrodlo: '[SZAC]' }), 2);
  assert.equal(targetWeight('saves', { zrodlo: '[SZAC]' }), 2);
  assert.equal(targetWeight('goals', { zrodlo: '[LIGA]' }), 3);
  assert.equal(targetWeight('fouls', { zrodlo: '[POGLĄD]' }), 3);
  assert.equal(targetWeight('fouls', { zrodlo: '[SZAC]' }), 1);
});
