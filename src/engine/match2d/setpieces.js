// Stałe fragmenty meczu 2D (docs/plan-mecz-mur-karne-taktyki.md, spec docs/zespol-ai-2d.md rozdz. 6.4-6.5): mur przy
// rzucie wolnym (liczba zawodników, ustawienie 9,15 m od piłki, skok albo stanie, blok strzału z geometrii toru piłki)
// i rzut karny (wykonawca, decyzja strzelca: róg albo środek, decyzja bramkarza: zostaje albo rzuca się w stronę).
// Funkcje bez stanu meczu (wołane z match.js i z narzędzia tools/mecz2d-karne.mjs). Losują tylko z podanego generatora
// i tylko w decyzjach; wynik strzału rozstrzyga keeper.js (resolveShot) i goal.js. Liczby [SZAC] w ACT.match2d.
// FM2005: funkcja stałych fragmentów (00bb4aa0, docs/fm2005-pozycjonowanie.md rozdz. 8) nieczytana; tu własny model.

import { ACT } from '../actions/config.js';
import { duelAttr, duelScore } from '../actions/duel.js';
import { pathAt } from '../actions/ball.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const hyp = (x, y) => Math.sqrt(x * x + y * y);

/**
 * Liczba zawodników w murze (spec 6.4): z odległości piłki od środka bramki dg (m) według wallN (od najdalszego progu:
 * 35 m 2, 28 m 3, 22 m 4, 16 m 5, dalej 0); przy kącie widzenia bramki ang (st.) mniejszym niż próg strzału
 * bezpośredniego (fkShoot[1]) najwyżej wallWide (rzut wolny z boku: dośrodkowanie, mur tylko zasłania krótkie zagranie).
 */
export function wallSize(dg, ang) {
  const C = ACT.match2d;
  let n = 0;
  for (const [d, k] of C.wallN) if (dg <= d) n = k;
  if (ang < C.fkShoot[1]) n = Math.min(n, C.wallWide);
  return n;
}

/**
 * Miejsca muru i bramkarza dla piłki (bx, by) i bramki goal (goal.js). Mur stoi na prostej prostopadłej do linii
 * piłka - środek bramki, wallD m od piłki (przepis 9,15 m): skrajny zawodnik na linii piłka - bliższy słupek
 * (przesunięty wallOut m na zewnątrz słupka), kolejni co wallGap m w stronę środka bramki, więc mur zasłania bliższą
 * część bramki, a bramkarz dalszą. Bramkarz za murem na linii piłka - środek bramki, wallGkD m od linii bramkowej.
 * Zwraca { spots: [[x, y], ...] (indeks 0 przy słupku), gk: [x, y], near: y bliższego słupka }.
 */
export function wallSpots(bx, by, goal, n) {
  const C = ACT.match2d;
  const vx0 = goal.x - bx; const vy0 = goal.yc - by;
  const L = hyp(vx0, vy0) || 1;
  const vx = vx0 / L; const vy = vy0 / L;
  const near = by <= goal.yc ? goal.y0 : goal.y1;
  const out = near === goal.y0 ? -1 : 1;
  const px = goal.x - bx; const py = near + out * C.wallOut - by;
  const pl = hyp(px, py) || 1;
  const ux = px / pl; const uy = py / pl;
  const k = C.wallD / Math.max(ux * vx + uy * vy, 0.2);
  const ex = bx + ux * k; const ey = by + uy * k;
  // Kierunek wzdłuż muru: prostopadły do linii piłka - środek bramki, od bliższego słupka do środka.
  let wx = -vy; let wy = vx;
  if (wy * (goal.yc - near) < 0) { wx = -wx; wy = -wy; }
  const spots = [];
  for (let i = 0; i < n; i++) spots.push([ex + wx * C.wallGap * i, ey + wy * C.wallGap * i]);
  const gx = goal.x - goal.dir * C.wallGkD;
  const s = Math.abs(vx0) > 1e-6 ? (gx - bx) / vx0 : 0;
  const gy = clamp(by + vy0 * s, goal.y0 + 0.5, goal.y1 - 0.5);
  return { spots, gk: [gx, gy], near };
}

/** Wysokość skoku zawodnika muru (m) z SKO: wallJump[0] + wallJump[1] x (SKO - 10) w granicach wallJump[2]-wallJump[3]. */
export function jumpHeight(p) {
  const J = ACT.match2d.wallJump;
  return clamp(J[0] + J[1] * (duelAttr(p, 'SKO') - 10), J[2], J[3]);
}

/**
 * Blok strzału przez mur (geometria toru, bez losowania). path: tor piłki (ball.js) od punktu strzału (x0, y0) w kierunku
 * dir; men: zawodnicy muru ({ st: { x, y }, attr, ... }); jump: czy mur skacze. Dla każdego zawodnika chwila, w której
 * piłka mija go wzdłuż kierunku lotu, i położenie piłki w tej chwili: blok, gdy piłka przechodzi bliżej niż wallBody m
 * od jego osi i na wysokości ciała (stojący: 0 do wallStand m; skaczący: od wysokości skoku do wallStand + skok, więc
 * niski strzał przechodzi pod skaczącym murem). Zwraca pierwszego trafionego { q, tb, z } albo null.
 */
export function wallBlock(path, x0, y0, dir, men, jump) {
  const C = ACT.match2d;
  const ux = Math.cos(dir); const uy = Math.sin(dir);
  const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  let hit = null;
  for (const q of men) {
    const al = (q.st.x - x0) * ux + (q.st.y - y0) * uy;
    if (al <= 0) continue;
    let tb = 0;
    for (; tb < C.blockTMax; tb += 0.01) { pathAt(path, tb, c); if ((c.x - x0) * ux + (c.y - y0) * uy >= al) break; }
    if (tb >= C.blockTMax) continue;
    const lat = hyp(c.x - q.st.x, c.y - q.st.y);
    if (lat >= C.wallBody) continue;
    const jh = jump ? jumpHeight(q) : 0;
    if (c.z < jh || c.z > C.wallStand + jh) continue;
    if (!hit || tb < hit.tb) hit = { q, tb, z: c.z };
  }
  return hit;
}

/**
 * Blok strzału z gry z ustawienia ciała obrońcy (krok 3, decyzja znawcy Dec 16, 2026; pomysł jak wallBlock: geometria
 * toru, bez losowania). path: tor piłki od punktu strzału (x0, y0) w kierunku dir; men: obrońcy z pola ({ st: { x, y, vx,
 * vy, face }, attr }); aMin, aMax: zakres odległości wzdłuż lotu (od strzelca), w którym obrońca może blokować.
 * Dla każdego obrońcy chwila tb, w której piłka mija go wzdłuż lotu, i położenie piłki w tej chwili. Kąt ciała do
 * strzelca: przodem do bbFace[0] st., bokiem do bbFace[1] st., dalej tyłem. Do końca reakcji (bbReact z DEC, liczona
 * od kontaktu, bo obrońca przodem albo bokiem czyta zamach; tyłem bbReact[2]) obrońcę niesie dotychczasowa prędkość, potem robi krok do toru (bbStep: m/s, najwyżej m). Blok, gdy piłka przechodzi
 * w zasięgu: ciało (bbReach według ustawienia, + bbUst przy dobrym UST) do bbHigh m wysokości; noga (przodem albo
 * bokiem) dalej o bbLeg[0] m nisko; wślizg (przodem, strzelec blisko, ODB od bbSlide[3]) dalej o bbSlide[0] m przy
 * ziemi. Tyłem tylko trafienie w plecy (bez nogi). Zwraca pierwszego trafionego { q, tb, z, how: 'cialo' | 'noga' |
 * 'wslizg', face: 'przod' | 'bok' | 'tyl' } albo null.
 */
export function bodyBlock(path, x0, y0, dir, men, aMin, aMax) {
  const C = ACT.match2d;
  const ux = Math.cos(dir); const uy = Math.sin(dir);
  const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  let hit = null;
  for (const q of men) {
    const al = (q.st.x - x0) * ux + (q.st.y - y0) * uy;
    if (al < aMin || al > aMax) continue;
    let tb = 0;
    for (; tb < C.blockTMax; tb += 0.01) { pathAt(path, tb, c); if ((c.x - x0) * ux + (c.y - y0) * uy >= al) break; }
    if (tb >= C.blockTMax || (hit && tb >= hit.tb)) continue;
    const sx = x0 - q.st.x; const sy = y0 - q.st.y;
    const ang = Math.abs(Math.atan2(Math.cos(q.st.face) * sy - Math.sin(q.st.face) * sx, Math.cos(q.st.face) * sx + Math.sin(q.st.face) * sy)) * 180 / Math.PI;
    const face = ang <= C.bbFace[0] ? 'przod' : ang <= C.bbFace[1] ? 'bok' : 'tyl';
    const react = face === 'tyl' ? C.bbReact[2] : C.bbReact[0] + (C.bbReact[1] - C.bbReact[0]) * (clamp(duelAttr(q, 'DEC'), 1, 20) - 1) / 19;
    const tr = Math.min(tb, react);
    const px = q.st.x + (q.st.vx || 0) * tr; const py = q.st.y + (q.st.vy || 0) * tr;
    const step = Math.min(C.bbStep[1], C.bbStep[0] * Math.max(0, tb - react));
    const lat = Math.max(0, hyp(c.x - px, c.y - py) - step);
    let r = C.bbReach[face === 'przod' ? 0 : face === 'bok' ? 1 : 2];
    if (face === 'przod') r += C.bbUst * (clamp(duelAttr(q, 'UST'), 10, 20) - 10) / 10;
    let how = null;
    if (lat < r && c.z <= C.bbHigh) how = 'cialo';
    else if (face !== 'tyl' && lat < r + C.bbLeg[0] && c.z <= C.bbLeg[1]) how = 'noga';
    else if (face === 'przod' && al < C.bbSlide[2] && duelAttr(q, 'ODB') >= C.bbSlide[3] && lat < r + C.bbSlide[0] && c.z <= C.bbSlide[1]) how = 'wslizg';
    if (how) hit = { q, tb, z: c.z, how, face };
  }
  return hit;
}

/** Ocena wykonawcy karnego (1-20): średnia ważona penW (wykończenie, opanowanie, stałe fragmenty). */
export const penSkill = (p) => duelScore(p, ACT.match2d.penW);

/** Wykonawca karnego: zawodnik z pola z najwyższą oceną penSkill (przy równej pierwszy w kolejności składu). */
export function penTaker(players) {
  let best = null; let bs = -Infinity;
  for (const p of players) { if (p.gk) continue; const s = penSkill(p); if (s > bs) { bs = s; best = p; } }
  return best;
}

/**
 * Decyzje przy rzucie karnym (spec 6.5, bez procentu gola: wynik z keeper.js). Strzelec A: strona (połowa na połowę),
 * róg z szansą penCorner[0] + penCorner[1] x (S - 10) (S = penSkill), inaczej środek; cel w poprzek penIn albo penMid
 * ułamka połowy bramki, wysoko (penHighP: penZHigh) albo nisko (zLow), prędkość penV. Bramkarz K:
 * zostaje na środku z szansą penStay, inaczej rzuca się w stronę odczytaną trafnie z szansą 0,5 + penRead x (JNJ - OPA
 * strzelca) / 10 (w granicach penReadLim). Losuje zawsze tyle samo liczb (8). Zwraca { ty, tz, v, side, corner,
 * guess (-1, 0, 1 w osi y boiska) }.
 */
export function penaltyPlan(rng, A, K, goal) {
  const C = ACT.match2d;
  const u = [];
  for (let i = 0; i < 8; i++) u.push(rng.next());
  const half = (goal.y1 - goal.y0) / 2;
  const side = u[0] < 0.5 ? -1 : 1;
  const pC = clamp(C.penCorner[0] + C.penCorner[1] * (penSkill(A) - 10), 0, 1);
  const corner = u[1] < pC;
  const f = corner ? C.penIn[0] + u[2] * (C.penIn[1] - C.penIn[0]) : C.penMid[0] + u[2] * (C.penMid[1] - C.penMid[0]);
  const zr = u[3] < C.penHighP ? C.penZHigh : C.zLow;
  const tz = zr[0] + u[4] * (zr[1] - zr[0]);
  const v = C.penV[0] + u[5] * (C.penV[1] - C.penV[0]);
  let guess = 0;
  if (u[6] >= C.penStay) {
    const pr = clamp(0.5 + C.penRead * (duelAttr(K, 'JNJ') - duelAttr(A, 'OPA')) / 10, C.penReadLim[0], C.penReadLim[1]);
    guess = u[7] < pr ? side : -side;
  }
  return { ty: goal.yc + side * half * f, tz, v, side, corner, guess };
}
