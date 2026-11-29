// Macierz stylów (Walka taktyk, krok 3a, docs/walka-taktyk.md rozdz. 9): każda para planów z STYLES
// (src/engine/tactix.js) gra ze sobą przy równych drużynach (ta sama kadra po obu stronach, teren neutralny,
// bez zmian trenera w meczu), na przemian jako gospodarz i gość. Wynik: różnica punktów na mecz (wiersz minus kolumna),
// efekty główne planów (najmniejsze kwadraty, suma 0), trafny plan wobec każdego rywala, procent wygranych.
// Nie jest częścią npm test (pomiar trwa minuty). Przykłady:
//   node tools/tactix-matrix.mjs                           (pełny silnik, 1000 meczów na parę, widzew)
//   node tools/tactix-matrix.mjs --n 3000 --clubs widzew,wisla-plock --workers 4
//   node tools/tactix-matrix.mjs --engine quick --n 20000  (mecze w tle)
//   node tools/tactix-matrix.mjs --tactix '{"rules":false,"zero":false,"quick":false}'   (stan sprzed kroku 3a)
//   node tools/tactix-matrix.mjs --plans-file plany.json --json wynik.json   (własne plany: { nazwa: { formation, instr } })
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : dflt;
};

async function runJob({ plans, a, b, clubs, n, from, engine, tactix, e2, tag }) {
  const T = await import('../src/engine/tactix.js');
  if (tactix) T.setTactix(tactix);
  const E2 = await import('../src/engine/engine2.js');
  if (e2) E2.setEngine2(e2);
  const { generateWorld, squadOf } = await import('../src/world/worldGen.js');
  const { createTactics } = await import('../src/engine/lineup.js');
  const { createMatch, runToEnd } = await import('../src/engine/match/match.js');
  const { quickMatch } = await import('../src/engine/quickSim.js');
  const { clubById } = await import('../src/data/clubs_pl.js');
  const { Rng } = await import('../src/core/rng.js');
  const world = generateWorld(9);
  const cfg = (club, plan, pre) => {
    const sq = squadOf(world, club).map((p) => ({ ...p, id: pre + p.id }));
    const P = plans[plan];
    return { club: { ...clubById(club), id: pre + club }, squad: sq, tactics: createTactics(sq, { formation: P.formation, instructions: P.instr, playerInstr: P.pi }), ai: false };
  };
  const sides = clubs.map((c) => [cfg(c, a, 'A'), cfg(c, b, 'B')]);
  const r = { a, b, n: 0, pa: 0, pb: 0, sq: 0, ga: 0, gb: 0, w: 0, d: 0, l: 0 };
  for (let i = from; i < from + n; i++) {
    const [A, B] = sides[i % sides.length];
    const swap = Math.floor(i / sides.length) % 2 === 1; // gospodarz na przemian dla każdego klubu
    const seed = `${tag}:${a}:${b}:${i}`;
    let s;
    if (engine === 'quick') {
      const h = swap ? B : A; const g = swap ? A : B;
      s = quickMatch({ squad: h.squad, tactics: h.tactics }, { squad: g.squad, tactics: g.tactics }, { neutral: true, refStrict: 1 }, new Rng(seed)).score;
    } else {
      const M = createMatch({ seed, home: swap ? B : A, away: swap ? A : B, ctx: { rank: 0, refStrict: 1, neutral: true } });
      s = runToEnd(M).score;
    }
    const [x, y] = swap ? [s[1], s[0]] : s;
    const p1 = x > y ? 3 : x === y ? 1 : 0; const p2 = x < y ? 3 : x === y ? 1 : 0;
    r.n++; r.pa += p1; r.pb += p2; r.sq += (p1 - p2) ** 2; r.ga += x; r.gb += y;
    if (x > y) r.w++; else if (x === y) r.d++; else r.l++;
  }
  return r;
}

if (!isMainThread) {
  parentPort.on('message', async (job) => {
    if (job === null) process.exit(0);
    parentPort.postMessage(await runJob(job));
  });
} else {
  const { STYLES } = await import('../src/engine/tactix.js');
  const plansFile = arg('plans-file', null);
  const allPlans = plansFile ? JSON.parse(fs.readFileSync(plansFile, 'utf8')) : STYLES;
  const names = (arg('plans', null)?.split(',') ?? Object.keys(allPlans));
  const plans = Object.fromEntries(names.map((k) => [k, allPlans[k]]));
  const n = Number(arg('n', 1000));
  const clubs = arg('clubs', 'widzew').split(',');
  const engine = arg('engine', 'full');
  const tactix = arg('tactix', null) ? JSON.parse(arg('tactix')) : null;
  const e2 = arg('e2', null) ? JSON.parse(arg('e2')) : null;
  const vs = arg('vs', null);
  const tag = arg('tag', 'tx');
  const nw = Number(arg('workers', 4));
  const chunk = Number(arg('chunk', 250));
  const pairs = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    if (vs && names[i] !== vs && names[j] !== vs) continue;
    pairs.push([names[i], names[j]]);
  }
  const jobs = [];
  for (const [a, b] of pairs) for (let f = 0; f < n; f += chunk) jobs.push({ plans, a, b, clubs, n: Math.min(chunk, n - f), from: f, engine, tactix, e2, tag });
  const acc = new Map();
  const t0 = Date.now();
  await new Promise((resolve, reject) => {
    let next = 0; let done = 0;
    const file = fileURLToPath(import.meta.url);
    const ws = Array.from({ length: Math.min(nw, jobs.length) }, () => new Worker(file));
    const feed = (w) => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.postMessage(null); };
    for (const w of ws) {
      w.on('message', (r) => {
        const k = `${r.a}|${r.b}`; const c = acc.get(k) ?? { a: r.a, b: r.b, n: 0, pa: 0, pb: 0, sq: 0, ga: 0, gb: 0, w: 0, d: 0, l: 0 };
        for (const f of ['n', 'pa', 'pb', 'sq', 'ga', 'gb', 'w', 'd', 'l']) c[f] += r[f];
        acc.set(k, c);
        if (++done === jobs.length) { for (const x of ws) x.terminate(); resolve(); } else feed(w);
      });
      w.on('error', reject);
      feed(w);
    }
  });
  const rows = [...acc.values()].map((c) => {
    const d = (c.pa - c.pb) / c.n;
    return { a: c.a, b: c.b, n: c.n, dPts: d, se: Math.sqrt(c.sq / c.n - d * d) / Math.sqrt(c.n), ppgA: c.pa / c.n, ppgB: c.pb / c.n, gA: c.ga / c.n, gB: c.gb / c.n, w: c.w / c.n, d: c.d / c.n, l: c.l / c.n };
  });
  const M = {}; const W = {};
  for (const r of rows) { M[r.a + '|' + r.b] = r.dPts; M[r.b + '|' + r.a] = -r.dPts; W[r.a + '|' + r.b] = r.w; W[r.b + '|' + r.a] = r.l; }
  const f2 = (v) => (v == null ? '     .' : (v >= 0 ? '+' : '') + v.toFixed(2)).padStart(6);
  console.log(`Macierz stylów: ${engine === 'quick' ? 'mecze w tle' : 'pełny silnik'}, ${n} meczów na parę, kluby ${clubs.join(', ')}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(`Różnica punktów na mecz (wiersz minus kolumna); błąd pary ok. ${(rows.reduce((s, r) => s + r.se, 0) / rows.length).toFixed(3)}`);
  console.log('      ' + names.map((x) => x.padStart(6)).join(''));
  for (const a of names) console.log(a.padEnd(6) + names.map((b) => f2(a === b ? null : M[a + '|' + b])).join(''));
  // Efekty główne: dPts(a, b) = r_a - r_b, suma r = 0 (najmniejsze kwadraty, iteracyjnie)
  let main = null;
  if (!vs) {
    const r = Object.fromEntries(names.map((x) => [x, 0]));
    for (let it = 0; it < 500; it++) for (const x of names) {
      let s = 0; let c = 0;
      for (const q of rows) { if (q.a === x) { s += q.dPts + r[q.b]; c++; } if (q.b === x) { s += -q.dPts + r[q.a]; c++; } }
      r[x] = s / c;
    }
    const m = names.reduce((s, x) => s + r[x], 0) / names.length; for (const x of names) r[x] -= m;
    let ss = 0; for (const q of rows) { const e = q.dPts - (r[q.a] - r[q.b]); ss += e * e; }
    main = r;
    console.log('Efekt główny planu (pkt/mecz wobec średniej):', names.map((x) => `${x} ${f2(r[x]).trim()}`).join(', '));
    console.log(`Reszta po efektach głównych (walka stylów), RMS ${Math.sqrt(ss / rows.length).toFixed(3)}`);
    // Trafny plan wobec każdego rywala
    const best = names.map((y) => {
      let bx = null; let bv = -Infinity;
      for (const x of names) if (x !== y && M[x + '|' + y] > bv) { bv = M[x + '|' + y]; bx = x; }
      return { y, x: bx, d: bv, w: W[bx + '|' + y] };
    });
    for (const q of best) console.log(`Na ${q.y}: najlepiej ${q.x} ${f2(q.d).trim()} pkt/mecz, wygrane ${(100 * q.w).toFixed(1)} %`);
    const avg = best.reduce((s, q) => s + q.d, 0) / best.length;
    const mx = Math.max(...rows.map((q) => Math.abs(q.dPts)));
    console.log(`Trafny plan średnio ${f2(avg).trim()} pkt/mecz, wygrane ${(100 * best.reduce((s, q) => s + q.w, 0) / best.length).toFixed(1)} %; najsilniejsza para ${mx.toFixed(2)}`);
  }
  for (const q of rows) console.log(`${q.a}-${q.b}: ${f2(q.dPts).trim()} ±${q.se.toFixed(3)}  W/R/P ${(100 * q.w).toFixed(1)}/${(100 * q.d).toFixed(1)}/${(100 * q.l).toFixed(1)}  gole ${q.gA.toFixed(2)}:${q.gB.toFixed(2)}`);
  const out = arg('json', null);
  if (out) fs.writeFileSync(out, JSON.stringify({ engine, n, clubs, tactix, names, rows, main }, null, 1));
}
