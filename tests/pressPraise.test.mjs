// Zawyżona pochwała na konferencji (src/match/press.js PRESS_PRAISE, docs/konferencja-prasowa.md rozdz. 8).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESS_PRAISE, PRESS_LIMITS, isOverpraise, overpraiseOf, conferenceEffects, openConference, answerQuestion, pickClimate,
  pressState, nextPressState, nextPressStatePre, climateFactors, effectWords, pressBoardTerm, questionIds, answerDefs, OP_WORDS,
} from '../src/match/press.js';

const ctx = (extra = {}) => ({
  gameSeed: 'g', clubId: 'lech', clubName: 'Lech Poznań', oppName: 'Legia Warszawa', region: 'wielkopolska', prestige: 6, tier: 1,
  coach: 'Kowalczyk', userHome: true, neutral: false, date: '2026-09-15', season: '2026/27', matchId: 'm1', comp: 'ekstraklasa',
  res: 'P', resScore: 'P', gf: 0, ga: 1, margin: -1, pts: 0, expPts: 1.5, outcome: null, knockout: false, xgFor: 0.6, xgAgainst: 1.6,
  last5: ['W', 'R', 'P'], winStreak: 0, lossStreak: 1, boardTrust: 60, fansMood: 55, coachMedia: 50, ...extra,
});

/** Konferencja z samym słowem wstępnym: odpowiedź i (1 = „Wynik nie oddaje...” po porażce, pewny, praise: result). */
function openingOnly(c, state = pressState({}), i = 1) {
  const conf = openConference(c, state, pickClimate(c, state, 's'), 's', 'post');
  const after = answerQuestion(conf, i);
  return conferenceEffects({ ...after, done: true });
}

test('Warunek zawyżonej pochwały: xG, wynik, seria porażek przed meczem; pole praise wymagane', () => {
  const a = { tone: 'pewny', praise: 'result' };
  assert.equal(isOverpraise(a, { res: 'P', xgFor: 1, xgAgainst: 1.3 }), true);
  assert.equal(isOverpraise(a, { res: 'P', xgFor: 1, xgAgainst: 1.29 }), false);
  assert.equal(isOverpraise(a, { res: 'W', xgFor: 0.5, xgAgainst: 1.3 }), true);
  assert.equal(isOverpraise(a, { res: 'R', xgFor: 0.5, xgAgainst: 1.29 }), false);
  assert.equal(isOverpraise({ tone: 'pewny', praise: 'process' }, { res: 'P', xgFor: 0, xgAgainst: 3 }), false);
  assert.equal(isOverpraise({ tone: 'pewny' }, { res: 'P', xgFor: 0, xgAgainst: 3 }), false); // stara odpowiedź bez pola
  assert.equal(isOverpraise(a, { lossStreak: 2 }, true), true);
  assert.equal(isOverpraise(a, { lossStreak: 1, xgFor: 0, xgAgainst: 3 }, true), false);
});

test('Zawyżona pochwała po porażce: media, zarząd, zero morale z odpowiedzi, nagłówek tabloidu, opis słowami', () => {
  const bad = openingOnly(ctx());
  const fair = openingOnly(ctx({ xgFor: 1.6, xgAgainst: 0.6 }));
  assert.equal(bad.overpraise, 1);
  assert.equal(fair.overpraise, 0);
  assert.equal(bad.media - fair.media, PRESS_PRAISE.media);
  assert.equal(bad.board - fair.board, PRESS_PRAISE.board);
  assert.equal(bad.fans, fair.fans); // kibice tylko przy serii porażek
  assert.ok(bad.teamMorale < fair.teamMorale, 'pochwała bez pokrycia nie podnosi morale');
  assert.equal(bad.headline.text, 'Kowalczyk: byliśmy lepsi. Statystyki mówią co innego');
  assert.equal(bad.headline.outlet, 'Plotka Boiskowa');
  const w = effectWords(bad);
  assert.ok(w.find((x) => x.k === 'Media').t.startsWith(OP_WORDS.media));
  assert.ok(w.find((x) => x.k === 'Zarząd').t.startsWith(OP_WORDS.board));
  // przy serii porażek także kibice
  const streak = openingOnly(ctx({ lossStreak: 2 }));
  assert.equal(streak.fans - fair.fans, PRESS_PRAISE.fans);
  // dawne „media -2” tej odpowiedzi nie liczy się podwójnie: mała różnica xG bez skutków
  const close = openingOnly(ctx({ xgFor: 1.4, xgAgainst: 1.6 }));
  assert.equal(close.overpraise, 0);
  assert.equal(close.media, fair.media);
});

test('Powtórki w 3 ostatnich konferencjach: x1,5 i x2, klimat -0,6 od drugiej', () => {
  const s1 = { ...pressState({}), opRecent: [0, 1, 0] };
  const s2 = { ...pressState({}), opRecent: [1, 0, 1] };
  const fair = openingOnly(ctx({ xgFor: 1.6, xgAgainst: 0.6 }));
  assert.equal(overpraiseOf(s1), 1);
  assert.equal(overpraiseOf(s2), 2);
  const second = openingOnly(ctx(), s1);
  const third = openingOnly(ctx(), s2);
  assert.equal(second.media - fair.media, Math.round(PRESS_PRAISE.media * 1.5 * 10) / 10);
  assert.equal(third.media - fair.media, PRESS_PRAISE.media * 2);
  assert.equal(third.board - fair.board, PRESS_PRAISE.board * 2);
  const f2 = climateFactors(ctx(), s2).factors.find((x) => x.text === 'Media nie wierzą w zapewnienia trenera');
  assert.equal(f2?.v, PRESS_PRAISE.climate);
  assert.equal(climateFactors(ctx(), s1).factors.some((x) => x.text === 'Media nie wierzą w zapewnienia trenera'), false);
  // pamięć: 3 ostatnie konferencje z trenerem w sali, pominięcie się nie liczy
  let st = nextPressState(s2, { ...second, overpraise: 0 }, { climate: 'neutralna', date: '2026-09-15' });
  assert.deepEqual(st.opRecent, [0, 1, 0]);
  st = nextPressState(st, { mode: 'skipped', media: -2, fans: 0 }, { climate: 'neutralna', date: '2026-09-22' });
  assert.deepEqual(st.opRecent, [0, 1, 0]);
  st = nextPressStatePre(st, { mode: 'answered', overpraise: 1, media: 0 }, { date: '2026-09-29' });
  assert.equal(st.overpraise, 2);
});

test('Skutki zawyżonych pochwał obcięte do PRESS_LIMITS; przed meczem x0,6', () => {
  const c = ctx({ lossStreak: 3 });
  const state = { ...pressState({}), opRecent: [1, 1, 0] };
  const conf = openConference(c, state, pickClimate(c, state, 's'), 's', 'post');
  const answers = Array.from({ length: 6 }, () => ({ q: 'opening', i: 1, tone: 'pewny', text: '', by: null }));
  const eff = conferenceEffects({ ...conf, answers, done: true });
  assert.equal(eff.media, PRESS_LIMITS.media[0]);
  assert.equal(eff.board, PRESS_LIMITS.board[0]);
  assert.equal(eff.fans, PRESS_LIMITS.fans[0]);
  // przed meczem: seria porażek, odpowiedź „Ta drużyna ma jakość” (pre-relegation, praise: result)
  const pc = ctx({ phase: 'pre', lossStreak: 2, res: undefined, xgFor: undefined, xgAgainst: undefined });
  const pconf = openConference(pc, pressState({}), pickClimate(pc, pressState({}), 'p'), 'p', 'pre');
  const pre = conferenceEffects({ ...pconf, answers: [{ q: 'pre-relegation', i: 1, tone: 'pewny', text: '', by: null }], done: true });
  assert.equal(pre.overpraise, 1);
  assert.equal(pre.media, Math.round(PRESS_PRAISE.media * PRESS_PRAISE.pre * 10) / 10);
});

test('Stary zapis bez pól: pressState i ocena zarządu działają, pamięć pochwał startuje od zera', () => {
  const game = { press: { climate: 'agresywna', relation: 40, log: [{ date: '2026-09-01', climate: 'agresywna', mode: 'answered' }] } };
  const st = pressState(game);
  assert.equal(st.opRecent, undefined); // kształt starego zapisu bez zmian do pierwszej konferencji
  assert.equal(overpraiseOf(st), 0);
  assert.equal(pressState({ press: { opRecent: [1, 0, 1, 1] } }).overpraise, 2); // tylko 3 ostatnie
  assert.equal(overpraiseOf({}), 0);
  const eff = openingOnly(ctx({ xgFor: 1.6, xgAgainst: 0.6 }), { climate: 'neutralna' });
  assert.equal(eff.overpraise, 0);
  // zarząd: notatka o problemach tylko po konferencji z zawyżoną pochwałą
  assert.equal(pressBoardTerm(st, '2026-09-20').notes.includes(OP_WORDS.board), false);
  const withOp = { ...st, log: [...st.log, { date: '2026-09-10', climate: 'neutralna', mode: 'answered', op: 1 }] };
  assert.ok(pressBoardTerm(withOp, '2026-09-20').notes.includes(OP_WORDS.board));
});

test('Domyślne odpowiedzi (pierwsze na liście) nigdy nie są pochwałą wyniku: scenariusze gry biernej bez zmian', () => {
  const contexts = [ctx(), ctx({ res: 'W', gf: 2, ga: 0, margin: 2 }), ctx({ res: 'R', gf: 1, ga: 1, margin: 0 }), ctx({ phase: 'pre', lossStreak: 3 })];
  const bad = [];
  for (const id of questionIds()) for (const c of contexts) {
    const list = answerDefs(id, c);
    if (list[0]?.praise === 'result') bad.push(id);
  }
  assert.deepEqual([...new Set(bad)], []);
});
