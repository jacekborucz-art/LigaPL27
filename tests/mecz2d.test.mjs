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
import { ACT } from '../src/engine/actions/config.js';
import { goalOf } from '../src/engine/actions/goal.js';
import { ballParams, ballPath, pathAt } from '../src/engine/actions/ball.js';
import { keeperParams, resolveShot } from '../src/engine/actions/keeper.js';
import { scatterShot } from '../src/engine/actions/shots.js';
import { createState } from '../src/engine/actions/motion.js';
import { Rng } from '../src/core/rng.js';
import { wallSize, wallSpots, wallBlock, jumpHeight, penTaker, penSkill, penaltyPlan } from '../src/engine/match2d/setpieces.js';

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

// Mur i rzut karny (docs/plan-mecz-mur-karne-taktyki.md, spec docs/zespol-ai-2d.md rozdz. 6.4-6.5).
test('mecz 2D: mur i karne w zdarzeniach zgodne ze statystykami', () => {
  for (const r of runs) {
    assert.equal(count(r, 'mur'), sum(r, 'walls'));
    assert.equal(count(r, 'karny'), sum(r, 'penalties'));
    assert.equal(count(r, 'karny-wynik'), sum(r, 'penalties'));
    assert.equal(count(r, 'karny-pominiety'), 0);
    assert.ok(sum(r, 'penGoals') <= sum(r, 'penalties') && sum(r, 'spGoals') <= sum(r, 'goals'));
    assert.ok(sum(r, 'wallBlocked') <= sum(r, 'blocked') && sum(r, 'fkShots') <= sum(r, 'freeKicks'));
    assert.equal(r.shots.filter((s) => s.pen).length, sum(r, 'penalties'));
    assert.equal(r.shots.filter((s) => s.outcome === 'mur').length, sum(r, 'wallBlocked'));
  }
  const walls = runs.reduce((a, r) => a + sum(r, 'walls'), 0);
  const pens = runs.reduce((a, r) => a + sum(r, 'penalties'), 0);
  assert.ok(walls >= 20, `murów w 20 meczach ${walls}`);
  assert.ok(pens >= 1, `karnych w 20 meczach ${pens}`);
});

test('mecz 2D: mur ustawiony w chwili wykonania (9,15 m od piłki, na miejscach, bramkarz za murem przy linii)', () => {
  let n = 0;
  for (const r of runs) {
    for (const e of r.setPieces.filter((s) => s.wall)) {
      n++;
      assert.ok(e.wall.length >= 2 && e.wall.length <= 5, `mur ${e.wall.length}`);
      e.wallPos.forEach((p, i) => {
        assert.ok(Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]) >= 9.1, `zawodnik muru ${Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]).toFixed(2)} m od piłki`);
        assert.ok(Math.hypot(p[0] - e.spots[i][0], p[1] - e.spots[i][1]) <= 0.6, 'zawodnik muru nie na miejscu');
      });
      assert.ok(Math.hypot(e.gk[0] - e.gkSpot[0], e.gk[1] - e.gkSpot[1]) <= 0.6, 'bramkarz nie za murem');
      const lineX = e.team === 0 ? PITCH.length : 0;
      assert.ok(Math.abs(e.gkSpot[0] - lineX) <= 1.05);
    }
  }
  assert.ok(n >= 20);
});

test('mecz 2D: rzut karny: punkt 11 m, bramkarz na linii, reszta poza polem karnym i łukiem', () => {
  for (const r of runs) {
    for (const e of r.setPieces.filter((s) => s.type === 'penalty')) {
      const lineX = e.team === 0 ? PITCH.length : 0;
      assert.ok(Math.abs(Math.abs(e.ball[0] - lineX) - 11) < 0.01 && Math.abs(e.ball[1] - PITCH.width / 2) < 0.01);
      assert.ok(Math.abs(e.gk[0] - lineX) <= 0.5 && Math.abs(e.gk[1] - PITCH.width / 2) <= 0.5, `bramkarz ${e.gk}`);
      for (const p of e.others) {
        assert.ok(Math.abs(p[0] - lineX) >= 16.5 - 0.01, `zawodnik w polu karnym ${p}`);
        assert.ok(Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]) >= 9.15 - 0.01, `zawodnik w łuku ${p}`);
      }
    }
  }
});

// Przepływ decyzji (ACT.match2d.flow): przy karnym zawodnik, którego droga do miejsca przecina łuk, obchodzi go. Przed
// naprawą (ziarno 9) zawodnik szedł po cięciwie łuku i w chwili strzału stał ok. 8,9 m od punktu.
test('mecz 2D: przepływ decyzji: przy rzucie karnym wszyscy poza polem karnym i łukiem', () => {
  const old = ACT.match2d.flow;
  ACT.match2d.flow = true;
  try {
    let n = 0;
    for (const s of [7, 9]) {
      const r = playMatch({ home: HOME, away: AWAY, seed: s });
      for (const e of r.setPieces.filter((q) => q.type === 'penalty')) {
        n++;
        const lineX = e.team === 0 ? PITCH.length : 0;
        for (const p of e.others) {
          assert.ok(Math.abs(p[0] - lineX) >= 16.5 - 0.01, `zawodnik w polu karnym ${p} (ziarno ${s})`);
          assert.ok(Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]) >= 9.15 - 0.01, `zawodnik w łuku ${p} (ziarno ${s})`);
        }
      }
    }
    // Liczba karnych w tych dwóch ziarnach to los ziarna (po rzucie wolnym blisko bramki, Dec 16, 2026, nie ma tu karnego):
    // przepis i liczba karnych na 100 ziarnach w tests/mecz2d-wskazniki.test.mjs.
  } finally {
    ACT.match2d.flow = old;
  }
});

test('mur: liczba z odległości, miejsca 9,15 m od piłki, skok przepuszcza strzał dołem, stojący przepuszcza górą', () => {
  assert.deepEqual([40, 34, 27, 21, 15].map((d) => wallSize(d, 30)), [0, 2, 3, 4, 5]);
  assert.equal(wallSize(20, 5), ACT.match2d.wallWide);
  const g = goalOf('right');
  const W = wallSpots(85, 28, g, 4);
  for (const [x, y] of W.spots) assert.ok(Math.hypot(x - 85, y - 28) >= 9.15 - 1e-9);
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(Math.hypot(W.spots[i][0] - W.spots[i - 1][0], W.spots[i][1] - W.spots[i - 1][1]) - ACT.match2d.wallGap) < 1e-9);
  // Skrajny zawodnik na linii piłka - bliższy słupek (na zewnątrz o wallOut).
  const [ex, ey] = W.spots[0];
  const yAtWall = 28 + (g.y0 - ACT.match2d.wallOut - 28) * (ex - 85) / (g.x - 85);
  assert.ok(Math.abs(ey - yAtWall) < 1e-6 && W.near === g.y0);
  assert.ok(Math.abs(W.gk[0] - (g.x - ACT.match2d.wallGkD)) < 1e-9);
  const bp = ballParams({});
  const man = { st: { x: 95, y: 34 }, attr: { SKO: 10 }, cond: 100 };
  const dir = 0;
  const low = ballPath(85, 34, dir, 20, 0, bp);
  assert.ok(wallBlock(low, 85, 34, dir, [man], false), 'stojący mur blokuje strzał po ziemi');
  assert.equal(wallBlock(low, 85, 34, dir, [man], true), null, 'strzał po ziemi przechodzi pod skaczącym murem');
  const high = ballPath(85, 34, dir, 18, 6.3, bp);
  let tb = 0; const c = {};
  for (; tb < 2; tb += 0.002) { pathAt(high, tb, c); if (c.x >= 95) break; }
  const zAt = c.z;
  assert.ok(zAt > ACT.match2d.wallStand && zAt < ACT.match2d.wallStand + jumpHeight(man), `wysokość ${zAt}`);
  assert.equal(wallBlock(high, 85, 34, dir, [man], false), null, 'strzał górą nad stojącym murem');
  assert.ok(wallBlock(high, 85, 34, dir, [man], true), 'skaczący mur blokuje strzał górą');
  const side = { ...man, st: { x: 95, y: 34.3 } };
  assert.equal(wallBlock(low, 85, 34, dir, [{ ...man, st: { x: 95, y: 35 } }], false), null, 'obok muru');
  assert.ok(wallBlock(low, 85, 34, dir, [side], false));
});

test('karny: wykonawca z najwyższą oceną, seria 3000 strzałów z keeper.js daje 60-85 % goli', () => {
  const pl = HOME.players.map((p, i) => ({ ...p, gk: i === 0, cond: 100 }));
  const tk = penTaker(pl);
  for (const p of pl) if (!p.gk) assert.ok(penSkill(p) <= penSkill(tk));
  const rng = new Rng(5);
  const g = goalOf('right');
  const bp = ballParams({});
  const K = { ...AWAY.players[0], cond: 100 };
  const kp = keeperParams({ attr: K.attr, cond: 100 });
  let goals = 0;
  const N3 = 3000;
  for (let i = 0; i < N3; i++) {
    const P = penaltyPlan(rng, tk, K, g);
    const plan = scatterShot(rng, tk, g.x - 11, g.yc, P.ty, P.tz, P.v, g, 0);
    const F = { path: ballPath(plan.x, plan.y, plan.dir, plan.vh, plan.vz, bp), off: 0 };
    const kst = createState(g.x - ACT.match2d.penGkD, g.yc, Math.PI);
    kst.vy = P.guess * ACT.match2d.penDiveV;
    if (resolveShot(kst, kp, F, { goal: g, bp, origin: { x: g.x - 11, y: g.yc }, blockers: [] }, rng).outcome === 'gol') goals++;
  }
  assert.ok(goals / N3 > 0.6 && goals / N3 < 0.85, `gole z karnych ${(100 * goals / N3).toFixed(1)} %`);
});

// Taktyka (docs/plan-mecz-mur-karne-taktyki.md krok 3): ten sam skład Legii, A posiadanie i wysoki pressing (433, linia
// wysoka, pressing wysoki, krótkie podania, szeroko), B niski blok i gra bezpośrednia (442, linia niska, pressing niski,
// tempo szybkie, długie podania, wąsko); rywal ten sam, ziarna 1-3. Pomiar przy wprowadzeniu (tools/mecz2d-taktyki.mjs):
// naciski 609 / 258, posiadanie 47,7 / 34,4 %, podania 523 / 445, długie 60 / 82, linia 36,0 / 23,2 m, szerokość
// z piłką 55,6 / 46,6 m, bez piłki 47,3 / 39,1 m, podania rywala 632 / 800.
test('mecz 2D: dwie taktyki na tym samym składzie dają wyraźnie różny przebieg', () => {
  const squad = squadOf(W, 'legia');
  const SET = {
    A: teamFromSquad('Legia', squad, '433', { line: 'high', pressing: 'high', tempo: 'normal', passing: 'short', width: 'wide' }),
    B: teamFromSquad('Legia', squad, '442', { line: 'low', pressing: 'low', tempo: 'fast', passing: 'long', width: 'narrow' }),
  };
  const M = {};
  for (const [id, home] of Object.entries(SET)) {
    const m = { presses: 0, possession: 0, passes: 0, longPasses: 0, oppPasses: 0, line: 0, wAtt: 0, wDef: 0 };
    for (let s = 1; s <= 3; s++) {
      const r = playMatch({ home, away: AWAY, seed: s });
      assert.deepEqual(r.teams[0].tactics, home.tactics);
      for (const k of ['presses', 'possession', 'passes', 'longPasses']) m[k] += r.stats[0][k] / 3;
      m.oppPasses += r.stats[1].passes / 3;
      const { nf, nFrames } = r.meta;
      const outf = r.teams[0].players.map((p, j) => (p.pos === 'BR' ? -1 : j)).filter((j) => j >= 0);
      let nD = 0; let nA = 0; let line = 0; let wA = 0; let wD = 0;
      for (let f = 0; f < nFrames; f++) {
        if (!r.phase[f]) continue;
        let xMin = Infinity; let yMin = Infinity; let yMax = -Infinity;
        for (const j of outf) { const o = f * nf + 4 + j * 4; xMin = Math.min(xMin, r.rec[o]); yMin = Math.min(yMin, r.rec[o + 1]); yMax = Math.max(yMax, r.rec[o + 1]); }
        if (r.phase[f] === 2) { nD++; line += xMin; wD += yMax - yMin; } else { nA++; wA += yMax - yMin; }
      }
      m.line += line / nD / 3; m.wDef += wD / nD / 3; m.wAtt += wA / nA / 3;
    }
    M[id] = m;
  }
  const { A, B } = M;
  const msg = JSON.stringify(M);
  assert.ok(A.presses > 1.8 * B.presses, `naciski ${msg}`);
  assert.ok(A.possession > B.possession + 6, `posiadanie ${msg}`);
  assert.ok(A.passes > 1.05 * B.passes, `podania ${msg}`);
  assert.ok(B.longPasses > 1.15 * A.longPasses, `długie podania ${msg}`);
  assert.ok(B.oppPasses > 1.15 * A.oppPasses, `podania rywala ${msg}`);
  assert.ok(A.line > B.line + 8, `linia obrony ${msg}`);
  // Szerokość na 3 ziarnach to los ziaren (po rzucie wolnym blisko bramki, Dec 16, 2026: z piłką 4,7 m zamiast 5 m):
  // te same progi na średniej ze 100 ziaren w tests/mecz2d-wskazniki.test.mjs.
});
