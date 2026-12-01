// Silnik akcji, krok A.1 (docs/plan-krok-a1.md, docs/silnik-akcje.md rozdz. 3.3): szanse powodzenia akcji
// z atrybutów efektywnych konkretnej pary (wykonawca i rywal) oraz xG strzału z miejsca. Tylko czyta zawodników:
// nie liczy etapów potoku od nowa (slotMx, liveFill zapisują pamięć w zawodniku), bierze wartości z tej minuty,
// które policzyła faza drużyn (updateZones), tak jak eff() w teams.js.
import { PITCH } from './pitch.js';
import { ACT } from './config.js';

const sig = (v) => 1 / (1 + Math.exp(-v));
const attr = (x, k) => x.p.attr?.[k] ?? x.p.ovr ?? 10; // jak attr() w core.js

/**
 * Atrybut efektywny w tej minucie (rozdz. 3.3, jak eff() w teams.js dla stref): x.mxPos x atrybut + x.base
 * + suma x.live (etap slot, etap player, etap live z bieżącej minuty).
 */
export function effAttr(x, k) {
  let v = x.mxPos * attr(x, k) + x.base;
  for (let i = 0; i < x.liveN; i++) v += x.live[i];
  return v;
}

/** S: średnia ważona atrybutów efektywnych (rozdz. 3.3); w = płaska lista [klucz, waga, klucz, waga, ...]. */
export function scoreOf(x, w) {
  let s = 0; let n = 0;
  for (let i = 0; i < w.length; i += 2) { s += w[i + 1] * effAttr(x, w[i]); n += w[i + 1]; }
  return s / n;
}

// Wagi z tabeli rozdz. 3.3 [SZAC] (klucze atrybutów jak w src/data/attributes.js).
export const W = {
  passA: ['POD', 0.5, 'TEC', 0.2, 'DEC', 0.15, 'OPA', 0.15],
  passD: ['UST', 0.6, 'SZY', 0.2, 'DEC', 0.2],
  longA: ['POD', 0.4, 'WIZ', 0.35, 'TEC', 0.25],
  longD: ['UST', 0.5, 'SZY', 0.3, 'SKO', 0.2],
  carryA: ['TEC', 0.4, 'SZY', 0.4, 'ZWI', 0.2],
  carryD: ['SZY', 0.6, 'UST', 0.4],
  dribA: ['DRY', 0.45, 'ZWI', 0.2, 'SZY', 0.2, 'TEC', 0.15],
  dribD: ['ODB', 0.4, 'UST', 0.2, 'SZY', 0.2, 'SIL', 0.2],
  crossA: ['DOS', 0.7, 'TEC', 0.15, 'WIZ', 0.15],
  crossD: ['UST', 0.6, 'SZY', 0.4],
  aerialA: ['GLO', 0.4, 'SKO', 0.4, 'SIL', 0.2],
  aerialD: ['GLO', 0.4, 'SKO', 0.4, 'SIL', 0.2, 'UST', 0.2],
  // Wykończenie (jak finishing() w core.js: WYK 0,6, OPA 0,25, TEC 0,15): wybór partnera do wycofania
  finish: ['WYK', 0.6, 'OPA', 0.25, 'TEC', 0.15],
  // Jakość pressingu obrońcy (rozdz. 3.2: z PRA, SZY, ODB) [SZAC]
  pressQ: ['PRA', 0.4, 'SZY', 0.3, 'ODB', 0.3],
};

// Rywal nieobecny (np. brak obrońców w pobliżu): wartość neutralna skali 1-20 [SZAC]
const NEUTRAL = 10;

/**
 * Kanały taktyczne ciągu (rozdz. 3.4): przesunięcie b każdego rozstrzygnięcia w bieżącym ciągu, z tych samych
 * składników co dzisiejsze przełamanie POZ (chain.js ustawia CH.s na początku ciągu, cień liczy jeden ciąg naraz).
 */
export const CH = { s: 0 };

/** p = sig(b_k + kanały + c x (S_atak - S_obrona) - trudność) (rozdz. 3.3). d: rywal albo null. */
export function pAction(kind, x, wa, d, wd, difficulty) {
  const sA = scoreOf(x, wa); const sD = d ? scoreOf(d, wd) : NEUTRAL;
  return sig(ACT.b[kind] + CH.s + ACT.c * (sA - sD) - difficulty);
}

/** Podanie krótkie: długość, zasłonięta linia, presja na podającym (rozdz. 3.3). */
export function pShort(x, d, len, blocked, presja) {
  return pAction('short', x, W.passA, d, W.passD, ACT.dLen * len + (blocked ? ACT.dBlocked : 0) + ACT.dPress * presja);
}

/** Podanie długie albo prostopadłe; gkOut: atrybut WYJ bramkarza, gdy cel jest w polu karnym (inaczej null). */
export function pLong(x, d, len, blocked, presja, through, gkOut) {
  const diff = ACT.dLen * len + (blocked ? ACT.dBlocked : 0) + ACT.dPress * presja + (through ? ACT.dThrough : 0)
    + (gkOut === null ? 0 : ACT.dGkOut * Math.max(0, gkOut - 10));
  return pAction('long', x, W.longA, d, W.longD, diff);
}

/** Prowadzenie piłki: rywal bliżej niż ACT.carryM utrudnia (do ACT.dCarryNear). */
export function pCarry(x, d, dist) {
  return pAction('carry', x, W.carryA, d, W.carryD, ACT.dCarryNear * Math.max(0, (ACT.carryM - dist) / ACT.carryM));
}

/** Drybling: minięcie rywala, asekuracja drugiego obrońcy utrudnia. */
export function pDribble(x, d, cover) {
  return pAction('dribble', x, W.dribA, d, W.dribD, cover ? ACT.dCover : 0);
}

/** Dośrodkowanie, które dochodzi do partnera i wygrywa on pojedynek w powietrzu (dwa rozstrzygnięcia razem). */
export function pCross(x, blocker, presja, target, marker) {
  const reach = pAction('cross', x, W.crossA, blocker, W.crossD, ACT.dPress * presja);
  const air = pAction('aerial', target, W.aerialA, marker, W.aerialD, 0);
  return reach * air;
}

/** Wycofanie (podanie po ziemi z linii końcowej na wbiegającego partnera): podający jak przy podaniu, presja. */
export function pCutback(x, blocker, presja) {
  return pAction('cutback', x, W.passA, blocker, W.crossD, ACT.dPress * presja);
}

const GOAL_X = PITCH.length; const GOAL_Y = PITCH.width / 2; const POST = PITCH.goalWidth / 2;

/** Odległość do środka bramki rywala (układ drużyny atakującej). */
export const goalDist = (ax, ay) => Math.hypot(GOAL_X - ax, GOAL_Y - ay);

/**
 * xG z miejsca (rozdz. 3.3, wiersz "strzał"): odległość, kąt (odchylenie poza słupek), presja, część ciała, rodzaj
 * podania przed strzałem. kind: 'foot' | 'header' | 'through' | 'cutback'. blockers: obrońcy w linii strzału
 * (każdy x (1 - ACT.xgBlock), nie mniej niż ACT.xgBlockMin); gkWyj: WYJ_ef bramkarza przy strzale po prostopadłym
 * (wyjście bramkarza skraca kąt), null bez bramkarza.
 */
export function xgAt(ax, ay, presja, kind, blockers = 0, gkWyj = null) {
  const off = Math.max(0, Math.abs(ay - GOAL_Y) - POST);
  let v = ACT.xg0 * Math.exp(-ACT.xgDist * goalDist(ax, ay)) * Math.exp(-ACT.xgAngle * off) * Math.max(0, 1 - ACT.xgPress * presja);
  if (blockers) v *= Math.max(ACT.xgBlockMin, (1 - ACT.xgBlock) ** blockers);
  if (kind === 'header') v *= ACT.xgHead;
  else if (kind === 'through') {
    v *= ACT.xgThrough;
    if (gkWyj !== null) v *= Math.max(ACT.xgGkOutMin, Math.min(1, 1 - ACT.xgGkOut * (gkWyj - 10)));
  }
  return Math.max(ACT.xgMin, Math.min(ACT.xgMax, v));
}

/** xG z samego miejsca (odległość i kąt, bez presji, bez granic): podstawa wartości posiadania w skali xG (decide.js). */
export function placeXg(ax, ay) {
  const off = Math.max(0, Math.abs(ay - GOAL_Y) - POST);
  return ACT.xg0 * Math.exp(-ACT.xgDist * goalDist(ax, ay)) * Math.exp(-ACT.xgAngle * off);
}
