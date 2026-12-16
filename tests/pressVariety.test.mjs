import test from 'node:test';
import assert from 'node:assert/strict';
import { openConference, pickClimate, conferenceEffects, nextPressState, answerQuestion, pressState } from '../src/match/press.js';

// Kontekst meczu ligowego (wygrana 2:1, zwykła kolejka); tylko pola czytane przez wagi pytań.
function ctx(seed) {
  return {
    gameSeed: 'g', clubId: 'lech', clubName: 'Lech Poznań', oppName: 'Legia Warszawa', region: 'wielkopolska', prestige: 7, tier: 1,
    coach: 'Kowalczyk', userHome: true, neutral: false, date: '2026-09-01', season: '2026/27', matchId: `m${seed}`, comp: 'ekstraklasa',
    res: 'W', resScore: 'W', gf: 2, ga: 1, margin: 1, pts: 3, expPts: 1.5, outcome: null, so: null, pens: null, knockout: false, final: false,
    kind: null, leg: null, title: '', points: null, xgFor: 1.4, xgAgainst: 1.2, derby: false, controversy: false, againstUs: false,
    refName: 'Sędzia', last5: [], winStreak: 0, lossStreak: 0, boardTrust: 60, fansMood: 55, coachMedia: 50, position: 5, roundsPlayed: 6,
    relegationFrom: 14, goalTarget: null, goalText: null, star: { id: 'a', name: 'Kowalski' }, worst: null, rumour: { id: 'c', name: 'Nowak' },
    redUser: null, injured: null, lastMode: null, promises: [], rumourRoll: false,
  };
}

test('Konferencja zapisuje zadane pytania, a stan prasy trzyma najwyżej 24 wpisy', () => {
  const c = ctx(1);
  const state = pressState({});
  const climate = pickClimate(c, state, 'v1');
  let conf = openConference(c, state, climate, 'v1', 'post');
  while (!conf.done && conf.queue[conf.idx]) conf = answerQuestion(conf, 0);
  const eff = conferenceEffects(conf);
  const expected = conf.queue.filter((q) => !q.officer).map((q) => q.id);
  assert.deepEqual(eff.asked, expected);
  let st = state;
  for (let i = 0; i < 10; i++) st = nextPressState(st, eff, { climate: 'neutralna', date: '2026-09-01', season: '2026/27', matchId: `m${i}`, seed: 'x' });
  assert.ok(st.asked.length <= 24);
  assert.ok(st.asked.length >= expected.length);
});

test('Pytanie zadane w ostatnich konferencjach pada rzadziej niż bez pamięci', () => {
  const countStar = (asked) => {
    let n = 0;
    for (let i = 0; i < 300; i++) {
      const c = ctx(i);
      const state = { ...pressState({}), asked };
      const climate = pickClimate(c, state, `s${i}`);
      const conf = openConference(c, state, climate, `s${i}`, 'post');
      if (conf.queue.some((q) => q.id === 'star')) n++;
    }
    return n;
  };
  const fresh = countStar([]);
  const recent = countStar(['star', 'star', 'star', 'star', 'star', 'star', 'star', 'star', 'star', 'star', 'star', 'star']);
  assert.ok(fresh > 0, 'bez pamięci pytanie o gwiazdę powinno się pojawiać');
  assert.ok(recent < fresh * 0.6, `z pamięcią ${recent}, bez ${fresh}`);
});
