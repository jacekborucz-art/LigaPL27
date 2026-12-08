// Pomiar meczu 2D metodą diagnozy (docs/diagnoza-mecz2d.md, „Jak mierzono”) na kilku ziarnach: ping-pong podań,
// liczba i celność podań, ruch (zatrzymania, stanie, dystans), tłok partnerów, skoki piłki, gole oraz twierdzenia
// z docs/fm2005-pozycjonowanie.md rozdz. 10 (linia obrony, środek drużyny za piłką, długość bloku, prędkość,
// nakładanie, pressing po stracie, spalone). Tylko odczyt: uruchamia playMatch z zapisem klatek co krok 0,2 s,
// nic nie zapisuje do repo.
// Użycie: node tools/mecz2d-diag.mjs [--a2] [ziarna, np. 1-3 albo 1,2,5] [klub-gosp.] [klub-gości] [formacja-gosp.] [formacja-gości]
//   --a2: z włączonym wyłącznikiem ACT.match2d.a2 (wersja robocza wyjścia do podania, tylko w tym procesie).
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { clubById } from '../src/data/clubs_pl.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { ACT } from '../src/engine/actions/config.js';

const argv = process.argv.slice(2);
if (argv[0] === '--a2') { ACT.match2d.a2 = true; argv.shift(); }
const [seedArg = '1-3', hId = 'legia', aId = 'lech', hF = '4231', aF = '433'] = argv;
const seeds = seedArg.includes('-')
  ? (() => { const [a, b] = seedArg.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); })()
  : seedArg.split(',').map(Number);
const W = generateWorld(7);
const name = (id) => clubById(id)?.name ?? id;
const home = teamFromSquad(name(hId), squadOf(W, hId), hF);
const away = teamFromSquad(name(aId), squadOf(W, aId), aF);
const DEF = new Set(['ŚO', 'BO', 'WB']);
const MID = new Set(['DP', 'ŚP', 'OP', 'BP']);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const pct = (a, b) => (b ? 100 * a / b : 0);

function measure(res) {
  const { nf, nFrames, dt, ids } = res.meta;
  const R = res.rec; const ph = res.phase;
  const N = ids.length;
  const pos = res.teams.flatMap((T) => T.players.map((p) => p.pos));
  const side = (j) => (j < 11 ? 0 : 1);
  const X = (f, j) => R[f * nf + 4 + j * 4]; const Y = (f, j) => R[f * nf + 5 + j * 4]; const V = (f, j) => R[f * nf + 6 + j * 4];
  const T = (f) => R[f * nf];
  const out = {};
  // Podania: ping-pong (podanie wraca do podającego w 6 s), odbiorca w ruchu.
  const P = res.passes;
  let back = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1]; const b = P[i];
    if (b.from === a.to && b.to === a.from && b.t - a.t <= 6) back++;
  }
  out.pingPong = pct(back, P.length);
  out.passes = res.stats[0].passes + res.stats[1].passes;
  out.acc = pct(res.stats[0].passesOk + res.stats[1].passesOk, out.passes);
  const idIdx = new Map(ids.map((id, j) => [id, j]));
  let mov = 0; let nP = 0; let fwd = 0;
  for (const q of P) {
    const f = Math.min(nFrames - 1, Math.round(q.t / dt)); const j = idIdx.get(q.to);
    if (j === undefined) continue;
    nP++; if (V(f, j) > 3) mov++;
  }
  out.recvMoving = pct(mov, nP);
  out.through = res.stats[0].through + res.stats[1].through;
  out.long = res.stats[0].longPasses + res.stats[1].longPasses;
  out.crosses = res.stats[0].crosses + res.stats[1].crosses;
  out.offsides = res.stats[0].offsides + res.stats[1].offsides;
  out.goals = res.score[0] + res.score[1];
  out.shots = res.stats[0].shots + res.stats[1].shots;
  out.possSwitch = res.possSwitch;
  void fwd;
  // Ruch zawodników z pola (piłka w grze): zatrzymania, stanie, dystans, prędkość i przyspieszenie maks.
  let live = 0; let stand = 0; let stops = 0; let distSum = 0; let vMax = 0; let aMax = 0;
  const moving = new Array(N).fill(false);
  const outf = []; for (let j = 0; j < N; j++) if (pos[j] !== 'BR') outf.push(j);
  for (let f = 1; f < nFrames; f++) {
    const dtF = T(f) - T(f - 1);
    for (const j of outf) {
      const d = hyp(X(f, j) - X(f - 1, j), Y(f, j) - Y(f - 1, j));
      if (dtF > 1e-6) { distSum += d; if (d / dtF > vMax) vMax = d / dtF; const a = Math.abs(V(f, j) - V(f - 1, j)) / dtF; if (a > aMax) aMax = a; }
      if (!ph[f]) continue;
      const v = V(f, j);
      if (v > 1) moving[j] = true;
      else if (v < 0.2) { if (moving[j]) stops++; moving[j] = false; }
      if (v < 0.2) stand++;
    }
    if (ph[f]) live++;
  }
  const liveMin = live * dt / 60;
  out.stopsPerMin = stops / outf.length / liveMin;
  out.stand = pct(stand, live * outf.length);
  out.km = distSum / outf.length / 1000;
  out.vMax = vMax; out.aMax = aMax;
  // Tłok: klatki z parą partnerów (z pola) bliżej niż 4 m; pary bliżej niż 2 m poza walką o piłkę (obaj > 5 m od piłki).
  let crowd = [0, 0]; let crowdDef = [0, 0]; let defFr = [0, 0]; let ov2 = 0; let ovFr = 0;
  // Linia obrony (tw. 1), środek drużyny (tw. 2), długość bloku (tw. 3).
  let lineOk = 0; let lineN = 0;
  const cx = [[], []]; const bxs = [[], []];
  const blk = [[0, 0], [0, 0]]; // [suma, n] obrona, atak
  for (let f = 0; f < nFrames; f += 1) {
    if (!ph[f]) continue;
    const bx = R[f * nf + 1]; const by = R[f * nf + 2];
    for (let s = 0; s < 2; s++) {
      const js = outf.filter((j) => side(j) === s);
      let c4 = false; let c2 = false;
      for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) {
        const d = hyp(X(f, js[a]) - X(f, js[b]), Y(f, js[a]) - Y(f, js[b]));
        if (d < 4) c4 = true;
        if (d < 2 && hyp(X(f, js[a]) - bx, Y(f, js[a]) - by) > 5 && hyp(X(f, js[b]) - bx, Y(f, js[b]) - by) > 5) c2 = true;
      }
      const defending = ph[f] !== s + 1;
      if (c4) crowd[s]++;
      if (defending) { defFr[s]++; if (c4) crowdDef[s]++; }
      if (c2) ov2++; ovFr++;
      // Układ drużyny: oś ax w stronę bramki rywala (gospodarze w prawo).
      const ax = (x) => (s === 0 ? x : 105 - x);
      const defs = js.filter((j) => DEF.has(pos[j])); const mids = js.filter((j) => MID.has(pos[j]));
      const bax = ax(bx);
      if (defending && bax < 52.5 && defs.length) {
        const m = defs.reduce((u, j) => u + ax(X(f, j)), 0) / defs.length;
        lineN++; if (defs.every((j) => Math.abs(ax(X(f, j)) - m) <= 4)) lineOk++;
      }
      cx[s].push(js.reduce((u, j) => u + X(f, j), 0) / js.length); bxs[s].push(bx);
      if (defs.length && mids.length) {
        const last = Math.min(...defs.map((j) => ax(X(f, j)))); const top = Math.max(...mids.map((j) => ax(X(f, j))));
        blk[defending ? 0 : 1][0] += top - last; blk[defending ? 0 : 1][1]++;
      }
    }
  }
  out.crowd4 = pct(crowd[0] + crowd[1], 2 * live);
  out.crowd4Def = [pct(crowdDef[0], defFr[0]), pct(crowdDef[1], defFr[1])];
  out.overlap2 = pct(ov2, ovFr);
  out.lineOk = pct(lineOk, lineN);
  const corr = (a, b) => {
    const n = a.length; const ma = a.reduce((u, v) => u + v, 0) / n; const mb = b.reduce((u, v) => u + v, 0) / n;
    let sab = 0; let saa = 0; let sbb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
    return sab / Math.sqrt(saa * sbb);
  };
  out.centroidCorr = (corr(cx[0], bxs[0]) + corr(cx[1], bxs[1])) / 2;
  out.blockDef = blk[0][0] / blk[0][1]; out.blockAtt = blk[1][0] / blk[1][1];
  // Pressing po zmianie posiadania (tw. 6): 1,5 s po zmianie rywale w 6 m od piłki.
  let sw = 0; let ge1 = 0; let gt2 = 0;
  for (let f = 1; f + 8 < nFrames; f++) {
    if (!(ph[f] && ph[f - 1] && ph[f] !== ph[f - 1])) continue;
    const g = f + 8; if (ph[g] !== ph[f]) continue;
    const s = ph[f] === 1 ? 1 : 0; // drużyna broniąca
    const bx = R[g * nf + 1]; const by = R[g * nf + 2];
    let n = 0; for (const j of outf) if (side(j) === s && hyp(X(g, j) - bx, Y(g, j) - by) <= 6) n++;
    sw++; if (n >= 1) ge1++; if (n > 2) gt2++;
  }
  out.pressAfter = [pct(ge1, sw), pct(gt2, sw)];
  // Skoki piłki (> 8 m w jednym kroku 0,2 s, poza przerwą połowy).
  let jumps = 0;
  for (let f = 1; f < nFrames; f++) {
    if (T(f) - T(f - 1) < 1e-6) continue;
    if (hyp(R[f * nf + 1] - R[(f - 1) * nf + 1], R[f * nf + 2] - R[(f - 1) * nf + 2]) > 8) jumps++;
  }
  out.ballJumps = jumps;
  out.ownGoals = res.events.filter((e) => e[1] === 'gol' && e[2].includes('samobój')).length;
  out.blocks = res.events.filter((e) => e[1] === 'blok').length;
  return out;
}

const rows = seeds.map((s) => { const res = playMatch({ home, away, seed: s }); return { s, score: res.score, m: measure(res) }; });
const f1 = (v) => (Array.isArray(v) ? v.map((x) => x.toFixed(1)).join('/') : Number.isInteger(v) ? String(v) : v.toFixed(2));
const keys = Object.keys(rows[0].m);
console.log(`Diagnoza meczu 2D${ACT.match2d.a2 ? ' (A2 włączone)' : ''}: ${home.name} (${hF}) - ${away.name} (${aF}), ziarna ${seeds.join(', ')}`);
console.log(`${'miara'.padEnd(16)}${rows.map((r) => `z${r.s} ${r.score.join(':')}`.padStart(14)).join('')}${'średnio'.padStart(14)}`);
for (const k of keys) {
  const vals = rows.map((r) => r.m[k]);
  const avg = Array.isArray(vals[0]) ? vals[0].map((_, i) => vals.reduce((u, v) => u + v[i], 0) / vals.length) : vals.reduce((u, v) => u + v, 0) / vals.length;
  console.log(`${k.padEnd(16)}${vals.map((v) => f1(v).padStart(14)).join('')}${f1(avg).padStart(14)}`);
}
