// Krok M2 (docs/plan-krok-m2.md): piłka na ziemi (src/engine/actions/ball.js) i pojedynek 1 na 1
// (src/engine/actions/duel.js). Testy z planu: mocny obrońca wygrywa z słabym dryblerem częściej niż odwrotnie, równi
// około połowy, wolniejszy obrońca częściej trzyma dystans, szybki napastnik częściej mija szybkością, piłka daleko od
// nogi daje więcej udanych odbiorów, wejście z tyłu, wślizg i agresja dają więcej fauli, zmęczony obrońca przegrywa
// częściej, stabilne odsetki, powtarzalność, zasady ruchu z M1 w pojedynku, brak NaN, odsetki blisko celów [SZAC].
// Gra bez zmian: ball.js i duel.js nie są używane w meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT } from '../src/engine/actions/config.js';
import {
  ballParams, createBall, touchBall, stepBall, ballPosAt, stopDistance, stopTime, speedForStop, rollTime, ballOut,
} from '../src/engine/actions/ball.js';
import {
  runDuel, tackleChance, foulChance, dribbleChance, injuryRiskMul, duelAttr,
} from '../src/engine/actions/duel.js';
import { wrapAngle } from '../src/engine/actions/motion.js';

const DT = ACT.step;
const DU = ACT.duel;
const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI'.split(' ');
const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });

/** Seria n pojedynków (ziarna s0 ... s0 + n - 1), zbiorcze liczby. */
function series(att, def, n = 1000, s0 = 1, opts = {}) {
  const c = { miniecie: 0, odbior: 0, faul: 0, aut: 0, pole: 0, czas: 0 };
  const tackles = [];
  let dj = 0; let de = 0; let pace = 0;
  for (let i = 0; i < n; i++) {
    const r = runDuel(att, def, { ...opts, record: false }, s0 + i);
    c[r.outcome]++;
    tackles.push(...r.stats.tackles);
    dj += r.stats.defDecisions.jockey; de += r.stats.defDecisions.engage;
    if (r.outcome === 'miniecie' && r.stats.beatBy === 'pace') pace++;
  }
  const decided = c.miniecie + c.odbior + c.faul + c.aut;
  const fouls = tackles.filter((t) => t.foul).length;
  const noFoul = tackles.filter((t) => !t.foul);
  return {
    c, n, tackles,
    drib: c.miniecie / decided, // udany drybling: minięcie wśród rozstrzygniętych pojedynków
    won: c.odbior / n,
    foulPerTackle: fouls / tackles.length,
    tackleWin: noFoul.filter((t) => t.win).length / noFoul.length,
    jockShare: dj / (dj + de),
    pace: pace / n,
  };
}
const rate = (list, f) => list.filter(f).length / list.length;

// ---- Piłka ----

test('piłka: toczenie hamuje do zatrzymania, droga zgodna z wzorem, wynik niezależny od podziału kroku', () => {
  const p = ballParams();
  const b0 = touchBall(createBall(30, 34), 0, 10);
  let b = { ...b0 };
  let t = 0;
  let prevV = 10;
  while (Math.hypot(b.vx, b.vy) > 0 && t < 30) {
    b = stepBall(b, DT, p);
    t += DT;
    const v = Math.hypot(b.vx, b.vy);
    assert.ok(v <= prevV + 1e-12, 'prędkość piłki nie rośnie');
    prevV = v;
  }
  assert.ok(t < 30, 'piłka się zatrzymała');
  const d = b.x - 30;
  assert.ok(Math.abs(d - stopDistance(10, p)) < 1e-9, 'droga = stopDistance');
  assert.ok(d > 25 && d < 45, `piłka 10 m/s toczy się ok. 33 m (${d.toFixed(1)})`);
  // Krok 0,05 s daje ten sam punkt (wzór dokładny).
  let c = { ...b0 };
  for (let i = 0; i < 400; i++) c = stepBall(c, 0.05, p);
  assert.ok(Math.abs(c.x - b.x) < 1e-9 && Math.abs(c.y - b.y) < 1e-9);
  const q = ballPosAt(b0, 1.3, p);
  let e = { ...b0 };
  for (let i = 0; i < 13; i++) e = stepBall(e, 0.1, p);
  assert.ok(Math.abs(q.x - e.x) < 1e-9, 'ballPosAt = kroki');
  assert.ok(Math.abs(ballPosAt(b0, stopTime(10, p) + 5, p).x - b.x) < 1e-9, 'po zatrzymaniu piłka stoi');
});

test('piłka: deszcz i dobra murawa dłużej, śnieg i słaba murawa krócej; odwrotności i zabezpieczenia', () => {
  const dry = stopDistance(10, ballParams());
  assert.ok(stopDistance(10, ballParams({ weather: 'deszcz' })) > dry);
  assert.ok(stopDistance(10, ballParams({ weather: 'snieg' })) < dry);
  assert.ok(stopDistance(10, ballParams({ pitch: 'good' })) > dry);
  assert.ok(stopDistance(10, ballParams({ pitch: 'poor' })) < dry);
  assert.equal(stopDistance(10, ballParams({ weather: 'nieznana', pitch: 'xyz' })), dry);
  const p = ballParams();
  for (const d of [0.5, 5, 20, 60]) {
    const v = speedForStop(d, p);
    assert.ok(Math.abs(stopDistance(v, p) - d) < 1e-6, `speedForStop(${d})`);
    const half = rollTime(v, d / 2, p);
    assert.ok(half > 0 && half < stopTime(v, p));
    assert.ok(Math.abs(ballPosAt(touchBall(createBall(0, 0), 0, v), half, p).x - d / 2) < 1e-6, `rollTime(${d / 2})`);
  }
  assert.equal(rollTime(2, 1000, p), Infinity);
  const t = touchBall(createBall(10, 10), NaN, 1e9);
  assert.equal(Math.hypot(t.vx, t.vy), ACT.ball.maxSpeed);
  assert.equal(t.vy, 0);
  const z = stepBall({ x: NaN, y: 5, vx: Infinity, vy: 0, owner: null }, 0.2, p);
  assert.ok([z.x, z.y, z.vx, z.vy].every(Number.isFinite));
  assert.ok(ballOut({ x: -0.1, y: 30 }) && ballOut({ x: 50, y: 68.1 }) && !ballOut({ x: 105, y: 0 }));
});

// ---- Wzory rozstrzygnięć ----

test('wzory: szansa odbioru, faulu i zwodu reagują we właściwą stronę', () => {
  const base = pl();
  const g = { sep: 0.3, behind: 0, slide: false, speed: 5, shield: false, read: false };
  const p0 = tackleChance(base, base, g);
  assert.ok(tackleChance(pl({ ODB: 18 }), base, g) > p0, 'wyższy ODB');
  assert.ok(tackleChance(base, pl({ DRY: 18 }), g) < p0, 'wyższy DRY prowadzącego');
  assert.ok(tackleChance(base, base, { ...g, sep: 1.5 }) > p0, 'piłka daleko od nogi');
  assert.ok(tackleChance(base, base, { ...g, behind: 1 }) < p0, 'z tyłu trudniej');
  assert.ok(tackleChance(base, base, { ...g, shield: true }) < p0, 'osłona');
  assert.ok(tackleChance(base, base, { ...g, read: true }) > p0, 'przejrzany zwód');
  assert.ok(tackleChance(pl({}, { fatigue: 1, cond: 50 }), base, g) < p0, 'zmęczony obrońca');
  const f0 = foulChance(base, g);
  assert.ok(foulChance(base, { ...g, behind: 1 }) > f0, 'z tyłu');
  assert.ok(foulChance(base, { ...g, slide: true }) > f0, 'wślizg');
  assert.ok(foulChance(pl({ AGR: 18 }), g) > f0 && foulChance(pl({ AGR: 3 }), g) < f0, 'agresja');
  assert.ok(foulChance(pl({}, { fatigue: 0.9 }), g) > f0, 'zmęczenie');
  assert.ok(dribbleChance(pl({ DRY: 18 }), base, { set: 0.5, rush: 0.5 }) > dribbleChance(base, base, { set: 0.5, rush: 0.5 }));
  assert.ok(dribbleChance(base, base, { set: 0, rush: 1 }) > dribbleChance(base, base, { set: 1, rush: 0 }), 'wbiegający łatwiej zmylić');
  assert.equal(duelAttr(pl(), 'ODB'), 10);
  assert.equal(duelAttr(pl({}, { fatigue: 1, cond: 60 }), 'ODB'), 10 - DU.efFat - DU.efCond * 25);
  assert.equal(duelAttr({ attr: { ODB: 1 }, fatigue: 1, cond: 0 }, 'ODB'), DU.efMin);
});

test('ryzyko urazu: mnożnik od zmęczenia chwilowego tylko powyżej progu, tylko zapis', () => {
  assert.equal(injuryRiskMul(0), 1);
  assert.equal(injuryRiskMul(DU.riskF0), 1);
  assert.ok(Math.abs(injuryRiskMul(1) - (1 + DU.riskK * (1 - DU.riskF0) ** 2)) < 1e-12);
  assert.equal(injuryRiskMul(NaN), 1);
  const r = runDuel(pl(), pl({}, { fatigue: 0.9 }), { record: false }, 5);
  for (const [, who, kind, mul] of r.stats.risk) {
    assert.ok(who === 'att' || who === 'def');
    assert.ok(kind === 'sprint' || kind === 'wslizg');
    assert.ok(mul >= 1);
  }
});

// ---- Pojedynki: siła, szybkość, technika, faule, zmęczenie ----

test('ODB 18 na DRY 8 wygrywa wyraźnie częściej niż odwrotnie; równi około połowy na połowę', () => {
  const strongDef = series(pl({ DRY: 8 }), pl({ ODB: 18 }));
  const strongAtt = series(pl({ DRY: 18 }), pl({ ODB: 8 }));
  const eq = series(pl(), pl());
  assert.ok(strongDef.won > strongAtt.won + 0.2, `odbiór ${strongDef.won} wobec ${strongAtt.won}`);
  assert.ok(strongAtt.drib > strongDef.drib + 0.3, `drybling ${strongAtt.drib} wobec ${strongDef.drib}`);
  assert.ok(eq.drib > 0.4 && eq.drib < 0.6, `równi: ${eq.drib}`);
});

test('wolniejszy obrońca częściej trzyma dystans; szybki napastnik częściej mija szybkością', () => {
  const slowDef = series(pl(), pl({ SZY: 6 }));
  const fastDef = series(pl(), pl({ SZY: 16 }));
  assert.ok(slowDef.jockShare > fastDef.jockShare + 0.05, `dystans ${slowDef.jockShare} wobec ${fastDef.jockShare}`);
  // Para z wyraźną różnicą szybkości (SZY 18 i SZY 8 na obrońcę SZY 7), dwa zakresy ziaren (przegląd QA M2, S2).
  for (const s0 of [1, 300001]) {
    const fastAtt = series(pl({ SZY: 18 }), pl({ SZY: 7 }), 1000, s0);
    const slowAtt = series(pl({ SZY: 8 }), pl({ SZY: 7 }), 1000, s0);
    assert.ok(fastAtt.pace >= 0.05, `minięcia szybkością SZY 18 (ziarna od ${s0}): ${fastAtt.pace}`);
    assert.ok(fastAtt.pace > slowAtt.pace * 1.5, `minięcia szybkością ${fastAtt.pace} wobec ${slowAtt.pace} (ziarna od ${s0})`);
  }
});

test('piłka daleko od nogi (szybkie prowadzenie, słaba technika) daje więcej udanych odbiorów', () => {
  const weak = series(pl({ SZY: 16, TEC: 4 }), pl());
  const good = series(pl({ SZY: 16, TEC: 16 }), pl());
  assert.ok(weak.tackleWin > good.tackleWin + 0.05, `udane odbiory ${weak.tackleWin} wobec ${good.tackleWin}`);
  const all = [...weak.tackles, ...good.tackles].filter((t) => !t.foul);
  const far = rate(all.filter((t) => t.sep > 1), (t) => t.win);
  const near = rate(all.filter((t) => t.sep < 0.4), (t) => t.win);
  assert.ok(far > near + 0.05, `piłka daleko ${far} wobec przy nodze ${near}`);
});

test('wejście z tyłu i wślizg dają więcej fauli; agresywny obrońca fauluje częściej', () => {
  const eq = series(pl(), pl(), 2000);
  const T = eq.tackles;
  const behind = rate(T.filter((t) => t.behind > 0.66), (t) => t.foul);
  const front = rate(T.filter((t) => t.behind < 0.34), (t) => t.foul);
  const slide = rate(T.filter((t) => t.slide), (t) => t.foul);
  const stand = rate(T.filter((t) => !t.slide), (t) => t.foul);
  assert.ok(behind > front * 1.3, `z tyłu ${behind} wobec z przodu ${front}`);
  assert.ok(slide > stand * 1.3, `wślizg ${slide} wobec blok ${stand}`);
  const agr = series(pl(), pl({ AGR: 18 }));
  const calm = series(pl(), pl({ AGR: 4 }));
  assert.ok(agr.foulPerTackle > calm.foulPerTackle * 2, `AGR 18 ${agr.foulPerTackle} wobec AGR 4 ${calm.foulPerTackle}`);
});

test('zmęczony obrońca przegrywa częściej niż świeży', () => {
  const fresh = series(pl(), pl());
  const tired = series(pl(), pl({}, { fatigue: 0.8, cond: 60 }));
  assert.ok(tired.drib > fresh.drib + 0.1, `drybling na zmęczonego ${tired.drib} wobec ${fresh.drib}`);
  assert.ok(tired.won < fresh.won, 'zmęczony rzadziej odbiera');
});

test('1000 pojedynków daje stabilne odsetki (dwie serie ziaren w granicach kilku punktów)', () => {
  const a = series(pl(), pl(), 1000, 1);
  const b = series(pl(), pl(), 1000, 500001);
  assert.ok(Math.abs(a.drib - b.drib) < 0.05, `drybling ${a.drib} i ${b.drib}`);
  assert.ok(Math.abs(a.won - b.won) < 0.05, `odbiór ${a.won} i ${b.won}`);
  assert.ok(Math.abs(a.foulPerTackle - b.foulPerTackle) < 0.04, `faule ${a.foulPerTackle} i ${b.foulPerTackle}`);
});

test('odsetki blisko celów [SZAC]: udany drybling równych 45-55 %, faul w 10-15 % prób odbioru', () => {
  const eq = series(pl(), pl(), 1000, 1);
  assert.ok(eq.drib >= 0.45 && eq.drib <= 0.55, `drybling ${eq.drib}`);
  assert.ok(eq.foulPerTackle >= 0.10 && eq.foulPerTackle <= 0.15, `faule ${eq.foulPerTackle}`);
});

// ---- Powtarzalność, format, zasady ruchu, brzegowe wejścia ----

test('powtarzalność: to samo ziarno daje ten sam przebieg; klatki nie wpływają na wynik', () => {
  const a = runDuel(pl({ DRY: 14 }), pl({ ODB: 12 }), {}, 'mecz:42');
  const b = runDuel(pl({ DRY: 14 }), pl({ ODB: 12 }), {}, 'mecz:42');
  assert.deepEqual(a, b);
  const c = runDuel(pl({ DRY: 14 }), pl({ ODB: 12 }), { record: false }, 'mecz:42');
  assert.equal(c.outcome, a.outcome);
  assert.deepEqual(c.events, a.events);
  assert.deepEqual(c.stats, { ...a.stats, touches: c.stats.touches });
  const outs = new Set();
  for (let s = 1; s <= 40; s++) outs.add(runDuel(pl(), pl(), { record: false }, s).outcome);
  assert.ok(outs.size >= 3, 'różne ziarna dają różne wyniki');
});

test('format do podglądu: klatki co 0,2 s, tyle samo dla obu zawodników i piłki, zdarzenia z listy typów', () => {
  const types = new Set(['odbior', 'wybicie', 'miniecie', 'faul', 'doskok', 'dystans', 'drybling', 'aut', 'pole', 'czas']);
  for (let s = 1; s <= 30; s++) {
    const r = runDuel(pl(), pl(), {}, s);
    const n = r.frames.att.length;
    assert.equal(r.frames.def.length, n);
    assert.equal(r.ball.length, n);
    for (let i = 0; i < n; i++) {
      const t = Math.round(i * DT * 100) / 100;
      assert.equal(r.frames.att[i][0], t);
      assert.equal(r.frames.def[i][0], t);
      assert.equal(r.ball[i][0], t);
      assert.equal(r.frames.att[i].length, 5);
      assert.ok(r.frames.att[i].every(Number.isFinite) && r.frames.def[i].every(Number.isFinite) && r.ball[i].every(Number.isFinite));
    }
    for (const e of r.events) {
      assert.ok(types.has(e[1]), e[1]);
      assert.equal(typeof e[2], 'string');
    }
    assert.ok(['miniecie', 'odbior', 'faul', 'aut', 'pole', 'czas'].includes(r.outcome));
  }
});

test('ruch w pojedynku nie łamie zasad z M1 (prędkość, przyspieszenie, hamowanie, skręt, obrót ciała)', () => {
  const pairs = [[pl(), pl()], [pl({ SZY: 18, ZWI: 18 }), pl({ SZY: 5, ZWI: 4 })], [pl({ SZY: 3 }), pl({ SZY: 20 }, { fatigue: 0.9 })]];
  let checked = 0;
  for (const [att, def] of pairs) {
    for (let s = 1; s <= 60; s++) {
      const prev = new Map();
      runDuel(att, def, { record: false, probe: (t, A, D) => {
        for (const P of [A, D]) {
          const st = P.st;
          const p = P.par;
          const v = Math.hypot(st.vx, st.vy);
          assert.ok(v <= p.vSprint + 1e-9, `prędkość ${v} > sprint ${p.vSprint}`);
          const q = prev.get(P);
          if (q) {
            const dv = v - q.v;
            assert.ok(dv <= p.aMax * DT + 1e-9, `przyspieszenie ${dv / DT}`);
            assert.ok(-dv <= p.decel * DT + 1e-9, `hamowanie ${-dv / DT}`);
            if (q.v > ACT.move.vStill && v > ACT.move.vStill) {
              const turn = Math.abs(wrapAngle(Math.atan2(st.vy, st.vx) - Math.atan2(q.vy, q.vx)));
              const lim = p.omega0 / (1 + q.v / p.vRef) * DT;
              assert.ok(turn <= lim + 1e-9, `skręt ${turn} > ${lim}`);
            }
            assert.ok(Math.abs(wrapAngle(st.face - q.face)) <= p.omega0 * DT + 1e-9, 'obrót ciała');
            const dx = st.x - q.x; const dy = st.y - q.y;
            assert.ok(Math.hypot(dx, dy) <= (v + q.v) / 2 * DT + 1e-9, 'droga ze średniej prędkości');
            checked++;
          }
          prev.set(P, { v, vx: st.vx, vy: st.vy, face: st.face, x: st.x, y: st.y });
        }
      } }, s);
    }
  }
  assert.ok(checked > 1000);
});

test('brak NaN przy skrajnych i błędnych danych', () => {
  const ones = pl({}, {}, 1);
  const twenties = pl({}, {}, 20);
  const broken = { attr: { ODB: NaN, DRY: Infinity, SZY: -5, TEC: 'x', AGR: 99 }, cond: NaN, fatigue: 7, x: NaN, y: 1e9, face: NaN, v: 1e9 };
  const cases = [[ones, twenties], [twenties, ones], [ones, ones], [broken, broken], [{}, null], [pl({}, { cond: 0, fatigue: 1 }), pl({}, { cond: 0, fatigue: 1 })]];
  for (const [att, def] of cases) {
    for (const opts of [{}, { weather: 'snieg', pitch: 'poor' }, { maxT: NaN }, { maxT: -3 }, { weather: { type: 'deszcz' }, pitch: 1e6 }]) {
      for (const seed of [1, 'x', NaN]) {
        const r = runDuel(att, def, opts, seed);
        for (const f of [...r.frames.att, ...r.frames.def, ...r.ball]) assert.ok(f.every(Number.isFinite), JSON.stringify(f));
        assert.ok(['miniecie', 'odbior', 'faul', 'aut', 'pole', 'czas'].includes(r.outcome));
        for (const t of r.stats.tackles) assert.ok(Number.isFinite(t.pW) && Number.isFinite(t.pF));
      }
    }
  }
  const g = { sep: NaN, behind: NaN, slide: false, speed: NaN };
  assert.ok(Number.isFinite(tackleChance(broken, broken, g)));
  assert.ok(Number.isFinite(foulChance(broken, g)));
  assert.ok(Number.isFinite(dribbleChance(broken, broken, { set: NaN, rush: NaN })));
});

// ---- Poprawki po przeglądach znawcy z trenerem i sędziego (docs/przeglad-znawca-m2.md, docs/przeglad-sedzia-m2.md) ----

test('faul: rekord próby ma komplet pól dla sędziego (krok D), bez NaN', () => {
  const kinds = new Set(['tackle_stand', 'slide', 'from_behind', 'hold_push', 'block']);
  const num = ['t', 'tackleIndex', 'behind', 'sep', 'pW', 'pF', 'vDef', 'vAtt', 'closing', 'fatDef', 'agrDef', 'goalDist', 'goalAngle'];
  const bool = ['slide', 'ballPlayable', 'touchedBallFirst', 'oneOnOne', 'attCtl', 'advantagePossible', 'foul', 'win', 'clean'];
  let fouls = 0;
  for (const [att, def] of [[pl(), pl()], [pl(), pl({ AGR: 18 })], [pl({ SZY: 18 }), pl({ SZY: 7 }, { fatigue: 0.8, cond: 60 })]]) {
    for (let s = 1; s <= 300; s++) {
      const r = runDuel(att, def, { record: false }, s);
      assert.equal(r.stats.fouls.length, r.stats.foulN);
      if (r.outcome === 'faul') assert.equal(r.stats.fouls.length, 1);
      for (const f of r.stats.fouls) {
        fouls++;
        assert.ok(kinds.has(f.kind), f.kind);
        for (const k of num) assert.ok(Number.isFinite(f[k]), `${k}: ${f[k]}`);
        for (const k of bool) assert.equal(typeof f[k], 'boolean', k);
        assert.equal(f.touchedBallFirst, false);
        assert.equal(f.foul, true);
        assert.ok(f.att.length === 2 && f.def.length === 2 && [...f.att, ...f.def].every(Number.isFinite));
        assert.equal(f.kind === 'slide', f.slide);
      }
      for (const b of r.stats.blocks) assert.ok(b.kind === 'block' && b.foul === false);
    }
  }
  assert.ok(fouls > 50);
});

test('wypuszczenie piłki i wyścig tylko przy wyraźnej przewadze szybkości; SZY 18 na wolnego mija szybkością w ok. 8-15 %', () => {
  let knocksEq = 0;
  for (let s = 1; s <= 300; s++) knocksEq += runDuel(pl(), pl(), { record: false }, s).stats.knocks;
  assert.equal(knocksEq, 0, 'równi: bez wypuszczenia');
  const fast = series(pl({ SZY: 18, DRY: 13, ZWI: 13 }), pl({ SZY: 7, ODB: 13, SIL: 14 }));
  assert.ok(fast.pace >= 0.05 && fast.pace <= 0.2, `minięcia szybkością ${fast.pace} (cel 8-15 % [SZAC])`);
});

test('wślizg jako ostateczność: poniżej 30 % prób odbioru w parach z przeglądu', () => {
  const pairs = [[pl(), pl()], [pl({ DRY: 8 }), pl({ ODB: 18 })], [pl({ DRY: 18 }), pl({ ODB: 8 })],
    [pl({ SZY: 18, DRY: 13, ZWI: 13 }), pl({ SZY: 7, ODB: 13, SIL: 14 })], [pl(), pl({}, { fatigue: 0.8, cond: 60 })],
    [pl(), pl({ AGR: 18 })], [pl(), pl({ AGR: 4 })]];
  for (const [att, def] of pairs) {
    const r = series(att, def, 500);
    const slide = rate(r.tackles, (t) => t.slide);
    assert.ok(slide < 0.3, `wślizg ${slide}`);
  }
});

test('rozważny obrońca (DEC, UST) rzadziej wchodzi od tyłu', () => {
  const careful = series(pl(), pl({ DEC: 18, UST: 18 }), 1000);
  const rash = series(pl(), pl({ DEC: 3, UST: 3 }), 1000);
  const b1 = rate(careful.tackles, (t) => t.behind > 0.66);
  const b2 = rate(rash.tackles, (t) => t.behind > 0.66);
  assert.ok(b1 < b2, `od tyłu: rozważny ${b1} wobec ${b2}`);
});

test('zmęczenie nie liczone dwa razy: SZY bez kary w atrybucie efektywnym (szybkość obniża ruch M1)', () => {
  const tired = pl({}, { fatigue: 1, cond: 50 });
  assert.equal(duelAttr(tired, 'SZY'), 10);
  assert.ok(duelAttr(tired, 'ODB') < 10);
});

test('płynność: odsetek wślizgów i dystansu zmienia się z SZY obu zawodników bez skoków (SZY 8-14)', () => {
  const rows = [];
  for (let v = 8; v <= 14; v++) {
    const r = series(pl({ SZY: v }), pl({ SZY: v }), 600);
    rows.push({ v, slide: rate(r.tackles, (t) => t.slide), jock: r.jockShare });
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]; const b = rows[i];
    assert.ok(Math.abs(a.slide - b.slide) < 0.05, `wślizg SZY ${a.v} -> ${b.v}: ${a.slide} -> ${b.slide}`);
    assert.ok(Math.abs(a.jock - b.jock) < 0.05, `dystans SZY ${a.v} -> ${b.v}: ${a.jock} -> ${b.jock}`);
  }
});

// ---- Poprawki po przeglądzie QA (docs/przeglad-qa-m2.md) ----

/** Odsetki do testów płynności: wypuszczenia (pojedynki z wypuszczeniem), minięcia szybkością, minięcia. */
function smoothRow(att, def, n) {
  let knock = 0; let pace = 0; let beat = 0; let decided = 0; let won = 0; let tk = 0;
  for (let s = 1; s <= n; s++) {
    const r = runDuel(att, def, { record: false }, s);
    if (r.stats.knocks > 0) knock++;
    if (r.outcome === 'miniecie') { beat++; if (r.stats.beatBy === 'pace') pace++; }
    if (['miniecie', 'odbior', 'faul', 'aut'].includes(r.outcome)) decided++;
    for (const t of r.stats.tackles) if (!t.foul) { tk++; if (t.win) won++; }
  }
  return { knock: knock / n, pace: pace / n, beat: beat / decided, won: won / tk };
}
function assertSmooth(rows, keys, label) {
  for (let i = 1; i < rows.length; i++) {
    for (const k of keys) {
      const a = rows[i - 1]; const b = rows[i];
      assert.ok(Math.abs(a[k] - b[k]) < 0.05, `${label} ${a.v} -> ${b.v}, ${k}: ${a[k].toFixed(3)} -> ${b[k].toFixed(3)}`);
    }
  }
}

test('płynność wypuszczenia: SZY obrońcy 6-9 przy napastniku SZY 18 i kondycja obrońcy 55-70 bez skoków', () => {
  const bySzy = [];
  for (let v = 6; v <= 9; v++) bySzy.push({ v, ...smoothRow(pl({ SZY: 18 }), pl({ SZY: v }), 1500) });
  assertSmooth(bySzy, ['knock', 'pace', 'beat'], 'SZY obrońcy');
  const byCond = [];
  for (let c = 55; c <= 70; c++) byCond.push({ v: c, ...smoothRow(pl({ SZY: 18 }), pl({}, { cond: c }), 1000) });
  assertSmooth(byCond, ['knock', 'pace', 'beat'], 'kondycja obrońcy');
});

test('płynność: SZY napastnika 8-18 przy obrońcy 10 (minięcia, udane odbiory, wypuszczenia) bez skoków', () => {
  const rows = [];
  for (let v = 8; v <= 18; v++) rows.push({ v, ...smoothRow(pl({ SZY: v }), pl(), 1500) });
  assertSmooth(rows, ['beat', 'won', 'knock'], 'SZY napastnika');
});

test('fizyka luźnej piłki bez losowania: tor po kopnięciu = ballPosAt od stanu w chwili kopnięcia', () => {
  const p = ballParams();
  let checked = 0;
  for (const [att, def] of [[pl(), pl()], [pl({ SZY: 18 }), pl({ SZY: 7 })]]) {
    for (let s = 1; s <= 200; s++) {
      const r = runDuel(att, def, {}, s);
      for (const k of r.stats.loose) {
        // Klatki do najbliższego zdarzenia po kopnięciu (przejęcie, blok, aut) albo końca pojedynku.
        const next = r.events.find((e) => e[0] > k.t + 1e-9);
        const tEnd = next ? next[0] : r.stats.endT;
        for (const f of r.ball) {
          if (f[0] <= k.t + 1e-9 || f[0] >= tEnd - 1e-9) continue;
          const q = ballPosAt(k, f[0] - k.t, p);
          assert.ok(Math.abs(q.x - f[1]) < 0.011 && Math.abs(q.y - f[2]) < 0.011, `ziarno ${s}, t ${f[0]}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 100, `sprawdzonych klatek ${checked}`);
});

test('agresja wpływa na decyzję obrońcy (bez składnika uAgr agresywny doskakuje rzadziej)', () => {
  const share = () => {
    const r = series(pl(), pl({ AGR: 18 }), 800);
    return 1 - r.jockShare;
  };
  const withAgr = share();
  const keep = DU.uAgr;
  DU.uAgr = 0;
  let without;
  try { without = share(); } finally { DU.uAgr = keep; }
  assert.ok(withAgr > without + 0.02, `doskok AGR 18: ${withAgr} wobec ${without} bez uAgr`);
});

test('ostrożność przy wejściu od tyłu: bez kary behindCare rozważny obrońca wchodzi od tyłu częściej', () => {
  const behindShare = () => rate(series(pl({ SZY: 14 }), pl({ DEC: 18, UST: 18 }), 1500).tackles, (t) => t.behind > 0.66);
  const withCare = behindShare();
  const keep = DU.uBehindCare;
  DU.uBehindCare = 0;
  let without;
  try { without = behindShare(); } finally { DU.uBehindCare = keep; }
  assert.ok(withCare < without, `od tyłu: ${withCare} wobec ${without} bez kary`);
});

test('rodzaj faulu i próby from_behind występuje', () => {
  const r = series(pl({ SZY: 14 }), pl({ AGR: 14 }), 2000);
  assert.ok(r.tackles.some((t) => t.kind === 'from_behind'), 'próba from_behind');
  assert.ok(r.tackles.some((t) => t.kind === 'from_behind' && t.foul), 'faul from_behind');
});

test('dobieg przy record: true nie zmienia wyniku, zdarzeń ani statystyk (także dotknięć)', () => {
  for (let s = 1; s <= 40; s++) {
    const a = runDuel(pl({ SZY: 15 }), pl({ AGR: 13 }), { record: true }, s);
    const b = runDuel(pl({ SZY: 15 }), pl({ AGR: 13 }), { record: false }, s);
    assert.equal(a.outcome, b.outcome);
    assert.deepEqual(a.events, b.events);
    assert.deepEqual(a.stats, b.stats);
  }
});

test('wynik zgodny z ostatnim zdarzeniem (miniecie, odbior, faul, aut, pole, czas)', () => {
  const seen = new Set();
  for (const [att, def] of [[pl(), pl()], [pl({ SZY: 18 }), pl({ SZY: 7 })], [pl({ DRY: 18 }), pl({ AGR: 18 })]]) {
    for (let s = 1; s <= 300; s++) {
      const r = runDuel(att, def, { record: false }, s);
      const last = r.events[r.events.length - 1];
      assert.equal(last[1], r.outcome, `ziarno ${s}: ostatnie zdarzenie ${last[1]}, wynik ${r.outcome}`);
      seen.add(r.outcome);
    }
  }
  for (const k of ['miniecie', 'odbior', 'faul', 'pole']) assert.ok(seen.has(k), k);
});
