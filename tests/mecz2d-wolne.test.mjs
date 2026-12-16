// Rzut wolny blisko bramki w meczu 2D (src/engine/match2d/freekick.js, docs/mecz2d-wolne.md): tarcza zegara i wielkość
// muru, mur 9,15 m od piłki z kotwicą w linii z bliższym słupkiem, napastnicy 1 m od muru 3+, obrońcy 9,15 m od piłki,
// wolna strefa bramkarza, krycie od strony bramki, opcje taktyki (blokujący, leżący za murem, krycie) i zapis z meczów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch } from '../src/engine/match2d/match.js';
import { formationById } from '../src/data/formations.js';
import { goalOf } from '../src/engine/actions/goal.js';
import { ACT } from '../src/engine/actions/config.js';
import { fkClock, fkInZone, fkWallN, fkLineDepth, fkPlan, fkOptions, fkTacticsDefault, fkCheck } from '../src/engine/match2d/freekick.js';

const W = generateWorld(7);
const HOME = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const AWAY = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
const WO = ACT.match2d.wo;
const G = goalOf('right');
const hyp = Math.hypot;

/** Zawodnicy z pola drużyny w formie potrzebnej fkPlan (pozycja z formacji, położenie st rozrzucone przed bramką). */
function squad(team, side) {
  const f = formationById(team.formation);
  return team.players.map((p, i) => ({ ...p, num: i + 1, pos: f.slots[i].pos, cond: 100, side,
    st: { x: 70 + ((i * 7 + side * 3) % 30), y: 8 + ((i * 11 + side * 5) % 52), fatigue: 0 } })).filter((p) => p.pos !== 'BR');
}
const ATT = squad(HOME, 0); const DEF = squad(AWAY, 1);
const TAKER = ATT.reduce((a, b) => ((b.attr.SFR ?? 10) > (a.attr.SFR ?? 10) ? b : a));
const plan = (bx, by, optA = fkOptions({}), optD = fkOptions({}), taker = TAKER) => fkPlan({ goal: G, bx, by, taker,
  att: ATT.filter((p) => p !== taker), def: DEF, optA, optD, cbPen: ACT.match2d.wallCbPen });
const rolesOf = (P, side, role) => [...P.roles].filter(([p, r]) => p.side === side && r.role === role);
const depth = (x) => G.x - x;
// Siatka piłek przed bramką: głębokość 6-38 m, w bok do 30 m (w strefie ustawienia, poza polem karnym: faul tam to karny).
const GRID = [];
for (let d = 6; d <= 38; d += 2) for (let l = -30; l <= 30; l += 3) { const c = fkClock(G, G.x - d, G.yc + l); if (fkInZone(c) && !(d <= 16.5 && Math.abs(l) <= 20.16)) GRID.push([G.x - d, G.yc + l]); }

test('rzut wolny: tarcza zegara z kąta od bramki, mur najwiekszy na 12, najmniejszy z boku', () => {
  const at = (deg, d) => fkClock(G, G.x - d * Math.cos(deg * Math.PI / 180), G.yc + d * Math.sin(deg * Math.PI / 180));
  assert.deepEqual([5, 25, 45, 75].map((a) => at(a, 20).hour), [12, 1, 2, 3]);
  assert.deepEqual([-5, -25, -45, -75].map((a) => at(a, 20).hour), [12, 1, 2, 3]);
  for (const d of [15, 20, 25, 31, 38]) {
    const n = [5, 25, 45, 75].map((a) => fkWallN(at(a, d)));
    for (let i = 1; i < 4; i++) assert.ok(n[i] <= n[i - 1], `mur nie maleje od 12 do 3 przy ${d} m: ${n}`);
  }
  // Z boku (ponad ok. 20 m w bok od środka bramki): mur 1-2; pod kątem w 28 m: 3-5 (4-5 bliżej bramki).
  for (const [bx, by] of GRID) {
    const c = fkClock(G, bx, by); const n = fkWallN(c);
    if (Math.abs(c.lat) > 20) assert.ok(n <= 2, `z boku mur ${n} (${bx}, ${by})`);
    if ((c.hour === 12 || c.hour === 1) && c.d <= 28) assert.ok(n >= 3 && n <= 5, `pod kątem mur ${n} (${bx}, ${by})`);
    if ((c.hour === 12 || c.hour === 1) && c.d <= 18) assert.ok(n >= 4, `blisko bramki mur ${n}`);
  }
  assert.equal(fkWallN(fkClock(G, G.x - 1, G.yc + 25)), 0, 'przy linii końcowej bez muru');
  assert.ok(fkLineDepth(fkClock(G, G.x - 17, G.yc), 7.5) <= 7.5, 'linia nie przed murem przy rzucie ze środka');
});

test('rzut wolny: mur 9,15 m od piłki, kotwica w linii z bliższym słupkiem, odstępy 0,3-0,7 m', () => {
  for (const [bx, by] of GRID) {
    const P = plan(bx, by);
    assert.equal(P.n, fkWallN(P.c));
    const sp = P.spots;
    for (const s of sp) assert.ok(hyp(s[0] - bx, s[1] - by) >= 9.15, `mur ${hyp(s[0] - bx, s[1] - by).toFixed(2)} m od piłki`);
    for (let i = 1; i < sp.length; i++) { const g = hyp(sp[i][0] - sp[i - 1][0], sp[i][1] - sp[i - 1][1]); assert.ok(g >= 0.3 && g <= 0.7, `odstęp w murze ${g}`); }
    if (P.n >= 1) {
      // Kotwica na prostej piłka - (bliższy słupek przesunięty o wallOut na zewnątrz).
      const ny = P.c.sN < 0 ? G.y0 - ACT.match2d.wallOut : G.y1 + ACT.match2d.wallOut;
      const cross = (G.x - bx) * (sp[0][1] - by) - (ny - by) * (sp[0][0] - bx);
      assert.ok(Math.abs(cross) / hyp(G.x - bx, ny - by) < 1e-6, 'kotwica poza linią z bliższym słupkiem');
    }
    assert.equal(rolesOf(P, 1, 'wall').length, P.n >= 2 ? P.n : 0);
    assert.equal(rolesOf(P, 1, 'blk1').length, P.n === 1 ? 1 : 0);
  }
});

test('rzut wolny: przepisy i zadania w planie (9,15 m, 1 m od muru, 4 m od piłki, strefa bramkarza, każdy ma zadanie)', () => {
  for (const [bx, by] of GRID) {
    for (const mark of ['mixed', 'zone', 'man']) {
      const P = plan(bx, by, fkOptions({}), fkOptions({ fkMark: mark }));
      assert.equal(P.roles.size, ATT.length - 1 + DEF.length, 'każdy zawodnik z pola ma rolę');
      const walls = [...P.roles].filter(([, r]) => r.role === 'wall');
      for (const [p, r] of P.roles) {
        const db = hyp(r.x - bx, r.y - by);
        if (p.side === 1) {
          assert.ok(db >= 9.15, `obrońca ${r.role} ${db.toFixed(2)} m od piłki (${bx}, ${by}, ${mark})`);
          assert.ok(!(depth(r.x) < WO.gkBox[0] && Math.abs(r.y - G.yc) < WO.gkBox[1]), `obrońca ${r.role} w strefie bramkarza`);
        } else {
          if (r.role !== 't2') assert.ok(db >= 4, `napastnik ${r.role} ${db.toFixed(2)} m od piłki`);
          if (walls.length >= 3) for (const [, w] of walls) assert.ok(hyp(r.x - w.x, r.y - w.y) >= 1, `napastnik ${r.role} przy murze ${hyp(r.x - w.x, r.y - w.y).toFixed(2)} m`);
        }
        assert.ok(r.x >= 0 && r.x <= 105 && r.y >= 0 && r.y <= 68);
      }
      // Odstępy par w planie: 1,5 m poza murem z blokującymi i parą kryjący - kryty.
      const v = fkCheck({ ball: [bx, by], gx: G.x, gdir: G.dir, gyc: G.yc, gkPos: P.gk ?? [G.x - 1, G.yc],
        ps: [[TAKER.id, 0, 'taker', bx, by, bx, by, null], ...[...P.roles].map(([p, r]) => [p.id, p.side, r.role, r.x, r.y, r.x, r.y, r.mark ? r.mark.id : null])] });
      assert.deepEqual([v.wallDist, v.attWall, v.defBall, v.near4, v.between, v.gkZone, v.side, v.far5], [0, 0, 0, 0, 0, 0, 0, 0], `(${bx}, ${by}, ${mark}) ${JSON.stringify(v)}`);
    }
  }
});

test('rzut wolny: krycie od strony bramki i piłki, ok. 1 m od rywala; linia kryjących równa', () => {
  let n = 0;
  for (const [bx, by] of GRID) {
    const P = plan(bx, by);
    const marks = rolesOf(P, 1, 'mark');
    for (const [, r] of marks) {
      const m = P.roles.get(r.mark);
      if (hyp(m.x - bx, m.y - by) < WO.defBall + 1.6) continue; // rywal przy kole 9,15 m: kryjący odsunięty przepisem
      n++;
      const d = hyp(r.x - m.x, r.y - m.y);
      assert.ok(d >= 0.8 && d <= 1.5, `kryjący ${d.toFixed(2)} m od rywala`);
      assert.ok(depth(r.x) < depth(m.x), 'kryjący bliżej bramki niż rywal');
    }
    const md = marks.filter(([, r]) => hyp(P.roles.get(r.mark).x - bx, P.roles.get(r.mark).y - by) >= WO.defBall + 1.6).map(([, r]) => depth(r.x));
    if (md.length >= 2) assert.ok(Math.max(...md) - Math.min(...md) <= 2, `rozrzut linii kryjących ${Math.max(...md) - Math.min(...md)}`);
  }
  assert.ok(n > 100, `par kryjących ${n}`);
});

test('rzut wolny: opcje taktyki (domyślnie blokujący, bez leżącego, krycie mieszane) zmieniają ustawienie', () => {
  assert.deepEqual(fkTacticsDefault(), { fkBlock: 'on', fkLie: 'off', fkMark: 'mixed' });
  assert.deepEqual(fkOptions({}), { block: true, lie: false, mark: 'mixed' });
  assert.deepEqual(fkOptions({ fkMark: 'xx', fkLie: 'on' }), { block: true, lie: true, mark: 'mixed' });
  assert.deepEqual({ fkBlock: HOME.tactics.fkBlock, fkLie: HOME.tactics.fkLie, fkMark: HOME.tactics.fkMark }, fkTacticsDefault());
  const T2 = teamFromSquad('Legia', squadOf(W, 'legia'), '4231', { fkBlock: 'off', fkMark: 'zone', line: 'high' });
  assert.deepEqual([T2.tactics.fkBlock, T2.tactics.fkLie, T2.tactics.fkMark, T2.tactics.line], ['off', 'off', 'zone', 'high']);
  // Blokujący: tylko przy murze 3+, liczba z godziny; wyłączeni idą do wbiegających.
  const center = [G.x - 20, G.yc]; const side = [G.x - 8, G.yc + 24];
  const on = plan(...center); const off = plan(...center, fkOptions({ fkBlock: 'off' }));
  assert.equal(rolesOf(on, 0, 'block').length, WO.blk[12]);
  assert.equal(rolesOf(off, 0, 'block').length, 0);
  assert.equal(rolesOf(off, 0, 'run').length, rolesOf(on, 0, 'run').length + WO.blk[12]);
  for (const [, r] of rolesOf(on, 0, 'block')) assert.ok(Math.min(...on.spots.map((s) => hyp(r.x - s[0], r.y - s[1]))) <= WO.blkGap + WO.pairD + 0.01, 'blokujący przy końcu muru');
  const sd = plan(...side);
  assert.ok(sd.n <= 2 && rolesOf(sd, 0, 'block').length === 0, 'z boku bez blokujących');
  assert.ok(rolesOf(sd, 0, 'run').length >= 5, `z boku wbiegających ${rolesOf(sd, 0, 'run').length}`);
  assert.ok(rolesOf(on, 0, 'run').length >= 3 && rolesOf(on, 0, 'back').length === 2 && rolesOf(on, 0, 'edge').length === 1);
  // Leżący za murem: tylko z opcją, pod kątem 17-25 m, mocny wykonawca; kosztem zawodnika do kontry; nie z boku.
  const strong = { ...TAKER, attr: { ...TAKER.attr, SFR: 18 } }; const weak = { ...TAKER, attr: { ...TAKER.attr, SFR: 8 } };
  const lieOn = fkOptions({ fkLie: 'on' });
  const L = plan(...center, fkOptions({}), lieOn, strong);
  assert.equal(rolesOf(L, 1, 'lie').length, 1);
  assert.equal(rolesOf(L, 1, 'ctr').length, 0);
  const [, lr] = rolesOf(L, 1, 'lie')[0];
  assert.ok(depth(lr.x) < depth(L.spots[0][0]) && depth(lr.x) > depth(L.spots[0][0]) - 1.5, 'leżący tuż za murem');
  assert.equal(rolesOf(plan(...center, fkOptions({}), fkOptions({}), strong), 1, 'lie').length, 0, 'bez opcji nikt nie leży');
  assert.equal(rolesOf(plan(...center, fkOptions({}), lieOn, weak), 1, 'lie').length, 0, 'słaby wykonawca');
  assert.equal(rolesOf(plan(...side, fkOptions({}), lieOn, strong), 1, 'lie').length, 0, 'z boku nikt nie leży');
  assert.equal(rolesOf(plan(...center), 1, 'ctr').length, 1);
  // Krycie: strefa bez kryjących, indywidualne bez strefy 1 (poza nadmiarem), mieszane strefa 1 z godziny.
  const zone = plan(...center, fkOptions({}), fkOptions({ fkMark: 'zone' }));
  const man = plan(...center, fkOptions({}), fkOptions({ fkMark: 'man' }));
  assert.equal(rolesOf(zone, 1, 'mark').length, 0);
  assert.ok(rolesOf(zone, 1, 'zone').length >= 3);
  assert.ok(rolesOf(man, 1, 'mark').length >= rolesOf(on, 1, 'mark').length);
  const ang = plan(G.x - 14, G.yc + 14); // godzina 2: dwóch w strefie przy słupkach
  assert.equal(ang.c.hour, 2);
  assert.ok(rolesOf(ang, 1, 'zone').length >= WO.s1N[2]);
  assert.equal(rolesOf(on, 1, 'edge').length, 1);
});

test('rzut wolny w meczach: mur i napastnicy zgodnie z przepisami w chwili wykonania, opcje w zapisie', () => {
  let n = 0; let walls = 0;
  const tot = {};
  for (const seed of [1, 2, 3, 4]) {
    const r = playMatch({ home: HOME, away: AWAY, seed, record: false });
    for (const e of r.setPieces.filter((q) => q.fk)) {
      n++;
      const v = fkCheck(e.fk);
      for (const [k, x] of Object.entries(v)) tot[k] = (tot[k] ?? 0) + x;
      if (e.fk.n >= 2) { walls++; assert.equal(e.wall.length, e.fk.n); }
      assert.deepEqual(e.fk.optA, { block: true, lie: false, mark: 'mixed' });
      if (e.fk.hour === 3) assert.ok(e.fk.n <= 2);
    }
  }
  assert.ok(n >= 6, `rzutów wolnych w strefie ${n}`);
  assert.ok(walls >= 3, `murów ${walls}`);
  assert.deepEqual([tot.wallDist, tot.attWall, tot.defBall, tot.side], [0, 0, 0, 0], JSON.stringify(tot));
});
