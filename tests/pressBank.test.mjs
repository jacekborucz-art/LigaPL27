import test from 'node:test';
import assert from 'node:assert/strict';
import { openConference, pickClimate, pressState, TONES, answerQuestion } from '../src/match/press.js';

// Przegląd całego banku pytań: każde wylosowane pytanie i odpowiedź musi mieć czytelny tekst.
const base = (i, extra = {}) => ({
  gameSeed: 'g', clubId: 'lech', clubName: 'Lech Poznań', oppName: 'Legia Warszawa', region: 'wielkopolska', prestige: 7, tier: 1,
  coach: 'Kowalczyk', userHome: i % 2 === 0, neutral: false, date: `2026-${String(8 + (i % 4)).padStart(2, '0')}-15`, season: '2026/27', matchId: `m${i}`,
  comp: i % 3 === 0 ? 'ekstraklasa' : i % 3 === 1 ? 'pp' : 'uefa', res: ['W', 'R', 'P'][i % 3], resScore: ['W', 'R', 'P'][i % 3],
  gf: 2, ga: i % 4, margin: [1, 0, -1][i % 3], pts: [3, 1, 0][i % 3], expPts: 1.6, outcome: null, so: null, pens: null, knockout: i % 5 === 0,
  final: false, kind: null, leg: i % 2 ? 1 : 2, title: '', points: null, xgFor: 1.1 + (i % 3) * 0.4, xgAgainst: 1.3, derby: i % 7 === 0,
  controversy: i % 4 === 0, againstUs: i % 6 === 0, refName: 'Sędzia', last5: ['W', 'P', 'R', 'W', 'P'].slice(i % 3), winStreak: i % 4, lossStreak: i % 5,
  boardTrust: 40 + (i % 5) * 10, fansMood: 35 + (i % 6) * 9, coachMedia: 50, position: 1 + (i % 16), roundsPlayed: 1 + (i % 34),
  relegationFrom: 14, goalTarget: i % 2 ? 8 : null, goalText: 'utrzymanie', star: { id: 'a', name: 'Kowalski' }, worst: { id: 'b', name: 'Nowak' },
  rumour: { id: 'c', name: 'Wiśniewski' }, redUser: i % 8 === 0 ? { id: 'd', name: 'Zieliński' } : null, injured: i % 9 === 0 ? { id: 'e', name: 'Maj' } : null,
  lastMode: i % 10 === 0 ? 'walkout' : null, promises: i % 11 === 0 ? [{ kind: 'winNext', text: 'zwycięstwo' }] : [], rumourRoll: i % 2 === 0,
  oppStar: 'Sobczak', absent: 'Kowal', favourite: i % 3 === 0, underdog: i % 3 === 2, ...extra,
});

test('Wszystkie wylosowane pytania i odpowiedzi mają czytelny tekst (bez placeholderów, tony z TONES)', () => {
  const problems = [];
  for (let i = 0; i < 160; i++) {
    const c = base(i);
    const state = { ...pressState({}), asked: [] };
    const climate = pickClimate(c, state, `bank${i}`);
    const conf = openConference(c, state, climate, `bank${i}`, 'post');
    for (const q of conf.queue) {
      if (/[{}]/.test(q.text)) problems.push(`post ${q.id}: ${q.text}`);
      for (const a of q.answers) {
        if (/[{}]/.test(a.text)) problems.push(`odpowiedź ${q.id}: ${a.text}`);
        if (!TONES[a.tone]) problems.push(`ton ${a.tone} w ${q.id}`);
      }
    }
    const pre = openConference({ ...c, userHome: i % 2 === 0 }, state, climate, `pre${i}`, 'pre');
    for (const q of pre.queue) {
      if (/[{}]/.test(q.text)) problems.push(`pre ${q.id}: ${q.text}`);
      for (const a of q.answers) {
        if (/[{}]/.test(a.text)) problems.push(`odpowiedź pre ${q.id}: ${a.text}`);
        if (!TONES[a.tone]) problems.push(`ton ${a.tone} w pre ${q.id}`);
      }
    }
  }
  assert.deepEqual(problems.slice(0, 10), []);
});

test('Konferencja przechodzi od początku do końca dla każdego pytania z banku', () => {
  for (let i = 0; i < 60; i++) {
    const c = base(i);
    const state = pressState({});
    let conf = openConference(c, state, null, `end${i}`, 'post');
    let k = 0;
    while (!conf.done && k++ < 12) conf = answerQuestion(conf, i % 3);
    assert.ok(conf.done || conf.walkedOut, `konferencja ${i} nie kończy się`);
  }
});
