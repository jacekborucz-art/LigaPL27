// Silnik akcji, krok A.1 (docs/plan-krok-a1.md, docs/silnik-akcje.md rozdz. 3.2): decyzja zawodnika przy piłce.
// Użyteczność opcji U = zysk x p - ryzyko x (1 - p) + styl, wybór losowaniem z wagami e^(U / tau) (softmax).
// Te same reguły dla drużyny gracza i AI. Losuje tylko z generatora cienia podanego w argumencie.
import { ACT } from './config.js';
import { PITCH, threatAt } from './pitch.js';
import { effAttr, placeXg } from './resolve.js';

/** Rodzaje opcji (kod jednoliterowy trafia do zapisu ciągu w M.shadow). */
export const OPT = { SHORT: 'S', LONG: 'L', THROUGH: 'P', CARRY: 'C', DRIBBLE: 'D', CROSS: 'X', CUTBACK: 'W', SHOT: 'T', HEADER: 'H' };

// Pula opcji wielokrotnego użytku (najwyżej ok. 32 na decyzję), bez alokacji w trakcie ciągu
const POOL = Array.from({ length: 32 }, () => ({ k: '', j: -1, d: -1, tx: 0, ty: 0, p: 0, u: 0, xg: 0, len: 0 }));
export const OPTS = { n: 0, list: POOL };

/** Nowa opcja z puli (null, gdy pula pełna). */
export function addOpt(k, j, d, tx, ty, p) {
  if (OPTS.n >= POOL.length) return null;
  const o = POOL[OPTS.n++];
  o.k = k; o.j = j; o.d = d; o.tx = tx; o.ty = ty; o.p = p; o.u = 0; o.xg = 0; o.len = 0;
  return o;
}

/**
 * Wartość posiadania piłki w punkcie w skali xG (rozdz. 2.2, zagrożenie sektora przeliczone na oczekiwane xG kolejnych
 * akcji): ACT.vXg x xG z miejsca + ACT.vTab x tabela zagrożenia sektora (pitch.js) [SZAC, do kalibracji]. Ta sama skala
 * co xG strzału, dośrodkowania i wycofania, więc opcje porównują się wprost.
 */
export const valueAt = (ax, ay) => ACT.vXg * placeXg(ax, ay) + ACT.vTab * threatAt(ax, ay);

/** Ryzyko straty w punkcie: wartość posiadania rywala w tym miejscu (jego układ: lustro) x ACT.riskK (rozdz. 3.2). */
export const lossRisk = (ax, ay) => ACT.riskK * valueAt(PITCH.length - ax, PITCH.width - ay);

/** Użyteczność opcji: wartość udanej opcji (wartość posiadania w punkcie celu, dla strzału i dośrodkowania xG). */
export function utility(o, riskMul, styleBonus) {
  const shot = o.k === OPT.SHOT || o.k === OPT.HEADER;
  const gain = shot || o.k === OPT.CROSS || o.k === OPT.CUTBACK ? o.xg : valueAt(o.tx, o.ty);
  const risk = shot ? 0 : lossRisk(o.tx, o.ty) * riskMul;
  o.u = gain * o.p - risk * (1 - o.p) + styleBonus;
  return o.u;
}

/** tau = tau0 x (1,4 - 0,04 x DEC_ef), pod presją x (1 + 0,5 x presja x (1 - OPA_ef / 20)) (rozdz. 3.2). */
export function tauFor(x, presja) {
  const dec = effAttr(x, 'DEC'); const opa = effAttr(x, 'OPA');
  const t = ACT.tau0 * Math.max(0.2, 1.4 - 0.04 * dec) * (1 + 0.5 * presja * Math.max(0, 1 - opa / 20));
  return Math.max(0.2 * ACT.tau0, t);
}

/** Wybór opcji softmaxem z jednym losowaniem z generatora cienia; zwraca opcję albo null przy braku opcji. */
export function pickSoftmax(rng, tau) {
  const n = OPTS.n;
  if (!n) return null;
  let max = -Infinity;
  for (let i = 0; i < n; i++) if (POOL[i].u > max) max = POOL[i].u;
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.exp((POOL[i].u - max) / tau);
  let r = rng.next() * total;
  for (let i = 0; i < n; i++) {
    r -= Math.exp((POOL[i].u - max) / tau);
    if (r < 0) return POOL[i];
  }
  return POOL[n - 1];
}
