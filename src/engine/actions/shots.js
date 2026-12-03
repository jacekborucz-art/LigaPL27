// Generator strzałów do testów, serii i scenariuszy kroku M4 (docs/plan-krok-m4.md). Sama decyzja o strzale (kiedy,
// gdzie, jak mocno) należy do zawodnika w kroku M5; tu strzał jest podany z zewnątrz: punkt startu, cel w bramce
// (y na linii i wysokość z), prędkość. Plan lotu (planShot) bez losowania: kąt wzniesienia dobrany tak, żeby piłka
// przeszła przez linię bramkową na zadanej wysokości (tor z ball.js, ten sam co podania). Rozrzut wykonania
// (scatterShot) i losowa mieszanka strzałów do serii (sampleShot) losują tylko z podanego generatora.
// Podkręcenie zerowe w M4 (tor bez skrętu). Pomysł z FM2005 (docs/fm2005-analiza.md S2.6 i S2.7: plan strzału jak plan
// kopnięcia z celem, wysokością i siłą, 00b60e70 i 00ba8810; rozrzut z atrybutu technicznego) opisany własnymi słowami;
// FM2005 nie pokazał wzoru rozrzutu strzału (S2.10 p. 1), więc rozrzut jest własny. Liczby [SZAC] w ACT.goal.shot.

import { ACT } from './config.js';
import { duelScore } from './duel.js';
import { ballPath } from './ball.js';
import { goalOf } from './goal.js';

const SH = () => ACT.goal.shot;
const AIR = () => ACT.pass.air;
const DEG = Math.PI / 180;

const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const hyp = (x, y) => Math.sqrt(x * x + y * y);

/** Wysokość piłki w locie po drodze poziomej D przy prędkości s i kącie wzniesienia th (opór powietrza jak w ball.js). */
function heightAt(D, s, th) {
  const A = AIR();
  const vh = s * Math.cos(th);
  const q = 1 - (A.drag * D) / vh;
  if (!(q > 0)) return -Infinity;
  const t = -Math.log(q) / A.drag;
  return s * Math.sin(th) * t - (A.g * t * t) / 2;
}

/**
 * Plan strzału z punktu (x, y) w punkt bramki (ty na linii, tz wysokość nad ziemią) z prędkością speed m/s.
 * tz <= 0: strzał po ziemi (toczenie). Inaczej kąt wzniesienia z połowienia przedziału 0-thMax (wysokość na linii rośnie
 * z kątem do kąta największej wysokości). Gdy piłka przy tej sile nie doleci tak wysoko (reach false), tor największej
 * wysokości na linii (najbliższy żądanemu), a gdy żaden tor w powietrzu nie dochodzi do linii, strzał po ziemi w ten sam
 * punkt (przegląd QA M4: wcześniej lob pod thMax, przez co słaby strzał 10 m/s z 16 m był zawsze niecelny, a 11 m/s
 * zawsze celny). Bez losowania.
 * Wejścia przycinane: x, y nie-liczba = środek pola karnego przed bramką, ty nie-liczba = środek bramki, tz do 0-zMax,
 * speed do vMin-vMax. Zwraca { x, y, dir, vh, vz, speed, ty, tz, dist, reach }.
 */
export function planShot(x, y, ty, tz, speed, goal = goalOf()) {
  const S = SH();
  const s = clampNum(speed, S.vMin, S.vMax, S.vMin);
  const px = Number.isFinite(x) ? x : goal.x - goal.dir * S.defDist;
  const py = Number.isFinite(y) ? y : goal.yc;
  const qy = Number.isFinite(ty) ? ty : goal.yc;
  const dx = goal.x - px; const dy = qy - py;
  const D = hyp(dx, dy);
  const dir = Math.atan2(dy, dx);
  const z = clampNum(tz, 0, S.zMax, 0);
  if (z <= 0 || D <= 0) return { x: px, y: py, dir, vh: s, vz: 0, speed: s, ty: qy, tz: 0, dist: D, reach: true };
  let lo = 0; let hi = S.thMax * DEG;
  if (!(heightAt(D, s, hi) >= z)) {
    // Za wysoko dla tej siły: tor najbliższy żądanej wysokości, czyli kąt największej wysokości na linii (złoty podział,
    // wysokość jednomodalna w kącie); gdy żaden tor w powietrzu nie dochodzi do linii, strzał po ziemi. Ciągłe z torem
    // osiągalnym (na granicy największa wysokość = żądana).
    const g = (Math.sqrt(5) - 1) / 2;
    let a = 0; let b = hi;
    for (let i = 0; i < S.solveIter; i++) {
      const c = b - g * (b - a); const d = a + g * (b - a);
      if (heightAt(D, s, c) >= heightAt(D, s, d)) b = d; else a = c;
    }
    const tm = (a + b) / 2;
    if (!(heightAt(D, s, tm) >= 0)) return { x: px, y: py, dir, vh: s, vz: 0, speed: s, ty: qy, tz: 0, dist: D, reach: false };
    const zr = heightAt(D, s, tm);
    if (zr >= z) lo = 0; else return { x: px, y: py, dir, vh: s * Math.cos(tm), vz: s * Math.sin(tm), speed: s, ty: qy, tz: zr, dist: D, reach: false };
    hi = tm;
  }
  for (let i = 0; i < S.solveIter; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(D, s, mid) < z) lo = mid; else hi = mid;
  }
  const th = (lo + hi) / 2;
  return { x: px, y: py, dir, vh: s * Math.cos(th), vz: s * Math.sin(th), speed: s, ty: qy, tz: z, dist: D, reach: true };
}

/** Lot strzału (flight jak w goal.js: { path, off }) z planu planShot. */
export function shotFlight(plan, bp) {
  return { path: ballPath(plan.x, plan.y, plan.dir, plan.vh, plan.vz, bp), off: 0 };
}

/** Losowanie z rozkładu normalnego przyciętego do +-errCap odchyleń; bez generatora 0. */
function gaussCut(rng, sd) {
  if (!(sd > 0) || !rng) return 0;
  return clampNum(rng.gauss(0, 1), -SH().errCap, SH().errCap, 0) * sd;
}

/**
 * Umiejętność strzału zawodnika (1-20): bliski strzał WYK 0,5 TEC 0,3 OPA 0,2, z daleka (od longFrom m) DYS 0,5
 * TEC 0,3 WYK 0,2, płynne przejście w pasie blendM m. [SZAC]
 */
export function shotSkill(shooter, dist) {
  const S = SH();
  const near = duelScore(shooter, S.wNear);
  const far = duelScore(shooter, S.wFar);
  const u = clampNum((dist - S.longFrom) / S.blendM + 0.5, 0, 1, 0);
  return near + (far - near) * u;
}

/**
 * Rozrzut wykonania strzału: kierunek (odchylenie kąta), wysokość na linii i siła. Odchylenie standardowe kąta
 * sdDeg x (1 + dist / sdDist) x mnożnik umiejętności (1 - sdSkill x (S - 10), w granicach sdMin-sdMax) x (1 + presja
 * x sdPress), mocniejszy strzał (ponad vRef) mniej celny o sdPow na m/s. Wysokość: sdZ x ten sam mnożnik; siła:
 * sdV x speed. Losuje tylko z rng (bez generatora: cel bez rozrzutu). Zwraca nowy plan (planShot); ty null, gdy kierunek
 * lotu po rozrzucie nie przecina linii bramkowej.
 */
export function scatterShot(rng, shooter, x, y, ty, tz, speed, goal = goalOf(), pressure = 0) {
  const S = SH();
  const D = hyp(goal.x - x, ty - y);
  const skill = shotSkill(shooter, D);
  const mul = clampNum(1 - S.sdSkill * (skill - 10), S.sdMin, S.sdMax, 1)
    * (1 + S.sdPress * clampNum(pressure, 0, ACT.pressMax, 0))
    * (1 + S.sdPow * Math.max(0, clampNum(speed, S.vMin, S.vMax, S.vMin) - S.vRef));
  const eA = gaussCut(rng, S.sdDeg * (1 + D / S.sdDist) * mul) * DEG;
  const eZ = gaussCut(rng, S.sdZ * (1 + D / S.sdDist) * mul);
  const eV = gaussCut(rng, S.sdV * speed);
  // Strzał po ziemi zostaje po ziemi; strzał w powietrzu nie niżej niż zLow na linii.
  const tz2 = tz > 0 ? Math.max(S.zLow, tz + eZ) : 0;
  // Rozrzut obraca kierunek lotu (przegląd QA M4: rzutowanie celu na linię przy kierunku ponad 90 st. odwracało strzał
  // z linii końcowej). Gdy obrócony kierunek przecina linię bramkową, plan do punktu przecięcia (ten sam kierunek,
  // wysokość dobrana do tej drogi); inaczej plan do zamierzonego celu obrócony o odchylenie (piłka leci obok bramki).
  const a = Math.atan2(ty - y, goal.x - x) + eA;
  if (Math.cos(a) * (goal.x - x) > S.dirEps) return planShot(x, y, y + Math.tan(a) * (goal.x - x), tz2, speed + eV, goal);
  const plan = planShot(x, y, ty, tz2, speed + eV, goal);
  plan.dir = a;
  plan.ty = null;
  return plan;
}

/**
 * Strefy celowania w bramce: [przesunięcie od środka bramki w poprzek (ułamek połowy szerokości, ujemne = lewy słupek
 * y0), wysokość m]. Nazwy: róg dolny / górny, bok w połowie wysokości, środek nisko / wysoko, po ziemi.
 */
export const ZONES = {
  'rog-dol-L': [-0.85, 0.25], 'rog-dol-P': [0.85, 0.25], 'rog-gora-L': [-0.85, 2.05], 'rog-gora-P': [0.85, 2.05],
  'bok-L': [-0.7, 1.1], 'bok-P': [0.7, 1.1], 'srodek-nisko': [0, 0.4], 'srodek-wysoko': [0, 1.9],
  'po-ziemi-L': [-0.75, 0], 'po-ziemi-P': [0.75, 0],
};

/** Punkt celu strefy zone w bramce goal: { ty, tz }. */
export function zoneTarget(zone, goal = goalOf()) {
  const z = Object.hasOwn(ZONES, zone) ? ZONES[zone] : ZONES['srodek-nisko'];
  return { ty: goal.yc + z[0] * (goal.y1 - goal.y0) / 2, tz: z[1] };
}

/**
 * Losowy strzał z mieszanki meczowej [SZAC] (do serii i testu skuteczności obron): odległość z przedziałów mix.dist
 * z wagami, kąt w polu (szerokość rośnie z odległością), cel: róg z szansą aimCorner (wysoko z szansą aimHigh), inaczej
 * bliżej środka; siła z przedziału zależnego od odległości; rozrzut wykonania z umiejętności strzelca (scatterShot).
 * Zwraca plan strzału (planShot) z polem band (indeks przedziału odległości).
 */
export function sampleShot(rng, shooter, goal = goalOf(), mix = SH().mix) {
  const S = SH();
  const w = mix.distW;
  let r = rng.next() * w.reduce((a, b) => a + b, 0);
  let band = 0;
  for (; band < w.length - 1; band++) { r -= w[band]; if (r < 0) break; }
  const [d0, d1] = mix.dist[band];
  const D = d0 + (d1 - d0) * rng.next();
  const lat = (rng.next() * 2 - 1) * Math.min(mix.latMax, mix.latK * D);
  const x = goal.x - goal.dir * Math.sqrt(Math.max(1, D * D - lat * lat));
  const y = goal.yc + lat;
  const half = (goal.y1 - goal.y0) / 2;
  let ty; let tz;
  if (rng.next() < mix.aimCorner) {
    ty = goal.yc + (rng.next() < 0.5 ? -1 : 1) * half * (mix.cornerIn[0] + (mix.cornerIn[1] - mix.cornerIn[0]) * rng.next());
    tz = rng.next() < mix.aimHigh ? mix.zHigh[0] + (mix.zHigh[1] - mix.zHigh[0]) * rng.next() : mix.zLow[0] + (mix.zLow[1] - mix.zLow[0]) * rng.next();
  } else {
    ty = goal.yc + (rng.next() * 2 - 1) * half * mix.midIn;
    tz = mix.zMid[0] + (mix.zMid[1] - mix.zMid[0]) * rng.next();
  }
  const [v0, v1] = D < mix.vFar ? mix.vNear : mix.vLong;
  const v = v0 + (v1 - v0) * rng.next();
  const plan = scatterShot(rng, shooter, x, y, ty, tz, v, goal, 0);
  plan.band = band;
  return plan;
}
