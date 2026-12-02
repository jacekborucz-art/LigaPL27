// Gra bez piłki w 2 na 2 (krok M3, docs/plan-krok-m3.md; docs/silnik-akcje.md rozdz. 2.3 i 2.9; docs/fm2005-analiza.md
// S2.4). Czyste funkcje: kontrola boiska z czasów dotarcia, szukanie wolnego miejsca przez atakującego bez piłki,
// „podaj i biegnij”, wybór naciskającego obrońcy z czasów dotarcia (nie z samej odległości jak w FM2005, S2.8 p. 1),
// punkty krycia człowieka i asekuracji (krycie strefą albo człowieka jako jawny tryb) i jakość asekuracji.
// Losowanie tylko w decyzjach (błąd oceny miejsca zależny od RUC, szansa „podaj i biegnij”).
//
// Inspiracje z FM2005 (własnymi słowami, bez kodu i liczb): 00bd6660 (wybór zachowania bez piłki: przechwyt, krycie,
// do piłki, ruch po podanie zwrotne), 00b60e70 (po podaniu zawodnik z szansą z atrybutu gry bez piłki szuka miejsca
// przed sobą i biegnie po podanie zwrotne), 00b9fab0 (FM2005: do piłki rusza najbliższy wg odległości; u nas czas
// dotarcia z M1). Liczby [SZAC] w ACT.offball (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { duelAttr } from './duel.js';
import { timeToReach } from './motion.js';

const OB = ACT.offball;
const DU = ACT.duel;
const MV = ACT.move;

const sig = (v) => 1 / (1 + Math.exp(-v));
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const clamp01 = (v) => clampNum(v, 0, 1, 0);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const GX = PITCH.length;
const GY = PITCH.width / 2;

/**
 * Czas dotarcia zawodnika do punktu (x, y) z reakcją (rozdz. 2.9: t_i(q) = reakcja_i + t(d_i, v0_i)): wzór timeToReach
 * z M1 (v0 = rzut obecnej prędkości na kierunek do punktu, ruch w bok lub do tyłu = start od zera), do odległości
 * pomniejszonej o zasięg reach. Szybki szacunek do ocen (kontrola boiska, linia podania, wybór naciskającego); ruch
 * i przechwyt na torze piłki liczą dokładnie (timeToReachFrom).
 */
export function reachTime(pl, x, y, reach = MV.arriveR, react = true) {
  return (react ? pl.par.reaction : 0) + quickTime(pl, x, y, reach);
}

/** Szacunek czasu dotarcia bez reakcji (wzór timeToReach z M1, patrz reachTime). */
export function quickTime(pl, x, y, reach = MV.arriveR) {
  const dx = x - pl.st.x; const dy = y - pl.st.y;
  const d = hyp(dx, dy);
  if (d <= reach) return 0;
  const v0 = (pl.st.vx * dx + pl.st.vy * dy) / d;
  return timeToReach(d - reach, v0 > 0 ? v0 : 0, pl.par, 'sprint', pl.st.fatigue);
}

/** Najkrótszy czas dotarcia drużyny do punktu (pomija zawodnika skip). */
export function teamTime(players, x, y, skip = null) {
  let t = Infinity;
  for (const p of players) {
    if (p === skip) continue;
    const ti = reachTime(p, x, y);
    if (ti < t) t = ti;
  }
  return t;
}

/** Kontrola punktu (rozdz. 2.9): sig((t_rywali - t_nasz) / ctrlScale); 0,5 przy równych czasach. */
export function pitchControl(me, rivals, x, y) {
  return sig((teamTime(rivals, x, y) - reachTime(me, x, y)) / OB.ctrlScale);
}

/**
 * Bezpieczeństwo linii podania od (bx, by) do (x, y) w ocenie zawodnika bez piłki: w punktach co 25 % drogi zapas
 * czasu rywali (dotarcie z reakcją) wobec piłki o średniej prędkości laneV; najgorszy punkt, sig(zapas / laneScale).
 */
export function laneSafety(bx, by, x, y, rivals) {
  let worst = 1;
  const L = hyp(x - bx, y - by);
  for (const f of OB.laneQuery) {
    const px = bx + (x - bx) * f; const py = by + (y - by) * f;
    const tB = (L * f) / OB.laneV;
    const s = sig((teamTime(rivals, px, py) - tB) / OB.laneScale);
    if (s < worst) worst = s;
  }
  return worst;
}

/** Wartość miejsca dla atakujących (jak placeValue w pass.js, skala ACT.pass.valueLen). */
const value = (x, y) => Math.exp(-hyp(GX - x, GY - y) / ACT.pass.valueLen);

/**
 * Wolne miejsce dla atakującego bez piłki (decyzja): kandydaci = obecne miejsce i punkty na okręgach spaceRing wokół
 * niego (spaceDirs kierunków), przy forward tylko punkty przed nim (bieg za plecy obrońców, „podaj i biegnij”).
 * Ocena: kontrola punktu (rozdz. 2.9) x wCtrl + bezpieczna linia od piłki x wLane + zysk miejsca x wGain - odległość
 * od piłki poza prefMin-prefMax x wDist + wysunięcie przed piłkę x wFwd (do fwdLen m) - droga do punktu x wMove; błąd oceny z rozkładu normalnego o odchyleniu
 * noise0 x (tauA - tauB x RUC_ef) (lepszy RUC widzi lepiej). Zwraca { x, y, score }.
 */
export function findSpace(rng, me, bx, by, rivals, forward = false) {
  const errSd = OB.noise0 * Math.max(DU.tauMin, DU.tauA - DU.tauB * duelAttr(me, 'RUC'));
  let best = null;
  const consider = (x, y) => {
    if (x < OB.edge || x > GX - OB.edge || y < OB.edge || y > PITCH.width - OB.edge) return;
    const dB = hyp(x - bx, y - by);
    const ctrl = pitchControl(me, rivals, x, y);
    const lane = laneSafety(bx, by, x, y, rivals);
    const far = dB < OB.prefMin ? (OB.prefMin - dB) : dB > OB.prefMax ? (dB - OB.prefMax) : 0;
    const s = OB.wCtrl * ctrl + OB.wLane * lane + OB.wGain * (value(x, y) - value(bx, by)) - OB.wDist * far / 10
      + OB.wFwd * clampNum((x - bx) / OB.fwdLen, -1, 1, 0)
      - OB.wMove * hyp(x - me.st.x, y - me.st.y) / 10
      + clampNum(rng.gauss(0, 1), -ACT.pass.errCap, ACT.pass.errCap, 0) * errSd;
    if (best === null || s > best.score) best = { x, y, score: s };
  };
  if (!forward) consider(me.st.x, me.st.y);
  for (const R of OB.spaceRing) {
    for (let k = 0; k < OB.spaceDirs; k++) {
      const a = (2 * Math.PI * k) / OB.spaceDirs;
      const ca = Math.cos(a);
      if (forward && ca < OB.fwdCos) continue;
      consider(me.st.x + ca * R, me.st.y + Math.sin(a) * R);
    }
  }
  return best ?? { x: me.st.x, y: me.st.y, score: 0 };
}

/** Szansa „podaj i biegnij” po podaniu: sig(pm0 + pmRuc x (RUC_ef - 10) + pmWyt x (WYT - 10)). */
export function passMoveChance(pl) {
  return sig(OB.pm0 + OB.pmRuc * (duelAttr(pl, 'RUC') - MV.attrDef) + OB.pmWyt * (duelAttr(pl, 'WYT') - MV.attrDef));
}

/** Rytm decyzji bez piłki: offInt x (1 - offRuc x (RUC_ef - 10)) w granicach offMin-offMax (s). */
export function offInterval(pl) {
  return OB.offInt * clampNum(1 - OB.offRuc * (duelAttr(pl, 'RUC') - MV.attrDef), OB.offMin, OB.offMax, 1);
}

/**
 * Wybór naciskającego obrońcy (rozdz. 2.9 „Cel pressingu”): ten, kto najszybciej dobiegnie do punktu (x, y) (piłka
 * albo przewidziane miejsce przyjęcia); obecny naciskający zostaje, dopóki inny nie jest szybszy o switchT s
 * (bez migotania ról). Zwraca indeks w defs.
 */
export function pickPresser(defs, x, y, cur = -1) {
  let bi = -1; let bt = Infinity;
  const ts = defs.map((d) => (d.down ? Infinity : reachTime(d, x, y, DU.standR)));
  for (let i = 0; i < defs.length; i++) if (ts[i] < bt) { bt = ts[i]; bi = i; }
  if (cur >= 0 && cur < defs.length && bi !== cur && ts[cur] - bt < OB.switchT) return cur;
  return bi < 0 ? 0 : bi;
}

/** Jednostkowy wektor od (x, y) do środka bramki broniących. */
export function toGoal(x, y) {
  const dx = GX - x; const dy = GY - y; const n = hyp(dx, dy) || 1;
  return [dx / n, dy / n];
}

/**
 * Krycie człowieka: punkt markDist m przed kryjącym rywalem od strony bramki, przesunięty o markBall x odległość
 * w stronę piłki (do markBallMax m), żeby widzieć piłkę i przeciąć podanie. Wynik do out.
 */
export function markPoint(att, bx, by, out) {
  const [gx, gy] = toGoal(att.st.x, att.st.y);
  const dx = bx - att.st.x; const dy = by - att.st.y; const dB = hyp(dx, dy) || 1;
  const toward = Math.min(OB.markBallMax, OB.markBall * dB);
  out.x = att.st.x + gx * OB.markDist + (dx / dB) * toward;
  out.y = att.st.y + gy * OB.markDist + (dy / dB) * toward;
  return out;
}

/**
 * Asekuracja strefą: punkt coverDepth m za piłką na linii piłka-bramka (za naciskającym), przesunięty w stronę
 * drugiego atakującego o zonePull jego odchylenia od tej linii (rozdz. 2.3: strefa, 30 % ciągnięcia do rywala).
 * Wynik do out.
 */
export function coverPoint(bx, by, att2, out) {
  const [gx, gy] = toGoal(bx, by);
  const cx = bx + gx * OB.coverDepth; const cy = by + gy * OB.coverDepth;
  out.x = cx + (att2.st.x - cx) * OB.zonePull;
  out.y = cy + (att2.st.y - cy) * OB.zonePull;
  return out;
}

/**
 * Jakość asekuracji (0-1) dla naciskającego: drugi obrońca stoi za piłką (bliżej bramki o coverMin-coverMax m) blisko
 * linii piłka-bramka (do coverLat m w bok). Ciągła: maleje liniowo z odchyleniem w bok i poza zakresem głębokości.
 */
export function coverQuality(cover, bx, by) {
  if (!cover || cover.down) return 0;
  const [gx, gy] = toGoal(bx, by);
  const dx = cover.st.x - bx; const dy = cover.st.y - by;
  const depth = dx * gx + dy * gy;
  const lat = Math.abs(-gy * dx + gx * dy);
  const dq = depth < OB.coverMin ? clamp01(1 - (OB.coverMin - depth) / OB.coverMin)
    : depth > OB.coverMax ? clamp01(1 - (depth - OB.coverMax) / OB.coverMax) : 1;
  return dq * clamp01(1 - lat / OB.coverLat);
}
