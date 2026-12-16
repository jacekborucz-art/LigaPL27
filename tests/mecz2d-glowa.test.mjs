// Gra w powietrzu w meczu 2D (krok 2 planu, src/engine/match2d/aerial.js, ACT.match2d.glowa i gl): pojedynek główkowy,
// bramkarz przy dośrodkowaniu, strzały głową. Testy na wielu ziarnach (odsetki), nie na wyniku jednego ziarna.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { headReach, aerialScore, aerialDuel, aerialWinP, goalSide, gkCrossGo, gkCatchP, gkStaySpot } from '../src/engine/match2d/aerial.js';
import { goalOf } from '../src/engine/actions/goal.js';
import { createState } from '../src/engine/actions/motion.js';
import { PITCH } from '../src/engine/actions/pitch.js';
import { ACT } from '../src/engine/actions/config.js';
import { Rng } from '../src/core/rng.js';

const GL = ACT.match2d.gl;
const base = { GLO: 10, SKO: 10, SIL: 10, UST: 10, RUC: 10, WYJ: 10, DEC: 10, CHW: 10 };
const pl = (attr = {}, gk = false, x = 0, y = 0, face = 0) => ({ attr: { ...base, ...attr }, cond: 100, gk, st: createState(x, y, face) });

/** Odsetek wygranych zawodnika a z rywalem b w 200 pojedynkach (ziarna 1-200, losowe sytuacje dla obu stron). */
function winRate(a, b) {
  let w = 0;
  for (let s = 1; s <= 200; s++) {
    const r = new Rng(s);
    // Sytuacja losowana symetrycznie: kto pierwszy przy piłce, czy atakuje, czy obrońca ustawiony i czy atakujący w biegu.
    const lead = r.next() * GL.duelT; const aFirst = r.next() < 0.5; const aAtt = r.next() < 0.5;
    const pos = r.next() < 0.5; const run = r.next() < 0.5;
    const sa = { lead: aFirst ? lead : 0, pos, run }; const sb = { lead: aFirst ? 0 : lead, pos, run };
    const D = aerialDuel(r, a, aAtt ? 'att' : 'def', sa, b, aAtt ? 'def' : 'att', sb);
    if (D.win === a) w++;
  }
  return w / 200;
}

test('głowa: wyższy (skoczniejszy, lepszy głową) wygrywa wyraźnie więcej pojedynków niż równy rywal (200 ziaren)', () => {
  const tall = pl({ GLO: 16, SKO: 17, SIL: 14 });
  const even = winRate(pl(), pl());
  const t = winRate(tall, pl());
  assert.ok(even > 0.4 && even < 0.6, `równi ${even}`);
  assert.ok(t >= 0.65, `wyższy ${t}`);
  assert.ok(t - even >= 0.15, `wyższy ${t}, równi ${even}`);
});

test('głowa: silniejszy wygrywa więcej pojedynków niż równy rywal (200 ziaren)', () => {
  const even = winRate(pl(), pl());
  const s = winRate(pl({ SIL: 18 }), pl());
  assert.ok(s > even + 0.05 && s > 0.55, `silniejszy ${s}, równi ${even}`);
});

test('głowa: zasięg głowy rośnie ze skocznością, przewaga czasu i ustawienie obrońcy pomagają', () => {
  assert.ok(headReach(pl({ SKO: 18 })) > headReach(pl()) && headReach(pl()) > headReach(pl({ SKO: 4 })));
  const p = pl();
  assert.ok(aerialScore(p, 'att', { lead: 0.1 }) > aerialScore(p, 'att', { lead: 0 }));
  assert.ok(aerialScore(p, 'def', { pos: true }) > aerialScore(p, 'def', { pos: false }));
  assert.ok(Math.abs(aerialWinP(12, 12) - 0.5) < 1e-12 && aerialWinP(15, 10) > 0.7);
  const own = goalOf('left');
  assert.equal(goalSide(pl({}, false, 4, 34, 0), 8, 34, own), true); // przed piłką, przodem do niej
  assert.equal(goalSide(pl({}, false, 4, 34, Math.PI), 8, 34, own), false); // plecami do piłki
  assert.equal(goalSide(pl({}, false, 12, 34, Math.PI), 8, 34, own), false); // za piłką
});

test('bramkarz: wychodzi do wysokiej piłki blisko bramki, zostaje przy dalekiej, wysokiej ponad zasięg i spóźnionej', () => {
  const g = goalOf('left');
  const k = (x, y, tt, z = 2.4) => ({ t: tt, x, y, z });
  assert.equal(gkCrossGo(k(5, 36, 0.8), 1.2, 1, 0, g), true);
  assert.equal(gkCrossGo(k(12, 34, 0.8), 1.2, 1, 0, g), false); // ponad gkLine od linii
  assert.equal(gkCrossGo(k(5, 34, 0.8, 3.4), 1.2, 1, 0, g), false); // za wysoko
  assert.equal(gkCrossGo(k(5, 34, 1.1), 1.2, 1, 0, g), false); // nie zdąży z zapasem
  assert.equal(gkCrossGo(k(5, 34, 0.98), 1.2, 1, 0, g), true);
  assert.equal(gkCrossGo(k(5, 34, 0.98), 1.2, GL.crowdN, 0, g), false); // w tłoku potrzebuje większego zapasu
  assert.equal(gkCrossGo({ t: Infinity, x: 0, y: 0, z: 0 }, 1.2, 0, 0, g), false);
  // Łapie częściej bez tłoku i z lepszym chwytaniem; zostając stoi przed linią w świetle bramki, bliżej strony główki.
  assert.ok(gkCatchP(pl({ CHW: 15 }, true), 0) > gkCatchP(pl({}, true), 0) && gkCatchP(pl({}, true), 0) > gkCatchP(pl({}, true), 3));
  const s = gkStaySpot(g, 6, 40, 2);
  assert.ok(Math.abs(s.x - 2) < 1e-9 && s.y > g.yc && s.y < g.y1, `miejsce ${s.x}, ${s.y}`);
});

// Mecze: Legia - Lech na 8 ziarnach (przy przepływie, domyślnie włączona gra w powietrzu).
const W = generateWorld(7);
const HOME = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const AWAY = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
const runs = [];
for (let s = 1; s <= 8; s++) runs.push(playMatch({ home: HOME, away: AWAY, seed: s, record: s <= 2 }));
const sum = (k) => runs.reduce((a, r) => a + r.stats[0][k] + r.stats[1][k], 0);

test('mecz 2D: bramkarz wychodzi do dośrodkowań i je przejmuje, pojedynki główkowe w polu karnym są', () => {
  assert.ok(sum('gkOut') >= 8, `wyjścia bramkarza ${sum('gkOut')}`);
  assert.ok(sum('gkClaims') >= 8, `przejęte dośrodkowania ${sum('gkClaims')}`);
  assert.equal(runs.reduce((a, r) => a + r.events.filter((e) => e[1] === 'bramkarz').length, 0), sum('gkOut'));
  assert.ok(sum('aerDuels') >= 16 && sum('aerWon') * 2 === sum('aerDuels'), `pojedynki ${sum('aerDuels')}, wygrane ${sum('aerWon')}`);
  const sh = sum('shots'); const hd = sum('headers');
  assert.ok(hd / sh >= 0.08 && hd / sh <= 0.25, `głową ${hd} z ${sh} strzałów`);
});

test('mecz 2D: bez teleportu (zawodnik najwyżej 12 m/s, piłka najwyżej 8 m na krok) przy grze w powietrzu', () => {
  for (const r of runs.slice(0, 2)) {
    const { nf, nFrames, dt } = r.meta;
    const off = new Set(r.teams.flatMap((T, i) => T.players.map((p, j) => (p.off ? i * 11 + j : -1))));
    for (let f = 1; f < nFrames; f++) {
      const o = f * nf; const o0 = (f - 1) * nf;
      if (r.rec[o] - r.rec[o0] < 1e-6) continue; // początek drugiej połowy (ustawienie)
      assert.ok(Math.hypot(r.rec[o + 1] - r.rec[o0 + 1], r.rec[o + 2] - r.rec[o0 + 2]) <= 8, `skok piłki w t=${r.rec[o]}`);
      for (let j = 0; j < 22; j++) {
        if (off.has(j)) continue;
        const d = Math.hypot(r.rec[o + 4 + j * 4] - r.rec[o0 + 4 + j * 4], r.rec[o + 5 + j * 4] - r.rec[o0 + 5 + j * 4]);
        assert.ok(d <= 12 * dt + 0.01, `zawodnik ${r.meta.ids[j]} przesunięty o ${d.toFixed(2)} m w t=${r.rec[o]}`);
      }
    }
  }
});

test('mecz 2D: przepis przy rzucie karnym bez zmian (wszyscy poza polem karnym i co najmniej 9,15 m od punktu)', () => {
  assert.equal(ACT.match2d.penSpot, 11);
  let n = 0;
  for (const r of runs) {
    for (const e of r.setPieces.filter((q) => q.type === 'penalty')) {
      n++;
      const lineX = e.team === 0 ? PITCH.length : 0;
      for (const p of e.others) {
        assert.ok(Math.abs(p[0] - lineX) >= 16.5 - 0.01, `zawodnik w polu karnym ${p}`);
        assert.ok(Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]) >= 9.15 - 0.01, `zawodnik w łuku ${p}`);
      }
    }
  }
  assert.ok(n >= 0);
});

test('mecz 2D: wyłącznik glowa false: bez pojedynków główkowych i wyjść bramkarza z gry w powietrzu', () => {
  const old = ACT.match2d.glowa;
  ACT.match2d.glowa = false;
  try {
    const r = playMatch({ home: HOME, away: AWAY, seed: 3, record: false });
    assert.equal(r.stats[0].aerDuels, undefined);
    assert.equal(r.events.filter((e) => e[1] === 'glowka-pojedynek' || e[1] === 'przedluzenie' || e[1] === 'bramkarz').length, 0);
  } finally {
    ACT.match2d.glowa = old;
  }
});
