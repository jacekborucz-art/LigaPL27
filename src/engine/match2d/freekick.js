// Ustawienie przy rzucie wolnym blisko bramki (mecz 2D, decyzje i liczby znawcy w docs/mecz2d-wolne.md, Dec 16, 2026).
// Najpierw role (kto), potem miejsca (gdzie), na końcu poprawki przepisów (9,15 m, 1 m od muru, odstępy par).
// Godzina tarczy z kąta, pod jakim piłkę widać ze środka bramki (12 prosto, 3 i 9 z boku), z niej i z odległości liczba
// zawodników w murze, przydział stref obrony i liczba blokujących. Funkcje bez stanu meczu (wołane z match.js, testów
// i narzędzia tools/mecz2d-wolne.mjs), bez losowania. Liczby [SZAC] w ACT.match2d.wo. Pomysły z analizy FM2005
// (docs fm2005-wolny-ustawienie.md, bez kodu i liczb): role przed geometrią, krycie od strony bramki, przepis jako
// osobna poprawka na końcu; ponad to: wielkość muru z tarczy, pary kryjących według gry w powietrzu, wolna strefa bramkarza.

import { ACT } from '../actions/config.js';
import { PITCH } from '../actions/pitch.js';
import { duelAttr } from '../actions/duel.js';
import { pathAt } from '../actions/ball.js';
import { wallSpots, jumpHeight } from './setpieces.js';

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const air = (p) => duelAttr(p, 'GLO') + duelAttr(p, 'SKO');

/** Opcje rzutu wolnego z taktyki drużyny (tac.fkBlock, fkLie, fkMark); brak albo nieznana opcja = domyślna z wo. */
export function fkOptions(tactics = {}) {
  const W = ACT.match2d.wo; const tac = ACT.match2d.tac;
  const pick = (k, def) => (typeof tactics?.[k] === 'string' && Object.hasOwn(tac[k], tactics[k]) ? tactics[k] : def);
  return { block: pick('fkBlock', W.block ? 'on' : 'off') === 'on', lie: pick('fkLie', W.lieOn ? 'on' : 'off') === 'on', mark: pick('fkMark', W.mark) };
}

/** Domyślne opcje rzutu wolnego w obiekcie taktyki drużyny (teams2d.js). */
export function fkTacticsDefault() {
  const W = ACT.match2d.wo;
  return { fkBlock: W.block ? 'on' : 'off', fkLie: W.lieOn ? 'on' : 'off', fkMark: W.mark };
}

/**
 * Tarcza zegara dla piłki (bx, by) i bramki goal (goal.js): depth głębokość piłki (m od linii bramkowej), lat odchylenie
 * od osi, th kąt (st.) między osią boiska a linią środek bramki - piłka, hour 12, 1 (też 11), 2 (też 10) albo 3 (też 9),
 * d odległość od środka bramki, sN strona bliższego słupka (-1 dolny słupek y0, 1 górny y1, jak setpieces.wallSpots).
 */
export function fkClock(goal, bx, by) {
  const H = ACT.match2d.wo.hours;
  const depth = (goal.x - bx) * goal.dir; const lat = by - goal.yc;
  const th = depth > 1e-6 ? Math.atan2(Math.abs(lat), depth) / DEG : 90;
  const hour = th < H[0] ? 12 : th < H[1] ? 1 : th < H[2] ? 2 : 3;
  return { depth, lat, th, hour, d: hyp(depth, lat), sN: by <= goal.yc ? -1 : 1 };
}

/** Czy rzut wolny jest w strefie ustawienia (przed linią bramkową, do wo.zone m od środka bramki). */
export const fkInZone = (c) => c.depth > 0 && c.d <= ACT.match2d.wo.zone;

/** Liczba zawodników w murze z tarczy i odległości (wo.wallN); 1 to zasłona dośrodkowania, nie mur. */
export function fkWallN(c) {
  const W = ACT.match2d.wo;
  if (c.th > W.endTh && c.depth < W.endD) return 0;
  let i = 0;
  while (i < W.bands.length && c.d > W.bands[i]) i++;
  return W.wallN[c.hour][i];
}

/** Linia obrony (m od bramki) z godziny i głębokości piłki; przy 12 i 1 nie przed murem (wallDepth), najmniej lineMin. */
export function fkLineDepth(c, wallDepth = null) {
  const W = ACT.match2d.wo;
  const side = c.hour === 2 || c.hour === 3;
  const tab = side ? W.line.side : W.line.ang;
  let L = tab[tab.length - 1][1];
  for (const [dd, v] of tab) if (c.depth <= dd) { L = v; break; }
  if (!side && wallDepth !== null) L = Math.min(L, wallDepth);
  return Math.max(L, W.lineMin);
}

/** Pierwszy (najwyżej punktowany) z listy, usunięty z niej; k zawodników. */
function take(list, k, score) {
  const out = list.map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || a[1].num - b[1].num).slice(0, Math.max(0, k)).map((e) => e[1]);
  for (const p of out) list.splice(list.indexOf(p), 1);
  return out;
}
const priScore = (pri) => (p) => { const i = pri.indexOf(p.pos); return -(i < 0 ? pri.length : i) * 100; };

/**
 * Plan ustawienia przy rzucie wolnym. goal: bramka atakowana; (bx, by) piłka; taker wykonawca; att zawodnicy z pola
 * drużyny wykonującej bez wykonawcy; def zawodnicy z pola broniących (z położeniem st, pos, num, attr); optA, optD opcje
 * (fkOptions) atakujących i broniących; cbPen kara odległości środkowego obrońcy przy wyborze do muru (wallCbPen).
 * Zwraca { c, n, wallMen, spots, gk, near, lie, line, roles: Map(zawodnik -> { role, x, y, mark }) }. Role: atak
 * t2 (drugi wykonawca), back (asekuracja), run (wbiegający), block (przy końcu muru), edge (skraj pola); obrona wall,
 * blk1 (zasłona jednoosobowa), lie (leżący za murem), ctr (kontra), edge (skraj), zone (strefa), mark (krycie).
 */
export function fkPlan({ goal, bx, by, taker, att, def, optA, optD, cbPen = 0 }) {
  const W = ACT.match2d.wo; const C = ACT.match2d;
  const c = fkClock(goal, bx, by);
  const roles = new Map();
  const P = (dd, b) => [goal.x - goal.dir * dd, goal.yc + c.sN * b];
  const depthOf = (x) => (goal.x - x) * goal.dir;
  const set = (p, role, xy, mark = null) => roles.set(p, { role, x: xy[0], y: xy[1], mark });
  const D = def.slice(); const A = att.slice();
  // Mur (miejsca setpieces.wallSpots odsunięte od piłki o wallM: skrajny w linii z bliższym słupkiem).
  const n = Math.max(0, Math.min(fkWallN(c), D.length - 2));
  let spots = []; let gk = null; let near = null; let wallMen = []; let wallDepth = null;
  const vL = hyp(goal.x - bx, goal.yc - by) || 1; const vx = (goal.x - bx) / vL; const vy = (goal.yc - by) / vL;
  if (n >= 1) {
    const Ws = wallSpots(bx, by, goal, n);
    const k = (C.wallD + W.wallM) / C.wallD;
    spots = Ws.spots.map(([x, y]) => [bx + (x - bx) * k, by + (y - by) * k]);
    gk = Ws.gk; near = Ws.near;
    const ci = (n - 1) >> 1; const cx = spots[ci][0]; const cy = spots[ci][1];
    wallDepth = depthOf(cx);
    wallMen = D.map((p) => [hyp(p.st.x - cx, p.st.y - cy) + (p.pos === 'ŚO' ? cbPen : 0), p])
      .sort((a, b) => a[0] - b[0] || a[1].num - b[1].num).slice(0, n).map((e) => e[1])
      .sort((a, b) => jumpHeight(b) - jumpHeight(a) || a.num - b.num);
    wallMen.forEach((p, i) => { set(p, n >= 2 ? 'wall' : 'blk1', spots[i]); D.splice(D.indexOf(p), 1); });
  }
  const line = fkLineDepth(c, wallDepth);
  // Leżący za murem (opcja broniących): kosztem zawodnika do kontry.
  let lie = null;
  const L = W.lie;
  if (optD.lie && n >= L[2] && (c.hour === 12 || c.hour === 1) && c.d >= L[0] && c.d <= L[1] && duelAttr(taker, 'SFR') >= L[3] && D.length > 2) {
    const mx = spots.reduce((s, q) => s + q[0], 0) / n; const my = spots.reduce((s, q) => s + q[1], 0) / n;
    [lie] = take(D, 1, (p) => -hyp(p.st.x - mx, p.st.y - my) - (p.pos === 'ŚO' ? cbPen : 0));
    set(lie, 'lie', [mx + vx * L[4], my + vy * L[4]]);
  }
  // Kontra: najszybszy z przodu zostaje przy linii środkowej (bez leżącego za murem).
  const ctr = !lie && D.length >= 4 ? take(D, 1, (p) => priScore(['NAP', 'SN', 'BP', 'OP', 'ŚP', 'DP', 'BO', 'WB', 'ŚO'])(p) + duelAttr(p, 'SZY'))[0] : null;
  if (ctr) set(ctr, 'ctr', P(W.ctr[0], W.ctr[1]));
  // Atak: liczby ról; przy mniejszej liczbie zawodników (kartki) najpierw drugi wykonawca, blokujący, skraj, jeden z tyłu.
  const cnt = { t2: 1, block: optA.block && n >= 3 ? W.blk[c.hour] : 0, edge: 1, back: W.back };
  let run = A.length - cnt.t2 - cnt.block - cnt.edge - cnt.back;
  for (const k of ['t2', 'block', 'edge', 'back']) while (run < 2 && cnt[k] > (k === 'back' ? 1 : 0)) { cnt[k]--; run++; }
  if (run < 0) { const r = Math.min(cnt.back, -run); cnt.back -= r; run += r; }
  run = Math.max(0, run);
  const back = take(A, cnt.back, (p) => priScore(['BO', 'WB', 'DP', 'ŚP', 'ŚO', 'BP', 'OP', 'SN', 'NAP'])(p) - duelAttr(p, 'GLO'));
  const t2 = take(A, cnt.t2, (p) => duelAttr(p, 'SFR'));
  const runners = take(A, run, air);
  const edge = take(A, cnt.edge, (p) => duelAttr(p, 'WYK'));
  const blockers = take(A, cnt.block, (p) => duelAttr(p, 'SIL'));
  runners.push(...A.splice(0));
  const backPts = [P(W.ctr[0] + W.backD, W.ctr[1]), P(W.back2[0], W.back2[1]), P(W.back2[0], -W.back2[1])];
  back.forEach((p, i) => set(p, 'back', backPts[Math.min(i, backPts.length - 1)]));
  if (t2.length) {
    let px = -vy; let py = vx;
    if (py * -c.sN < 0) { px = -px; py = -py; }
    set(t2[0], 't2', [bx + px * W.t2[0] - vx * W.t2[1], by + py * W.t2[0] - vy * W.t2[1]]);
  }
  if (blockers.length && n >= 3) {
    const e = spots[n - 1]; const s0 = spots[0]; const wl = hyp(e[0] - s0[0], e[1] - s0[1]) || 1;
    const wx = (e[0] - s0[0]) / wl; const wy = (e[1] - s0[1]) / wl;
    blockers.forEach((p, i) => set(p, 'block', [e[0] + wx * (W.blkGap + i * W.pairD), e[1] + wy * (W.blkGap + i * W.pairD)]));
  }
  for (const p of edge) set(p, 'edge', P(W.edgeA[0], W.edgeA[1]));
  const La = line + W.ahead;
  const bs = runners.map((_, i) => clamp(W.runC + (i - (runners.length - 1) / 2) * W.runGap, W.runB[0], W.runB[1]))
    .sort((a, b) => Math.abs(a - W.runC) - Math.abs(b - W.runC));
  runners.sort((a, b) => air(b) - air(a) || a.num - b.num).forEach((p, i) => set(p, 'run', P(La, bs[i])));
  // Poprawki atakujących: odstęp od piłki, od muru (i leżącego) i między sobą; wykonawca, drugi wykonawca i blokujący stoją.
  const R = (p) => roles.get(p);
  const fit = (r) => { r.x = clamp(r.x, 0.5, PITCH.length - 0.5); r.y = clamp(r.y, 0.5, PITCH.width - 0.5); };
  const away = (r, cx, cy, Rm) => {
    let dx = r.x - cx; let dy = r.y - cy; let d = hyp(dx, dy);
    if (d >= Rm) return;
    if (d < 1e-6) { dx = -vy; dy = vx; d = 1; }
    r.x = cx + dx / d * Rm; r.y = cy + dy / d * Rm;
  };
  const wallPts = [...spots.slice(0, n)];
  if (lie) wallPts.push([R(lie).x, R(lie).y]);
  const attAll = [...back, ...t2, ...runners, ...edge, ...blockers];
  const attMov = [...back, ...runners, ...edge];
  const fixedA = [[bx, by], ...[...t2, ...blockers].map((p) => [R(p).x, R(p).y])];
  for (let it = 0; it < W.iter; it++) {
    for (const p of attMov) {
      const r = R(p);
      away(r, bx, by, W.runBall);
      for (const q of wallPts) away(r, q[0], q[1], W.pairD);
      for (const q of fixedA.slice(1)) away(r, q[0], q[1], W.pairD);
      for (const p2 of attMov) {
        if (p2 === p) continue;
        const r2 = R(p2); const d = hyp(r.x - r2.x, r.y - r2.y);
        if (d < W.pairD) { const mx = (r.x + r2.x) / 2; const my = (r.y + r2.y) / 2; away(r, mx, my, W.pairD / 2); away(r2, mx, my, W.pairD / 2); }
      }
      fit(r);
    }
  }
  // Obrona: skraj pola, strefy (tryb mieszany: strefa 1 według godziny, strefa 2 przy zasłonie, strefa 4 przy 6+ wbiegających),
  // krycie od strony bramki (najlepsi w powietrzu na najlepszych w powietrzu).
  const s3 = take(D, D.length >= 2 ? 1 : 0, priScore(['DP', 'ŚP', 'OP', 'BP', 'SN', 'NAP', 'BO', 'WB', 'ŚO']));
  for (const p of s3) set(p, 'edge', P(W.s3[0], W.s3[1]));
  const S = W.s1;
  const pts = { far: P(S.far[0], S.far[1]), near: P(S.near[0], S.near[1]), front: P(S.front[0], S.front[1]),
    s2f: P(W.s2[0], -W.s2[1]), s2n: P(W.s2[0], W.s2[1]), s4: P(W.s4[0], W.s4[1]) };
  const mode = optD.mark === 'zone' || optD.mark === 'man' ? optD.mark : 'mixed';
  let zoneKeys = [];
  if (mode === 'mixed') {
    zoneKeys = ['far', 'near', 'front'].slice(0, W.s1N[c.hour]);
    if (n === 1) zoneKeys.push('s2f');
    if (runners.length > 5) zoneKeys.push('s4');
  }
  const targets = runners.slice().sort((a, b) => air(b) - air(a) || a.num - b.num);
  if (mode === 'man') targets.push(...edge, ...blockers);
  const nMark = mode === 'zone' ? 0 : Math.max(0, D.length - zoneKeys.length);
  const markers = take(D, Math.min(nMark, targets.length), air);
  markers.forEach((p, i) => {
    const r = R(targets[i]);
    let ux = (goal.x - r.x); let uy = (goal.yc - r.y); const ul = hyp(ux, uy) || 1;
    let wx = bx - r.x; let wy = by - r.y; const wl = hyp(wx, wy) || 1;
    ux = ux / ul * W.markGoal + wx / wl * W.markBall; uy = uy / ul * W.markGoal + wy / wl * W.markBall;
    const l = hyp(ux, uy) || 1;
    set(p, 'mark', [r.x + ux / l * W.markD, r.y + uy / l * W.markD], targets[i]);
  });
  // Strefa: reszta na punktach w kolejności, potem linia obrony (tryb strefowy), potem wolne punkty stref.
  const fill = mode === 'zone' ? ['near', 'far', 'front'] : ['front', 'far', 'near', 's2f', 's2n', 's4'];
  const keyList = [...zoneKeys];
  for (const k of fill) if (!keyList.includes(k)) keyList.push(k);
  const zl = W.zLine.map((b) => P(line, b));
  const zPts = keyList.map((k) => pts[k]);
  if (mode === 'zone') zPts.splice(3, 0, ...zl);
  zPts.push(...zl);
  D.sort((a, b) => air(b) - air(a) || a.num - b.num).forEach((p, i) => set(p, 'zone', zPts[Math.min(i, zPts.length - 1)]));
  // Poprawki obrońców: 9,15 m od piłki (z zapasem), wolna strefa bramkarza, odstępy par (kryjący przy swoim rywalu bliżej).
  const defMov = [...(ctr ? [ctr] : []), ...s3, ...markers, ...D];
  const others = [...attAll, ...wallMen, ...(lie ? [lie] : [])];
  for (let it = 0; it < W.iter; it++) {
    for (const p of defMov) {
      const r = R(p);
      if (r.mark) away(r, R(r.mark).x, R(r.mark).y, W.markMin);
      for (const q of others) {
        if (q === r.mark) continue;
        const rq = R(q);
        away(r, rq.x, rq.y, W.pairD);
      }
      for (const p2 of defMov) {
        if (p2 === p) continue;
        const r2 = R(p2); const d = hyp(r.x - r2.x, r.y - r2.y);
        if (d < W.pairD) { const mx = (r.x + r2.x) / 2; const my = (r.y + r2.y) / 2; away(r, mx, my, W.pairD / 2); away(r2, mx, my, W.pairD / 2); }
      }
      const dd = depthOf(r.x); const b = Math.abs(r.y - goal.yc);
      if (dd < W.gkBox[0] && b < W.gkBox[1]) r.x = goal.x - goal.dir * (W.gkBox[0] + 0.2);
      away(r, bx, by, W.defBall);
      fit(r);
    }
  }
  return { c, n, wallMen, spots, gk, near, lie, line, roles };
}

/**
 * Blok strzału przez leżącego za murem: piłka toczy się (najwyżej lieZ m) najbliżej niż lieBody m od niego, gdy go mija.
 * Jak setpieces.wallBlock: zwraca { q, tb, z } albo null.
 */
export function lieBlock(path, x0, y0, dir, q) {
  const C = ACT.match2d; const W = C.wo;
  const ux = Math.cos(dir); const uy = Math.sin(dir);
  const al = (q.st.x - x0) * ux + (q.st.y - y0) * uy;
  if (al <= 0) return null;
  const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  let tb = 0;
  for (; tb < C.blockTMax; tb += 0.01) { pathAt(path, tb, c); if ((c.x - x0) * ux + (c.y - y0) * uy >= al) break; }
  if (tb >= C.blockTMax) return null;
  if (hyp(c.x - q.st.x, c.y - q.st.y) >= W.lieBody || c.z > W.lieZ) return null;
  return { q, tb, z: c.z };
}

/**
 * Sprawdzenie ustawienia w chwili wykonania (zapis setPieces[].fk z match.js): liczby naruszeń zasad.
 * wallDist: zawodnik muru bliżej niż 9,15 m od piłki; attWall: napastnik bliżej niż 1 m od muru 3+; defBall: obrońca
 * bliżej niż 9,15 m; near4: zawodnik poza wykonawcami do 4 m od piłki; between: obrońca między murem a piłką; offside:
 * napastnik na spalonym; far5: zawodnik dalej niż 5 m od miejsca roli; pair: para bliżej niż 1,5 m (mur między sobą
 * i z blokującym bez limitu, kryjący z kryptym 0,5 m); gkZone: obrońca w strefie bramkarza; side: obok muru bez zadania
 * (zawodnik bez roli); spread: rozrzut głębokości kryjących ponad 2 m. tol: tolerancja (m).
 */
export function fkCheck(fk, tol = 0.01) {
  const W = ACT.match2d.wo;
  const v = { wallDist: 0, attWall: 0, defBall: 0, near4: 0, between: 0, offside: 0, far5: 0, pair: 0, gkZone: 0, side: 0, spread: 0 };
  const [bx, by] = fk.ball;
  const depth = (x) => (fk.gx - x) * fk.gdir;
  const ps = fk.ps.map(([id, side, role, x, y, tx, ty, mark]) => ({ id, side, role, x, y, tx, ty, mark }));
  const wall = ps.filter((q) => q.side === 1 && q.role === 'wall');
  const takers = new Set(['taker', 't2']);
  const grp = (q) => q.role === 'wall' || q.role === 'lie' || q.role === 'block' || q.role === 'blk1';
  for (const q of ps) {
    const db = hyp(q.x - bx, q.y - by);
    if (q.role === 'wall' && db < 9.15 - tol) v.wallDist++;
    if (q.side === 1 && db < 9.15 - tol) v.defBall++;
    if (!takers.has(q.role) && db < 4 - tol) v.near4++;
    if (!q.role) v.side++;
    if (q.role !== 'taker' && hyp(q.x - q.tx, q.y - q.ty) > 5) v.far5++;
    if (q.side === 0 && wall.length >= 3 && q.role !== 'taker') for (const w of wall) if (hyp(q.x - w.x, q.y - w.y) < 1 - tol) { v.attWall++; break; }
    if (q.side === 1 && depth(q.x) < W.gkBox[0] && Math.abs(q.y - fk.gyc) < W.gkBox[1]) v.gkZone++;
  }
  // Między murem a piłką: obrońca spoza muru bliżej piłki (wzdłuż linii piłka - bramka) niż mur, w pasie muru.
  if (wall.length) {
    const vx = fk.gx - bx; const vy = fk.gyc - by; const vl = hyp(vx, vy) || 1;
    const al = (q) => ((q.x - bx) * vx + (q.y - by) * vy) / vl;
    const lat = (q) => Math.abs((q.x - bx) * vy - (q.y - by) * vx) / vl;
    const wa = Math.min(...wall.map(al)); const wLat = Math.max(...wall.map(lat)) + 1;
    for (const q of ps) if (q.side === 1 && q.role !== 'wall' && al(q) > 0 && al(q) < wa && lat(q) < wLat) v.between++;
  }
  // Spalony w chwili wykonania: przedostatni obrońca (z bramkarzem) wyznacza linię; napastnik przed piłką i za linią.
  const defD = ps.filter((q) => q.side === 1).map((q) => depth(q.x)).concat(fk.gkPos ? [depth(fk.gkPos[0])] : []).sort((a, b) => a - b);
  const offL = defD.length >= 2 ? defD[1] : 0;
  for (const q of ps) if (q.side === 0 && q.role !== 'taker' && depth(q.x) < offL - tol && depth(q.x) < depth(bx) - tol) v.offside++;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]; const b = ps[j];
      if (grp(a) && grp(b)) continue;
      const pairM = (a.mark && a.mark === b.id) || (b.mark && b.mark === a.id);
      const lim = pairM ? 0.5 : (a.side !== b.side && (a.role === 'wall' || b.role === 'wall')) ? 1 : W.pairD;
      if (hyp(a.x - b.x, a.y - b.y) < lim - tol) v.pair++;
    }
  }
  const md = ps.filter((q) => q.side === 1 && q.role === 'mark').map((q) => depth(q.x));
  if (md.length >= 2 && Math.max(...md) - Math.min(...md) > 2 + tol) v.spread++;
  return v;
}
