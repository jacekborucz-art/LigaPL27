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

// A3 (docs/diagnoza-mecz2d.md): ruch „start-stop”. Przed naprawą ok. 19 zatrzymań na zawodnika na minutę gry
// (z > 1 m/s do < 0,2 m/s) i 24 % czasu gry stania zawodników z pola, dystans ok. 14 km.
test('mecz 2D: ruch płynny (zatrzymania < 10 na minutę, stanie < 18 % czasu gry, dystans 9-13 km)', () => {
  for (let i = 0; i < REC; i++) {
    const r = runs[i];
    const { nf, nFrames, dt } = r.meta;
    const outf = []; r.teams.forEach((T, s) => T.players.forEach((p, k) => { if (p.pos !== 'BR') outf.push(s * 11 + k); }));
    const moving = new Array(22).fill(false);
    let live = 0; let stand = 0; let stops = 0; let dist = 0;
    for (let f = 1; f < nFrames; f++) {
      for (const j of outf) {
        const o = f * nf + 4 + j * 4; const o0 = (f - 1) * nf + 4 + j * 4;
        dist += Math.hypot(r.rec[o] - r.rec[o0], r.rec[o + 1] - r.rec[o0 + 1]);
        if (!r.phase[f]) continue;
        const v = r.rec[o + 2];
        if (v > 1) moving[j] = true; else if (v < 0.2) { if (moving[j]) stops++; moving[j] = false; }
        if (v < 0.2) stand++;
      }
      if (r.phase[f]) live++;
    }
    const perMin = stops / outf.length / (live * dt / 60);
    const km = dist / outf.length / 1000;
    assert.ok(perMin < 10, `zatrzymania ${perMin.toFixed(1)} na minutę (ziarno ${i + 1})`);
    assert.ok(stand / (live * outf.length) < 0.18, `stanie ${(100 * stand / (live * outf.length)).toFixed(1)} %`);
    assert.ok(km > 9 && km < 13, `dystans ${km.toFixed(1)} km`);
  }
});

// B1 (docs/diagnoza-mecz2d.md): dwóch partnerów w jednym miejscu. Przed naprawą para partnerów z pola bliżej niż 2 m
// (obaj ponad 5 m od piłki) w ok. 9 % klatek gry; teraz cele rozsunięte i jeden kryjący na rywala.
test('mecz 2D: partnerzy bliżej niż 2 m poza walką o piłkę w mniej niż 3 % klatek gry', () => {
  for (let i = 0; i < REC; i++) {
    const r = runs[i];
    const { nf, nFrames } = r.meta;
    const js = [[], []]; r.teams.forEach((T, s) => T.players.forEach((p, k) => { if (p.pos !== 'BR') js[s].push(s * 11 + k); }));
    let bad = 0; let n = 0;
    for (let f = 0; f < nFrames; f++) {
      if (!r.phase[f]) continue;
      const o = f * nf; const bx = r.rec[o + 1]; const by = r.rec[o + 2];
      const X = (j) => r.rec[o + 4 + j * 4]; const Y = (j) => r.rec[o + 5 + j * 4];
      for (const L of js) {
        n++;
        let hit = false;
        for (let a = 0; a < L.length && !hit; a++) for (let b = a + 1; b < L.length; b++) {
          if (Math.hypot(X(L[a]) - X(L[b]), Y(L[a]) - Y(L[b])) < 2 && Math.hypot(X(L[a]) - bx, Y(L[a]) - by) > 5
            && Math.hypot(X(L[b]) - bx, Y(L[b]) - by) > 5) { hit = true; break; }
        }
        if (hit) bad++;
      }
    }
    assert.ok(bad / n < 0.03, `nakładanie ${(100 * bad / n).toFixed(1)} % (ziarno ${i + 1})`);
  }
});

// B2 (docs/diagnoza-mecz2d.md): skoki piłki. Przed naprawą ok. 10-16 przesunięć piłki o ponad 8 m w jednym kroku
// 0,2 s na mecz (po golu na środek, po bloku na blokującego, rożny, od bramki); teraz piłka donoszona i lecąca do bloku.
test('mecz 2D: piłka nie skacze (żadne przesunięcie ponad 8 m w kroku 0,2 s poza przerwą)', () => {
  for (let i = 0; i < REC; i++) {
    const r = runs[i];
    const { nf, nFrames } = r.meta;
    for (let f = 1; f < nFrames; f++) {
      const o = f * nf; const o0 = (f - 1) * nf;
      if (r.rec[o] - r.rec[o0] < 1e-6) continue; // początek drugiej połowy (ustawienie)
      const d = Math.hypot(r.rec[o + 1] - r.rec[o0 + 1], r.rec[o + 2] - r.rec[o0 + 2]);
      assert.ok(d <= 8, `skok piłki ${d.toFixed(1)} m w t=${r.rec[o]} (ziarno ${i + 1})`);
    }
  }
});
