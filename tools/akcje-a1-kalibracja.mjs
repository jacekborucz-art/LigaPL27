// Silnik akcji, krok A.1: kalibracja cienia ataku pozycyjnego (docs/kalibracja-a1.md, docs/silnik-akcje.md rozdz. 4.2).
// Para "dziś wobec cienia" na tych samych sytuacjach: dla każdej akcji POZ, w której cień zapisał ciąg (M.shadow.poz),
// narzędzie bierze z tej samej minuty dzisiejszy skutek (zdarzenia fazy akcji: strzał POZ, rożny, spalony, błąd obrony,
// strata) i dzisiejszą szansę przełamania sig(brk) z tych samych składników co phaseAction (K.brkBase.POZ,
// K.kBreak x delta, A.P.brk, matchupBrk, M.mx.brk.POZ). Sondy (registerPhase przed i po fazie akcji) tylko czytają stan,
// nie losują i nic nie zapisują w meczu. Mecze: różne kluby z lig 1-4 (generateWorld), losowe formacje i instrukcje.
// Uruchomienie: node tools/akcje-a1-kalibracja.mjs [mecze] [--workers=4] [--act='{"c":0.12}'] [--json=plik] [--quiet]
//   --act   tymczasowe nadpisanie stałych ACT tylko w tym przebiegu (szukanie liczb; plik config.js bez zmian)
// Nie jest częścią npm test.
import os from 'node:os';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };

function deepMerge(dst, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') deepMerge(dst[k], v);
    else dst[k] = v;
  }
}

// Kody skutków: 0 strzał, 1 rożny, 2 spalony, 3 strata, 4 błąd obrony ze strzałem (dziś), 5 protest o karnego (cień)
const OUT = ['strzał', 'rożny', 'spalony', 'strata', 'błąd obrony', 'protest karny'];
const SHOT_EV = new Set(['shotOn', 'shotBlocked', 'post', 'shotOff', 'goal']);

async function runWorker({ from, to, act }) {
  const { Rng } = await import('../src/core/rng.js');
  const { generateWorld, squadOf } = await import('../src/world/worldGen.js');
  const { createTactics } = await import('../src/engine/lineup.js');
  const { CLUBS_PL, clubById } = await import('../src/data/clubs_pl.js');
  const { FORMATIONS } = await import('../src/data/formations.js');
  const { INSTRUCTIONS } = await import('../src/data/instructions.js');
  const { createMatch, runToEnd } = await import('../src/engine/match/match.js');
  const { registerPhase } = await import('../src/engine/match/core.js');
  const { K } = await import('../src/engine/match/constants.js');
  const { matchupBrk } = await import('../src/engine/pipeline.js');
  const { ACT, setActions } = await import('../src/engine/actions/config.js');
  if (act) deepMerge(ACT, act);
  const sig = (v) => 1 / (1 + Math.exp(-v));

  const world = generateWorld(7);
  const byTier = {};
  for (const c of CLUBS_PL) if (world.clubs[c.id] && squadOf(world, c.id).length >= 16) (byTier[c.tier] ??= []).push(c.id);
  const tiers = Object.keys(byTier).map(Number).sort();

  const posOf = (T, id) => {
    for (const x of T.players) if (x.id === id) return x.slot?.pos ?? x.p.pos;
    for (const x of T.bench) if (x.id === id) return x.slot?.pos ?? x.p.pos;
    return '?';
  };
  // Sondy: przed fazą akcji zapamiętują długość dziennika i zapisu cienia, po niej klasyfikują dzisiejszy skutek
  registerPhase('a1pre', (M) => {
    if (!M.__a1) return;
    M.__a1.e = M.events.length; M.__a1.n = M.shadow?.poz.length ?? 0;
  }, { before: 'action' });
  registerPhase('a1post', (M) => {
    if (!M.__a1) return;
    const recs = M.shadow?.poz ?? [];
    if (recs.length === M.__a1.n) return;
    const r = recs[recs.length - 1];
    const A = M.teams[r.side]; const D = M.teams[1 - r.side];
    const brk = K.brkBase.POZ + K.kBreak * r.delta + A.P.brk + matchupBrk(A, D, 'POZ') + M.mx.brk.POZ;
    let out = 3; let xg = 0; let pos = '';
    let corner = false; let off = false; let derr = false; let claim = false;
    for (let i = M.__a1.e; i < M.events.length; i++) {
      const e = M.events[i];
      if (e.type === 'defError') derr = true;
      else if (SHOT_EV.has(e.type) && e.side === r.side && out !== 0 && out !== 4) {
        if (e.type === 'goal' ? e.how === 'POZ' : e.kind === 'POZ') { out = derr ? 4 : 0; xg = e.xg; pos = posOf(A, e.pid); }
      } else if (e.type === 'corner' && e.side === r.side) corner = true;
      else if (e.type === 'offside' && e.side === r.side) off = true;
      else if (e.type === 'penaltyClaim') claim = true;
    }
    if (out === 3) out = corner ? 1 : off ? 2 : 3;
    const endC = { shot: 0, corner: 1, offside: 2, loss: 3, penaltyClaim: 5 }[r.end];
    M.__a1.rows.push([
      Math.round(r.delta * 1000) / 1000, Math.round(sig(brk) * 10000) / 10000, out, xg, pos, claim ? 1 : 0,
      endC, Math.round(r.xg * 10000) / 10000, r.end === 'shot' ? posOf(A, r.shooter) : '', r.n, r.seq, r.kind ?? '',
      r.assist ? posOf(A, r.assist) : '', M.__a1.tier, r.stall ? 1 : 0, r.ax, r.ay,
    ]);
  }, { after: 'action' });

  setActions({ on: true, shadowPoz: true });
  const rows = []; let ms = 0; let matches = 0;
  for (let i = from; i < to; i++) {
    const rng = new Rng(`a1kal:${i}`);
    const t1 = tiers[i % tiers.length];
    const t2 = rng.next() < 0.85 ? t1 : Math.min(tiers[tiers.length - 1], t1 + 1); // czasem puchar: liga niżej
    const h = rng.pick(byTier[t1]); let a = rng.pick(byTier[t2]);
    if (a === h) a = byTier[t2][(byTier[t2].indexOf(h) + 1) % byTier[t2].length];
    const side = (id, pre) => {
      const sq = squadOf(world, id).map((p) => ({ ...p, id: pre + p.id }));
      const instructions = {};
      for (const ins of INSTRUCTIONS) if (rng.next() < 0.5) instructions[ins.id] = rng.pick(ins.options).id;
      const formation = rng.next() < 0.5 ? undefined : rng.pick(FORMATIONS).id;
      return { club: { ...clubById(id), id: pre + id }, squad: sq, tactics: createTactics(sq, { formation, instructions }), ai: true };
    };
    const M = createMatch({
      seed: `a1kal:${i}`, home: side(h, 'h'), away: side(a, 'a'),
      ctx: { refStrict: 0.8 + 0.4 * rng.next(), attendance: rng.next(), actions: true },
    });
    M.__a1 = { e: 0, n: 0, rows, tier: `${t1}-${t2}` };
    const t0 = performance.now();
    runToEnd(M);
    ms += performance.now() - t0; matches++;
  }
  setActions({ on: false, shadowPoz: false });
  return { rows, ms, matches };
}

// ---------------------------------------------------------------- analiza
function logit2(xs, ys) {
  // Regresja logistyczna y ~ a + b x (Newton), zwraca [a, b]
  let a = 0; let b = 0;
  for (let it = 0; it < 30; it++) {
    let g0 = 0; let g1 = 0; let h00 = 0; let h01 = 0; let h11 = 0;
    for (let i = 0; i < xs.length; i++) {
      const p = 1 / (1 + Math.exp(-(a + b * xs[i]))); const w = p * (1 - p); const r = ys[i] - p;
      g0 += r; g1 += r * xs[i]; h00 += w; h01 += w * xs[i]; h11 += w * xs[i] * xs[i];
    }
    const det = h00 * h11 - h01 * h01;
    const da = (h11 * g0 - h01 * g1) / det; const db = (h00 * g1 - h01 * g0) / det;
    a += da; b += db;
    if (Math.abs(da) + Math.abs(db) < 1e-9) break;
  }
  return [a, b];
}

function analyze(rows, ms, matches) {
  const n = rows.length;
  const pc = (v) => `${(v * 100).toFixed(1)} %`;
  const f3 = (v) => v.toFixed(3);
  const share = (col, code) => rows.filter((r) => r[col] === code).length / n;
  const out = {};
  out.n = n; out.matches = matches; out.chainsPerMatch = n / matches; out.msPerMatch = ms / matches;
  // Dziś: realizacja i analitycznie
  const pT = rows.reduce((s, r) => s + r[1], 0) / n;
  out.today = {
    shotAnalytic: pT,
    shot: share(2, 0), defErr: share(2, 4), corner: share(2, 1), offside: share(2, 2), loss: share(2, 3), claim: rows.filter((r) => r[2] === 3 && r[5]).length / n,
    cornerAnalytic: rows.reduce((s, r) => s + (1 - r[1]) * 0.34, 0) / n,
    offsideAnalytic: rows.reduce((s, r) => s + (1 - r[1]) * 0.66 * 0.11, 0) / n,
  };
  const tShots = rows.filter((r) => r[2] === 0);
  out.today.xg = tShots.reduce((s, r) => s + r[3], 0) / tShots.length;
  out.shadow = { shot: share(6, 0), corner: share(6, 1), offside: share(6, 2), loss: share(6, 3), claim: share(6, 5) };
  const sShots = rows.filter((r) => r[6] === 0);
  out.shadow.xg = sShots.reduce((s, r) => s + r[7], 0) / sShots.length;
  out.today.xgPerChain = out.today.shot * out.today.xg; out.shadow.xgPerChain = out.shadow.shot * out.shadow.xg;
  // Czułość na delta: regresja logistyczna strzału na delta (dziś realizacja, dziś analitycznie = kBreak, cień)
  const xs = rows.map((r) => r[0]);
  out.today.slope = logit2(xs, rows.map((r) => (r[2] === 0 ? 1 : 0)))[1];
  out.shadow.slope = logit2(xs, rows.map((r) => (r[6] === 0 ? 1 : 0)))[1];
  // Czułość xG na ciąg: nachylenie log(xG na ciąg) na delta (najmniejsze kwadraty po 10 przedziałach delta)
  const xgSlope = (col, xcol) => {
    const srt = rows.slice().sort((a, b) => a[0] - b[0]); const pts = [];
    for (let q = 0; q < 10; q++) {
      const b = srt.slice(Math.floor((n * q) / 10), Math.floor((n * (q + 1)) / 10));
      const x = b.reduce((s, r) => s + r[0], 0) / b.length; const y = b.reduce((s, r) => s + (r[col] === 0 ? r[xcol] : 0), 0) / b.length;
      pts.push([x, Math.log(y)]);
    }
    const mx = pts.reduce((s, p) => s + p[0], 0) / 10; const my = pts.reduce((s, p) => s + p[1], 0) / 10;
    return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  };
  out.today.xgSlope = xgSlope(2, 3); out.shadow.xgSlope = xgSlope(6, 7);
  const ds = xs.slice().sort((a, b) => a - b);
  out.delta = { p10: ds[Math.floor(n * 0.1)], p50: ds[Math.floor(n * 0.5)], p90: ds[Math.floor(n * 0.9)], sd: Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / n - (xs.reduce((s, x) => s + x, 0) / n) ** 2) };
  // Przedziały delta (kwintyle)
  out.bins = [];
  for (let q = 0; q < 5; q++) {
    const lo = ds[Math.floor((n * q) / 5)]; const hi = q === 4 ? Infinity : ds[Math.floor((n * (q + 1)) / 5)];
    const b = rows.filter((r) => r[0] >= lo && r[0] < hi);
    out.bins.push({ lo, n: b.length, today: b.filter((r) => r[2] === 0).length / b.length, analytic: b.reduce((s, r) => s + r[1], 0) / b.length, shadow: b.filter((r) => r[6] === 0).length / b.length });
  }
  // Pozycje strzelców (udział strzałów i xG)
  const posShare = (list, pcol, xcol) => {
    const c = {}; const x = {}; let tx = 0;
    for (const r of list) { c[r[pcol]] = (c[r[pcol]] ?? 0) + 1; x[r[pcol]] = (x[r[pcol]] ?? 0) + r[xcol]; tx += r[xcol]; }
    return Object.keys(c).sort((a, b) => c[b] - c[a]).map((k) => ({ pos: k, shots: c[k] / list.length, xg: x[k] / tx }));
  };
  out.today.pos = posShare(tShots, 4, 3); out.shadow.pos = posShare(sShots, 8, 7);
  // Rozkład xG strzałów (przedziały jak K.xg.POZ)
  const xgBins = (list, col) => [[0, 0.085], [0.085, 0.235], [0.235, 1]].map(([lo, hi]) => list.filter((r) => r[col] >= lo && r[col] < hi).length / list.length);
  out.today.xgBins = xgBins(tShots, 3); out.shadow.xgBins = xgBins(sShots, 7);
  // Długość ciągu, liczba podań, mieszanka akcji, rodzaje strzałów
  const lens = {}; const passes = {}; const mix = {}; const kinds = {}; let acts = 0;
  for (const r of rows) {
    lens[r[9]] = (lens[r[9]] ?? 0) + 1;
    const p = [...r[10]].filter((ch) => ch === 'S' || ch === 'L' || ch === 'P' || ch === 'X').length;
    passes[p] = (passes[p] ?? 0) + 1;
    for (const ch of r[10].slice(1)) { mix[ch] = (mix[ch] ?? 0) + 1; acts++; }
    if (r[6] === 0) kinds[r[11]] = (kinds[r[11]] ?? 0) + 1;
  }
  const med = (o) => { let s = 0; for (const k of Object.keys(o).map(Number).sort((a, b) => a - b)) { s += o[k]; if (s >= n / 2) return k; } return null; };
  out.shadow.len = Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, v / n]));
  out.shadow.passes = Object.fromEntries(Object.entries(passes).map(([k, v]) => [k, v / n]));
  out.shadow.lenMedian = med(lens); out.shadow.passMedian = med(passes);
  out.shadow.passMean = Object.entries(passes).reduce((s, [k, v]) => s + k * v, 0) / n;
  out.shadow.mix = Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, v / acts]));
  // Skuteczność akcji cienia: próby i nieudane (ostatnia akcja ciągu zakończonego stratą, rożnym, spalonym, protestem)
  const tri = {}; const fail = {}; let stall = 0;
  for (const r of rows) {
    for (const ch of r[10].slice(1)) tri[ch] = (tri[ch] ?? 0) + 1;
    if (r[14]) stall++;
    else if (r[6] !== 0) { const ch = r[10][r[10].length - 1]; fail[ch] = (fail[ch] ?? 0) + 1; }
  }
  out.shadow.stall = stall / n;
  // Do oceny zmiany logiki rożnych: ciągi zakończone bez strzału (nie wygaśnięte) z piłką w tercji ataku (ax >= 70 m)
  // i w pasie 6 (ax >= 87,5 m) w chwili nieudanej akcji
  const failed = rows.filter((r) => r[6] !== 0 && !r[14]);
  out.shadow.failAx70 = failed.filter((r) => r[15] >= 70).length / n;
  out.shadow.failAx875 = failed.filter((r) => r[15] >= 87.5).length / n;
  out.shadow.succ = Object.fromEntries(Object.keys(tri).map((k) => [k, 1 - (fail[k] ?? 0) / tri[k]]));
  const dist = sShots.map((r) => Math.hypot(105 - r[15], 34 - r[16])).sort((a, b) => a - b);
  out.shadow.shotDist = [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => dist[Math.floor(q * dist.length)]);
  out.shadow.kinds = Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v / sShots.length]));
  // Po poziomach lig
  out.tiers = {};
  for (const t of [...new Set(rows.map((r) => r[13]))].sort()) {
    const b = rows.filter((r) => r[13] === t);
    out.tiers[t] = { n: b.length, today: b.filter((r) => r[2] === 0).length / b.length, shadow: b.filter((r) => r[6] === 0).length / b.length };
  }
  // Tekst
  const L = [];
  L.push(`Mecze ${matches}, ciągi POZ z cieniem ${n} (${(n / matches).toFixed(2)} na mecz), czas meczu z cieniem ${(ms / matches).toFixed(2)} ms`);
  L.push(`delta: p10 ${f3(out.delta.p10)}, mediana ${f3(out.delta.p50)}, p90 ${f3(out.delta.p90)}, odchylenie ${f3(out.delta.sd)}`);
  L.push('                     dziś (realizacja)   dziś (analitycznie)   cień');
  L.push(`  strzał             ${pc(out.today.shot).padEnd(20)}${pc(out.today.shotAnalytic).padEnd(22)}${pc(out.shadow.shot)}   (dziś + błąd obrony ${pc(out.today.defErr)})`);
  L.push(`  rożny              ${pc(out.today.corner).padEnd(20)}${pc(out.today.cornerAnalytic).padEnd(22)}${pc(out.shadow.corner)}`);
  L.push(`  spalony            ${pc(out.today.offside).padEnd(20)}${pc(out.today.offsideAnalytic).padEnd(22)}${pc(out.shadow.offside)}`);
  L.push(`  strata             ${pc(out.today.loss).padEnd(42)}${pc(out.shadow.loss)}   (protest karny: dziś ${pc(out.today.claim)}, cień ${pc(out.shadow.claim)})`);
  L.push(`  xG na strzał       ${f3(out.today.xg).padEnd(42)}${f3(out.shadow.xg)}`);
  L.push(`  xG na ciąg         ${f3(out.today.xgPerChain).padEnd(42)}${f3(out.shadow.xgPerChain)}`);
  L.push(`  nachylenie (logit strzału na 1 pkt delta): dziś ${f3(out.today.slope)}, cień ${f3(out.shadow.slope)}`);
  L.push(`  nachylenie log(xG na ciąg) na 1 pkt delta: dziś ${f3(out.today.xgSlope)}, cień ${f3(out.shadow.xgSlope)}`);
  L.push(`  xG strzału w przedziałach <0,085 / 0,085-0,235 / >=0,235: dziś ${out.today.xgBins.map(pc).join(' / ')}, cień ${out.shadow.xgBins.map(pc).join(' / ')}`);
  L.push('  delta kwintyle (od): dziś / analitycznie / cień');
  for (const b of out.bins) L.push(`    ${f3(b.lo).padStart(7)}  ${pc(b.today)} / ${pc(b.analytic)} / ${pc(b.shadow)}  (${b.n})`);
  L.push(`  poziomy lig (strzał dziś / cień): ${Object.entries(out.tiers).map(([k, v]) => `${k}: ${pc(v.today)} / ${pc(v.shadow)} (${v.n})`).join(', ')}`);
  const fp = (list) => list.map((p) => `${p.pos} ${pc(p.shots)} (xG ${pc(p.xg)})`).join(', ');
  L.push(`  strzelcy dziś: ${fp(out.today.pos)}`);
  L.push(`  strzelcy cień: ${fp(out.shadow.pos)}`);
  L.push(`  rodzaje strzałów cienia: ${Object.entries(out.shadow.kinds).map(([k, v]) => `${k} ${pc(v)}`).join(', ')}`);
  L.push(`  długość ciągu (akcje): ${Object.entries(out.shadow.len).map(([k, v]) => `${k}: ${pc(v)}`).join(', ')}; mediana ${out.shadow.lenMedian}`);
  L.push(`  podania w ciągu: ${Object.entries(out.shadow.passes).map(([k, v]) => `${k}: ${pc(v)}`).join(', ')}; mediana ${out.shadow.passMedian}, średnio ${out.shadow.passMean.toFixed(2)}`);
  L.push(`  mieszanka akcji cienia (po starcie): ${Object.entries(out.shadow.mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v)}`).join(', ')}`);
  L.push(`  cień: wygaśnięcie ciągu bez strzału ${pc(out.shadow.stall)}; skuteczność akcji: ${Object.entries(out.shadow.succ).map(([k, v]) => `${k} ${pc(v)}`).join(', ')}`);
  L.push(`  ciągi z nieudaną akcją przy piłce w tercji ataku (ax >= 70): ${pc(out.shadow.failAx70)}, w pasie 6 (ax >= 87,5): ${pc(out.shadow.failAx875)}`);
  L.push(`  odległość strzału cienia (m) p10/p25/p50/p75/p90: ${out.shadow.shotDist.map((v) => v.toFixed(1)).join(' / ')}`);
  return { out, text: L.join('\n') };
}

if (isMainThread) {
  const N = Number(argv.find((a) => !a.startsWith('--')) ?? 400);
  const workers = Number(opt('workers', Math.max(1, Math.min(8, os.cpus().length - 1))));
  const act = opt('act', null) ? JSON.parse(opt('act')) : null;
  const t0 = performance.now();
  const per = Math.ceil(N / workers);
  const parts = await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((res, rej) => {
    const from = w * per; const to = Math.min(N, from + per);
    if (from >= to) { res({ rows: [], ms: 0, matches: 0 }); return; }
    const wk = new Worker(new URL(import.meta.url), { workerData: { from, to, act } });
    wk.on('message', res); wk.on('error', rej);
  })));
  const rows = parts.flatMap((p) => p.rows);
  const ms = parts.reduce((s, p) => s + p.ms, 0); const matches = parts.reduce((s, p) => s + p.matches, 0);
  const { out, text } = analyze(rows, ms, matches);
  if (!argv.includes('--quiet')) console.log(`Kalibracja cienia A.1 (${workers} wątków, ${((performance.now() - t0) / 1000).toFixed(1)} s)${act ? `, ACT nadpisane: ${JSON.stringify(act)}` : ''}`);
  console.log(text);
  const jp = opt('json', null);
  if (jp) fs.writeFileSync(jp, JSON.stringify(out, null, 1));
} else {
  parentPort.postMessage(await runWorker(workerData));
}
