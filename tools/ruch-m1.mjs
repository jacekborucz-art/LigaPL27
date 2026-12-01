// Krok M1 (docs/plan-krok-m1.md): scenariusze ruchu jednego zawodnika na pustym boisku i pomiar kosztu.
// Liczy nazwane scenariusze funkcjami z src/engine/actions/motion.js i zapisuje tory do tools/ruch-m1-scenariusze.json
// (czyta go podgląd tools/podglad-ruchu.html). Format:
//   { version: 1, pitch: { w: 105, h: 68 }, dt: 0.2, scenarios: [ { id, title, desc,
//     players: [ { id, label, color, frames: [ [t, x, y, v, face], ... ] } ], targets: [ [x, y], ... ] } ] }
// t w sekundach, x 0-105 wzdłuż boiska, y 0-68, v w m/s, face (ustawienie ciała) w radianach, liczby do 2 miejsc.
// Zawodnicy jednego scenariusza mają tyle samo klatek (krótszy tor kończy się postojem w ostatnim miejscu).
// Pomiar kosztu: 22 zawodników x pełny mecz kroków (ok. 28 500 kroków na zawodnika, rozdz. 2.8); cel do 30 ms na PC [SZAC].
// Uruchomienie: node tools/ruch-m1.mjs. Nie jest częścią npm test (czasy zależą od komputera). Gra bez zmian.
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { ACT } from '../src/engine/actions/config.js';
import { moveParams, createState, stepMotion, timeToReachFrom, MOTION_FAST } from '../src/engine/actions/motion.js';

const DT = ACT.step;
const MV = ACT.move;
const OUT = new URL('./ruch-m1-scenariusze.json', import.meta.url);
const r2 = (v) => Math.round(v * 100) / 100;
const speedOf = (s) => Math.hypot(s.vx, s.vy);
// Opcje kroku zawsze w tym samym kształcie { speed, face, stop } (jak przyszły silnik: stały kształt obiektu opcji
// pozwala silnikowi JS czytać pola szybko; różne kształty spowalniają stepMotion także w pomiarze kosztu).
const moveOpts = (o = {}) => ({ speed: o.speed ?? 'sprint', face: o.face ?? 'run', stop: o.stop ?? true });

/**
 * Tor zawodnika z kolejnych odcinków. Odcinek: { target: [x, y], opts, until } gdzie until:
 * 'arrive' (stanął w 0,3 m od celu), 'pass' (minął się z celem w 1 m) albo liczba sekund; maxT zabezpiecza.
 */
function runLegs(state, params, legs) {
  let s = { ...state };
  let t = 0;
  const frames = [[0, r2(s.x), r2(s.y), r2(speedOf(s)), r2(s.face)]];
  for (const leg of legs) {
    const target = leg.target ? { x: leg.target[0], y: leg.target[1] } : null;
    const maxT = leg.maxT ?? 60;
    const opts = moveOpts(leg.opts);
    for (let lt = 0; lt < maxT - 1e-9;) {
      if (target && typeof leg.until === 'string') {
        const d = Math.hypot(target.x - s.x, target.y - s.y);
        if (leg.until === 'arrive' && d <= MV.arriveR && speedOf(s) <= MV.vStill) break;
        if (leg.until === 'pass' && d <= MV.passR) break;
      }
      if (typeof leg.until === 'number' && lt >= leg.until - 1e-9) break;
      s = stepMotion(s, target, DT, params, opts);
      lt += DT;
      t += DT;
      frames.push([r2(t), r2(s.x), r2(s.y), r2(speedOf(s)), r2(s.face)]);
    }
  }
  return { frames, state: s };
}

/** Wyrównanie liczby klatek graczy scenariusza (postój w ostatnim miejscu, v = 0). */
function pad(players) {
  const n = Math.max(...players.map((p) => p.frames.length));
  for (const p of players) {
    const last = p.frames[p.frames.length - 1];
    while (p.frames.length < n) p.frames.push([r2(p.frames.length * DT), last[1], last[2], 0, last[4]]);
  }
  return players;
}

const player = (id, label, color, run) => ({ id, label, color, frames: run.frames });
const moving = (x, y, face, v) => ({ ...createState(x, y, face), vx: Math.cos(face) * v, vy: Math.sin(face) * v });

function scenarios() {
  const out = [];

  // 1. Sprint 30 m: szybki i wolny obok siebie, linia 30 m w x = 50, potem hamowanie i postój w x = 58.
  {
    const legs = (y) => [{ target: [50, y], opts: { stop: false }, until: 'pass' }, { target: [58, y], until: 'arrive' }];
    const fast = moveParams({ SZY: 18 });
    const slow = moveParams({ SZY: 8 });
    out.push({
      id: 'sprint-30m', title: 'Sprint 30 m: SZY 18 i SZY 8',
      desc: 'Obaj ruszają z miejsca w x = 20 m, linia 30 m to x = 50 m. Szybszy rozpędza się mocniej i mija linię wyraźnie wcześniej (ok. 4,0 s wobec 4,45 s; przeciętny SZY 10 ok. 4,35 s), potem obaj hamują i stają. Szczytowa prędkość ok. 9,4 m/s wobec 8,2 m/s.',
      players: pad([
        player('p1', 'SZY 18', '#e33', runLegs(createState(20, 30, 0), fast, legs(30))),
        player('p2', 'SZY 8', '#36c', runLegs(createState(20, 38, 0), slow, legs(38))),
      ]),
      targets: [[50, 30], [50, 38], [58, 30], [58, 38]],
    });
  }

  // 2. Zygzak przez 4 pachołki, zwinny i mało zwinny.
  {
    const cones = [[35, 24], [45, 44], [55, 24], [65, 44]];
    const legs = [...cones.map((c) => ({ target: c, opts: { stop: false }, until: 'pass' })), { target: [75, 34], until: 'arrive' }];
    out.push({
      id: 'zygzak', title: 'Zygzak przez 4 pachołki: ZWI 18 i ZWI 6',
      desc: 'Bieg sprintem przez pachołki bez zatrzymania. Przed każdym ostrym zakrętem zawodnik zwalnia i skręca łukiem; zwinniejszy skręca ciaśniej i traci mniej prędkości.',
      players: pad([
        player('p1', 'ZWI 18', '#e33', runLegs(createState(25, 34, 0), moveParams({ ZWI: 18 }), legs)),
        player('p2', 'ZWI 6', '#36c', runLegs(createState(25, 34, 0), moveParams({ ZWI: 6 }), legs)),
      ]),
      targets: [...cones, [75, 34]],
    });
  }

  // 3. Zwrot o 180 st.: w pełnym sprincie i w truchcie, cel 15 m za plecami.
  {
    const p = moveParams({});
    out.push({
      id: 'zwrot-180', title: 'Zwrot o 180 stopni: sprint i trucht',
      desc: 'Obaj biegną w prawo i dostają cel 15 m za plecami. Ze sprintu zawodnik najpierw hamuje, wybiega ok. 4 m za punkt zwrotu i zawraca łukiem (ok. 2 s), z truchtu zawraca szybciej i ciaśniej (ok. 1,4 s, wybieg poniżej 1 m).',
      players: pad([
        player('p1', 'sprint', '#e33', runLegs(moving(45, 28, 0, p.vSprint), p, [{ target: [30, 28], opts: { speed: 'sprint' }, until: 'arrive' }])),
        player('p2', 'trucht', '#36c', runLegs(moving(45, 40, 0, p.vJog), p, [{ target: [30, 40], opts: { speed: 'jog' }, until: 'arrive' }])),
      ]),
      targets: [[30, 28], [30, 40]],
    });
  }

  // 4. Bieg przodem, bokiem i tyłem (ciało zwrócone na punkt), ZWI 10.
  {
    const p = moveParams({});
    out.push({
      id: 'tylem-bokiem', title: 'Bieg przodem, bokiem i tyłem',
      desc: 'Trzech zawodników biegnie 20 m w prawo. Pierwszy przodem, drugi patrzy w bok (na trybuny), trzeci tyłem (na własną bramkę). Bokiem wolniej, tyłem najwolniej.',
      players: pad([
        player('p1', 'przodem', '#e33', runLegs(createState(30, 24, 0), p, [{ target: [50, 24], until: 'arrive' }])),
        player('p2', 'bokiem', '#2a2', runLegs(createState(30, 34, -Math.PI / 2), p, [{ target: [50, 34], opts: { face: { x: 40, y: -100 } }, until: 'arrive' }])),
        player('p3', 'tyłem', '#36c', runLegs(createState(30, 44, Math.PI), p, [{ target: [50, 44], opts: { face: { x: -100, y: 44 } }, until: 'arrive' }])),
      ]),
      targets: [[50, 24], [50, 34], [50, 44]],
    });
  }

  // 5. 10 sprintów 30 m tam i z powrotem, potem minuta marszu: WYT 18 i WYT 5.
  {
    const legs = (y) => [
      ...Array.from({ length: 10 }, (_, k) => ({ target: [k % 2 === 0 ? 60 : 30, y], until: 'arrive' })),
      { target: [30, y], opts: { speed: 'walk' }, until: 60, maxT: 60 },
      { target: [60, y], until: 'arrive' },
    ];
    out.push({
      id: 'sprinty-10', title: '10 sprintów z rzędu i minuta marszu: WYT 18 i WYT 5',
      desc: 'Sprinty 30 m tam i z powrotem z zatrzymaniem na końcu. Szczyt prędkości spada z każdym sprintem (mniej przy wysokiej WYT). Po minucie marszu ostatni sprint jest znów prawie tak szybki jak pierwszy.',
      players: pad([
        player('p1', 'WYT 18', '#e33', runLegs(createState(30, 30, 0), moveParams({ WYT: 18 }), legs(30))),
        player('p2', 'WYT 5', '#36c', runLegs(createState(30, 38, 0), moveParams({ WYT: 5 }), legs(38))),
      ]),
      targets: [[30, 30], [60, 30], [30, 38], [60, 38]],
    });
  }

  // 6. Zatrzymanie na celu bez przestrzelenia: sprint, trucht, marsz.
  {
    const p = moveParams({});
    const leg = (y, speed) => [{ target: [50, y], opts: { speed }, until: 'arrive' }];
    out.push({
      id: 'stop-na-celu', title: 'Zatrzymanie na celu: sprint, trucht, marsz',
      desc: 'Każdy biegnie 25 m do celu i staje w promieniu 0,3 m. Ze sprintu hamuje wcześniej (ok. 5 m przed celem), bez minięcia celu i bez kołysania wokół niego.',
      players: pad([
        player('p1', 'sprint', '#e33', runLegs(createState(25, 24, 0), p, leg(24, 'sprint'))),
        player('p2', 'trucht', '#2a2', runLegs(createState(25, 34, 0), p, leg(34, 'jog'))),
        player('p3', 'marsz', '#36c', runLegs(createState(25, 44, 0), p, leg(44, 'walk'))),
      ]),
      targets: [[50, 24], [50, 34], [50, 44]],
    });
  }

  // 7. Pogoda: sucho, deszcz, śnieg.
  {
    const leg = (y) => [{ target: [60, y], opts: { stop: false }, until: 'pass' }, { target: [68, y], until: 'arrive' }];
    out.push({
      id: 'pogoda', title: 'Sprint 30 m: sucho, deszcz, śnieg',
      desc: 'Ten sam zawodnik na suchej, mokrej i zaśnieżonej murawie. W deszczu trochę wolniej, w śniegu wyraźniej (mniejsza prędkość i przyspieszenie).',
      players: pad([
        player('p1', 'sucho', '#e33', runLegs(createState(30, 24, 0), moveParams({}), leg(24))),
        player('p2', 'deszcz', '#2a2', runLegs(createState(30, 34, 0), moveParams({}, { weather: 'deszcz' }), leg(34))),
        player('p3', 'śnieg', '#36c', runLegs(createState(30, 44, 0), moveParams({}, { weather: 'snieg' }), leg(44))),
      ]),
      targets: [[60, 24], [60, 34], [60, 44]],
    });
  }

  // 8. Bramkarz: obrót w miejscu i krótki wypad w bok.
  {
    const legs = (y) => [
      { target: [6, y], opts: { face: { x: 105, y: 34 } }, until: 1 },
      { target: [6, y], opts: { face: { x: 0, y: 34 } }, until: 1.4 },
      { target: [6, y + 5], opts: { face: { x: 105, y: 34 } }, until: 'arrive' },
    ];
    out.push({
      id: 'bramkarz', title: 'Bramkarz i zawodnik z pola: obrót i krok w bok',
      desc: 'Obaj stoją, odwracają się plecami do boiska i z powrotem, potem przesuwają się 5 m bokiem z twarzą do boiska. Bramkarz obraca się szybciej.',
      players: pad([
        player('p1', 'bramkarz', '#e90', runLegs(createState(6, 24, 0), moveParams({}, { gk: true }), legs(24))),
        player('p2', 'z pola', '#36c', runLegs(createState(6, 40, 0), moveParams({}), legs(40))),
      ]),
      targets: [[6, 29], [6, 45]],
    });
  }
  return out;
}

/**
 * Koszt: 22 zawodników przez cały mecz (95 minut kroków po DT), nowe cele co 5 s.
 * mix false: 100 % biegu (poziomy biegu na zmianę, część odcinków z zatrzymaniem na celu).
 * mix true: mieszanka jak w meczu (decyzja architekta Dec 1, 2026): 40 % stoi (cel = własna pozycja, ciało w kierunku
 * biegu), 40 % trucht, 20 % sprint (zawodnicy wg i % 5: 0-1 stoją, 2-3 trucht, 4 sprint).
 */
function perf(mix) {
  const N = 22;
  const steps = Math.round((95 * 60) / DT);
  const levels = ['jog', 'sprint', 'walk', 'run'];
  const params = Array.from({ length: N }, (_, i) => moveParams({ SZY: 1 + (i * 7) % 20, ZWI: 1 + (i * 11) % 20, SIL: 1 + (i * 5) % 20, WYT: 1 + (i * 3) % 20 }, { gk: i % 11 === 0 }));
  const states = params.map((_, i) => createState(10 + (i % 11) * 8, 10 + Math.floor(i / 11) * 40, 0));
  const targets = states.map((s) => ({ x: s.x, y: s.y }));
  const opts = states.map(() => moveOpts({ speed: 'jog' }));
  const t0 = performance.now();
  for (let k = 0; k < steps; k++) {
    if (k % 25 === 0) {
      for (let i = 0; i < N; i++) {
        // Cele z prostego wzoru (bez losowania), po całym boisku.
        const a = k * 0.013 + i * 1.7;
        targets[i].x = 52.5 + 45 * Math.sin(a * 1.3);
        targets[i].y = 34 + 28 * Math.cos(a * 0.7);
        opts[i].speed = levels[(k / 25 + i) % 4];
        opts[i].stop = (k / 25 + i) % 3 !== 0;
        if (mix) {
          const role = i % 5;
          if (role < 2) { targets[i].x = states[i].x; targets[i].y = states[i].y; opts[i].stop = true; }
          opts[i].speed = role === 4 ? 'sprint' : 'jog';
        }
      }
    }
    for (let i = 0; i < N; i++) stepMotion(states[i], targets[i], DT, params[i], opts[i], states[i]);
  }
  const ms = performance.now() - t0;
  const bad = states.some((s) => !Number.isFinite(s.x + s.y + s.vx + s.vy + s.face + s.fatigue));
  return { ms, steps, total: steps * N, bad };
}

/**
 * Koszt timeToReachFrom: zapytania na siatce (kąt 0-180 st. co 15, odległość 3-60 m, prędkość 0-sprint);
 * osobno zawodnik zwrócony do celu (wzór) i zwrot (bieg „na sucho” krok po kroku).
 */
function ttrCost() {
  const p = moveParams({});
  const qs = [];
  for (let deg = 0; deg <= 180; deg += 15) {
    for (const d of [3, 8, 20, 45, 60]) {
      for (const vf of [0, 0.5, 1]) {
        const a = (deg * Math.PI) / 180;
        qs.push({ st: { ...createState(50, 34, a), vx: Math.cos(a) * vf * p.vSprint, vy: Math.sin(a) * vf * p.vSprint }, t: { x: 50 + d, y: 34 }, straight: deg === 0 });
      }
    }
  }
  const run = (sel) => {
    const list = qs.filter(sel);
    let acc = 0;
    for (const q of list) acc += timeToReachFrom(q.st, q.t, p);
    const reps = 200;
    const t0 = performance.now();
    for (let k = 0; k < reps; k++) for (const q of list) acc += timeToReachFrom(q.st, q.t, p);
    return { us: ((performance.now() - t0) * 1000) / (reps * list.length), n: list.length, acc };
  };
  const a = run((q) => q.straight);
  const b = run((q) => !q.straight);
  console.log(`Koszt timeToReachFrom: zwrócony do celu (wzór) ${a.us.toFixed(2)} us na zapytanie (${a.n} zapytań), zwrot (bieg na sucho) ${b.us.toFixed(2)} us (${b.n} zapytań)`);
}

/** 5 pomiarów po rozgrzewce; wypisuje medianę, najlepszy i najgorszy. */
function measure(label, mix) {
  const runs = [];
  perf(mix);
  for (let i = 0; i < 5; i++) runs.push(perf(mix));
  runs.sort((a, b) => a.ms - b.ms);
  const med = runs[2];
  console.log(`  ${label}: mediana ${med.ms.toFixed(1)} ms, najlepszy ${runs[0].ms.toFixed(1)} ms, najgorszy ${runs[4].ms.toFixed(1)} ms, ${(med.ms * 1e6 / med.total).toFixed(0)} ns na krok; cel do 30 ms na PC [SZAC]: ${med.ms <= 30 ? 'spełniony' : 'NIE spełniony'}${runs.some((r) => r.bad) ? '; BŁĄD: NaN w stanie' : ''}`);
  return med;
}

// Pomiar przed scenariuszami (stepMotion widzi tylko jeden kształt danych, jak w przyszłym silniku ze stałymi
// kształtami) i po nich (różne kształty celów i opcji z narzędzia, ostrożniejszy szacunek).
const N_STEPS = Math.round((95 * 60) / DT);
console.log(`Koszt: 22 zawodników x ${N_STEPS} kroków = ${22 * N_STEPS} kroków-zawodnik na mecz (5 pomiarów po rozgrzewce)`);
measure('przed scenariuszami, mieszanka meczowa (40 % stoi, 40 % trucht, 20 % sprint)', true);
measure('przed scenariuszami, 100 % biegu', false);

// Próg sprintu w pomiarze obciążenia: powyżej 7 m/s (zalecenie fizjoterapeuty, docs/przeglad-fizjo-m1.md; przy SZY 10
// szczyt sprintu to ok. 8,4 m/s, więc próg do ustalenia przy kalibracji kroku B). [SZAC]
const SPRINT_V = 7;

/** Obciążenie z klatek toru: dystans (m), liczba sprintów (wejść powyżej SPRINT_V) i dystans sprintu (m). */
function loadOf(frames) {
  let dist = 0;
  let sprints = 0;
  let sprintDist = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    const d = Math.hypot(b[1] - a[1], b[2] - a[2]);
    dist += d;
    if ((a[3] + b[3]) / 2 > SPRINT_V) sprintDist += d;
    if (a[3] <= SPRINT_V && b[3] > SPRINT_V) sprints++;
  }
  return { dist, sprints, sprintDist };
}

ttrCost();

const sc = scenarios();
const data = { version: 1, pitch: { w: 105, h: 68 }, dt: DT, scenarios: sc };
fs.writeFileSync(OUT, `${JSON.stringify(data)}
`);
console.log(`Zapisano ${OUT.pathname.split('/').slice(-2).join('/')}: ${sc.length} scenariuszy`);
for (const s of sc) {
  const info = s.players.map((p) => {
    const vmax = Math.max(...p.frames.map((f) => f[3]));
    const moved = p.frames.findLastIndex((f, i) => i > 0 && (f[1] !== p.frames[i - 1][1] || f[2] !== p.frames[i - 1][2]));
    return `${p.label}: ${p.frames[Math.max(0, moved)][0]} s, vmax ${vmax}`;
  });
  console.log(`  ${s.id.padEnd(14)} ${info.join('; ')}`);
}
console.log(`Obciążenie w scenariuszach (dystans, sprinty powyżej ${SPRINT_V} m/s, dystans sprintu):`);
for (const s of sc) {
  const info = s.players.map((p) => {
    const l = loadOf(p.frames);
    return `${p.label}: ${l.dist.toFixed(1)} m, ${l.sprints} spr., ${l.sprintDist.toFixed(1)} m`;
  });
  console.log(`  ${s.id.padEnd(14)} ${info.join('; ')}`);
}
measure('po scenariuszach, mieszanka meczowa', true);
measure('po scenariuszach, 100 % biegu', false);
// Dla porównania: bez szybkich ścieżek (bez zapamiętanego kąta biegu i bez skrótu dla stojących).
MOTION_FAST.on = false;
measure('bez szybkich ścieżek, mieszanka meczowa', true);
measure('bez szybkich ścieżek, 100 % biegu', false);
MOTION_FAST.on = true;
