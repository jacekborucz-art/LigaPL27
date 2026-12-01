// Krok M1, kalibracja ruchu (docs/kalibracja-m1.md): tabela wyników ruchu dla typowych profili zawodników, liczona
// funkcjami z src/engine/actions/motion.js i stałymi ACT.move. Porównanie z ogólną wiedzą o piłkarzach [SZAC]
// (zakresy docelowe w docs/kalibracja-m1.md). Bez losowania, bez zapisu plików. Gra bez zmian.
// Uruchomienie: node tools/ruch-m1-kalibracja.mjs
// Próba innych stałych bez zmiany config.js (tylko w pamięci, do porównań): node tools/ruch-m1-kalibracja.mjs '{"vRef":2}'
//
// Kolumny:
//   5 m, 10 m, 20 m, 30 m  czas od startu z miejsca (pierwszy ruch = 0 s, bez czasu reakcji) do linii, s;
//   vmax                   szczyt prędkości na 40 m, m/s (i km/h);
//   a, ham.                przyspieszenie i hamowanie z moveParams, m/s2;
//   stop                   droga zatrzymania z pełnego sprintu (cel = brak, hamowanie do zera), m;
//   505                    test 5-0-5: rozbieg 10 m, 5 m do linii, zatrzymanie, zwrot 180 st., 5 m z powrotem; czas
//                          od przecięcia bramki (10 m) do powrotu przez nią, s;
//   180 sp                 zwrot o 180 st. z pełnego sprintu bez planowania (cel 15 m za plecami, bieg przez punkt):
//                          czas do biegu w stronę celu (kierunek do 10 st. od celu), s, i wybieg za punkt zwrotu, m;
//   bok, tył               szczyt prędkości na 20 m z ciałem w bok (90 st.) i tyłem (180 st.), m/s;
//   trucht                 prędkość truchtu, m/s;
//   RS ciąg                10 sprintów 30 m tam i z powrotem bez przerwy (scenariusz testu M1): spadek szczytu
//                          prędkości 1. -> 10., %;
//   RSA                    10 sprintów 30 m z miejsca co 30 s (marsz między sprintami, typowy test RSA): spadek
//                          czasu Sdec = 100 x (suma czasów / (10 x najlepszy) - 1), %;
//   T1/2                   po RS ciąg: czas marszu do połowy zmęczenia chwilowego, s; T90 do 10 %, s;
//   R sp, a_lat            skręt o 90 st. z pełnego sprintu (cel 20 m w bok, bieg przez punkt): promień łuku w pierwszym
//                          kroku skrętu (przy pełnej prędkości), m, i największe przyspieszenie boczne v x omega, m/s2;
//   obrót                  obrót ciała o 180 st. w miejscu, s.
import { ACT } from '../src/engine/actions/config.js';
import { moveParams, createState, stepMotion, simulateRun } from '../src/engine/actions/motion.js';

const DT = ACT.step;
const MV = ACT.move;
if (process.argv[2]) Object.assign(MV, JSON.parse(process.argv[2]));
const speedOf = (s) => Math.hypot(s.vx, s.vy);

// Profile: mediany SZY, ZWI, SIL, WYT grup z rozkładu świata generateWorld(7) (kadry pierwszych drużyn bez rezerw,
// docs/kalibracja-m1.md); szybki skrzydłowy i wolny ŚO to skraje (p95 i p5) Ekstraklasy, SZY 18 to maksimum w świecie.
const PROFILES = [
  ['Ekstraklasa, przeciętny z pola', { SZY: 12, ZWI: 11, SIL: 11, WYT: 11 }],
  ['Ekstraklasa, szybki skrzydłowy', { SZY: 18, ZWI: 15, SIL: 10, WYT: 11 }],
  ['Ekstraklasa, wolny ŚO', { SZY: 7, ZWI: 9, SIL: 14, WYT: 10 }],
  ['Ekstraklasa, bramkarz', { SZY: 11, ZWI: 11, SIL: 10, WYT: 11 }, true],
  ['I liga, przeciętny z pola', { SZY: 10, ZWI: 9, SIL: 9, WYT: 10 }],
  ['II liga, przeciętny z pola', { SZY: 8, ZWI: 7, SIL: 7, WYT: 8 }],
  ['III liga, przeciętny z pola', { SZY: 7, ZWI: 6, SIL: 7, WYT: 7 }],
  ['III liga, bramkarz', { SZY: 6, ZWI: 6, SIL: 7, WYT: 6 }, true],
  ['atrybuty 10 (odniesienie)', {}],
  ['atrybuty 1 (skrajny)', { SZY: 1, ZWI: 1, SIL: 1, WYT: 1 }],
  ['atrybuty 20 (skrajny)', { SZY: 20, ZWI: 20, SIL: 20, WYT: 20 }],
  ['WYT 18 (reszta 10)', { WYT: 18 }],
  ['WYT 5 (reszta 10)', { WYT: 5 }],
];

/** Czas przecięcia linii x = X w kierunku dir (+1 lub -1) od klatki from (interpolacja liniowa). */
function crossX(frames, X, dir = 1, from = 1) {
  for (let i = Math.max(1, from); i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    if ((dir > 0 && a.x < X && b.x >= X) || (dir < 0 && a.x > X && b.x <= X)) return a.t + ((X - a.x) / (b.x - a.x)) * (b.t - a.t);
  }
  return NaN;
}

/** Ruch krok po kroku po odcinkach [{ target, opts, until: 'arrive' | 'pass' | sekundy }]; klatki { t, x, y, v, vx, vy, f }. */
function legs(state, p, list) {
  let s = { ...state };
  let t = 0;
  const frames = [{ t, x: s.x, y: s.y, v: speedOf(s), vx: s.vx, vy: s.vy, f: s.fatigue }];
  for (const leg of list) {
    const target = leg.target ? { x: leg.target[0], y: leg.target[1] } : null;
    for (let lt = 0; lt < (leg.maxT ?? 120) - 1e-9;) {
      if (target && leg.until === 'arrive' && Math.hypot(target.x - s.x, target.y - s.y) <= MV.arriveR && speedOf(s) <= MV.vStill) break;
      if (target && leg.until === 'pass' && Math.hypot(target.x - s.x, target.y - s.y) <= MV.passR) break;
      if (leg.until === 'still' && speedOf(s) <= MV.vStill && lt > 0) break;
      if (typeof leg.until === 'number' && lt >= leg.until - 1e-9) break;
      s = stepMotion(s, target, DT, p, leg.opts ?? {});
      lt += DT;
      t += DT;
      frames.push({ t, x: s.x, y: s.y, v: speedOf(s), vx: s.vx, vy: s.vy, f: s.fatigue });
    }
  }
  return { frames, state: s };
}

const moving = (p, x, y, ang, v) => ({ ...createState(x, y, ang), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v });

function metrics(attr, gk) {
  const p = moveParams(attr, { gk });
  const out = { p };
  // Sprint z miejsca, bieg przez linie.
  const sp = simulateRun(createState(0, 34, 0), { x: 100, y: 34 }, p, { stop: false }, 20);
  for (const d of [5, 10, 20, 30]) out[`t${d}`] = crossX(sp.frames, d);
  out.vmax = Math.max(...sp.frames.filter((f) => f.x <= 40).map((f) => f.v));
  // Droga zatrzymania z pełnego sprintu.
  const br = legs(moving(p, 0, 34, 0, p.vSprint), p, [{ target: null, until: 'still', maxT: 10 }]);
  out.stop = br.state.x;
  // 5-0-5: start w x = 0, bramka x = 10, linia zwrotu x = 15.
  const t505 = legs(createState(0, 34, 0), p, [
    { target: [15, 34], until: 'arrive', maxT: 20 },
    { target: [0, 34], opts: { stop: false }, until: 'pass', maxT: 20 },
  ]);
  const tIn = crossX(t505.frames, 10, 1);
  const iTurn = t505.frames.findIndex((f) => f.x >= 14);
  out.t505 = crossX(t505.frames, 10, -1, iTurn) - tIn;
  // Zwrot o 180 st. z pełnego sprintu bez planowania.
  const tr = simulateRun(moving(p, 50, 34, 0, p.vSprint), { x: 35, y: 34 }, p, { stop: false }, 20);
  const fi = tr.frames.findIndex((q, i) => {
    if (i === 0 || q.v <= MV.vStill) return false;
    const pr = tr.frames[i - 1];
    const dx = q.x - pr.x;
    return dx < 0 && Math.abs(Math.atan2(q.y - pr.y, dx)) > Math.PI - (10 * Math.PI) / 180;
  });
  out.t180 = fi > 0 ? tr.frames[fi].t : NaN;
  out.over180 = Math.max(...tr.frames.map((q) => q.x)) - 50;
  // Bok i tył: 20 m, ciało w bok albo tyłem.
  const look = (face0, faceP) => {
    const r = simulateRun(createState(10, 34, face0), { x: 30, y: 34 }, p, { face: faceP }, 30);
    return Math.max(...r.frames.map((f) => f.v));
  };
  out.side = look(-Math.PI / 2, { x: 20, y: -100 });
  out.back = look(Math.PI, { x: -100, y: 34 });
  out.jog = p.vJog;
  // RS ciąg: 10 x 30 m tam i z powrotem z zatrzymaniem, bez przerwy.
  let s = createState(30, 34, 0);
  const peaks = [];
  for (let k = 0; k < 10; k++) {
    const r = simulateRun(s, { x: k % 2 === 0 ? 60 : 30, y: 34 }, p, {}, 30);
    peaks.push(Math.max(...r.frames.map((f) => f.v)));
    s = r.state;
  }
  out.rsDec = 100 * (1 - peaks[9] / peaks[0]);
  out.fat10 = s.fatigue;
  // Powrót w marszu po RS ciąg.
  const f0 = s.fatigue;
  const w = legs(s, p, [{ target: [s.x + 200, 34], opts: { speed: 'walk', stop: false }, until: 240, maxT: 240 }]);
  const half = w.frames.find((f) => f.f <= f0 / 2);
  const ten = w.frames.find((f) => f.f <= f0 / 10);
  out.rec50 = half ? half.t : NaN;
  out.rec90 = ten ? ten.t : NaN;
  // RSA: 10 x 30 m z miejsca co 30 s (sprint, zatrzymanie, marsz z powrotem na start, postój do pełnych 30 s).
  let st = createState(0, 34, 0);
  const times = [];
  for (let k = 0; k < 10; k++) {
    st = { ...st, x: 0, y: 34, vx: 0, vy: 0, face: 0 };
    const r = legs(st, p, [{ target: [30, 34], opts: { stop: false }, until: 'pass', maxT: 20 }, { target: [36, 34], until: 'arrive', maxT: 20 }]);
    times.push(crossX(r.frames, 29.999));
    const used = r.frames[r.frames.length - 1].t;
    const back = legs(r.state, p, [{ target: [0, 34], opts: { speed: 'walk' }, until: Math.max(0, 30 - used), maxT: 30 }]);
    st = back.state;
  }
  const best = Math.min(...times);
  out.rsa = 100 * (times.reduce((a, b) => a + b, 0) / (10 * best) - 1);
  // Skręt o 90 st. z pełnego sprintu: promień i przyspieszenie boczne.
  const cv = legs(moving(p, 20, 10, 0, p.vSprint), p, [{ target: [20, 30], opts: { stop: false }, until: 'pass', maxT: 20 }]);
  let rFirst = NaN;
  let aLat = 0;
  for (let i = 1; i < cv.frames.length; i++) {
    const a = cv.frames[i - 1];
    const b = cv.frames[i];
    if (a.v <= MV.vStill || b.v <= MV.vStill) continue;
    const dth = Math.abs(Math.atan2(a.vx * b.vy - a.vy * b.vx, a.vx * b.vx + a.vy * b.vy));
    if (dth < 1e-6) continue;
    const vm = (a.v + b.v) / 2;
    if (!Number.isFinite(rFirst)) rFirst = vm * DT / dth;
    aLat = Math.max(aLat, vm * dth / DT);
  }
  out.rTurn = rFirst;
  out.aLat = aLat;
  // Obrót ciała o 180 st. w miejscu.
  let q = createState(50, 34, 0);
  let n = 0;
  while (Math.abs(Math.atan2(Math.sin(q.face - Math.PI), Math.cos(q.face - Math.PI))) > 1e-6 && n < 50) {
    q = stepMotion(q, { x: 50, y: 34 }, DT, p, { face: Math.PI });
    n++;
  }
  out.pivot = n * DT;
  return out;
}

const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '-');
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
const f0 = (v) => (Number.isFinite(v) ? v.toFixed(0) : '-');
const rows = PROFILES.map(([name, attr, gk]) => ({ name, attr, gk: !!gk, m: metrics(attr, !!gk) }));
const head = ['profil', 'SZY/ZWI/SIL/WYT', '5 m', '10 m', '20 m', '30 m', 'vmax m/s (km/h)', 'a', 'ham.', 'stop m', '505 s', '180 sp s (wybieg m)', 'bok', 'tył', 'trucht', 'RS ciąg %', 'RSA %', 'T1/2 s', 'T90 s', 'R sp m', 'a_lat', 'obrót s'];
console.log(`ACT.move: sprint0 ${MV.sprint0}, sprintSzy ${MV.sprintSzy}, sprintMax ${MV.sprintMax}, acc0 ${MV.acc0}, accSzy ${MV.accSzy}, omega0Deg ${MV.omega0Deg}, vRef ${MV.vRef}, effGain ${MV.effGain}, effWyt ${MV.effWyt}, effRec ${MV.effRec}, fatSprint ${MV.fatSprint}${process.argv[2] ? ' (nadpisane w pamięci)' : ''}`);
console.log(`| ${head.join(' | ')} |`);
console.log(`|${head.map(() => '---').join('|')}|`);
for (const { name, attr, gk, m } of rows) {
  const a = (k) => attr[k] ?? 10;
  console.log(`| ${name}${gk ? ' (BR)' : ''} | ${a('SZY')}/${a('ZWI')}/${a('SIL')}/${a('WYT')} | ${f2(m.t5)} | ${f2(m.t10)} | ${f2(m.t20)} | ${f2(m.t30)} | ${f2(m.vmax)} (${f1(m.vmax * 3.6)}) | ${f2(m.p.aMax)} | ${f2(m.p.decel)} | ${f1(m.stop)} | ${f2(m.t505)} | ${f2(m.t180)} (${f1(m.over180)}) | ${f2(m.side)} | ${f2(m.back)} | ${f2(m.jog)} | ${f1(m.rsDec)} | ${f1(m.rsa)} | ${f0(m.rec50)} | ${f0(m.rec90)} | ${f1(m.rTurn)} | ${f1(m.aLat)} | ${f1(m.pivot)} |`);
}
