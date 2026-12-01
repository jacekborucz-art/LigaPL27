// Krok M1 (docs/plan-krok-m1.md): jeden zawodnik w ruchu na pustym boisku (src/engine/actions/motion.js).
// Scenariusze z planu: szybki zawodnik dobiega wyraźnie szybciej, realny czas sprintu 30 m, limity prędkości,
// przyspieszenia i skrętu, zwrot o 180 st., zatrzymanie na celu bez oscylacji, bieg tyłem i bokiem, zmęczenie po
// sprintach i powrót sił, timeToReach zgodny z ruchem krok po kroku, powtarzalność, pogoda, bramkarz, brzegowe wejścia.
// Gra bez zmian: motion.js nie jest używany w meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT } from '../src/engine/actions/config.js';
import {
  moveParams, createState, stepMotion, simulateRun, timeToReach, timeToReachFrom, levelSpeed, effortStep, wrapAngle,
  MOTION_FAST,
} from '../src/engine/actions/motion.js';

const DT = ACT.step;
const EPS = 1e-9;
const speedOf = (s) => Math.hypot(s.vx, s.vy);

/** Czas przecięcia linii x = X (interpolacja liniowa między klatkami). */
function crossX(frames, X) {
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].x >= X) {
      const a = frames[i - 1];
      const b = frames[i];
      return a.t + ((X - a.x) / (b.x - a.x)) * (b.t - a.t);
    }
  }
  return NaN;
}

/** Sprint 30 m z miejsca (bieg przez linię 30 m, bez hamowania). */
function sprint30(attr, o = {}) {
  const p = moveParams(attr, o);
  const r = simulateRun(createState(10, 34, 0), { x: 70, y: 34 }, p, { stop: false }, 20);
  return crossX(r.frames, 40);
}

/** Ruch krok po kroku z zapisem stanów (do sprawdzania limitów między krokami). */
function trace(state, target, p, opts, steps) {
  const out = [{ ...state }];
  let s = { ...state };
  for (let i = 0; i < steps; i++) {
    s = stepMotion(s, typeof target === 'function' ? target(s, i) : target, DT, p, opts);
    out.push(s);
  }
  return out;
}

/** Sprawdza limity między kolejnymi stanami: prędkość, przyspieszenie, hamowanie i skręt. */
function checkLimits(states, p) {
  for (let i = 1; i < states.length; i++) {
    const a = states[i - 1];
    const b = states[i];
    const sa = speedOf(a);
    const sb = speedOf(b);
    assert.ok(sb <= p.vSprint + EPS, `prędkość ${sb} > vSprint ${p.vSprint}`);
    assert.ok(sb - sa <= p.aMax * DT + EPS, `przyspieszenie ${(sb - sa) / DT} > aMax ${p.aMax}`);
    assert.ok(sa - sb <= p.decel * DT + EPS, `hamowanie ${(sa - sb) / DT} > decel ${p.decel}`);
    if (sa > ACT.move.vStill && sb > 0) {
      const turn = Math.abs(Math.atan2(a.vx * b.vy - a.vy * b.vx, a.vx * b.vx + a.vy * b.vy));
      const lim = (p.omega0 / (1 + sa / p.vRef)) * DT;
      assert.ok(turn <= lim + 1e-7, `skręt ${turn} > omega_max(v) x dt ${lim} przy v ${sa}`);
    }
  }
}

test('SZY 18 dobiega 30 m wyraźnie szybciej niż SZY 8; przeciętny sprint 30 m w realnym zakresie [SZAC 4,0-4,8 s]', () => {
  const fast = sprint30({ SZY: 18 });
  const slow = sprint30({ SZY: 8 });
  const avg = sprint30({});
  assert.ok(slow - fast >= 0.3, `SZY 18 ${fast.toFixed(2)} s, SZY 8 ${slow.toFixed(2)} s`);
  assert.ok(avg >= 4.0 && avg <= 4.8, `przeciętny ${avg.toFixed(2)} s`);
  assert.ok(fast >= 3.8 && slow <= 5.0, `skrajne ${fast.toFixed(2)} / ${slow.toFixed(2)} s`);
  // Atrybuty skrajne: wolniejszy nigdy nie jest szybszy.
  assert.ok(sprint30({ SZY: 1 }) > slow && sprint30({ SZY: 20 }) < fast);
});

test('nigdy nie przekracza vmax, aMax, hamowania ani skrętu omega_max(v) x dt (sprint, zygzak, zwrot)', () => {
  for (const attr of [{}, { SZY: 20, ZWI: 20, SIL: 20 }, { SZY: 1, ZWI: 1, SIL: 1 }]) {
    const p = moveParams(attr);
    checkLimits(trace(createState(10, 34, 0), { x: 60, y: 34 }, p, {}, 80), p);
    const cones = [[20, 28], [30, 40], [40, 28], [50, 40], [20, 34]];
    let k = 0;
    const zig = (s) => {
      const c = cones[Math.min(k, cones.length - 1)];
      if (Math.hypot(c[0] - s.x, c[1] - s.y) < ACT.move.passR && k < cones.length - 1) k++;
      return cones[Math.min(k, cones.length - 1)];
    };
    checkLimits(trace(createState(10, 34, 0), zig, p, { stop: false }, 200), p);
    const st = createState(50, 34, 0);
    st.vx = p.vSprint;
    checkLimits(trace(st, { x: 40, y: 34 }, p, {}, 80), p);
  }
});

test('zwrot o 180 st. w sprincie trwa dłużej niż w truchcie i jest łukiem; w miejscu obraca się szybko', () => {
  const p = moveParams({});
  const turnTime = (level, v) => {
    const st = createState(50, 34, 0);
    st.vx = v;
    const r = simulateRun(st, { x: 30, y: 34 }, p, { speed: level, stop: false }, 20);
    // Czas, aż zawodnik biegnie w stronę celu (kierunek prędkości do 10 st. od kierunku do celu).
    const f = r.frames.find((q, i) => {
      if (i === 0 || q.v <= ACT.move.vStill) return false;
      const prev = r.frames[i - 1];
      const dx = q.x - prev.x;
      return dx < 0 && Math.abs(Math.atan2(q.y - prev.y, dx)) > Math.PI - (10 * Math.PI) / 180;
    });
    const lateral = Math.max(...r.frames.map((q) => Math.abs(q.y - 34)));
    const overrun = Math.max(...r.frames.map((q) => q.x)) - 50;
    return { t: f ? f.t : Infinity, lateral, overrun };
  };
  const sp = turnTime('sprint', p.vSprint);
  const jg = turnTime('jog', p.vJog);
  assert.ok(Number.isFinite(sp.t) && Number.isFinite(jg.t));
  assert.ok(sp.t > jg.t, `sprint ${sp.t} s, trucht ${jg.t} s`);
  assert.ok(sp.overrun > jg.overrun && sp.overrun > 1, `wybieg za punkt zwrotu: sprint ${sp.overrun}, trucht ${jg.overrun}`);
  assert.ok(sp.lateral > 0.3, `łuk, a nie zawracanie w miejscu (odchylenie ${sp.lateral} m)`);
  // Po kalibracji (docs/kalibracja-m1.md) przy atrybutach 10: zwrot ze sprintu ok. 2,0 s z wybiegiem ok. 4 m,
  // z truchtu ok. 1,4 s z wybiegiem ok. 0,8 m.
  // W miejscu: obrót ciała o 180 st. trwa ok. 0,67 s (omega0 270 st./s), czyli 4 kroki po 0,2 s; cel = własna pozycja.
  let s = createState(50, 34, 0);
  let n = 0;
  while (Math.abs(wrapAngle(s.face - Math.PI)) > 1e-6 && n < 50) {
    s = stepMotion(s, { x: 50, y: 34 }, DT, p, { face: Math.PI });
    n++;
  }
  assert.ok(n * DT <= 0.8 + 1e-9 && s.x === 50 && s.y === 34, `obrót w miejscu ${n * DT} s`);
});

test('dobiega do celu i staje w promieniu 0,3 m bez przestrzelenia i oscylacji (różne prędkości i kąty)', () => {
  for (const attr of [{}, { SZY: 20, SIL: 20, ZWI: 20 }, { SZY: 1, SIL: 1, ZWI: 1 }]) {
    const p = moveParams(attr);
    for (const level of ['sprint', 'jog', 'walk']) {
      for (const [tx, ty] of [[35, 34], [12, 34.2], [30, 50], [10, 20]]) {
        const r = simulateRun(createState(10, 34, 0), { x: tx, y: ty }, p, { speed: level }, 60);
        assert.ok(r.arrived, `nie dotarł ${level} do ${tx},${ty}`);
        const d = Math.hypot(r.state.x - tx, r.state.y - ty);
        assert.ok(d <= ACT.move.arriveR, `stanął ${d} m od celu`);
        // Bez oscylacji: na ostatnich 3 m odległość do celu nie rośnie, a punkt startu nie jest minięty wstecz.
        const dist = r.frames.map((f) => Math.hypot(f.x - tx, f.y - ty));
        const iNear = dist.findIndex((q) => q < 3);
        for (let i = Math.max(1, iNear); i < dist.length; i++) assert.ok(dist[i] <= dist[i - 1] + 1e-9, `oscylacja ${dist[i - 1]} -> ${dist[i]}`);
      }
    }
    // Prosto: nigdy nie mija celu.
    const r = simulateRun(createState(10, 34, 0), { x: 35, y: 34 }, p, {}, 30);
    assert.ok(Math.max(...r.frames.map((f) => f.x)) <= 35 + 1e-9);
    // Po dotarciu stoi: kolejne kroki do tego samego celu nie ruszają zawodnika.
    let s = r.state;
    for (let i = 0; i < 20; i++) s = stepMotion(s, { x: 35, y: 34 }, DT, p);
    assert.ok(Math.hypot(s.x - r.state.x, s.y - r.state.y) < 1e-9 && speedOf(s) === 0);
  }
});

test('bieg tyłem i bokiem wolniejszy niż przodem, mniejsza strata przy wysokiej ZWI', () => {
  const run = (zwi, look) => {
    const p = moveParams({ ZWI: zwi });
    const r = simulateRun(createState(10, 34, look === 'back' ? Math.PI : look === 'side' ? Math.PI / 2 : 0),
      { x: 30, y: 34 }, p, { face: look === 'back' ? { x: -50, y: 34 } : look === 'side' ? { x: 20, y: 80 } : 'run' }, 30);
    return { t: r.t, vmax: Math.max(...r.frames.map((f) => f.v)) };
  };
  for (const zwi of [5, 18]) {
    const fwd = run(zwi, 'run');
    const side = run(zwi, 'side');
    const back = run(zwi, 'back');
    assert.ok(back.vmax < side.vmax && side.vmax < fwd.vmax, `ZWI ${zwi}: ${back.vmax} < ${side.vmax} < ${fwd.vmax}`);
    assert.ok(back.t > side.t && side.t > fwd.t);
  }
  const lossBack = (zwi) => 1 - run(zwi, 'back').vmax / run(zwi, 'run').vmax;
  assert.ok(lossBack(18) < lossBack(5), `strata tyłem ZWI 18 ${lossBack(18)} < ZWI 5 ${lossBack(5)}`);
  const p = moveParams({});
  assert.ok(p.backK > p.sideK && p.backK < 1);
});

/** 10 sprintów 30 m tam i z powrotem (zatrzymanie na końcu każdego); zwraca szczyty prędkości i stan. */
function repeatedSprints(attr, n = 10) {
  const p = moveParams(attr);
  let s = createState(30, 34, 0);
  const peaks = [];
  for (let k = 0; k < n; k++) {
    const target = { x: k % 2 === 0 ? 60 : 30, y: 34 };
    const r = simulateRun(s, target, p, {}, 30);
    peaks.push(Math.max(...r.frames.map((f) => f.v)));
    s = r.state;
  }
  return { p, s, peaks };
}

/** Spadek szczytu prędkości po 10 sprintach w procentach. */
const dropPct = (peaks) => (1 - peaks[9] / peaks[0]) * 100;

/** Czas marszu (s), po którym zmęczenie spada do połowy (cel x = 400 m nieosiągalny w tym czasie, bez zatrzymania). */
function halfLife(p, s) {
  let w = s;
  let t = 0;
  while (w.fatigue > s.fatigue / 2 && t < 300) {
    w = stepMotion(w, { x: 400, y: 34 }, DT, p, { speed: 'walk', stop: false });
    t += DT;
  }
  return t;
}

test('po 10 sprintach z rzędu prędkość spada, po 2 minutach marszu wraca; wysoka WYT męczy się wolniej i szybciej wraca', () => {
  const { p, s, peaks } = repeatedSprints({});
  // Spadek szczytu przy atrybutach 10: ok. 3-4 % (fizjoterapeuta, docs/kalibracja-m1.md). [SZAC]
  assert.ok(dropPct(peaks) >= 3 && dropPct(peaks) <= 4.5, `spadek ${dropPct(peaks)} %`);
  for (let k = 1; k < 10; k++) assert.ok(peaks[k] <= peaks[k - 1] + 1e-9);
  assert.ok(s.fatigue > 0.3, `zmęczenie ${s.fatigue}`);
  // 2 minuty marszu (realny powrót: połowa po ok. 30 s, pełny po 2-3 min); cel x = 400 m nieosiągalny w 120 s,
  // więc marsz trwa pełne 120 s.
  const w = simulateRun(s, { x: 400, y: 34 }, p, { speed: 'walk', stop: false }, 120);
  assert.ok(Math.abs(w.t - 120) < 1e-9 && !w.arrived);
  assert.ok(w.state.fatigue < s.fatigue * 0.1, `po marszu ${w.state.fatigue}`);
  assert.ok(levelSpeed(p, 'sprint', w.state.fatigue) > p.vSprint * 0.99);
  // Po minucie jeszcze nie w pełni (realnie zostaje ok. 1/4 zmęczenia).
  const w60 = simulateRun(s, { x: 400, y: 34 }, p, { speed: 'walk', stop: false }, 60);
  assert.ok(w60.state.fatigue > s.fatigue * 0.15 && w60.state.fatigue < s.fatigue * 0.4, `po minucie ${w60.state.fatigue}`);
  // Trucht też pozwala wracać, wolniej niż marsz (20 s, cel nieosiągalny).
  const j = simulateRun(s, { x: 400, y: 34 }, p, { speed: 'jog', stop: false }, 20);
  const wk = simulateRun(s, { x: 400, y: 34 }, p, { speed: 'walk', stop: false }, 20);
  assert.ok(j.state.fatigue < s.fatigue && wk.state.fatigue < j.state.fatigue);
  // WYT: narastanie (spadek po serii ok. 2 % przy WYT 18, 4,5-6 % przy WYT 5) i powrót (półokres ok. 23 s i 38 s). [SZAC]
  const hi = repeatedSprints({ WYT: 18 });
  const lo = repeatedSprints({ WYT: 5 });
  assert.ok(hi.s.fatigue < lo.s.fatigue && hi.peaks[9] > lo.peaks[9], `WYT 18 ${hi.s.fatigue}, WYT 5 ${lo.s.fatigue}`);
  assert.ok(dropPct(hi.peaks) >= 1.5 && dropPct(hi.peaks) <= 3, `WYT 18 spadek ${dropPct(hi.peaks)} %`);
  assert.ok(dropPct(lo.peaks) >= 4.5 && dropPct(lo.peaks) <= 6, `WYT 5 spadek ${dropPct(lo.peaks)} %`);
  const tHi = halfLife(hi.p, hi.s);
  const tMid = halfLife(p, s);
  const tLo = halfLife(lo.p, lo.s);
  assert.ok(tHi < tMid && tMid < tLo, `półokres WYT 18 ${tHi} s, 10 ${tMid} s, 5 ${tLo} s`);
  assert.ok(tHi >= 20 && tHi <= 26 && tMid >= 26 && tMid <= 34 && tLo >= 34 && tLo <= 42);
  // Ten sam stan startowy: po 30 s marszu WYT 18 ma mniej zmęczenia niż WYT 5 (WYT w powrocie, nie tylko w narastaniu).
  const start = { ...createState(30, 34, 0), fatigue: 0.4 };
  const r18 = simulateRun(start, { x: 400, y: 34 }, moveParams({ WYT: 18 }), { speed: 'walk', stop: false }, 30);
  const r5 = simulateRun(start, { x: 400, y: 34 }, moveParams({ WYT: 5 }), { speed: 'walk', stop: false }, 30);
  assert.ok(r18.state.fatigue < r5.state.fatigue, `po 30 s WYT 18 ${r18.state.fatigue}, WYT 5 ${r5.state.fatigue}`);
  // Zmęczenie obniża najpierw sprint.
  assert.ok(1 - levelSpeed(p, 'sprint', 1) / p.vSprint > 1 - levelSpeed(p, 'jog', 1) / p.vJog);
  assert.equal(levelSpeed(p, 'walk', 1), p.vWalk);
});

test('timeToReach i timeToReachFrom: do 10 % od ruchu krok po kroku na prostej', () => {
  for (const attr of [{}, { SZY: 18 }, { SZY: 5, SIL: 5 }, { SZY: 20, ZWI: 20, SIL: 20 }]) {
    const p = moveParams(attr);
    for (const d of [3, 10, 30, 50]) {
      for (const level of ['sprint', 'jog']) {
        const r = simulateRun(createState(0, 34, 0), { x: 100, y: 34 }, p, { speed: level, stop: false }, 40);
        const tInt = crossX(r.frames, d);
        const tF = timeToReach(d, 0, p, level);
        assert.ok(Math.abs(tF - tInt) / tInt <= 0.1, `d ${d} ${level}: wzór ${tF}, ruch ${tInt}`);
      }
      // Ze startu w biegu do przodu.
      const st = createState(0, 34, 0);
      st.vx = p.vJog;
      const r = simulateRun(st, { x: 100, y: 34 }, p, { stop: false }, 40);
      const tF = timeToReachFrom(st, { x: d, y: 34 }, p);
      assert.ok(Math.abs(tF - crossX(r.frames, d)) / crossX(r.frames, d) <= 0.1);
    }
  }
});

/** Czas wejścia w koło o promieniu r wokół celu w ruchu krok po kroku (przecięcie odcinka między klatkami z kołem). */
function hitTime(st, target, p, level, r, maxSteps = 600) {
  let s = st;
  for (let i = 0; i < maxSteps; i++) {
    const n = stepMotion(s, target, DT, p, { speed: level, stop: false });
    const ax = s.x - target.x;
    const ay = s.y - target.y;
    const bx = n.x - s.x;
    const by = n.y - s.y;
    const qa = bx * bx + by * by;
    const qb = 2 * (ax * bx + ay * by);
    const qc = ax * ax + ay * ay - r * r;
    if (qc <= 0) return i * DT;
    if (qa > 0) {
      const disc = qb * qb - 4 * qa * qc;
      if (disc >= 0) {
        const u = (-qb - Math.sqrt(disc)) / (2 * qa);
        if (u >= 0 && u <= 1) return (i + u) * DT;
      }
    }
    s = n;
  }
  return Infinity;
}

test('timeToReachFrom nigdy nie zaniża czasu przy zwrocie (siatka kątów, odległości i prędkości), na prostej do 10 %', () => {
  const r = ACT.move.arriveR;
  const over = [];
  const overStraight = [];
  for (const [attr, o] of [[{}, {}], [{ SZY: 20, ZWI: 20, SIL: 20 }, {}], [{ SZY: 1, ZWI: 1, SIL: 1 }, { cond: 40 }], [{}, { gk: true }]]) {
    const p = moveParams(attr, o);
    for (const level of ['sprint', 'jog']) {
      for (const vf of [0, 0.3, 0.6, 1]) {
        for (let deg = 0; deg <= 180; deg += 15) {
          for (const d of [1, 3, 8, 20, 45, 60]) {
            const a = (deg * Math.PI) / 180;
            const st = createState(50, 34, a);
            st.vx = Math.cos(a) * vf * p.vSprint;
            st.vy = Math.sin(a) * vf * p.vSprint;
            st.fatigue = 0.2;
            const target = { x: 50 + d, y: 34 };
            const tHit = hitTime(st, target, p, level, r);
            const tF = timeToReachFrom(st, target, p, level);
            assert.ok(Number.isFinite(tF) && tF >= tHit - 1e-9, `${JSON.stringify(attr)} ${level} v ${vf} kąt ${deg} d ${d}: wzór ${tF}, ruch ${tHit}`);
            if (d >= 8) (deg === 0 && (level === 'sprint' || vf === 0) ? overStraight : over).push(tF / tHit - 1);
          }
        }
      }
    }
  }
  const med = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
  // Na prostej (bez zwrotu, poziom nie wolniejszy niż obecna prędkość) zawyżenie do 10 %.
  assert.ok(Math.max(...overStraight) <= 0.1, `prosta: maks. ${Math.max(...overStraight)}`);
  assert.ok(med(over) < 0.1, `mediana zawyżenia ${med(over)}`);
  // Przykład z przeglądu QA: zwrot 180 st. w sprincie na 30 m.
  const p = moveParams({});
  const st = createState(50, 34, Math.PI);
  st.vx = -p.vSprint;
  const t = timeToReachFrom(st, { x: 80, y: 34 }, p);
  assert.ok(t >= hitTime(st, { x: 80, y: 34 }, p, 'sprint', r) - 1e-9 && t > timeToReach(30, 0, p) + 1);
});

test('timeToReach: przypadki brzegowe wzoru', () => {
  const p = moveParams({});
  assert.equal(timeToReach(0, 5, p), 0);
  assert.equal(timeToReach(-3, 5, p), 0);
  assert.equal(timeToReach(NaN, 5, p), 0);
  // v0 = vmax: t = d / vmax.
  assert.ok(Math.abs(timeToReach(20, p.vSprint, p) - 20 / p.vSprint) < 1e-12);
  // v0 przycinane do [0, vmax].
  assert.equal(timeToReach(20, 99, p), timeToReach(20, p.vSprint, p));
  assert.equal(timeToReach(20, -4, p), timeToReach(20, 0, p));
  assert.equal(timeToReach(20, NaN, p), timeToReach(20, 0, p));
  // Cały dystans w fazie rozpędzania: t = sqrt(2 d / a).
  assert.ok(Math.abs(timeToReach(1, 0, p) - Math.sqrt(2 / p.aMax)) < 1e-12);
  assert.ok(Number.isFinite(timeToReach(Infinity, 0, p)));
  assert.ok(timeToReach(20, 0, p, 'jog') > timeToReach(20, 0, p, 'sprint'));
  assert.ok(timeToReach(20, 0, p, 'sprint', 1) > timeToReach(20, 0, p, 'sprint', 0));
});

test('powtarzalność: ten sam stan daje ten sam tor; ruch bez losowania', () => {
  const p = moveParams({ SZY: 14, ZWI: 9, SIL: 12, WYT: 11 }, { cond: 77, weather: 'deszcz' });
  const a = simulateRun(createState(10, 10, 1), { x: 80, y: 60 }, p, { speed: 'run', face: { x: 52.5, y: 34 } }, 30);
  const b = simulateRun(createState(10, 10, 1), { x: 80, y: 60 }, p, { speed: 'run', face: { x: 52.5, y: 34 } }, 30);
  assert.deepEqual(a, b);
  const st = { x: 3, y: 4, vx: 1, vy: 2, face: 0.3, fatigue: 0.2 };
  const copy = { ...st };
  stepMotion(st, { x: 10, y: 10 }, DT, p);
  assert.deepEqual(st, copy, 'stepMotion bez out nie zmienia stanu wejścia');
  const out = {};
  assert.equal(stepMotion(st, { x: 10, y: 10 }, DT, p, {}, out), out);
  assert.deepEqual(out, stepMotion(st, [10, 10], DT, p));
});

test('deszcz i śnieg spowalniają; kondycja spowalnia (condSpeed)', () => {
  const dry = sprint30({});
  const rain = sprint30({}, { weather: 'deszcz' });
  const snow = sprint30({}, { weather: { type: 'snieg' } });
  assert.ok(dry < rain && rain < snow, `${dry} < ${rain} < ${snow}`);
  assert.equal(sprint30({}, { weather: 'rain' }), rain);
  assert.equal(sprint30({}, { weather: 'slonce' }), dry);
  assert.ok(sprint30({}, { cond: 60 }) > dry);
  assert.equal(sprint30({}, { cond: 95 }), dry);
});

test('bramkarz obraca się szybciej i sprintuje wolniej', () => {
  const f = moveParams({});
  const g = moveParams({}, { gk: true });
  assert.ok(g.omega0 > f.omega0 && g.vSprint < f.vSprint);
  const turn = (p) => {
    let s = createState(5, 34, 0);
    let n = 0;
    while (Math.abs(wrapAngle(s.face - Math.PI)) > 1e-6 && n < 50) { s = stepMotion(s, null, DT, p, { face: { x: 0, y: 34 } }); n++; }
    return n;
  };
  assert.ok(turn(g) < turn(f), `bramkarz ${turn(g)} kroków, z pola ${turn(f)}`);
  // Wyższa ZWI: szybszy obrót.
  assert.ok(moveParams({ ZWI: 18 }).omega0 > moveParams({ ZWI: 6 }).omega0);
});

test('brzegowe wejścia: bez NaN i Infinity (zero odległości, cel = pozycja, atrybuty 1 i 20, kondycja 0, błędne dane)', () => {
  const finiteState = (s) => ['x', 'y', 'vx', 'vy', 'face', 'fatigue'].every((k) => Number.isFinite(s[k]));
  const params = [
    moveParams({ SZY: 1, ZWI: 1, SIL: 1, WYT: 1, DEC: 1, PRA: 1 }, { cond: 0, weather: 'snieg', gk: true }),
    moveParams({ SZY: 20, ZWI: 20, SIL: 20, WYT: 20, DEC: 20, PRA: 20 }),
    moveParams({ SZY: NaN, ZWI: -5, SIL: 99, WYT: Infinity, DEC: '12' }, { cond: NaN, weather: { type: 'constructor' } }),
    moveParams(null, { cond: -10 }),
    moveParams(undefined),
  ];
  for (const p of params) {
    for (const k of Object.keys(p)) if (typeof p[k] === 'number') assert.ok(Number.isFinite(p[k]), `${k} = ${p[k]}`);
    assert.ok(p.vSprint > p.vJog && p.vJog > p.vWalk && p.vWalk > 0 && p.aMax > 0 && p.decel > p.aMax && p.omega0 > 0);
    assert.ok(p.reaction >= ACT.move.reactMin && p.reaction <= ACT.move.reactMax);
    const targets = [{ x: 10, y: 34 }, [10, 34], null, { x: NaN, y: 3 }, { x: 10, y: 34.0000001 }, { x: 1e6, y: -1e6 }, 'xx'];
    for (const target of targets) {
      for (const opts of [{}, null, { speed: 0 }, { speed: -3 }, { speed: NaN }, { speed: 'walk', face: [10, 34] }, { face: NaN }, { stop: false }]) {
        let s = createState(10, 34, 0);
        for (let i = 0; i < 30; i++) {
          s = stepMotion(s, target, DT, p, opts);
          assert.ok(finiteState(s), JSON.stringify({ target, opts, s }));
        }
      }
    }
    // Zły stan wejścia i zły krok.
    const bad = { x: NaN, y: Infinity, vx: NaN, vy: -Infinity, face: NaN, fatigue: 7 };
    assert.ok(finiteState(stepMotion(bad, { x: 5, y: 5 }, DT, p)));
    for (const dt of [0, -1, NaN, 1e9]) assert.ok(finiteState(stepMotion(createState(1, 1), { x: 5, y: 5 }, dt, p)));
    assert.deepEqual(stepMotion(createState(1, 1, 0.5), { x: 5, y: 5 }, 0, p), createState(1, 1, 0.5));
    // Cel = pozycja i zero odległości: stoi.
    const r = simulateRun(createState(10, 34, 0), { x: 10, y: 34 }, p, {}, 5);
    assert.ok(r.arrived && r.frames.length === 1 && r.t === 0);
    assert.equal(timeToReachFrom(createState(10, 34), { x: 10, y: 34 }, p), 0);
    assert.ok(Number.isFinite(timeToReach(30, 0, p, 0)) && Number.isFinite(timeToReach(30, 0, p, 'walk', NaN)));
    const big = simulateRun(createState(0, 0), { x: 1e6, y: 0 }, p, {}, Infinity);
    assert.ok(Number.isFinite(big.t) && big.frames.every((f) => Number.isFinite(f.x) && Number.isFinite(f.v)));
    assert.ok(Number.isFinite(effortStep(NaN, NaN, NaN, p)));
  }
  assert.equal(wrapAngle(NaN), 0);
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-12 && wrapAngle(-Math.PI) === Math.PI);
});

test('szybkie ścieżki (zapamiętany kąt biegu, zawodnik stojący) dają ten sam stan co pełny krok', () => {
  const keep = MOTION_FAST.on;
  const KEYS = ['x', 'y', 'vx', 'vy', 'face', 'fatigue'];
  // Przebieg: sprint, zygzak, zatrzymanie, postój z regeneracją, obrót na zadany kąt, bieg tyłem, zwrot w biegu.
  const plan = [
    [{ x: 40, y: 34 }, {}, 40], [{ x: 50, y: 20 }, { stop: false, speed: 'run' }, 20], [{ x: 30, y: 50 }, { speed: 'jog' }, 60],
    [{ x: 30, y: 50 }, {}, 50], [null, { face: 1.2 }, 20], [null, { face: 1.2 }, 20], [{ x: 45, y: 50 }, { face: { x: 0, y: 50 } }, 40],
    [{ x: 10, y: 50 }, { stop: false }, 30], [{ x: 10, y: 50 }, { face: 'run' }, 40],
  ];
  const runAll = (fast) => {
    MOTION_FAST.on = fast;
    const out = [];
    for (const attr of [{}, { SZY: 20, ZWI: 1, WYT: 1 }]) {
      const p = moveParams(attr, { gk: attr.SZY === 20 });
      let s = createState(10, 34, 0);
      for (const [target, opts, n] of plan) {
        for (let i = 0; i < n; i++) { s = stepMotion(s, target, DT, p, opts); out.push(s); }
      }
    }
    return out;
  };
  try {
    const a = runAll(true);
    const b = runAll(false);
    assert.equal(a.length, b.length);
    let maxD = 0;
    for (let i = 0; i < a.length; i++) for (const k of KEYS) maxD = Math.max(maxD, Math.abs(a[i][k] - b[i][k]));
    assert.ok(maxD < 1e-9, `największa różnica ${maxD}`);
    // Sam krok stojącego: identyczny bit w bit z pełnym krokiem.
    const p = moveParams({});
    for (const [target, opts] of [[{ x: 5, y: 5 }, {}], [null, {}], [{ x: 5.05, y: 5 }, { face: 'run' }], [{ x: 5, y: 5 }, { face: 0.7 }]]) {
      const st = { ...createState(5, 5, 0.7), fatigue: 0.4 };
      MOTION_FAST.on = true;
      const f = stepMotion(st, target, DT, p, opts);
      MOTION_FAST.on = false;
      const g = stepMotion(st, target, DT, p, opts);
      for (const k of KEYS) assert.equal(f[k], g[k], `${k} przy ${JSON.stringify([target, opts])}`);
    }
  } finally { MOTION_FAST.on = keep; }
});

test('zapamiętany kierunek biegu: ten sam wynik po zapisie stanu do JSON i po zmianie prędkości z zewnątrz', () => {
  const p = moveParams({});
  let s = createState(10, 34, 0);
  for (let i = 0; i < 15; i++) s = stepMotion(s, { x: 60, y: 40 }, DT, p);
  // Kierunek ważny (bieg trwa), po JSON: NaN -> null w polach pamięci przy innych stanach; tu sprawdzamy oba.
  const viaJson = JSON.parse(JSON.stringify(s));
  const keep = MOTION_FAST.on;
  try {
    for (const target of [{ x: 60, y: 40 }, { x: 10, y: 60 }]) {
      const a = stepMotion(s, target, DT, p);
      const b = stepMotion(viaJson, target, DT, p);
      for (const k of ['x', 'y', 'vx', 'vy', 'face', 'fatigue']) assert.equal(a[k], b[k]);
    }
    // Stan bez ważnego kierunku (stoi, head = NaN) po JSON ma null: kierunek liczony od nowa, nie z null.
    const stand = JSON.parse(JSON.stringify({ ...createState(10, 34, 0), vx: 3, vy: 3, hvx: 3, hvy: 3 }));
    assert.equal(stand.head, null);
    MOTION_FAST.on = false;
    const full = stepMotion(stand, { x: 10, y: 60 }, DT, p);
    MOTION_FAST.on = true;
    const fast = stepMotion(stand, { x: 10, y: 60 }, DT, p);
    for (const k of ['x', 'y', 'vx', 'vy', 'face']) assert.ok(Math.abs(full[k] - fast[k]) < 1e-12, k);
    // Prędkość zmieniona z zewnątrz (obrót o 90 st.) bez czyszczenia pamięci: wynik jak w pełnym kroku.
    const moved = { ...s, vx: -s.vy, vy: s.vx };
    MOTION_FAST.on = false;
    const g = stepMotion(moved, { x: 60, y: 40 }, DT, p);
    MOTION_FAST.on = true;
    const f = stepMotion(moved, { x: 60, y: 40 }, DT, p);
    for (const k of ['x', 'y', 'vx', 'vy', 'face', 'fatigue']) assert.ok(Math.abs(f[k] - g[k]) < 1e-12, `${k}: ${f[k]} / ${g[k]}`);
  } finally { MOTION_FAST.on = keep; }
});

test('zakręt w sprincie zwalnia (turnSlow), pogoda obniża też przyspieszenie, ogromna prędkość wejściowa bez NaN', () => {
  const p = moveParams({});
  // Cel 90 st. w bok i daleko (promień skrętu nie ogranicza): zwolnienie daje tylko turnSlow.
  const st = createState(30, 34, 0);
  st.vx = p.vSprint;
  const r = simulateRun(st, { x: 30, y: 34 + 60 }, p, { stop: false }, 3);
  const vMin = Math.min(...r.frames.slice(1).map((f) => f.v));
  assert.ok(vMin < 0.6 * p.vSprint, `najmniejsza prędkość w zakręcie ${vMin}`);
  // Pogoda: przyspieszenie maleje mocniej niż prędkość (osobny mnożnik).
  const dry = moveParams({});
  const rain = moveParams({}, { weather: 'deszcz' });
  const snow = moveParams({}, { weather: 'snieg' });
  assert.ok(snow.aMax < rain.aMax && rain.aMax < dry.aMax);
  assert.ok(Math.abs(rain.aMax / dry.aMax - ACT.move.weather.rain[1]) < 1e-12);
  assert.ok(Math.abs(snow.aMax / dry.aMax - ACT.move.weather.snow[1]) < 1e-12);
  // Czas do 5 m (prawie tylko rozpędzanie) w śniegu dłuższy także po odjęciu wpływu niższej prędkości maksymalnej.
  assert.ok(timeToReach(5, 0, snow) > timeToReach(5, 0, { ...snow, aMax: dry.aMax }));
  // Ogromna prędkość: przycięta do vInMaxK x sprint, bez NaN.
  for (const v of [1e200, -1e308, 1e30]) {
    const s = stepMotion({ ...createState(10, 10, 0), vx: v, vy: v / 3 }, { x: 50, y: 50 }, DT, p);
    assert.ok(['x', 'y', 'vx', 'vy', 'face', 'fatigue'].every((k) => Number.isFinite(s[k])), JSON.stringify(s));
    assert.ok(Math.hypot(s.vx, s.vy) <= ACT.move.vInMaxK * p.vSprint + 1e-9);
    assert.ok(Number.isFinite(timeToReachFrom({ ...createState(10, 10, 0), vx: v, vy: 0 }, { x: 0, y: 10 }, p)));
  }
});
