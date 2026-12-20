// Rozluźnienie faworyta po serii zwycięstw (src/match/briefings.js COMPLACENCY, docs/konferencja-prasowa.md rozdz. 9).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLACENCY, COMPLACENCY_ADVICE, complacencyFlag, complacencyChance, preSituation, preMatchBriefing, assistantAdvice,
  aiBriefing, expectedTeamZ, newSpeechMemory, PERSONAS,
} from '../src/match/briefings.js';

const pl = (id, persona) => ({ id, name: `Zawodnik ${id}`, persona, clubId: 'lech', morale: 12, form: [6.6, 6.6, 6.6], traits: {}, hidden: {} });
const fav = (extra = {}) => ({ rank: 0, pWin: 0.68, last5: ['P', 'W', 'W', 'W'], boardExpectation: 'win', clubId: 'lech', ...extra });

/** Rzuty na zawodnika działają tylko przy z < 0 (dziś z = 0 po teście eksperta); w testach włączamy je na chwilę. */
function withZ(z, fn) {
  const save = COMPLACENCY.z;
  COMPLACENCY.z = z;
  try { return fn(); } finally { COMPLACENCY.z = save; }
}

test('Flaga rozluźnienia: faworyt po 3 zwycięstwach, liga albo puchar z niższą ligą; bez derbów, finałów, baraży, sparingów', () => {
  assert.equal(complacencyFlag(fav()), true);
  assert.equal(complacencyFlag(fav({ last5: ['W', 'P', 'W', 'W'] })), false); // seria 2
  assert.equal(complacencyFlag(fav({ last5: ['W', 'W'] })), false);
  assert.equal(complacencyFlag(fav({ last5: ['W', 'W', 'D'] })), false);
  assert.equal(complacencyFlag(fav({ pWin: 0.59 })), false); // bez roli faworyta
  assert.equal(complacencyFlag(fav({ rank: 2 })), false); // derby, UEFA, mecz o tytuł albo utrzymanie
  assert.equal(complacencyFlag(fav({ rank: 3 })), false); // finał
  assert.equal(complacencyFlag(fav({ rank: 1, ko: { trap: false } })), false); // puchar z równym rywalem
  assert.equal(complacencyFlag(fav({ rank: 1, ko: { trap: true } })), true); // puchar z niższą ligą
  assert.equal(complacencyFlag(fav({ rank: 1, ko: { trap: true, final: true } })), false);
  assert.equal(complacencyFlag(fav({ ko: { playoff: true } })), false);
  assert.equal(complacencyFlag(fav({ friendly: true })), false);
  assert.ok(preSituation(fav()).flags.includes('complacency'));
  assert.ok(!preSituation(fav({ rank: 2 })).flags.includes('complacency'));
  const save = COMPLACENCY.enabled;
  COMPLACENCY.enabled = false;
  try { assert.equal(complacencyFlag(fav()), false); } finally { COMPLACENCY.enabled = save; }
});

test('Szansa: kolejność osobowości i tonów, lider w jedenastce x0,8', () => {
  const c = (p, t = 'calm', l = false) => complacencyChance(p, t, l);
  assert.ok(c('Narwaniec') > c('Wrażliwy') && c('Wrażliwy') > c('Spokojny') && c('Spokojny') > c('Ambitny') && c('Ambitny') > c('Lider'));
  const tones = ['praise', 'noPressure', 'calm', 'defend', 'shout', 'demand'];
  for (let i = 1; i < tones.length; i++) assert.ok(c('Spokojny', tones[i - 1]) > c('Spokojny', tones[i]), tones[i]);
  assert.equal(c('Wrażliwy', 'calm'), COMPLACENCY.base);
  assert.ok(Math.abs(c('Wrażliwy', 'calm', true) - COMPLACENCY.base * 0.8) < 1e-12);
});

test('Ton odprawy przy fladze: pochwała i bez presji słabsze, wymagania mocniejsze; asystent ostrzega', () => {
  const players = PERSONAS.map((p) => pl(p, p));
  const on = preSituation(fav()); const off = preSituation(fav({ last5: ['W', 'W', 'P'] }));
  assert.ok(expectedTeamZ(players, 'praise', on) < expectedTeamZ(players, 'praise', off));
  assert.ok(expectedTeamZ(players, 'noPressure', on) < expectedTeamZ(players, 'noPressure', off));
  assert.ok(expectedTeamZ(players, 'demand', on) > expectedTeamZ(players, 'demand', off));
  assert.ok(assistantAdvice('pre', players, fav(), newSpeechMemory()).text.includes(COMPLACENCY_ADVICE));
  assert.ok(!assistantAdvice('pre', players, fav({ pWin: 0.4 }), newSpeechMemory()).text.includes(COMPLACENCY_ADVICE));
});

test('Bez flagi szansa 0: seria do 2 zwycięstw, bez roli faworyta i w derbach nikt nie gra na luzie', () => {
  withZ(-1, () => {
    const players = Array.from({ length: 30 }, (_, i) => pl(`n${i}`, 'Narwaniec'));
    for (const ctx of [fav({ last5: ['W', 'W'] }), fav({ pWin: 0.5 }), fav({ rank: 2 })]) {
      const res = preMatchBriefing({ players, tone: 'praise', ctx: { ...ctx, luzSeed: 'x' }, seed: 's' });
      assert.equal(res.luz, undefined);
    }
  });
});

test('Rzuty deterministyczne z ziarna meczu; tylko jedenastka; obecne ustawienie z = 0 nie zmienia Z', () => {
  const players = Array.from({ length: 40 }, (_, i) => pl(`p${i}`, PERSONAS[i % 5]));
  const xi = players.slice(0, 11).map((p) => p.id);
  const ctx = fav({ xi, luzSeed: 'gra:m1' });
  const a = withZ(-1, () => preMatchBriefing({ players, tone: 'praise', ctx, seed: 'gra:m1:pre' }));
  const b = withZ(-1, () => preMatchBriefing({ players, tone: 'praise', ctx, seed: 'gra:m1:pre' }));
  assert.deepEqual(a.luz, b.luz);
  assert.ok(a.luz.ids.every((id) => xi.includes(id)));
  const base = withZ(0, () => preMatchBriefing({ players, tone: 'praise', ctx, seed: 'gra:m1:pre' }));
  assert.equal(base.luz.n, 0);
  for (const id of a.luz.ids) assert.ok(Math.abs(a.engine.zStart[id] - base.engine.zStart[id] + 1) < 0.051 || base.engine.zStart[id] <= -9.9, id);
  for (const p of players) if (!a.luz.ids.includes(p.id)) assert.equal(a.engine.zStart[p.id], base.engine.zStart[p.id]);
});

test('Ta sama zasada dla gracza i AI: częstość rzutów gracza zgodna z wartością oczekiwaną AI dla osobowości', () => {
  withZ(-1, () => {
    for (const persona of PERSONAS) {
      const players = Array.from({ length: 3000 }, (_, i) => pl(`${persona}${i}`, persona));
      const res = preMatchBriefing({ players, tone: 'calm', ctx: fav({ luzSeed: `g:${persona}` }), seed: 's' });
      const ai = aiBriefing({ coach: 'P', personaMix: { [persona]: 1 } }, { phase: 'pre', ...fav() }, 'ai');
      const p = complacencyChance(persona, ai.tone, false);
      assert.ok(Math.abs(ai.luzByPersona[persona] - COMPLACENCY.z * p) < 0.006, persona);
      const share = res.luz.n / players.length;
      const pPlayer = complacencyChance(persona, 'calm', false);
      assert.ok(Math.abs(share - pPlayer) < 0.03, `${persona}: ${share} wobec ${pPlayer}`);
      // ten sam kontekst daje tę samą flagę po obu stronach
      assert.ok(preSituation({ phase: 'pre', ...fav() }).flags.includes('complacency'));
    }
  });
  // z = 0: AI bez części luzu
  const ai0 = aiBriefing({ coach: 'P', personaMix: { Narwaniec: 1 } }, { phase: 'pre', ...fav() }, 'ai');
  assert.deepEqual(ai0.luzByPersona, {});
});
