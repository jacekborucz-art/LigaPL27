// Prototyp pełnego meczu 2D (etap 1, docs/plan-prototyp-mecz.md): mecz kończy się bez błędu, zawodnicy na boisku,
// bez NaN, zdarzenia zgodne ze statystykami, ten sam mecz dla tego samego ziarna, gole 0-8 w 20 meczach, posiadanie
// średnio 30-70 %, zapis do podglądu poprawny i mniejszy niż 20 MB. Mecze liczone raz (20 ziaren, pierwsze 5 z zapisem
// klatek), ok. 2 s na mecz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { toViewerJSON } from '../src/engine/match2d/viewer.js';
import { PITCH } from '../src/engine/actions/pitch.js';

const W = generateWorld(7);
const HOME = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const AWAY = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
const N = 20;
const REC = 5;
const runs = [];
for (let s = 1; s <= N; s++) runs.push(playMatch({ home: HOME, away: AWAY, seed: s, record: s <= REC }));

const count = (res, type) => res.events.filter((e) => e[1] === type).length;
const sum = (res, k) => res.stats[0][k] + res.stats[1][k];

test('mecz 2D: 5 meczów kończy się bez błędu, pełny czas, 22 zawodników na boisku, bez NaN', () => {
  for (let i = 0; i < REC; i++) {
    const r = runs[i];
    const { nf, nFrames, end, ids } = r.meta;
    assert.equal(ids.length, 22);
    assert.ok(nFrames > end / r.meta.dt, `za mało klatek: ${nFrames}`);
    assert.ok(Math.abs(r.rec[(nFrames - 1) * nf] - end) < 1e-3, 'mecz nie dobiegł do końca');
    for (let k = 0; k < r.rec.length; k++) assert.ok(Number.isFinite(r.rec[k]), `NaN w zapisie (ziarno ${i + 1}, indeks ${k})`);
    for (let f = 0; f < nFrames; f++) {
      const o = f * nf;
      for (let j = 0; j < 22; j++) {
        const x = r.rec[o + 4 + j * 4]; const y = r.rec[o + 5 + j * 4];
        assert.ok(x >= 0 && x <= PITCH.length && y >= 0 && y <= PITCH.width, `zawodnik ${ids[j]} poza boiskiem (${x}, ${y}) w t=${r.rec[o]}`);
      }
    }
    assert.equal(r.events[r.events.length - 1][1], 'koniec');
  }
});

test('mecz 2D: zdarzenia zgodne ze statystykami', () => {
  for (const r of runs) {
    assert.equal(count(r, 'gol'), r.score[0] + r.score[1]);
    assert.equal(sum(r, 'goals'), r.score[0] + r.score[1]);
    assert.equal(count(r, 'strzal'), sum(r, 'shots'));
    assert.equal(count(r, 'faul'), sum(r, 'fouls'));
    assert.equal(count(r, 'rozny'), sum(r, 'corners'));
    assert.equal(count(r, 'aut'), sum(r, 'throwIns'));
    assert.equal(count(r, 'spalony'), sum(r, 'offsides'));
    assert.equal(count(r, 'od-bramki'), sum(r, 'goalKicks'));
    assert.equal(count(r, 'przechwyt') <= sum(r, 'intercepts'), true);
    assert.ok(count(r, 'obrona') >= sum(r, 'saves'));
    assert.equal(count(r, 'podanie') + count(r, 'dosrodkowanie') >= sum(r, 'passes'), true);
    assert.ok(sum(r, 'onTarget') <= sum(r, 'shots') && sum(r, 'passesOk') <= sum(r, 'passes'));
    assert.ok(Math.abs(r.stats[0].possession + r.stats[1].possession - 100) < 0.2);
    for (let i = 1; i < r.events.length; i++) assert.ok(r.events[i][0] >= r.events[i - 1][0], 'zdarzenia nie po kolei w czasie');
  }
});

test('mecz 2D: ten sam mecz dla tego samego ziarna', () => {
  const a = playMatch({ home: HOME, away: AWAY, seed: 3, record: false });
  assert.deepEqual(a.score, runs[2].score);
  assert.deepEqual(a.events, runs[2].events);
  assert.deepEqual(a.stats, runs[2].stats);
});

test('mecz 2D: gole 0-8 w każdym z 20 meczów, posiadanie średnio 30-70 %', () => {
  let pos = 0;
  for (const r of runs) {
    const g = r.score[0] + r.score[1];
    assert.ok(g >= 0 && g <= 8, `gole ${g}`);
    pos += r.stats[0].possession;
  }
  const avg = pos / runs.length;
  assert.ok(avg >= 30 && avg <= 70, `posiadanie gospodarzy średnio ${avg}`);
});

test('mecz 2D: zapis do podglądu (klipy i pełny mecz), mniej niż 20 MB', () => {
  const out = toViewerJSON(runs[0]);
  const txt = JSON.stringify(out);
  assert.ok(txt.length < 20e6, `plik ${txt.length} B`);
  assert.equal(out.version, 1);
  assert.deepEqual(out.pitch, { w: 105, h: 68 });
  const full = out.scenarios.find((s) => s.id === 'pelny-mecz');
  assert.ok(full, 'brak pełnego meczu');
  for (const s of out.scenarios) {
    assert.equal(s.players.length, 22);
    for (const p of s.players) {
      assert.ok(p.frames.length >= 2);
      for (let k = 1; k < p.frames.length; k++) assert.ok(p.frames[k][0] > p.frames[k - 1][0], `${s.id}: czas klatek nie rośnie`);
    }
    for (let k = 1; k < s.ball.length; k++) assert.ok(s.ball[k][0] > s.ball[k - 1][0]);
    if (s.goal) assert.ok(s.goal.y0 < s.goal.y1);
  }
  assert.ok(full.players[0].frames.length > 5000 && full.players[0].frames.length < 6000);
  assert.ok(out.scenarios.length >= 2, 'brak klipów');
});

// A1 (docs/diagnoza-mecz2d.md): ping-pong w parze. Przed naprawą 54-57 % podań wracało do podającego w 6 s.
test('mecz 2D: podania zwrotne do podającego (w 6 s) poniżej 25 % w każdym z 20 meczów', () => {
  for (const r of runs) {
    const P = r.passes;
    let back = 0;
    for (let i = 1; i < P.length; i++) if (P[i].from === P[i - 1].to && P[i].to === P[i - 1].from && P[i].t - P[i - 1].t <= 6) back++;
    assert.ok(back / P.length < 0.25, `ping-pong ${(100 * back / P.length).toFixed(1)} %`);
  }
});
