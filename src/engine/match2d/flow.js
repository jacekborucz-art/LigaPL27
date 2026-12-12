// Przepływ decyzji zawodnika w meczu 2D (wyłącznik ACT.match2d.flow, liczby [SZAC] w ACT.match2d.fl): czyste funkcje
// percepcji, opóźnienia reakcji, pamięci widzianych zawodników i wyboru opcji. Stan meczu i wykonanie zostają
// w match.js. Pomysły z docs/fm2005-przeplyw.md i docs/fm2005-silnik-dokumentacja.md (rozdz. G) opisane własnymi
// słowami, bez kodu i liczb FM2005; tam percepcja nie ma pola widzenia ani błędu, a wybór to kaskada warunków. Tu:
//   1. zawodnik widzi tylko to, co ma w polu widzenia i w zasięgu wzroku (plus rywala tuż za plecami), rzadziej
//      ogląda się za siebie pod naciskiem, a obraz jest spóźniony o jego czas reakcji;
//   2. czego nie widzi, zna z pamięci (ostatnie położenie przesunięte o część drogi, potem zapomniane);
//   3. jedna lista opcji z użytecznością w jednej skali i wybór przez softmax z temperaturą z decyzji i presji.

import { duelAttr } from '../actions/duel.js';

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Zasięg wzroku zawodnika (m): viewR[0] + viewR[1] x (WIZ - 10) w granicach viewR[2]-viewR[3]. */
export function viewRange(p, F) {
  const R = F.viewR;
  return clamp(R[0] + R[1] * (duelAttr(p, 'WIZ') - 10), R[2], R[3]);
}

/**
 * Czy obserwator o stanie st (x, y, face) widzi punkt (x, y): w promieniu feelR zawsze, dalej tylko w zasięgu range
 * i w kącie viewHalf od ustawienia ciała.
 */
export function inView(st, x, y, range, F) {
  const dx = x - st.x; const dy = y - st.y;
  const d2 = dx * dx + dy * dy;
  if (d2 <= F.feelR * F.feelR) return true;
  if (d2 > range * range) return false;
  const d = Math.sqrt(d2);
  return (dx * Math.cos(st.face) + dy * Math.sin(st.face)) / d >= Math.cos(F.viewHalf * DEG);
}

/** Szansa obejrzenia się przy decyzji (pełny obraz): z WIZ, mniejsza pod presją. */
export function scanChance(p, press, F) {
  const S = F.scan;
  return clamp(S[0] + S[1] * (duelAttr(p, 'WIZ') - 10) - S[2] * press, S[3], S[4]);
}

/** Opóźnienie reakcji (s): czas reakcji z M1 x (1 + lagP x presja x (1 - lagOpa x (OPA - 10))). */
export function reactLag(p, press, F) {
  const opa = clamp(1 - F.lagOpa * (duelAttr(p, 'OPA') - 10), 0.4, 1.6);
  return p.par.reaction * (1 + F.lagP * press * opa);
}

/**
 * Pamięć obserwatora: tablica Float64Array (n x n x 5: x, y, vx, vy, chwila widzenia), wiersz obserwatora o,
 * kolumna zawodnika j. Zapis widzianego stanu.
 */
export function memSee(mem, n, o, j, x, y, vx, vy, tSeen) {
  const k = (o * n + j) * 5;
  mem[k] = x; mem[k + 1] = y; mem[k + 2] = vx; mem[k + 3] = vy; mem[k + 4] = tSeen;
}

/**
 * Odczyt pamięci do stanu ducha st (x, y, vx, vy): ostatnie położenie przesunięte o memExt x prędkość x wiek (wiek najwyżej
 * memAge s). Zwraca false, gdy zawodnik nie był widziany albo zapomniany (starszy niż memForget s).
 */
export function memRead(mem, n, o, j, now, F, st) {
  const k = (o * n + j) * 5;
  const ts = mem[k + 4];
  if (!(ts > -1e9) || now - ts > F.memForget) return false;
  const age = Math.min(now - ts, F.memAge) * F.memExt;
  st.x = mem[k] + mem[k + 2] * age; st.y = mem[k + 1] + mem[k + 3] * age;
  st.vx = mem[k + 2]; st.vy = mem[k + 3]; st.age = now - ts;
  return true;
}

/** Temperatura wyboru: tau0 x (1 + tauDec x (10 - DEC) / 10) x (1 + tauP x presja). */
export function tauOf(p, press, F) {
  return F.tau0 * (1 + F.tauDec * (10 - duelAttr(p, 'DEC')) / 10) * (1 + F.tauP * press);
}

/** Wybór opcji softmaxem z wag e^((U - Umax) / tau) jednym losowaniem; opcje { u }. */
export function softPick(rng, opts, tau) {
  let mx = -Infinity;
  for (const o of opts) if (o.u > mx) mx = o.u;
  let tot = 0;
  for (const o of opts) { o.w = Math.exp((o.u - mx) / tau); tot += o.w; }
  let r = rng.next() * tot; let ch = opts[opts.length - 1];
  for (const o of opts) { r -= o.w; if (r < 0) { ch = o; break; } }
  return ch;
}

/** Ruch odbiorcy do piłki: składowa prędkości w stronę piłki (bx, by) / 4 m/s, w granicach -1..1. */
export function approachOf(st, bx, by) {
  const dx = bx - st.x; const dy = by - st.y; const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return 0;
  return clamp((st.vx * dx + st.vy * dy) / d / 4, -1, 1);
}

/** Otwarte ustawienie ciała: kąt w połowie między kierunkiem biegu (hx, hy) a kierunkiem na piłkę, gdy różnica do maxDeg. */
export function openFace(st, tx, ty, bx, by, maxDeg) {
  const a = Math.atan2(ty - st.y, tx - st.x); const b = Math.atan2(by - st.y, bx - st.x);
  let d = b - a;
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  if (Math.abs(d) > maxDeg * DEG) return null;
  return a + d / 2;
}
