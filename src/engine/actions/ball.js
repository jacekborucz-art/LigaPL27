// Piłka na ziemi (krok M2, docs/plan-krok-m2.md; docs/silnik-akcje.md rozdz. 2.4 i 2.8). Czyste funkcje, bez losowania:
// ten sam stan, krok i parametry dają zawsze ten sam tor. Lot górą dopiero w kroku M3.
//
// Stan piłki: { x, y, vx, vy, owner }
//   x, y      pozycja w metrach (układ boiska jak w motion.js: x 0-105 wzdłuż, y 0-68 w poprzek; funkcje nie przycinają),
//   vx, vy    prędkość w m/s,
//   owner     kto ma piłkę przy nodze (identyfikator z pojedynku albo null = piłka luźna, toczy się sama).
//
// Toczenie: dv/dt = -a - k x v (stałe hamowanie od trawy a plus opór rosnący z prędkością k), kierunek bez zmian.
// Rozwiązanie dokładne (bez błędu kroku): v(t) = (v0 + a/k) e^(-k t) - a/k do zatrzymania, droga
// s(t) = (v0 + a/k)(1 - e^(-k t)) / k - a t / k. Pomysł z FM2005 (docs/fm2005-analiza.md S2.2: tor piłki liczony
// z góry odcinkami, lot, odbicia, toczenie do zatrzymania, 00b726f0 i 00b70bd0) opisany własnymi słowami: tu tylko
// toczenie po ziemi wzorem ciągłym, z możliwością odczytu pozycji w dowolnej chwili (ballPosAt). Kod i liczby własne.
// Wszystkie liczby [SZAC] w ACT.ball (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';

const BL = ACT.ball;

/** Liczba przycięta do [lo, hi]; wartość nieskończona albo nie-liczba daje dflt. */
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const finite = (v, dflt) => (Number.isFinite(v) ? v : dflt);

/** Mnożnik hamowania od pogody ('deszcz', 'snieg', 'rain', 'snow' albo { type }); inaczej 1 (sucho). */
function weatherRoll(weather) {
  const t = typeof weather === 'string' ? weather : weather?.type;
  if (typeof t !== 'string') return 1;
  const key = Object.hasOwn(BL.weatherAlias, t) ? BL.weatherAlias[t] : t;
  return Object.hasOwn(BL.weather, key) ? BL.weather[key] : 1;
}

/** Mnożnik hamowania od murawy: klucz z ACT.ball.pitch ('good', 'normal', 'poor') albo liczba (przycięta). */
function pitchRoll(pitch) {
  if (typeof pitch === 'number') return clampNum(pitch, BL.pitchMin, BL.pitchMax, 1);
  if (typeof pitch === 'string' && Object.hasOwn(BL.pitch, pitch)) return BL.pitch[pitch];
  return 1;
}

/**
 * Parametry toczenia piłki: hamowanie a (m/s2) i opór k (1/s) z murawy i pogody. Zawsze a > 0, k > 0.
 * @param {{weather?: string|object|null, pitch?: string|number|null}} [o]
 */
export function ballParams({ weather = null, pitch = null } = {}) {
  const a = BL.roll * weatherRoll(weather) * pitchRoll(pitch);
  return { a: Math.max(BL.rollMin, a), k: BL.drag };
}

/** Nowa piłka leżąca w punkcie (x, y), bez właściciela. */
export function createBall(x = PITCH.length / 2, y = PITCH.width / 2) {
  return { x: finite(x, PITCH.length / 2), y: finite(y, PITCH.width / 2), vx: 0, vy: 0, owner: null };
}

/** Czas do zatrzymania piłki toczonej z prędkością v (s). v <= 0 daje 0. */
export function stopTime(v, params) {
  if (!(v > 0)) return 0;
  const vv = v < BL.maxSpeed ? v : BL.maxSpeed;
  const q = params.a / params.k;
  return Math.log((vv + q) / q) / params.k;
}

/** Droga piłki toczonej z prędkością v0 po czasie t (najwyżej do zatrzymania), m. */
export function rollDist(v0, t, params) {
  if (!(v0 > 0) || !(t > 0)) return 0;
  const v = v0 < BL.maxSpeed ? v0 : BL.maxSpeed;
  const h = Math.min(t, stopTime(v, params));
  const q = params.a / params.k;
  return ((v + q) * (1 - Math.exp(-params.k * h))) / params.k - q * h;
}

/**
 * Czas, po którym piłka toczona z prędkością v0 przebędzie drogę d (s); Infinity, gdy zatrzyma się wcześniej.
 * Połowienie przedziału [0, czas zatrzymania] (droga rośnie z czasem), stała liczba kroków.
 */
export function rollTime(v0, d, params) {
  if (!(d > 0)) return 0;
  if (!(v0 > 0)) return Infinity;
  const ts = stopTime(v0, params);
  if (!(rollDist(v0, ts, params) >= d)) return Infinity;
  let lo = 0;
  let hi = ts;
  for (let i = 0; i < BL.solveIter; i++) {
    const mid = (lo + hi) / 2;
    if (rollDist(v0, mid, params) < d) lo = mid; else hi = mid;
  }
  return hi;
}

/** Droga do zatrzymania piłki toczonej z prędkością v (m). */
export function stopDistance(v, params) {
  return rollDist(v, stopTime(v, params), params);
}

/** Prędkość po czasie t toczenia z prędkością v0 (nie mniej niż 0). */
export function rollSpeed(v0, t, params) {
  if (!(v0 > 0)) return 0;
  const vv = v0 < BL.maxSpeed ? v0 : BL.maxSpeed;
  if (!(t > 0)) return vv;
  const q = params.a / params.k;
  const v = (vv + q) * Math.exp(-params.k * t) - q;
  return v > 0 ? v : 0;
}

/**
 * Prędkość startowa, przy której piłka zatrzyma się po drodze d (m); d przycięte do [0, ACT.ball.distMax].
 * Odwrotność stopDistance (połowienie przedziału, stała liczba kroków, wynik deterministyczny).
 */
export function speedForStop(d, params) {
  const dd = clampNum(d, 0, BL.distMax, 0);
  if (dd === 0) return 0;
  let lo = 0;
  let hi = BL.maxSpeed;
  if (stopDistance(hi, params) <= dd) return hi;
  for (let i = 0; i < BL.solveIter; i++) {
    const mid = (lo + hi) / 2;
    if (stopDistance(mid, params) < dd) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Dotknięcie piłki: nowa prędkość w kierunku dir (kąt w radianach albo wektor { x, y } / [x, y]) o wartości speed m/s,
 * przyciętej do [0, ACT.ball.maxSpeed]. Wynik do out (gdy podany) albo do nowego obiektu; owner zostaje z ball, chyba
 * że podano owner (także null). Nie-liczba w kierunku daje kierunek 0 (wzdłuż boiska).
 */
export function touchBall(ball, dir, speed, out = null, owner = undefined) {
  let ux = 1;
  let uy = 0;
  if (typeof dir === 'number') {
    if (Number.isFinite(dir)) { ux = Math.cos(dir); uy = Math.sin(dir); }
  } else if (dir != null && typeof dir === 'object') {
    const dx = Array.isArray(dir) ? dir[0] : dir.x;
    const dy = Array.isArray(dir) ? dir[1] : dir.y;
    const n = Number.isFinite(dx) && Number.isFinite(dy) ? Math.hypot(dx, dy) : 0;
    if (n > BL.eps) { ux = dx / n; uy = dy / n; }
  }
  const s = clampNum(speed, 0, BL.maxSpeed, 0);
  const o = out ?? {};
  o.x = finite(ball.x, 0);
  o.y = finite(ball.y, 0);
  o.vx = ux * s;
  o.vy = uy * s;
  o.owner = owner === undefined ? (ball.owner ?? null) : owner;
  return o;
}

/**
 * Jeden krok toczenia (dt przycięte do [0, ACT.ball.dtMax]); dokładny wzór, więc wynik nie zależy od podziału
 * czasu na kroki. Nie zmienia ball, chyba że out === ball. Zwraca obiekt wyniku.
 */
export function stepBall(ball, dt, params, out = null) {
  const h = clampNum(dt, 0, BL.dtMax, 0);
  let x = finite(ball.x, 0);
  let y = finite(ball.y, 0);
  let vx = finite(ball.vx, 0);
  let vy = finite(ball.vy, 0);
  let v = Math.hypot(vx, vy);
  if (v > BL.maxSpeed) { vx *= BL.maxSpeed / v; vy *= BL.maxSpeed / v; v = BL.maxSpeed; }
  const o = out ?? {};
  if (v <= BL.eps || h === 0) {
    o.x = x; o.y = y;
    o.vx = v <= BL.eps ? 0 : vx; o.vy = v <= BL.eps ? 0 : vy;
    o.owner = ball.owner ?? null;
    return o;
  }
  const ux = vx / v;
  const uy = vy / v;
  const s = rollDist(v, h, params);
  const v1 = rollSpeed(v, h, params);
  x += ux * s;
  y += uy * s;
  o.x = x; o.y = y;
  // Prędkość dokładnie 0 dopiero po czasie zatrzymania (rollSpeed), więc tor nie zależy od podziału czasu na kroki.
  o.vx = v1 > 0 ? ux * v1 : 0;
  o.vy = v1 > 0 ? uy * v1 : 0;
  o.owner = ball.owner ?? null;
  return o;
}

/** Pozycja toczącej się piłki po czasie t od stanu ball (bez kroków; t < 0 daje obecną pozycję). */
export function ballPosAt(ball, t, params) {
  const vx = finite(ball.vx, 0);
  const vy = finite(ball.vy, 0);
  const v = Math.hypot(vx, vy);
  const x = finite(ball.x, 0);
  const y = finite(ball.y, 0);
  if (v <= BL.eps || !(t > 0)) return { x, y };
  const s = rollDist(v, Math.min(t, BL.tMax), params);
  return { x: x + (vx / v) * s, y: y + (vy / v) * s };
}

/** Miejsce zatrzymania toczącej się piłki. */
export function ballStopPoint(ball, params) {
  return ballPosAt(ball, BL.tMax, params);
}

/** Czy piłka (środek) jest poza boiskiem 105 x 68 (linia należy do boiska). */
export function ballOut(ball) {
  return ball.x < 0 || ball.x > PITCH.length || ball.y < 0 || ball.y > PITCH.width;
}
