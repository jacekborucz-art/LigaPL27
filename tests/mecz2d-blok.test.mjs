// Krok 3 planu silnika 2D: blok strzału z ustawienia ciała obrońcy (setpieces.js bodyBlock, ACT.match2d.bodyBlock,
// decyzja znawcy Dec 16, 2026). Obrońca na torze strzału, przodem do strzelca, blokuje częściej niż obrońca obok toru
// albo odwrócony (odsetek na 200 strzałach z ziaren 1-200); ten sam strzał daje zawsze ten sam wynik (bez losowania);
// strzał wysoko nad ciałem przechodzi. W meczach: zablokowany strzał kończy się rzutem rożnym albo piłka odbija się od
// blokującego i zostaje w grze, bez skoku piłki; zablokowanych strzałów realny odsetek [SZAC]. Ok. 1-2 min [SZAC].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { ACT } from '../src/engine/actions/config.js';
import { goalOf } from '../src/engine/actions/goal.js';
import { ballParams, ballPath } from '../src/engine/actions/ball.js';
import { Rng } from '../src/core/rng.js';
import { bodyBlock } from '../src/engine/match2d/setpieces.js';

const C = ACT.match2d;
const bp = ballParams({});
const g = goalOf('right');
const X0 = 85;
const Y0 = 34;
const man = (y, face) => ({ st: { x: X0 + 6, y, vx: 0, vy: 0, face }, attr: { UST: 10, DEC: 10, ODB: 10 }, cond: 100 });

// Strzał z ziarna: cel w poprzek bramki, nisko, 21-28 m/s (jak strzał z gry).
function shotOf(seed) {
  const rng = new Rng(seed);
  const ty = g.y0 + rng.next() * (g.y1 - g.y0);
  const dir = Math.atan2(ty - Y0, g.x - X0);
  const v = 21 + rng.next() * 7;
  return { dir, path: ballPath(X0, Y0, dir, v, 0.5 + rng.next(), bp) };
}
const rate = (q) => {
  let n = 0;
  for (let s = 1; s <= 200; s++) {
    const sh = shotOf(s);
    if (bodyBlock(sh.path, X0, Y0, sh.dir, [q], C.blockMin, 14)) n++;
  }
  return n / 200;
};

test('blok z ciała: obrońca na torze przodem blokuje częściej niż obok toru i niż odwrócony (200 strzałów)', () => {
  const front = rate(man(Y0, Math.PI));
  const beside = rate(man(Y0 + 2.5, Math.PI));
  const back = rate(man(Y0, 0));
  assert.ok(front >= 0.3, `na torze przodem ${front}`);
  assert.ok(beside <= 0.05, `obok toru ${beside}`);
  assert.ok(front >= beside + 0.25, `na torze ${front}, obok ${beside}`);
  assert.ok(back < front - 0.1, `tyłem ${back}, przodem ${front}`);
});

test('blok z ciała: bez losowania (ten sam strzał, ten sam wynik), strzał nad głową przechodzi', () => {
  for (let s = 1; s <= 20; s++) {
    const sh = shotOf(s);
    const a = bodyBlock(sh.path, X0, Y0, sh.dir, [man(Y0, Math.PI)], C.blockMin, 14);
    const b = bodyBlock(sh.path, X0, Y0, sh.dir, [man(Y0, Math.PI)], C.blockMin, 14);
    assert.deepEqual(a && { tb: a.tb, how: a.how }, b && { tb: b.tb, how: b.how });
  }
  const straight = ballPath(X0, Y0, 0, 24, 0, bp);
  const hit = bodyBlock(straight, X0, Y0, 0, [man(Y0, Math.PI)], C.blockMin, 14);
  assert.ok(hit && hit.how === 'cialo' && hit.face === 'przod', 'strzał prosto w ciało');
  const high = ballPath(X0, Y0, 0, 22, 9, bp);
  assert.equal(bodyBlock(high, X0, Y0, 0, [man(Y0, Math.PI)], C.blockMin, 14), null, 'strzał nad obrońcą');
});

const W = generateWorld(7);
const HOME = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const AWAY = teamFromSquad('Lech', squadOf(W, 'lech'), '433');

test('mecz 2D: zablokowany strzał kończy się rożnym albo odbiciem w grze, bez skoku piłki (30 meczów)', () => {
  let shots = 0; let blocked = 0; let body = 0; let corner = 0;
  for (let s = 1; s <= 30; s++) {
    const rec = s <= 3;
    const r = playMatch({ home: HOME, away: AWAY, seed: s, record: rec });
    shots += r.stats[0].shots + r.stats[1].shots;
    blocked += r.stats[0].blocked + r.stats[1].blocked;
    const E = r.events;
    for (let i = 0; i < E.length; i++) {
      if (E[i][1] !== 'blok' || / Mur: /.test(E[i][2])) continue;
      body++;
      const nx = E[i + 1];
      if (nx && nx[0] === E[i][0] && nx[1] === 'rozny') { corner++; continue; }
      // Piłka w grze: bez przerwy w tej samej chwili (gwizdek, aut, od bramki) zaraz po bloku.
      assert.ok(!nx || nx[0] > E[i][0] || !['aut', 'od-bramki', 'gol'].includes(nx[1]), `po bloku ${nx && nx[1]} (ziarno ${s})`);
      if (!rec) continue;
      const { nf, nFrames } = r.meta;
      for (let f = 1; f < nFrames; f++) {
        const o = f * nf; const o0 = (f - 1) * nf;
        if (r.rec[o] < E[i][0] - 0.5 || r.rec[o] > E[i][0] + 1) continue;
        const d = Math.hypot(r.rec[o + 1] - r.rec[o0 + 1], r.rec[o + 2] - r.rec[o0 + 2]);
        assert.ok(d <= 8, `skok piłki przy bloku ${d.toFixed(1)} m w t=${r.rec[o]} (ziarno ${s})`);
      }
    }
  }
  assert.ok(body >= 30, `bloków z ciała ${body}`);
  assert.ok(corner / body >= 0.15 && corner / body <= 0.7, `rożnych po bloku ${corner} z ${body}`);
  assert.ok(blocked / shots >= 0.15 && blocked / shots <= 0.35, `zablokowanych ${blocked} z ${shots}`);
});
