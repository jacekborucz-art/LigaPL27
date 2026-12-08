// Pomiar stałych fragmentów meczu 2D (docs/plan-mecz-mur-karne-taktyki.md) poza meczem: seria rzutów karnych i seria
// strzałów z rzutu wolnego przy murze, te same decyzje i rozstrzygnięcie co w meczu (src/engine/match2d/setpieces.js,
// keeper.js resolveShot, shots.js scatterShot). Wykonawcy i bramkarze z kadr ekstraklasy (generateWorld(7)). Nic nie
// zapisuje. Odniesienie (spec 6.5): karne ok. 75-78 % goli jako kryterium kalibracji, nie parametr.
// Użycie: node tools/mecz2d-stale.mjs [liczba strzałów, domyślnie 4000] [ziarno]
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { CLUBS_PL } from '../src/data/clubs_pl.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { wallSize, wallSpots, wallBlock, jumpHeight, penTaker, penaltyPlan } from '../src/engine/match2d/setpieces.js';
import { ACT } from '../src/engine/actions/config.js';
import { Rng } from '../src/core/rng.js';
import { goalOf } from '../src/engine/actions/goal.js';
import { keeperParams, resolveShot } from '../src/engine/actions/keeper.js';
import { scatterShot } from '../src/engine/actions/shots.js';
import { ballParams, ballPath } from '../src/engine/actions/ball.js';
import { createState } from '../src/engine/actions/motion.js';

const N = Number(process.argv[2]) || 4000;
const rng = new Rng(Number(process.argv[3]) || 1);
const C = ACT.match2d;
const W = generateWorld(7);
const bp = ballParams({});
const g = goalOf('right');
const teams = CLUBS_PL.filter((c) => c.tier === 1).map((c) => squadOf(W, c.id)).filter((s) => s && s.length >= 11).map((s, i) => teamFromSquad(`k${i}`, s, '442'));
const mk = (d) => ({ ...d, cond: 100, gk: false });
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '-');

// Karne.
const pen = { gol: 0, obrona: 0, obok: 0, slupek: 0, n: 0, corner: 0, cornerGol: 0, mid: 0, midGol: 0, right: 0, rightGol: 0, wrong: 0, wrongGol: 0, stay: 0, stayGol: 0 };
for (let i = 0; i < N; i++) {
  const Ta = teams[i % teams.length]; const Tk = teams[(i * 7 + 3) % teams.length];
  const A = mk(penTaker(Ta.players.map((p, k) => ({ ...p, gk: k === 0 }))));
  const K = { ...Tk.players[0], cond: 100 };
  const kp = keeperParams({ attr: K.attr, cond: 100 });
  const P = penaltyPlan(rng, A, K, g);
  const x0 = g.x - C.penSpot; const y0 = g.yc;
  const plan = scatterShot(rng, A, x0, y0, P.ty, P.tz, P.v, g, 0);
  const F = { path: ballPath(plan.x, plan.y, plan.dir, plan.vh, plan.vz, bp), off: 0 };
  const kst = createState(g.x - C.penGkD, g.yc, Math.PI);
  kst.vy = P.guess * C.penDiveV;
  const res = resolveShot(kst, kp, F, { goal: g, bp, origin: { x: x0, y: y0 }, blockers: [] }, rng);
  const goal = res.outcome === 'gol';
  pen.n++; if (goal) pen.gol++; else if (res.saved) pen.obrona++; else if (res.outcome === 'slupek' || res.outcome === 'poprzeczka') pen.slupek++; else pen.obok++;
  if (P.corner) { pen.corner++; if (goal) pen.cornerGol++; } else { pen.mid++; if (goal) pen.midGol++; }
  if (P.guess === 0) { pen.stay++; if (goal) pen.stayGol++; } else if (P.guess === P.side) { pen.right++; if (goal) pen.rightGol++; } else { pen.wrong++; if (goal) pen.wrongGol++; }
}
console.log(`Karne (${pen.n}): gol ${pct(pen.gol, pen.n)} %, obrona ${pct(pen.obrona, pen.n)} %, obok/nad ${pct(pen.obok, pen.n)} %, słupek/poprzeczka ${pct(pen.slupek, pen.n)} %`);
console.log(`  róg ${pct(pen.corner, pen.n)} % strzałów (gol ${pct(pen.cornerGol, pen.corner)} %), środek ${pct(pen.mid, pen.n)} % (gol ${pct(pen.midGol, pen.mid)} %)`);
console.log(`  bramkarz: trafiona strona ${pct(pen.right, pen.n)} % (gol ${pct(pen.rightGol, pen.right)} %), zła ${pct(pen.wrong, pen.n)} % (gol ${pct(pen.wrongGol, pen.wrong)} %), zostaje ${pct(pen.stay, pen.n)} % (gol ${pct(pen.stayGol, pen.stay)} %)`);

// Rzuty wolne z bliska (18-28 m, przed bramką), strzał bezpośredni przy murze: decyzja jak w match.js fkShot.
const fk = { n: 0, mur: 0, gol: 0, obrona: 0, obok: 0, over: 0, overGol: 0, overMur: 0, low: 0, lowGol: 0, lowMur: 0, wall: [0, 0, 0, 0, 0, 0] };
for (let i = 0; i < N; i++) {
  const Ta = teams[i % teams.length]; const Tk = teams[(i * 5 + 1) % teams.length];
  const dist = 18 + rng.next() * 10; const ang = (rng.next() * 2 - 1) * 30 * Math.PI / 180;
  const bx = g.x - dist * Math.cos(ang); const by = g.yc + dist * Math.sin(ang);
  const dg = Math.hypot(g.x - bx, g.yc - by);
  const n = wallSize(dg, 90);
  fk.wall[n]++;
  const Wl = wallSpots(bx, by, g, n);
  const men = Tk.players.slice(1, 1 + n).map((p) => ({ ...p, cond: 100 })).sort((a, b) => jumpHeight(b) - jumpHeight(a));
  men.forEach((p, k) => { p.st = { x: Wl.spots[k][0], y: Wl.spots[k][1] }; });
  const A = Ta.players.slice(1).map(mk).reduce((a, b) => ((b.attr.SFR ?? 10) > (a.attr.SFR ?? 10) ? b : a));
  const half = (g.y1 - g.y0) / 2; const sN = Wl.near < g.yc ? -1 : 1;
  const over = rng.next() < C.fkOverP;
  const f = C.fkIn[0] + rng.next() * (C.fkIn[1] - C.fkIn[0]);
  const zr = over ? C.fkOverZ : C.fkLowZ; const vr = over ? C.fkOverV : C.shotV;
  const tz = zr[0] + rng.next() * (zr[1] - zr[0]);
  const v = vr[0] + rng.next() * (vr[1] - vr[0]);
  const jump = rng.next() < (tz > C.wallHighZ ? C.wallRead : 1 - C.wallRead);
  const plan = scatterShot(rng, A, bx, by, g.yc + (over ? sN : -sN) * half * f, tz, v, g, 0);
  const F = { path: ballPath(plan.x, plan.y, plan.dir, plan.vh, plan.vz, bp), off: 0 };
  const K = Tk.players[0]; const kp = keeperParams({ attr: K.attr, cond: 100 });
  const kst = createState(Wl.gk[0], Wl.gk[1], Math.PI);
  fk.n++; if (over) fk.over++; else fk.low++;
  if (wallBlock(F.path, bx, by, plan.dir, men, jump)) { fk.mur++; if (over) fk.overMur++; else fk.lowMur++; continue; }
  const res = resolveShot(kst, kp, F, { goal: g, bp, origin: { x: bx, y: by }, blockers: men.map((p) => p.st) }, rng);
  if (res.outcome === 'gol') { fk.gol++; if (over) fk.overGol++; else fk.lowGol++; } else if (res.saved) fk.obrona++; else fk.obok++;
}
console.log(`Rzuty wolne 18-28 m, strzał bezpośredni (${fk.n}): mur ${pct(fk.mur, fk.n)} %, gol ${pct(fk.gol, fk.n)} %, obrona ${pct(fk.obrona, fk.n)} %, obok/nad ${pct(fk.obok, fk.n)} %`);
console.log(`  nad murem ${pct(fk.over, fk.n)} % (mur ${pct(fk.overMur, fk.over)} %, gol ${pct(fk.overGol, fk.over)} %), obok muru (mur ${pct(fk.lowMur, fk.low)} %, gol ${pct(fk.lowGol, fk.low)} %)`);
console.log(`  liczba w murze: ${fk.wall.map((c, k) => `${k}: ${c}`).filter((s, k) => fk.wall[k]).join(', ')}`);
