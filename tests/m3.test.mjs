// Krok M3 (docs/plan-krok-m3.md): lot piłki górą (src/engine/actions/ball.js), podanie, przechwyt i przyjęcie
// (pass.js), gra bez piłki (offball.js) i 2 na 2 (play2v2.js). Testy z planu: lepszy podający celniej i z mniejszą
// liczbą przechwytów, dobre ustawianie się obrońcy daje więcej przechwytów, podanie przez linię obrońcy częściej
// przechwycone niż obok, długie i górą trudniejsze do przyjęcia, słaba technika częściej źle przyjmuje, kto pierwszy
// do piłki ten ją ma (nigdy dwóch naraz), wysoki RUC częściej wolny i z piłką, podaj i biegnij działa, asekuracja
// zwiększa chęć doskoku naciskającego (M2), powtarzalność, brak NaN, zasady ruchu M1 i toczenia M2, płynność wyników
// przy zmianie POD, UST, RUC i SZY o punkt (poniżej 5 p.p.), celność blisko celów [SZAC].
// Gra bez zmian: pass.js, offball.js i play2v2.js nie są używane w meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT } from '../src/engine/actions/config.js';
import {
  ballParams, ballPosAt, ballPath, pathAt, loftForRange, groundSpeedFor, pathTimeAtDist, rollSpeed, rollTime,
  rollDistBetween,
} from '../src/engine/actions/ball.js';
import {
  controlChance, interceptChance, readDelay, planKick, scatterKick, earliestReach, evalPass, pressureOn, visionErrMul,
} from '../src/engine/actions/pass.js';
import { coverQuality, passMoveChance, pitchControl, pickPresser } from '../src/engine/actions/offball.js';
import { runTwoVsTwo } from '../src/engine/actions/play2v2.js';
import { runDuel } from '../src/engine/actions/duel.js';
import { moveParams, createState, timeToReachFrom, wrapAngle } from '../src/engine/actions/motion.js';
import { Rng } from '../src/core/rng.js';

const DT = ACT.step;
const PS = ACT.pass;
const AIR = PS.air;
const KEYS = 'POD DRY WYK ODB TEC UST DEC OPA PRA AGR SZY WYT SIL ZWI WIZ RUC SKO'.split(' ');
const pl = (attr = {}, extra = {}, base = 10) => ({ attr: { ...Object.fromEntries(KEYS.map((k) => [k, base])), ...attr }, ...extra });
const two = (a = {}, b = a) => [pl(a), pl(b)];
const bp = ballParams();
/** Zawodnik do funkcji pass.js i offball.js: { attr, st, par }. */
const actor = (attr, x, y, vx = 0, vy = 0, face = 0) => {
  const st = createState(x, y, face); st.vx = vx; st.vy = vy;
  return { attr: pl(attr).attr, cond: 100, st, par: moveParams(pl(attr).attr) };
};

/** Seria naturalnych akcji 2 na 2: odsetki wyników, podania, przyjęcia, wybiegi, decyzje naciskającego. */
function series(att, def, n, opts = {}, s0 = 1) {
  const c = { strzal: 0, przechwyt: 0, odbior: 0, aut: 0, faul: 0, czas: 0 };
  const passes = [];
  let recv = 0; let bad = 0; let free2 = 0; let off2 = 0; let freeA = 0; let offA = 0; let rec2 = 0; let eng = 0; let jo = 0; let pm = 0;
  for (let s = s0; s < s0 + n; s++) {
    const r = runTwoVsTwo(att, def, { ...opts, record: false }, s);
    c[r.outcome]++;
    passes.push(...r.stats.passes.map((p) => ({ ...p, run: s })));
    recv += r.stats.recv; bad += r.stats.recvBad; free2 += r.stats.freeT.a2; off2 += r.stats.offT.a2;
    freeA += r.stats.freeT.a1 + r.stats.freeT.a2; offA += r.stats.offT.a1 + r.stats.offT.a2;
    rec2 += r.stats.passes.filter((p) => p.to === 'a2' && p.result === 'ok').length;
    eng += r.stats.defDecisions.engage; jo += r.stats.defDecisions.jockey; pm += r.stats.passMove;
  }
  const rate = (f, g = () => true) => { const a = passes.filter(g); return a.length ? a.filter(f).length / a.length : NaN; };
  return {
    c, n, passes, pm: pm / n, badRecv: bad / (recv + bad), free2: free2 / off2, freeAll: freeA / offA, rec2: rec2 / n, eng: eng / (eng + jo),
    ok: rate((p) => p.result === 'ok'), int: rate((p) => p.result === 'przechwyt' || p.result === 'tracenie'),
    short: rate((p) => p.result === 'ok', (p) => !p.long), long: rate((p) => p.result === 'ok', (p) => p.long),
    shot: c.strzal / n, loss: (c.odbior + c.przechwyt) / n,
  };
}

/**
 * Kontrolowane podanie: podający w x 40, odbiorca len m dalej, obrońca w połowie drogi lat m w bok od linii, drugi
 * obrońca daleko; rozrzut startu dla wszystkich (startJitter). Zwraca odsetki wyniku pierwszego podania.
 */
function passTest({ len = 15, lat = 1.5, kind = 'feet', pas = {}, rec = {}, def = {}, n = 600 } = {}) {
  const r = { ok: 0, przechwyt: 0, tracenie: 0, 'zle-przyjecie': 0, aut: 0 };
  let k = 0;
  for (let s = 1; s <= n; s++) {
    const q = runTwoVsTwo(
      [pl(pas, { x: 40, y: 34, face: 0, v: 0 }), pl(rec, { x: 40 + len, y: 34, face: Math.PI, v: 0 })],
      [pl(def, { x: 40 + len / 2, y: 34 + lat, face: -Math.PI / 2, v: 0 }), pl({}, { x: 10, y: 5, face: 0, v: 0 })],
      { record: false, forcePass: kind, endAfterPass: true, startJitter: true }, s);
    const p = q.stats.passes[0];
    if (!p) continue;
    k++;
    if (Object.hasOwn(r, p.result)) r[p.result]++;
  }
  // int: obrońca pierwszy przy podaniu (przechwyt z opanowaniem albo trącenie).
  return { n: k, ok: r.ok / k, int: (r.przechwyt + r.tracenie) / k, clean: r.przechwyt / k, bad: r['zle-przyjecie'] / k, aut: r.aut / k };
}

/** Kolejne wiersze różnią się o mniej niż lim w każdym kluczu. */
function assertSmooth(rows, keys, label, lim = 0.05) {
  for (let i = 1; i < rows.length; i++) {
    for (const k of keys) {
      const a = rows[i - 1]; const b = rows[i];
      assert.ok(Math.abs(a[k] - b[k]) < lim, `${label} ${a.v} -> ${b.v}, ${k}: ${a[k].toFixed(3)} -> ${b[k].toFixed(3)}`);
    }
  }
}

// ---- Lot piłki górą (ball.js) ----

test('lot górą: wysokość z rzutu ukośnego, odbicia słabną, potem toczenie; pozycja ciągła między odcinkami', () => {
  const path = ballPath(10, 20, 0, 15, 10, bp);
  const s0 = path.segs[0];
  assert.ok(s0.air && path.segs.length >= 2 && !path.segs[path.segs.length - 1].air);
  const T = s0.T;
  assert.ok(Math.abs(T - 2 * 10 / AIR.g) < 1e-9);
  const top = pathAt(path, T / 2);
  assert.ok(Math.abs(top.z - 100 / (2 * AIR.g)) < 1e-9, `szczyt ${top.z}`);
  for (let i = 1; i < path.segs.length; i++) {
    const a = path.segs[i - 1]; const b = path.segs[i];
    const end = pathAt(path, b.t0 - 1e-9);
    assert.ok(Math.hypot(end.x - b.x, end.y - b.y) < 1e-6 && end.z < 1e-6, 'ciągłość na odbiciu');
    if (a.air && b.air) assert.ok(b.vz < a.vz && b.v < a.v, 'odbicie słabnie');
  }
  // Wysokość nieujemna, prędkość w poziomie nie rośnie, piłka zatrzymuje się w xEnd, yEnd.
  let vPrev = Infinity;
  for (let t = 0; t <= path.tEnd + 1; t += 0.05) {
    const p = pathAt(path, t);
    assert.ok(p.z >= 0 && Number.isFinite(p.x + p.y + p.z));
    const v = Math.hypot(p.vx, p.vy);
    assert.ok(v <= vPrev + 1e-9);
    vPrev = v;
  }
  const e = pathAt(path, path.tEnd + 5);
  assert.ok(Math.hypot(e.x - path.xEnd, e.y - path.yEnd) < 1e-6);
});

test('podanie po ziemi to toczenie z M2: pathAt bez lotu = ballPosAt; siła dla wygodnej prędkości przyjęcia', () => {
  for (const v of [5, 12, 20]) {
    const path = ballPath(30, 30, 0.4, v, 0, bp);
    assert.equal(path.segs.length, 1);
    const b = { x: 30, y: 30, vx: Math.cos(0.4) * v, vy: Math.sin(0.4) * v };
    for (let t = 0; t < 10; t += 0.37) {
      const p = pathAt(path, t); const q = ballPosAt(b, t, bp);
      assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9 && p.z === 0);
    }
  }
  for (const [d, va] of [[10, 9], [20, 10], [35, 12]]) {
    const v0 = groundSpeedFor(d, va, bp);
    const vAt = rollSpeed(v0, rollTime(v0, d, bp), bp);
    assert.ok(Math.abs(vAt - va) < 0.01, `po ${d} m: ${vAt} wobec ${va}`);
    assert.ok(Math.abs(rollDistBetween(v0, va, bp) - d) < 0.01);
  }
});

test('lot górą: pierwsze odbicie w zadanej odległości, czas na drodze zgodny z torem', () => {
  for (const d of [15, 25, 40]) {
    for (const deg of [20, 35]) {
      const f = loftForRange(d, deg * Math.PI / 180, bp);
      const path = ballPath(0, 34, 0, f.vh, f.vz, bp);
      const land = pathAt(path, f.T);
      assert.ok(Math.abs(land.x - d) < 0.01, `${d} m pod ${deg} st.: ${land.x}`);
      const tm = pathTimeAtDist(path, d / 2);
      assert.ok(Math.abs(pathAt(path, tm).x - d / 2) < 0.01);
    }
  }
  assert.equal(pathTimeAtDist(ballPath(0, 0, 0, 3, 0, bp), 50), Infinity);
});

// ---- Wzory podania, przechwytu i przyjęcia ----

test('wzory: przyjęcie trudniejsze przy szybkiej, wysokiej piłce, presji, zza pleców; lepsza technika łatwiej', () => {
  const r = actor({}, 50, 34);
  const base = controlChance(r, { v: 10, z: 0, press: 0, back: 0, stretch: 0 });
  assert.ok(controlChance(r, { v: 20, z: 0 }) < base);
  assert.ok(controlChance(r, { v: 10, z: 1.5, air: true }) < base);
  assert.ok(controlChance(r, { v: 10, z: 0, press: 1.5 }) < base);
  assert.ok(controlChance(r, { v: 10, z: 0, back: 1 }) < base);
  assert.ok(controlChance(r, { v: 10, z: 0, off: 1 }) < base);
  assert.ok(controlChance(actor({ TEC: 18 }, 50, 34), { v: 10, z: 0 }) > base);
  assert.ok(controlChance(actor({ TEC: 4 }, 50, 34), { v: 10, z: 0 }) < base);
  const d = actor({}, 50, 34);
  assert.ok(interceptChance(actor({ UST: 18 }, 50, 34), { v: 12 }) > interceptChance(d, { v: 12 }));
  // Odczyt toru: lepsze ustawianie się = szybciej, lepszy podający maskuje; bez generatora bez błędu.
  const pas = actor({}, 40, 34);
  assert.ok(readDelay(null, actor({ UST: 18, DEC: 18 }, 0, 0), pas, 'feet', 15) < readDelay(null, d, pas, 'feet', 15));
  assert.ok(readDelay(null, d, actor({ POD: 18 }, 40, 34), 'feet', 15) > readDelay(null, d, pas, 'feet', 15));
  assert.ok(passMoveChance(pl({ RUC: 16 })) > passMoveChance(pl({ RUC: 6 })));
});

test('rozrzut podania: mniejszy u lepszego podającego, większy pod presją, po zmęczeniu i przy długim; bez NaN', () => {
  const sd = (pas, len, press, kind = 'feet') => {
    const rng = new Rng(7);
    const plan = planKick(40, 34, 40 + len, 34, kind, bp);
    let s = 0;
    for (let i = 0; i < 3000; i++) { const k = scatterKick(rng, plan, pas, press); s += k.errDeg * k.errDeg; assert.ok(Number.isFinite(k.vh + k.dir)); }
    return Math.sqrt(s / 3000);
  };
  const p10 = actor({}, 40, 34);
  assert.ok(sd(actor({ POD: 18, TEC: 18, DEC: 18, OPA: 18 }, 40, 34), 15, 0) < sd(p10, 15, 0));
  assert.ok(sd(p10, 15, 1.5) > sd(p10, 15, 0));
  const tired = actor({}, 40, 34); tired.st.fatigue = 1;
  assert.ok(sd(tired, 15, 0) > sd(p10, 15, 0));
  assert.ok(sd(p10, 35, 0) > 1.5 * sd(p10, 15, 0));
  assert.ok(sd(p10, 25, 0, 'loft') > sd(p10, 25, 0));
});

test('ocena podania: linia przez obrońcę ryzykowniejsza niż obok; kontrola boiska 0,5 przy równych czasach', () => {
  const pas = actor({}, 40, 34); const rec = actor({}, 55, 34);
  const near = evalPass(null, pas, 40, 34, rec, [actor({}, 47.5, 34.8)], 'feet', 55, 34, bp);
  const wide = evalPass(null, pas, 40, 34, rec, [actor({}, 47.5, 42)], 'feet', 55, 34, bp);
  assert.ok(near.pInt > wide.pInt + 0.3 && near.pOk < wide.pOk);
  const rec30 = actor({}, 70, 34);
  const ground30 = evalPass(null, pas, 40, 34, rec30, [actor({}, 55, 34.8)], 'feet', 70, 34, bp);
  const loft30 = evalPass(null, pas, 40, 34, rec30, [actor({}, 55, 34.8)], 'loft', 70, 34, bp);
  assert.ok(loft30.pInt < ground30.pInt, 'górą nad obrońcą bezpieczniej od linii po ziemi');
  const a = actor({}, 50, 30); const b = actor({}, 50, 38);
  assert.ok(Math.abs(pitchControl(a, [b], 60, 34) - 0.5) < 1e-9);
  assert.ok(pitchControl(a, [b], 52, 28) > 0.5);
});

test('przechwyt: najwcześniejszy osiągalny punkt toru, bliżej toru = wcześniej; ponad zasięgiem głowy pominięty', () => {
  const path = ballPath(40, 34, 0, 14, 0, bp);
  const o1 = {}; const o2 = {};
  earliestReach(actor({}, 50, 36), path, 0, 0, 1, 2.5, o1);
  earliestReach(actor({}, 50, 40), path, 0, 0, 1, 2.5, o2);
  assert.ok(o1.t < o2.t, `${o1.t} < ${o2.t}`);
  // Czas dotarcia w punkcie przechwytu nie dłuższy niż czas piłki (M1, bieg „na sucho”).
  const d = actor({}, 50, 36);
  assert.ok(timeToReachFrom(d.st, o1, d.par, 'sprint', 1) <= o1.t + 1e-9);
  const high = ballPath(40, 34, 0, 14, 12, bp);
  const o3 = {};
  earliestReach(actor({}, 47, 34), high, 0, 0, 1, 2.5, o3);
  const p3 = pathAt(high, o3.t);
  assert.ok(p3.z <= 2.5, 'tylko punkty do zasięgu');
});

// ---- Zachowanie w serii 2 na 2 ----

test('lepszy podający (POD, WIZ 18) celniej i z mniejszą liczbą przechwytów niż słaby (8)', () => {
  const good = series(two({ POD: 18, WIZ: 18 }), two(), 800);
  const bad = series(two({ POD: 8, WIZ: 8 }), two(), 800);
  assert.ok(good.ok > bad.ok + 0.02, `celność ${good.ok} wobec ${bad.ok}`);
  assert.ok(good.int < bad.int, `przechwyty ${good.int} wobec ${bad.int}`);
  const g = passTest({ pas: { POD: 18, WIZ: 18 } }); const b = passTest({ pas: { POD: 8, WIZ: 8 } });
  assert.ok(g.ok > b.ok && g.int < b.int, `kontrolowane: ${g.ok}/${g.int} wobec ${b.ok}/${b.int}`);
});

test('obrońca z dobrym ustawianiem się (UST 18) przechwytuje częściej; podanie przez linię częściej niż obok', () => {
  const good = passTest({ def: { UST: 18, DEC: 18 } });
  const bad = passTest({ def: { UST: 6, DEC: 6 } });
  assert.ok(good.int > bad.int + 0.04, `UST 18 ${good.int} wobec UST 6 ${bad.int}`);
  const line = passTest({ lat: 1.5 });
  const wide = passTest({ lat: 6 });
  assert.ok(line.int > wide.int + 0.15, `przez linię ${line.int}, obok ${wide.int}`);
});

test('podanie dłuższe i górą trudniejsze do przyjęcia; słaba technika częściej źle przyjmuje', () => {
  const short = passTest({ len: 15, lat: 6 });
  const longG = passTest({ len: 30, lat: 6 });
  const loft = passTest({ len: 30, lat: 6, kind: 'loft' });
  assert.ok(loft.bad > short.bad + 0.04 && loft.bad > longG.bad, `złe przyjęcia: górą ${loft.bad}, 30 m ${longG.bad}, 15 m ${short.bad}`);
  assert.ok(longG.ok < short.ok + 0.01 && loft.ok < short.ok);
  const lowTec = passTest({ lat: 6, rec: { TEC: 4 } });
  const hiTec = passTest({ lat: 6, rec: { TEC: 16 } });
  assert.ok(lowTec.bad > hiTec.bad + 0.02, `TEC 4 ${lowTec.bad} wobec TEC 16 ${hiTec.bad}`);
  const nat = series(two({ TEC: 5 }), two(), 600);
  const ref = series(two(), two(), 600);
  assert.ok(nat.badRecv > ref.badRecv, `w grze: TEC 5 ${nat.badRecv} wobec 10 ${ref.badRecv}`);
});

test('kto pierwszy do luźnej piłki, ten ją ma; nigdy dwóch kontaktów w jednej chwili', () => {
  // Piłka toczy się w poprzek między atakującym (SZY 18) i obrońcą (SZY 6), rozrzut startu. Czas dotarcia każdego
  // do toru (earliestReach z M1) z jego miejsca startu: przy różnicy ponad 0,4 s pierwszy dotyka piłki ten, kto szybciej.
  let agree = 0; let n = 0; let fast = 0;
  const lb = { x: 55, y: 20, vx: 0, vy: 4 };
  const path = ballPath(lb.x, lb.y, Math.PI / 2, 4, 0, bp);
  const g = new Rng(11);
  for (let s = 1; s <= 500; s++) {
    const xa = 44 + 9 * g.next(); const xd = 57 + 9 * g.next(); const ya = 26 + 8 * g.next(); const yd = 26 + 8 * g.next();
    const r = runTwoVsTwo([pl({ SZY: 18 }, { x: xa, y: ya, face: Math.PI / 2, v: 0 }), pl({}, { x: 5, y: 5 })],
      [pl({ SZY: 6 }, { x: xd, y: yd, face: Math.PI / 2, v: 0 }), pl({}, { x: 5, y: 60 })],
      { looseBall: lb, endOnControl: true }, s);
    if (r.stats.firstControl === 'a1') fast++;
    const t = {};
    for (const [id, attr] of [['a1', { SZY: 18 }], ['d1', { SZY: 6 }]]) {
      const f = r.frames[id][0];
      const o = {};
      earliestReach({ st: createState(f[1], f[2], f[4]), par: moveParams(pl(attr).attr) }, path, 0, 0, ACT.duel.pickR, 2, o);
      t[id] = o.t;
    }
    const first = r.stats.contacts[0];
    if (Math.abs(t.a1 - t.d1) < 0.4 || !first) continue;
    n++;
    if ((t.a1 < t.d1) === (first.id === 'a1')) agree++;
  }
  assert.ok(n > 100 && agree / n > 0.95, `pierwszy przy piłce zgodny z czasem dotarcia w ${agree}/${n}`);
  assert.ok(fast > 250, `szybszy pierwszy w ${fast}/500`);
  // Bliższy toru (ta sama szybkość) dostaje piłkę zawsze, gdy różnica odległości jest duża.
  for (let s = 1; s <= 50; s++) {
    const r = runTwoVsTwo([pl({}, { x: 54, y: 30, face: 0, v: 0 }), pl({}, { x: 5, y: 5 })],
      [pl({}, { x: 64, y: 30, face: Math.PI, v: 0 }), pl({}, { x: 5, y: 60 })],
      { record: false, looseBall: { x: 55, y: 22, vx: 0, vy: 3 }, endOnControl: true }, s);
    assert.equal(r.stats.firstControl, 'a1');
  }
  for (let s = 1; s <= 300; s++) {
    const r = runTwoVsTwo(two(), two(), { record: false }, s);
    const ts = r.stats.contacts.map((c) => c.t);
    assert.equal(new Set(ts).size, ts.length, `ziarno ${s}: dwa kontakty w tej samej chwili`);
  }
});

test('atakujący z wysokim RUC częściej wolny i z piłką (krycie człowieka); podaj i biegnij działa', () => {
  const hi = series([pl(), pl({ RUC: 17 })], two(), 800, { marking: 'man' });
  const lo = series([pl(), pl({ RUC: 5 })], two(), 800, { marking: 'man' });
  assert.ok(hi.free2 > lo.free2 + 0.05, `wolny ${hi.free2} wobec ${lo.free2}`);
  assert.ok(hi.rec2 > lo.rec2, `podania przyjęte ${hi.rec2} wobec ${lo.rec2}`);
  // Podaj i biegnij: podający, który pobiegł, jest 2 s po podaniu wyraźnie dalej do przodu niż ten, który został
  // (wychodzi na pozycję do podania zwrotnego); częściej przy wysokim RUC.
  const g = { true: [0, 0], false: [0, 0] };
  for (let s = 1; s <= 600; s++) {
    const r = runTwoVsTwo(two({ RUC: 14 }), two(), {}, s);
    for (const p of r.stats.passes) {
      const k0 = Math.round(p.t / DT); const F = r.frames[p.from];
      if (k0 + 10 >= F.length - 5) continue;
      g[p.pm][0]++; g[p.pm][1] += F[k0 + 10][1] - F[k0][1];
    }
  }
  const dxPm = g.true[1] / g.true[0]; const dxNo = g.false[1] / g.false[0];
  assert.ok(g.true[0] > 100 && dxPm > dxNo + 1.5, `po 2 s: z biegiem ${dxPm} m, bez ${dxNo} m`);
  assert.ok(series(two({ RUC: 17 }), two(), 400).pm > series(two({ RUC: 5 }), two(), 400).pm);
});

test('jeden-dwa: jedna definicja (udane podanie zwrotne do podającego w ciągu 3 s, liczone na podanie)', () => {
  let n = 0; let k = 0;
  for (let s = 1; s <= 300; s++) {
    const r = runTwoVsTwo(two({ RUC: 14 }), two(), { record: false }, s);
    const P = r.stats.passes;
    P.forEach((p, i) => {
      const q = P[i + 1];
      const exp = p.result === 'ok' && !!q && q.from === p.to && q.to === p.from && q.result === 'ok'
        && q.line[3] - p.t <= ACT.offball.oneTwoT + 1e-9;
      assert.equal(p.oneTwo, exp, `ziarno ${s}, podanie ${i}`);
      n++; if (p.oneTwo) k++;
    });
    assert.equal(r.stats.oneTwo, P.filter((p) => p.oneTwo).length);
  }
  assert.ok(n > 200 && k >= 0, `jeden-dwa ${k} na ${n} podań`);
});

test('asekuracja: przy asekuracji naciskający częściej doskakuje; bez asekuracji częściej trzyma dystans', () => {
  const cover = series(two(), two(), 800);
  const none = series(two(), two(), 800, { noCover: true });
  assert.ok(cover.eng > none.eng + 0.02, `doskok z asekuracją ${cover.eng}, bez ${none.eng}`);
  const c = actor({}, 70, 34);
  assert.ok(coverQuality(c, 62, 34) > 0.9 && coverQuality(actor({}, 62, 50), 62, 34) === 0);
  // Naciskający z czasu dotarcia: szybszy (przy tej samej odległości) wybrany.
  const d1 = actor({ SZY: 6 }, 60, 30); const d2 = actor({ SZY: 18 }, 60, 38);
  assert.equal(pickPresser([d1, d2], 50, 34), 1);
});

test('celność blisko celów [SZAC]: krótkie ok. 80-88 %, długie ok. 50-65 % (wszyscy 10, 1000 akcji)', () => {
  const r = series(two(), two(), 1000);
  assert.ok(r.short >= 0.78 && r.short <= 0.9, `krótkie ${r.short}`);
  assert.ok(r.long >= 0.48 && r.long <= 0.67, `długie ${r.long}`);
  assert.ok(r.shot > 0.15 && r.loss > 0.3, `strzał ${r.shot}, strata ${r.loss}`);
});

// ---- Testy z jednym atrybutem na raz i sytuacje kontrolowane (przegląd QA M3, przeżyte mutacje) ----

test('podanie górą nad obrońcą: obrońca nie przecina piłki wysoko, przechwytów mało; po ziemi przez niego dużo', () => {
  const loft = passTest({ len: 30, lat: 0, kind: 'loft' });
  const ground = passTest({ len: 30, lat: 0 });
  assert.ok(loft.int < 0.06 && ground.int > 0.3, `górą ${loft.int}, po ziemi ${ground.int}`);
  for (let s = 1; s <= 300; s++) {
    const r = runTwoVsTwo([pl({}, { x: 40, y: 34, face: 0, v: 0 }), pl({}, { x: 70, y: 34, face: Math.PI, v: 0 })],
      [pl({}, { x: 55, y: 34, face: Math.PI, v: 0 }), pl({}, { x: 10, y: 5 })],
      { record: false, forcePass: 'loft', endAfterPass: true, startJitter: true }, s);
    // Wysokość kontaktu z odcinka między klatkami (liniowo): zapas 0,3 m ponad zasięg głowy.
    for (const c of r.stats.contacts) if (c.id[0] === 'd') assert.ok(c.z <= PS.headZ + 0.3, `ziarno ${s}: kontakt na ${c.z} m`);
  }
});

test('sam UST obrońcy (bez DEC) wpływa na odczyt toru i przechwyt', () => {
  const pas = actor({}, 40, 34);
  assert.ok(readDelay(null, actor({ UST: 18 }, 0, 0), pas, 'feet', 15) < readDelay(null, actor({}, 0, 0), pas, 'feet', 15));
  assert.ok(readDelay(null, actor({ UST: 18 }, 0, 0), pas, 'loft', 30) < readDelay(null, actor({}, 0, 0), pas, 'loft', 30));
  const hi = passTest({ def: { UST: 18 } });
  const lo = passTest({ def: { UST: 4 } });
  assert.ok(hi.clean > lo.clean + 0.06 && hi.int > lo.int, `czyste przechwyty UST 18 ${hi.clean}, UST 4 ${lo.clean}`);
});

test('sam WIZ podającego wpływa na ocenę i wybór podania (mniej przechwyconych akcji, celniejsze długie)', () => {
  assert.ok(visionErrMul(pl({ WIZ: 18 })) < visionErrMul(pl({})) && visionErrMul(pl({ WIZ: 4 })) > visionErrMul(pl({})));
  const hi = series(two({ WIZ: 18 }), two(), 1500);
  const lo = series(two({ WIZ: 4 }), two(), 1500);
  assert.ok(hi.c.przechwyt < lo.c.przechwyt, `przechwyty WIZ 18 ${hi.c.przechwyt}, WIZ 4 ${lo.c.przechwyt}`);
  assert.ok(hi.long > lo.long + 0.04, `długie WIZ 18 ${hi.long}, WIZ 4 ${lo.long}`);
});

test('dwóch obrońców na linii podania: przecina ten, kto pierwszy na drodze piłki', () => {
  const f = { d1: 0, d2: 0 };
  for (let s = 1; s <= 300; s++) {
    const r = runTwoVsTwo([pl({}, { x: 40, y: 34, face: 0, v: 0 }), pl({}, { x: 70, y: 34, face: Math.PI, v: 0 })],
      [pl({}, { x: 50, y: 34, face: Math.PI, v: 0 }), pl({}, { x: 51.2, y: 34, face: Math.PI, v: 0 })],
      { record: false, forcePass: 'feet', endAfterPass: true }, s);
    const c = r.stats.contacts.find((x) => x.id[0] === 'd');
    if (c) f[c.id]++;
  }
  assert.ok(f.d1 > 100 && f.d1 / (f.d1 + f.d2) > 0.85, `pierwszy na drodze: d1 ${f.d1}, d2 ${f.d2}`);
});

test('RUC partnera wpływa na wolne miejsce także przy kryciu strefą (bez krycia człowieka)', () => {
  const hi = series(two({ RUC: 16 }), two(), 1000);
  const lo = series(two({ RUC: 6 }), two(), 1000);
  assert.ok(hi.freeAll > lo.freeAll + 0.04, `wolny RUC 16 ${hi.freeAll}, RUC 6 ${lo.freeAll}`);
});

// ---- Powtarzalność, format, zasady ruchu, brzegowe wejścia ----

test('powtarzalność: to samo ziarno daje ten sam przebieg; klatki nie wpływają na wynik', () => {
  const a = runTwoVsTwo(two({ POD: 14 }), two({ UST: 12 }), {}, 'akcja:7');
  const b = runTwoVsTwo(two({ POD: 14 }), two({ UST: 12 }), {}, 'akcja:7');
  assert.deepEqual(a, b);
  const c = runTwoVsTwo(two({ POD: 14 }), two({ UST: 12 }), { record: false }, 'akcja:7');
  assert.equal(c.outcome, a.outcome);
  assert.deepEqual(c.events, a.events);
  assert.deepEqual(c.stats, a.stats);
  const outs = new Set();
  for (let s = 1; s <= 60; s++) outs.add(runTwoVsTwo(two(), two(), { record: false }, s).outcome);
  assert.ok(outs.size >= 4, 'różne ziarna dają różne wyniki');
});

test('format do podglądu: klatki co 0,2 s dla czterech zawodników i piłki [t, x, y, z], zdarzenia i linie podań', () => {
  const TYPES = new Set(['podanie', 'przechwyt', 'tracenie', 'przyjecie', 'zle-przyjecie', 'podaj-i-biegnij', 'odbior', 'wybicie', 'faul',
    'doskok', 'dystans', 'drybling', 'aut', 'pole', 'czas']);
  for (let s = 1; s <= 40; s++) {
    const r = runTwoVsTwo(two(), two(), {}, s);
    const n = r.frames.a1.length;
    for (const id of ['a2', 'd1', 'd2']) assert.equal(r.frames[id].length, n);
    assert.equal(r.ball.length, n);
    r.ball.forEach((f, i) => {
      assert.equal(f.length, 4);
      assert.ok(Math.abs(f[0] - i * DT) < 1e-9 && f[3] >= 0);
    });
    for (const e of r.events) assert.ok(TYPES.has(e[1]), `typ ${e[1]}`);
    for (const q of r.passes) {
      assert.equal(q.length, 7);
      assert.ok(q[3] >= q[0] && ['krotkie', 'dlugie', 'prostopadle', 'gora'].includes(q[6]));
    }
    assert.equal(r.passes.length, r.stats.passes.length);
    const last = r.events[r.events.length - 1];
    const map = { strzal: 'pole', przechwyt: 'przechwyt', odbior: 'odbior', aut: 'aut', faul: 'faul', czas: 'czas' };
    assert.equal(last[1], map[r.outcome], `ziarno ${s}: ostatnie zdarzenie ${last[1]} przy wyniku ${r.outcome}`);
  }
});

test('ruch w 2 na 2 nie łamie zasad z M1 (prędkość, przyspieszenie, hamowanie, skręt, obrót ciała)', () => {
  let checked = 0;
  for (const [att, def] of [[two(), two()], [two({ SZY: 18, ZWI: 18 }), two({ SZY: 5 })], [two({ SZY: 4 }, { RUC: 18 }), two({ SZY: 18 })]]) {
    for (let s = 1; s <= 30; s++) {
      const prev = new Map();
      runTwoVsTwo(att, def, { record: false, probe: (t, P) => {
        for (const X of [P.A1, P.A2, P.D1, P.D2]) {
          const st = X.st; const p = X.par;
          const v = Math.hypot(st.vx, st.vy);
          assert.ok(v <= p.vSprint + 1e-9, `prędkość ${v}`);
          const q = prev.get(X);
          if (q) {
            const dv = v - q.v;
            assert.ok(dv <= p.aMax * DT + 1e-9 && -dv <= p.decel * DT + 1e-9, 'przyspieszenie, hamowanie');
            if (q.v > ACT.move.vStill && v > ACT.move.vStill) {
              const turn = Math.abs(wrapAngle(Math.atan2(st.vy, st.vx) - Math.atan2(q.vy, q.vx)));
              assert.ok(turn <= p.omega0 / (1 + q.v / p.vRef) * DT + 1e-9, 'skręt');
            }
            assert.ok(Math.abs(wrapAngle(st.face - q.face)) <= p.omega0 * DT + 1e-9, 'obrót ciała');
            assert.ok(Math.hypot(st.x - q.x, st.y - q.y) <= (v + q.v) / 2 * DT + 1e-9, 'droga ze średniej prędkości');
            checked++;
          }
          prev.set(X, { v, vx: st.vx, vy: st.vy, face: st.face, x: st.x, y: st.y });
        }
      } }, s);
    }
  }
  assert.ok(checked > 5000);
});

test('fizyka piłki bez losowania: tor po podaniu = ballPath z kierunku i siły zapisanych w chwili kopnięcia', () => {
  let checked = 0;
  for (let s = 1; s <= 150; s++) {
    const r = runTwoVsTwo(two(), two(), {}, s);
    for (const p of r.stats.passes) {
      const path = ballPath(p.kx, p.ky, p.dir, p.vh, p.vz, bp);
      const tEnd = p.line ? p.line[3] : r.stats.endT;
      for (const f of r.ball) {
        if (f[0] <= p.t + 1e-9 || f[0] >= tEnd - 1e-9) continue;
        const q = pathAt(path, f[0] - p.t);
        assert.ok(Math.abs(q.x - f[1]) < 0.02 && Math.abs(q.y - f[2]) < 0.02 && Math.abs(q.z - f[3]) < 0.02, `ziarno ${s}, t ${f[0]}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 300, `sprawdzonych klatek ${checked}`);
});

test('brak NaN przy skrajnych i błędnych danych', () => {
  const weird = [
    { attr: {} }, { attr: { POD: NaN, TEC: 'x', SZY: 99, RUC: -5 } }, { attr: { UST: Infinity }, cond: -10, fatigue: 7 },
    { attr: { SZY: 1, WIZ: 20 }, x: NaN, y: 1e9, face: NaN, v: 1e6 }, null,
  ];
  for (let s = 1; s <= 40; s++) {
    const pick = (i) => weird[(s + i) % weird.length];
    for (const opts of [{}, { marking: 'man' }, { weather: 'snieg', pitch: 'poor' }, { maxT: NaN }, { forcePass: 'loft' }]) {
      const r = runTwoVsTwo([pick(0), pick(1)], [pick(2), pick(3)], opts, s);
      for (const id of ['a1', 'a2', 'd1', 'd2']) for (const f of r.frames[id]) assert.ok(f.every(Number.isFinite), `${id} ${f}`);
      for (const f of r.ball) assert.ok(f.every(Number.isFinite));
      for (const p of r.stats.passes) assert.ok(Number.isFinite(p.vh + p.vz + p.errDeg + p.pOk));
    }
  }
  assert.doesNotThrow(() => runTwoVsTwo(undefined, undefined, undefined, undefined));
  assert.ok(Number.isFinite(pressureOn(actor({}, 0, 0), [actor({ PRA: NaN }, 1, 1)])));
});

test('faul i odbiór z pojedynku M2: rekord próby z asekuracją, faule występują', () => {
  let fouls = 0; let tk = 0;
  for (let s = 1; s <= 300; s++) {
    const r = runTwoVsTwo(two(), two({ AGR: 15 }), { record: false }, s);
    for (const t of r.stats.tackles) {
      tk++;
      assert.ok(Number.isFinite(t.pW + t.pF + t.behind + t.sep + t.cover));
      if (t.foul) fouls++;
    }
    if (r.outcome === 'faul') assert.ok(r.stats.fouls.length === 1);
  }
  assert.ok(tk > 100 && fouls > 5 && fouls / tk < 0.3, `faule ${fouls} na ${tk} prób`);
});

test('rekord próby odbioru w 2 na 2 ma te same pola co w M2 plus asekurację, bez NaN', () => {
  let m2keys = null;
  for (let s = 1; s <= 200 && !m2keys; s++) {
    const d = runDuel(pl(), pl({ AGR: 14 }), { record: false }, s);
    if (d.stats.tackles.length) m2keys = Object.keys(d.stats.tackles[0]);
  }
  assert.ok(m2keys && m2keys.length >= 25);
  let n = 0;
  for (let s = 1; s <= 200; s++) {
    const r = runTwoVsTwo(two(), two({ AGR: 15 }), { record: false }, s);
    for (const t of [...r.stats.tackles, ...r.stats.fouls]) {
      n++;
      for (const k of m2keys) assert.ok(Object.hasOwn(t, k), `brak pola ${k}`);
      for (const k of ['cover', 'attId', 'defId']) assert.ok(Object.hasOwn(t, k), `brak pola ${k}`);
      for (const [k, v] of Object.entries(t)) {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} = ${v}`);
        if (Array.isArray(v)) assert.ok(v.every(Number.isFinite), `${k}`);
      }
    }
  }
  assert.ok(n > 100, `rekordów ${n}`);
});

test('role obrońców przechodzą po podaniu (naciska ten, kto szybciej dobiegnie do miejsca przyjęcia)', () => {
  let sw = 0;
  for (let s = 1; s <= 200; s++) sw += runTwoVsTwo(two(), two(), { record: false }, s).stats.roleSwitch;
  assert.ok(sw > 50, `zmian ról ${sw}`);
});

// ---- Płynność wyników przy zmianie atrybutu o punkt (lekcja z M2: rozrzut startu i rytmu decyzji) ----

test('płynność: POD podającego i UST obrońcy (kontrolowane podanie) bez skoków ponad 5 p.p.', () => {
  const pod = [];
  for (let v = 6; v <= 18; v += 1) pod.push({ v, ...passTest({ pas: { POD: v }, n: 800 }) });
  assertSmooth(pod, ['ok', 'int'], 'POD');
  const ust = [];
  for (let v = 6; v <= 18; v += 1) ust.push({ v, ...passTest({ def: { UST: v }, n: 800 }) });
  assertSmooth(ust, ['ok', 'int'], 'UST');
});

test('płynność: RUC partnera (krycie człowieka) bez skoków ponad 5 p.p.', () => {
  const rows = [];
  for (let v = 6; v <= 16; v++) {
    const r = series([pl(), pl({ RUC: v })], two(), 1200, { marking: 'man' });
    rows.push({ v, free: r.free2, shot: r.shot, loss: r.loss });
  }
  assertSmooth(rows, ['free', 'shot', 'loss'], 'RUC');
});

test('płynność: SZY atakujących i obrońców bez skoków ponad 5 p.p.', () => {
  // Dwie serie ziaren po 1200 akcji (średnia): przy nachyleniu ok. 2-3 p.p. na punkt SZY szum jednej serii (ok. 2,6 p.p.
  // różnicy) sam przekraczał próg.
  const avg = (a, b) => Object.fromEntries(['shot', 'loss', 'ok'].map((k) => [k, (a[k] + b[k]) / 2]));
  const rows = [];
  for (let v = 8; v <= 14; v++) {
    const r = avg(series(two({ SZY: v }), two(), 1200), series(two({ SZY: v }), two(), 1200, {}, 100001));
    rows.push({ v, shot: r.shot, loss: r.loss, ok: r.ok });
  }
  assertSmooth(rows, ['shot', 'loss', 'ok'], 'SZY atakujących');
  const rowsD = [];
  for (let v = 8; v <= 14; v++) {
    const a = series(two(), two({ SZY: v }), 1200); const b = series(two(), two({ SZY: v }), 1200, {}, 100001);
    rowsD.push({ v, shot: (a.shot + b.shot) / 2, loss: (a.loss + b.loss) / 2, eng: (a.eng + b.eng) / 2 });
  }
  assertSmooth(rowsD, ['shot', 'loss', 'eng'], 'SZY obrońców');
});
