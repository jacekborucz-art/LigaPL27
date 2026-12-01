// Silnik akcji, krok A.1 (docs/plan-krok-a1.md, docs/silnik-akcje.md rozdz. 2.2-2.3, 3.2): zawodnicy obu drużyn
// w sektorach boiska, w metrach w układzie drużyny atakującej. Uproszczenie kroku A: bez ruchu 2D, tylko kształt bloku
// ze slotów formacji ("przy piłce" dla atakujących, "bez piłki" dla broniących, ściśnięty do własnej bramki)
// i przesunięcie bloku za piłką. Przypisanie obrońcy do sektora (np. BP atakujących na BO broniących po tej samej
// stronie) wynika z lustrzanego odbicia kształtu rywala. Moduł tylko czyta stan meczu: nie zmienia zawodników,
// drużyn ani M, nie losuje.
import { PITCH } from './pitch.js';
import { ACT } from './config.js';
import { scoreOf, W } from './resolve.js';

const L = PITCH.length; const MIDY = PITCH.width / 2;

// Pole cienia: jedno na moduł, przebudowywane na początku każdego ciągu (cień liczy się synchronicznie, jeden ciąg
// naraz), żeby ciąg nie alokował tablic w pętlach.
const F = {
  na: 0, att: [], aAx: new Float64Array(11), aAy: new Float64Array(11), gkA: null,
  nd: 0, def: [], dAx: new Float64Array(11), dAy: new Float64Array(11), dQ: new Float64Array(11), gkD: null,
  gs: new Int8Array(11), // 1: obrońca na starcie ciągu między piłką a własną bramką (wraca za piłkę)
  mark: new Int8Array(11), // indeks obrońcy odpowiedzialnego za sektor atakującego i (para z formacji)
  b0x: 0, b0y: MIDY,
};

const onNow = (x, minute) => x.on && !x.sentOff && x.treatedUntil < minute; // jak onPitch (factors.js), bez alokacji

/** Zakres głębi slotów zawodników z pola (do skalowania kształtu); wynik w lo/hi pola rng. */
function depthRange(T, minute, out) {
  let lo = 100; let hi = 0;
  for (const x of T.players) {
    if (!onNow(x, minute) || x.slot.pos === 'BR') continue;
    if (x.slot.y < lo) lo = x.slot.y;
    if (x.slot.y > hi) hi = x.slot.y;
  }
  out.lo = lo; out.hi = hi > lo ? hi : lo + 1;
  return out;
}
const RANGE = { lo: 0, hi: 1 };

/**
 * Buduje pole cienia na początek ciągu: pozycje bazowe atakujących (A, kształt przy piłce) i broniących
 * (D, kształt bez piłki, odbity do układu A: ax = 105 - ax_D, ay = 68 - ay_D), jakość pressingu obrońców
 * i pary atakujący-obrońca. Zwraca null, gdy brak zawodników z pola po którejś stronie.
 */
export function buildField(M, A, D) {
  const minute = M.minute;
  F.na = 0; F.nd = 0; F.gkA = null; F.gkD = null;
  F.att.length = 0; F.def.length = 0;
  // Atakujący: kształt przy piłce (rozdz. 2.3)
  depthRange(A, minute, RANGE);
  const aScale = ACT.attDepth / (RANGE.hi - RANGE.lo);
  const aW = ACT.attWidth0 + ACT.attWidthW * (A.formation?.W ?? 1);
  for (const x of A.players) {
    if (!onNow(x, minute)) continue;
    if (x.slot.pos === 'BR') { F.gkA = x; continue; }
    if (F.na >= 11) continue;
    F.att.push(x);
    // Przesunięcie roli przy piłce (rozdz. 2.3): boczny obrońca i wahadłowy podłączają się do ataku
    F.aAx[F.na] = ACT.attAnchor + (x.slot.y - RANGE.lo) * aScale + (ACT.rolePush[x.slot.pos] ?? 0);
    F.aAy[F.na] = MIDY + (x.slot.x - 50) * 0.68 * aW;
    F.na++;
  }
  // Broniący: kształt bez piłki, linia obrony wg instrukcji "Linia obrony" (rozdz. 2.3)
  depthRange(D, minute, RANGE);
  const line = ACT.defLine[D.tactics?.instructions?.line] ?? ACT.defLine.mid;
  const dScale = ACT.defDepth / (RANGE.hi - RANGE.lo);
  const press = ACT.pressMul[D.tactics?.instructions?.pressing] ?? 1;
  for (const x of D.players) {
    if (!onNow(x, minute)) continue;
    if (x.slot.pos === 'BR') { F.gkD = x; continue; }
    if (F.nd >= 11) continue;
    F.def.push(x);
    F.dAx[F.nd] = L - (line + (x.slot.y - RANGE.lo) * dScale);
    F.dAy[F.nd] = PITCH.width - (MIDY + (x.slot.x - 50) * 0.68 * ACT.defWidth);
    F.dQ[F.nd] = (scoreOf(x, W.pressQ) / ACT.pressQ) * press;
    F.nd++;
  }
  if (!F.na || !F.nd) return null;
  // Pary sektorów: obrońca najbliższy pozycji bazowej atakującego (lustrzany kształt: BP na BO po tej samej stronie)
  for (let i = 0; i < F.na; i++) {
    let best = 0; let bd = Infinity;
    for (let j = 0; j < F.nd; j++) {
      const dx = F.dAx[j] - F.aAx[i]; const dy = F.dAy[j] - F.aAy[i];
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = j; }
    }
    F.mark[i] = best;
  }
  return F;
}

/** Ustawia punkt startu ciągu (piłka u zawodnika i), od którego liczą się przesunięcia bloków. */
export function setStart(Fd, bx, by) {
  Fd.b0x = bx; Fd.b0y = by;
  for (let j = 0; j < Fd.nd; j++) Fd.gs[j] = Fd.dAx[j] >= bx ? 1 : 0;
}

// Pozycje w danej chwili ciągu (piłka w bx, by): bloki idą za piłką, obrońcy przesuwają się w poprzek do piłki.
// Obrońca, który na starcie ciągu był między piłką a własną bramką, wraca tak, by zostać za piłką (ACT.goalSide m
// bliżej bramki niż piłka, nie dalej niż ACT.goalSideMax od linii końcowej): obrona nie zostaje w tyle za akcją.
export const defX = (Fd, j, bx) => {
  const v = Math.min(L - 1, Fd.dAx[j] + ACT.defDrop * (bx - Fd.b0x));
  return Fd.gs[j] ? Math.max(v, Math.min(L - ACT.goalSideMax, bx + ACT.goalSide)) : v;
};
export const defY = (Fd, j, by) => Fd.dAy[j] + ACT.defSlide * (by - MIDY);

/** Linia spalonego: najdalej cofnięty obrońca z pola (bez bramkarza) albo piłka, jeśli jest dalej. */
export function offsideLine(Fd, bx) {
  let m = 0;
  for (let j = 0; j < Fd.nd; j++) { const v = defX(Fd, j, bx); if (v > m) m = v; }
  return Math.max(m, bx);
}

/** Pozycja atakującego i: kształt przy piłce, przesunięty za piłką, nie dalej niż linia spalonego minus 1 m. */
export const attX = (Fd, i, bx, line) => Math.min(line - 1, Fd.aAx[i] + ACT.attPush * (bx - Fd.b0x));
export const attY = (Fd, i, by) => Math.max(1, Math.min(PITCH.width - 1, Fd.aAy[i] + ACT.attSlide * (by - MIDY)));

/**
 * Presja w punkcie (rozdz. 3.2): suma po obrońcach w 6 m (po doskoku o ACT.closeM) z (1 - d / 6) x jakość,
 * w granicach 0-2. Piłka w (bx, by) wyznacza przesunięcie bloku.
 */
export function pressureAt(Fd, ax, ay, bx, by) {
  let s = 0;
  for (let j = 0; j < Fd.nd; j++) {
    const dx = defX(Fd, j, bx) - ax; const dy = defY(Fd, j, by) - ay;
    const d = Math.max(0, Math.sqrt(dx * dx + dy * dy) - ACT.closeM);
    if (d < ACT.pressR) s += (1 - d / ACT.pressR) * Fd.dQ[j];
  }
  return Math.min(ACT.pressMax, s);
}

// Wynik ostatniego wyszukania (odległość po doskoku), bez alokacji obiektu wyniku
export const NEAR = { d: Infinity };

/** Najbliższy punktowi obrońca z pola (indeks, -1 przy braku), z pominięciem indeksu skip; odległość w NEAR.d. */
export function nearestDef(Fd, ax, ay, bx, by, skip = -1) {
  let best = -1; let bd = Infinity;
  for (let j = 0; j < Fd.nd; j++) {
    if (j === skip) continue;
    const dx = defX(Fd, j, bx) - ax; const dy = defY(Fd, j, by) - ay;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = j; }
  }
  NEAR.d = best < 0 ? Infinity : Math.max(0, Math.sqrt(bd) - ACT.closeM);
  return best;
}

/** Obrońca najbliższy linii podania z (x0, y0) do (x1, y1); odległość od linii w NEAR.d. */
export function lineDef(Fd, x0, y0, x1, y1, bx, by) {
  const vx = x1 - x0; const vy = y1 - y0; const len2 = vx * vx + vy * vy || 1;
  let best = -1; let bd = Infinity;
  for (let j = 0; j < Fd.nd; j++) {
    const px = defX(Fd, j, bx); const py = defY(Fd, j, by);
    const t = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / len2));
    const dx = px - (x0 + t * vx); const dy = py - (y0 + t * vy);
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = j; }
  }
  NEAR.d = best < 0 ? Infinity : Math.sqrt(bd);
  return best;
}

/**
 * Liczba obrońców z pola zasłaniających strzał (rozdz. 3.3, presja i zasłonięcie przy strzale): bliżej bramki niż
 * piłka i nie dalej niż ACT.blockLane m od linii piłka-środek bramki (bez doskoku: obrońca stoi w linii strzału).
 */
export function shotBlockers(Fd, bx, by) {
  const gx = L; const gy = MIDY;
  const vx = gx - bx; const vy = gy - by; const len2 = vx * vx + vy * vy || 1;
  let n = 0;
  for (let j = 0; j < Fd.nd; j++) {
    const px = defX(Fd, j, bx); const py = defY(Fd, j, by);
    const t = ((px - bx) * vx + (py - by) * vy) / len2;
    if (t <= 0 || t >= 1) continue;
    const dx = px - (bx + t * vx); const dy = py - (by + t * vy);
    if (dx * dx + dy * dy <= ACT.blockLane * ACT.blockLane) n++;
  }
  return n;
}
