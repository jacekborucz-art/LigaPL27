// Bramka: geometria, przejście toru piłki przez linię bramkową, słupek, poprzeczka, strzał obok i nad bramką
// (krok M4, docs/plan-krok-m4.md; docs/silnik-akcje.md rozdz. 2.1). Czyste funkcje bez losowania: ten sam tor daje
// zawsze ten sam wynik. Gol to wyłącznie skutek toru: środek piłki przechodzi przez światło bramki (między słupkami,
// pod poprzeczką) i nikt go wcześniej nie zatrzymał (zasada 9, docs/silnik-akcje.md); osobnej „szansy na gola” nie ma.
//
// Pomysł z FM2005 (docs/fm2005-analiza.md S2.6: przecięcie toru piłki ze światłem bramki w LP_MATCH_BALL_plot_bounce,
// łańcuch wywołań strzału z 00b60e70) opisany własnymi słowami; kod i liczby własne. Słupek i poprzeczka to walce
// o promieniu postR; odbicie od nich liczy się jak odbicie kuli od walca (normalna z parametru zderzenia, część prędkości
// wzdłuż normalnej zostaje), więc piłka muskająca wewnętrzną stronę słupka wpada do bramki, a trafiająca w środek wraca.
//
// Lot z dowolnej wysokości (flightFrom): tor z ball.js (ballPath, pathAt) zaczyna się na ziemi, więc piłkę na wysokości
// z z prędkością pionową vz zastępuje się równoważnym kopnięciem z ziemi wcześniej o tau sekund (ta sama parabola,
// ta sama prędkość pozioma po uwzględnieniu oporu powietrza). Bez zmian w ball.js.
// Liczby [SZAC] w ACT.goal (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { ballPath, pathAt, pathTimeAtDist } from './ball.js';

const GL = ACT.goal;
const AIR = () => ACT.pass.air;

const finite = (v, dflt) => (Number.isFinite(v) ? v : dflt);
const hyp = (x, y) => Math.sqrt(x * x + y * y);

/**
 * Bramka po stronie 'right' (x = 105, domyślnie: atak w prawo) albo 'left' (x = 0). dir: zwrot osi x w głąb bramki
 * (+1 albo -1). y0, y1: wewnętrzne krawędzie słupków (7,32 m), h: dolna krawędź poprzeczki (2,44 m).
 */
export function goalOf(side = 'right') {
  const half = PITCH.goalWidth / 2;
  const yc = PITCH.width / 2;
  const left = side === 'left';
  return { x: left ? 0 : PITCH.length, dir: left ? -1 : 1, y0: yc - half, y1: yc + half, yc, h: GL.height };
}

/** Bramka w formacie podglądu: { x, y0, y1 } (zaokrąglone do cm). */
export function goalView(goal) {
  const r = (v) => Math.round(v * 100) / 100;
  return { x: r(goal.x), y0: r(goal.y0), y1: r(goal.y1) };
}

/**
 * Lot piłki z punktu (x, y) na wysokości z, z prędkością poziomą vh w kierunku dir (kąt albo wektor) i pionową vz
 * (dodatnia w górę). Zwraca { path, off }: path z ballPath (ball.js), off = przesunięcie czasu (czas na torze =
 * czas od tej chwili + off). Na ziemi (z najwyżej zEps) zwykły tor z ballPath.
 */
export function flightFrom(x, y, z, dir, vh, vz, bp) {
  const A = AIR();
  let ux = 1; let uy = 0;
  if (typeof dir === 'number') {
    if (Number.isFinite(dir)) { ux = Math.cos(dir); uy = Math.sin(dir); }
  } else if (dir != null && typeof dir === 'object') {
    const dx = Array.isArray(dir) ? dir[0] : dir.x;
    const dy = Array.isArray(dir) ? dir[1] : dir.y;
    const n = Number.isFinite(dx) && Number.isFinite(dy) ? hyp(dx, dy) : 0;
    if (n > GL.eps) { ux = dx / n; uy = dy / n; }
  }
  const px = finite(x, 0); const py = finite(y, 0);
  const pz = Math.max(0, finite(z, 0));
  const v = Math.max(0, finite(vh, 0));
  const w = finite(vz, 0);
  if (pz <= GL.zEps) return { path: ballPath(px, py, [ux, uy], v, Math.max(0, w), bp), off: 0 };
  // Równoważne kopnięcie z ziemi: prędkość pionowa w0 przy ziemi, czas od kopnięcia tau, prędkość pozioma v0 wtedy.
  const w0 = Math.sqrt(w * w + 2 * A.g * pz);
  const tau = (w0 - w) / A.g;
  const v0 = v * Math.exp(A.drag * tau);
  const back = (v0 * (1 - Math.exp(-A.drag * tau))) / A.drag;
  return { path: ballPath(px - ux * back, py - uy * back, [ux, uy], v0, w0, bp), off: tau };
}

/** Stan piłki w locie F po czasie t od jego początku: { x, y, z, vx, vy, vz, air } (pathAt z ball.js). */
export function flightAt(F, t, out = null) {
  return pathAt(F.path, (t > 0 ? t : 0) + F.off, out);
}

/** Czas do zatrzymania piłki w locie F (od początku lotu). */
export const flightEnd = (F) => Math.max(0, F.path.tEnd - F.off);

const tmpC = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };

/**
 * Chwila, w której środek piłki w locie F przechodzi przez płaszczyznę linii bramkowej goal (x = goal.x).
 * Zwraca { t, x, y, z, vx, vy, vz } (t od początku lotu) albo null, gdy piłka leci od bramki albo zatrzyma się
 * przed linią (strzał „krótki”).
 */
export function lineCross(F, goal) {
  const s0 = F.path.segs[0];
  const ux = s0.ux * goal.dir;
  if (!(ux > GL.eps)) return null;
  const d = ((goal.x - s0.x) * goal.dir) / ux;
  const tp = pathTimeAtDist(F.path, d);
  if (!Number.isFinite(tp) || tp < F.off) return null;
  const p = pathAt(F.path, tp, tmpC);
  return { t: tp - F.off, x: goal.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz };
}

/** Odbicie wektora v od powierzchni o normalnej n (jednostkowej) ze współczynnikiem e; tylko gdy v wchodzi w powierzchnię. */
function reflect(v, n, e) {
  const dot = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
  if (dot >= 0) return v.slice();
  const k = (1 + e) * dot;
  return [v[0] - k * n[0], v[1] - k * n[1], v[2] - k * n[2]];
}

/**
 * Wynik przejścia piłki przez linię bramkową (c z lineCross) wobec bramki goal:
 *   kind: 'gol' (w światło bramki, także po słupku lub poprzeczce do środka), 'slupek' albo 'poprzeczka' (odbicie
 *         w pole), 'obok' (obok słupka, także po muśnięciu słupka na zewnątrz), 'nad' (nad poprzeczką);
 *   wood: 'slupek' | 'poprzeczka' | null (czy piłka trafiła w obramowanie);
 *   rebound: { x, y, z, vx, vy, vz } prędkość po odbiciu od obramowania (null bez trafienia).
 * Słupek: walec o promieniu postR na linii przy krawędzi światła; poprzeczka: walec nad światłem. Parametr zderzenia
 * (odległość osi walca od toru piłki, prostopadle do toru) daje punkt styku i normalną odbicia; piłka po odbiciu dalej
 * w stronę bramki wpada (styk po stronie światła bramki) albo mija bramkę.
 */
export function classifyCross(c, goal) {
  const r = GL.ballR + GL.postR;
  const dir = goal.dir;
  const v = [finite(c.vx, 0), finite(c.vy, 0), finite(c.vz, 0)];
  const base = { t: c.t, x: c.x, y: c.y, z: c.z, wood: null, rebound: null };
  const barZ = goal.h + GL.postR;
  // Parametr zderzenia liczony prostopadle do toru (przegląd QA M4): w płaszczyźnie prostopadłej do osi walca odcinek od
  // środka walca do toru piłki, punkt styku cofnięty po torze; dla toru prostopadłego do linii to samo co wcześniej.
  // a: oś „wzdłuż boiska” (x), b: oś w płaszczyźnie (y dla słupka, z dla poprzeczki); pb: położenie walca na osi b,
  // sIn: zwrot osi b w stronę światła bramki.
  const hit = (va, vb, qb, pb, sIn) => {
    const n0 = Math.hypot(va, vb);
    const ua = n0 > GL.eps ? va / n0 : dir; const ub = n0 > GL.eps ? vb / n0 : 0;
    const wb = qb - pb;
    const along = wb * ub;
    const pa = -along * ua; const pbv = wb - along * ub;
    const b = Math.hypot(pa, pbv);
    if (!(b < r)) return null;
    const back = Math.sqrt(r * r - b * b);
    const qa = pa - back * ua; const qbb = pbv - back * ub;
    return { na: qa / r, nb: qbb / r, side: qbb * sIn, qa, qb: pb + qbb };
  };
  const posts = [[goal.y0 - GL.postR, 1], [goal.y1 + GL.postR, -1]];
  for (const [py, sIn] of posts) {
    if (!(c.z < barZ)) continue;
    const h = hit(v[0], v[1], c.y, py, sIn);
    if (!h) continue;
    const w = reflect(v, [h.na, h.nb, 0], GL.postRest);
    const rb = { x: c.x + h.qa - dir * GL.backOff, y: h.qb, z: c.z, vx: w[0], vy: w[1], vz: w[2] };
    if (w[0] * dir > 0) return { ...base, kind: h.side > 0 ? 'gol' : 'obok', wood: 'slupek', rebound: rb };
    return { ...base, kind: 'slupek', wood: 'slupek', rebound: rb };
  }
  if (c.y > goal.y0 - GL.postR && c.y < goal.y1 + GL.postR) {
    const h = hit(v[0], v[2], c.z, barZ, -1);
    if (h) {
      const w = reflect(v, [h.na, 0, h.nb], GL.barRest);
      const rb = { x: c.x + h.qa - dir * GL.backOff, y: c.y, z: Math.max(0, h.qb), vx: w[0], vy: w[1], vz: w[2] };
      if (w[0] * dir > 0) return { ...base, kind: h.side > 0 ? 'gol' : 'nad', wood: 'poprzeczka', rebound: rb };
      return { ...base, kind: 'poprzeczka', wood: 'poprzeczka', rebound: rb };
    }
  }
  if (c.y > goal.y0 && c.y < goal.y1) return { ...base, kind: c.z < goal.h ? 'gol' : 'nad' };
  return { ...base, kind: 'obok' };
}

/**
 * Pełny wynik lotu F wobec bramki: { kind, cross, ... } z classifyCross, albo kind 'krotki' (piłka zatrzyma się przed
 * linią albo leci od bramki; cross null).
 */
export function flightResult(F, goal) {
  const c = lineCross(F, goal);
  if (!c) return { kind: 'krotki', cross: null, wood: null, rebound: null, t: Infinity };
  return { ...classifyCross(c, goal), cross: c };
}

/** Lot po odbiciu (np. od słupka) z rekordu { x, y, z, vx, vy, vz }. */
export function reboundFlight(rb, bp) {
  const vh = hyp(rb.vx, rb.vy);
  return flightFrom(rb.x, rb.y, rb.z, [rb.vx, rb.vy], vh, rb.vz, bp);
}

/**
 * Czy punkt (x, y) leży w polu karnym bramki goal (16,5 m w głąb, 40,32 m szerokości; linie należą do pola).
 */
export function inBox(x, y, goal) {
  const depth = (goal.x - x) * goal.dir;
  return depth >= 0 && depth <= PITCH.penaltyDepth && Math.abs(y - goal.yc) <= PITCH.penaltyWidth / 2;
}
