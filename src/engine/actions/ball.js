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

// ---- Krok M3: lot górą i tor piłki z odcinków (docs/plan-krok-m3.md; docs/silnik-akcje.md rozdz. 2.4 i 2.9) ----
// Dopisane bez zmiany toczenia z M2 (funkcje wyżej działają tak samo). Tor piłki po kopnięciu to lista odcinków
// liczona z góry: lot (wysokość z prostego rzutu ukośnego, w poziomie opór powietrza liniowy), odbicie (część
// prędkości pionowej i poziomej zostaje), kolejne loty, aż odbicie jest za słabe, potem toczenie po ziemi tym samym
// wzorem co w M2 (rollDist, rollSpeed). Odczyt pozycji, wysokości i prędkości w dowolnej chwili (pathAt) bez kroków,
// więc tor nie zależy od podziału czasu. Pomysł z FM2005 (docs/fm2005-analiza.md S2.2: tor liczony z góry odcinkami
// lot, odbicia, toczenie, 00b726f0 i 00b70bd0; odczyt w kroku 00b6fc80) opisany własnymi słowami; kod i liczby własne.
// Bez losowania. Liczby [SZAC] w ACT.pass.air (src/engine/actions/config.js).

/** Stałe lotu (ACT.pass.air; czytane przy wywołaniu, bo ACT.pass dopisano w config.js po ACT.ball). */
const AIR = () => ACT.pass.air;

/** Droga w poziomie w locie po czasie t przy prędkości poziomej v i oporze k (k > 0). */
const airDist = (v, t, k) => (v * (1 - Math.exp(-k * t))) / k;

/** Kierunek (kąt albo wektor) jako jednostkowy [ux, uy]; błędny = [1, 0]. */
function unitDir(dir) {
  if (typeof dir === 'number') return Number.isFinite(dir) ? [Math.cos(dir), Math.sin(dir)] : [1, 0];
  if (dir != null && typeof dir === 'object') {
    const dx = Array.isArray(dir) ? dir[0] : dir.x;
    const dy = Array.isArray(dir) ? dir[1] : dir.y;
    const n = Number.isFinite(dx) && Number.isFinite(dy) ? Math.hypot(dx, dy) : 0;
    if (n > BL.eps) return [dx / n, dy / n];
  }
  return [1, 0];
}

/**
 * Tor piłki kopniętej z punktu (x, y) w kierunku dir z prędkością poziomą vh i pionową vz (m/s). vz <= 0 = podanie
 * po ziemi (sam odcinek toczenia, ten sam wzór co M2). Zwraca { segs, tEnd, xEnd, yEnd, bp }: odcinki
 * { air, t0, T, x, y, ux, uy, v, vz } (air: lot; T: czas odcinka; ostatni odcinek to toczenie do zatrzymania).
 */
export function ballPath(x, y, dir, vh, vz, bp) {
  const A = AIR();
  const [ux, uy] = unitDir(dir);
  let px = finite(x, 0);
  let py = finite(y, 0);
  let v = clampNum(vh, 0, BL.maxSpeed, 0);
  let w = clampNum(vz, 0, A.vzMax, 0);
  const segs = [];
  let t0 = 0;
  for (let i = 0; i <= A.maxBounce && w >= A.vzRoll; i++) {
    const T = (2 * w) / A.g;
    segs.push({ air: true, t0, T, x: px, y: py, ux, uy, v, vz: w });
    const s = airDist(v, T, A.drag);
    px += ux * s; py += uy * s;
    // Odbicie: zostaje część prędkości pionowej (rest) i poziomej (keep).
    v = v * Math.exp(-A.drag * T) * A.keep;
    w *= A.rest;
    t0 += T;
  }
  const Tr = stopTime(v, bp);
  segs.push({ air: false, t0, T: Tr, x: px, y: py, ux, uy, v, vz: 0 });
  const sr = rollDist(v, Tr, bp);
  return { segs, tEnd: t0 + Tr, xEnd: px + ux * sr, yEnd: py + uy * sr, bp };
}

/**
 * Stan piłki na torze path po czasie t od kopnięcia: { x, y, z, vx, vy, vz, air } do out (gdy podany) albo do nowego
 * obiektu. t < 0 daje start, t > tEnd miejsce zatrzymania (prędkość 0).
 */
export function pathAt(path, t, out = null) {
  const o = out ?? {};
  const segs = path.segs;
  const tt = Number.isFinite(t) ? (t > 0 ? t : 0) : 0;
  let s = segs[0];
  for (let i = 1; i < segs.length; i++) { if (tt >= segs[i].t0) s = segs[i]; else break; }
  const h = Math.min(tt - s.t0, s.T);
  if (s.air) {
    const A = AIR();
    const d = airDist(s.v, h, A.drag);
    const vh = s.v * Math.exp(-A.drag * h);
    o.x = s.x + s.ux * d; o.y = s.y + s.uy * d;
    const z = s.vz * h - (A.g * h * h) / 2;
    o.z = z > 0 ? z : 0;
    o.vx = s.ux * vh; o.vy = s.uy * vh; o.vz = s.vz - A.g * h;
    o.air = true;
  } else {
    const d = rollDist(s.v, h, path.bp);
    const vh = rollSpeed(s.v, h, path.bp);
    o.x = s.x + s.ux * d; o.y = s.y + s.uy * d; o.z = 0;
    o.vx = s.ux * vh; o.vy = s.uy * vh; o.vz = 0;
    o.air = false;
  }
  return o;
}

/**
 * Prędkości lotu górą (vh, vz), przy których piłka kopnięta pod kątem angle (radiany od ziemi, przycięty do
 * ACT.pass.air.angMin-angMax) pierwszy raz spadnie po drodze d (m). Połowienie przedziału prędkości (droga do pierwszego
 * odbicia rośnie z prędkością), stała liczba kroków. Zwraca { vh, vz, T } (T: czas do pierwszego odbicia).
 */
export function loftForRange(d, angle, bp) {
  const A = AIR();
  const dd = clampNum(d, 0, BL.distMax, 0);
  const a = clampNum(angle, A.angMin, A.angMax, A.angMin);
  const c = Math.cos(a); const sn = Math.sin(a);
  const range = (v) => airDist(v * c, (2 * v * sn) / A.g, A.drag);
  let lo = 0; let hi = BL.maxSpeed;
  if (range(hi) <= dd) lo = hi;
  else {
    for (let i = 0; i < BL.solveIter; i++) {
      const mid = (lo + hi) / 2;
      if (range(mid) < dd) lo = mid; else hi = mid;
    }
  }
  const v = (lo + hi) / 2;
  return { vh: v * c, vz: v * sn, T: (2 * v * sn) / A.g };
}

/**
 * Droga toczenia, na której piłka zwalnia z v0 do v1 (0 <= v1 <= v0), wzór dokładny z dv/ds = -(a + k v) / v:
 * s = (v0 - v1) / k - a / k^2 x ln((a + k v0) / (a + k v1)).
 */
export function rollDistBetween(v0, v1, params) {
  const a = params.a; const k = params.k;
  if (!(v0 > v1)) return 0;
  return (v0 - v1) / k - (a / (k * k)) * Math.log((a + k * v0) / (a + k * v1));
}

/**
 * Prędkość startowa podania po ziemi, przy której piłka po drodze d ma prędkość vArr (wygodną do przyjęcia).
 * Połowienie przedziału [vArr, maxSpeed] po wzorze dokładnym rollDistBetween (droga rośnie z prędkością startową);
 * gdy nawet najszybsza piłka zwolni bardziej, zwraca maxSpeed.
 */
export function groundSpeedFor(d, vArr, bp) {
  const dd = clampNum(d, 0, BL.distMax, 0);
  const va = clampNum(vArr, 0, BL.maxSpeed, 0);
  if (dd === 0) return va;
  if (rollDistBetween(BL.maxSpeed, va, bp) <= dd) return BL.maxSpeed;
  let lo = va; let hi = BL.maxSpeed;
  for (let i = 0; i < BL.solveIter; i++) {
    const mid = (lo + hi) / 2;
    if (rollDistBetween(mid, va, bp) < dd) lo = mid; else hi = mid;
  }
  return hi;
}

/**
 * Czas, po którym piłka na torze path przebędzie w poziomie drogę d od miejsca kopnięcia (s); Infinity, gdy
 * zatrzyma się wcześniej. Połowienie przedziału [0, tEnd] (droga w poziomie rośnie z czasem).
 */
export function pathTimeAtDist(path, d) {
  if (!(d > 0)) return 0;
  const s0 = path.segs[0];
  const along = (t) => { const p = pathAt(path, t, tmpP); return (p.x - s0.x) * s0.ux + (p.y - s0.y) * s0.uy; };
  if (!(along(path.tEnd) >= d)) return Infinity;
  let lo = 0; let hi = path.tEnd;
  for (let i = 0; i < BL.solveIter; i++) {
    const mid = (lo + hi) / 2;
    if (along(mid) < d) lo = mid; else hi = mid;
  }
  return hi;
}
const tmpP = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
