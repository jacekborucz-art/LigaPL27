// Silnik akcji, krok A.1 (docs/plan-krok-a1.md, docs/silnik-akcje.md rozdz. 5 "Krok A"): cień ataku pozycyjnego.
// Gdy dzisiejsza faza akcji (core.js phaseAction) wylosuje atak pozycyjny (POZ), ten sam atak liczy się obok akcja
// po akcji: start w środkowej tercji u zawodnika wybranego wagą roli, 2-6 akcji (podanie, prowadzenie, drybling,
// dośrodkowanie, strzał), każda rozstrzygana atrybutami efektywnymi konkretnej pary. Koniec: strzał (xG z miejsca,
// strzelec, asystent), strata u konkretnego obrońcy (odbiór, przechwyt, wybicie), rożny, spalony albo protest
// o karnego. Zapis tylko do M.shadow.poz. Cień ma własny generator losowy (ziarno ze stanu M.rng w tej chwili,
// odczyt stanu niczego nie losuje), więc nie zmienia M.rng, zawodników, drużyn, zdarzeń ani wyniku. Liczy tylko
// z bieżącego stanu meczu (atrybuty, ustawienie, bieżący wynik), bez wiedzy o kolejnych minutach (zasada 9).
import { Rng } from '../../core/rng.js';
import { ACT } from './config.js';
import { PITCH, threatAt } from './pitch.js';
import { buildField, setStart, attX, attY, offsideLine, pressureAt, nearestDef, lineDef, NEAR } from './sectors.js';
import { pShort, pLong, pCarry, pDribble, pCross, xgAt, goalDist, effAttr, scoreOf, W } from './resolve.js';
import { OPT, OPTS, addOpt, utility, tauFor, pickSoftmax } from './decide.js';

const BOX_X = PITCH.length - PITCH.penaltyDepth;
const BOX_Y0 = (PITCH.width - PITCH.penaltyWidth) / 2; const BOX_Y1 = PITCH.width - BOX_Y0;
const inBox = (ax, ay) => ax >= BOX_X && ay >= BOX_Y0 && ay <= BOX_Y1;
const WING_Y0 = BOX_Y0; const WING_Y1 = BOX_Y1; // korytarze skrzydłowe (rozdz. 2.2) zgodne z liniami pola karnego
const CROSS_FROM = PITCH.length * 4 / 6; // dośrodkowanie z tercji ataku (pasy 5-6)
const CORNER_FROM = PITCH.length * 5 / 6; // nieudana akcja z celem w pasie 6 może skończyć się rożnym
// Role, które biegną za linię obrony przy podaniu prostopadłym [SZAC]
const RUNNERS = new Set(['NAP', 'SN', 'OP', 'BP', 'ŚP', 'WB']);

// Bufory wyboru kandydatów (najwyżej 10 partnerów z pola), bez alokacji w pętli ciągu
const CI = new Int8Array(11); const CV = new Float64Array(11); const CX = new Float64Array(11); const CY = new Float64Array(11);

/** Wstawia kandydata i (klucz v) do listy n posortowanej rosnąco po v, z limitem max; zwraca nowe n. */
function insertCand(n, max, i, v, x, y) {
  let k = n < max ? n : max - 1;
  if (n >= max && v >= CV[k]) return n;
  while (k > 0 && CV[k - 1] > v) { CI[k] = CI[k - 1]; CV[k] = CV[k - 1]; CX[k] = CX[k - 1]; CY[k] = CY[k - 1]; k--; }
  CI[k] = i; CV[k] = v; CX[k] = x; CY[k] = y;
  return n < max ? n + 1 : n;
}

/** Zawodnik, od którego zaczyna się ciąg: losowanie wagą roli (ACT.startW) z generatora cienia. */
function pickStart(Fd, rng) {
  let total = 0;
  for (let i = 0; i < Fd.na; i++) total += ACT.startW[Fd.att[i].slot.pos] ?? 1;
  let r = rng.next() * total;
  for (let i = 0; i < Fd.na; i++) {
    r -= ACT.startW[Fd.att[i].slot.pos] ?? 1;
    if (r < 0) return i;
  }
  return Fd.na - 1;
}

/** Mnożnik ryzyka z bieżącego wyniku od 65. min (prowadzący ostrożniej, przegrywający śmielej); tylko stan teraz. */
function riskMulNow(M, ai) {
  if (M.minute < ACT.gsFrom) return 1;
  const diff = M.score[ai] - M.score[1 - ai];
  return diff > 0 ? ACT.riskLead : diff < 0 ? ACT.riskTrail : 1;
}

/** Premia stylu z instrukcji "Podania" (rozdz. 3.5): krótkie premiują podania krótkie, długie podania długie. */
function styleOf(k, passing) {
  if (passing === 'short') return k === OPT.SHORT ? ACT.style : k === OPT.LONG || k === OPT.THROUGH ? -ACT.style : 0;
  if (passing === 'long') return k === OPT.LONG || k === OPT.THROUGH ? ACT.style : k === OPT.SHORT ? -ACT.style : 0;
  return 0;
}

const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Cień ataku pozycyjnego (krok A.1). M, A, D: mecz i drużyny z phaseAction (tylko odczyt), ai: strona atakująca,
 * delta: dzisiejsza różnica siły ataku i obrony w tej minucie (tylko zapis, do pomiaru czułości).
 */
export function shadowPoz(M, ai, A, D, delta) {
  const Fd = buildField(M, A, D);
  if (!Fd) return;
  const rng = new Rng(`${M.rng.state}:${M.tick}:${ai}:akcje`);
  const maxLen = ACT.chainLen[1];
  const riskMul = riskMulNow(M, ai);
  const passing = A.tactics?.instructions?.passing ?? 'mixed';
  const gkWyj = Fd.gkD ? effAttr(Fd.gkD, 'WYJ') : null;

  // Akcja 1: piłka dochodzi do zawodnika w środkowej tercji (rozegranie od partnera z tyłu, które dziś daje
  // wylosowanie akcji POZ); dalsze akcje rozstrzyga cień.
  let ci = pickStart(Fd, rng);
  let bx = Math.max(ACT.startAx[0], Math.min(ACT.startAx[1], Fd.aAx[ci])); let by = Fd.aAy[ci];
  setStart(Fd, bx, by);
  let passer = null; let pd = Infinity;
  for (let i = 0; i < Fd.na; i++) {
    if (i === ci || Fd.aAx[i] >= Fd.aAx[ci]) continue;
    const d = Math.hypot(Fd.aAx[i] - Fd.aAx[ci], Fd.aAy[i] - Fd.aAy[ci]);
    if (d < pd) { pd = d; passer = Fd.att[i].id; }
  }
  let n = 1; let seq = 'B';
  let thru = false; let header = false;
  const rec = {
    t: M.tick, min: M.minute, side: ai, delta, n: 0, seq: '', end: '', kind: null, xg: 0, shooter: null, assist: null,
    def: null, offside: null, fouled: null, ax: 0, ay: 0, stall: false,
  };

  for (;;) {
    const x = Fd.att[ci];
    const line = offsideLine(Fd, bx);
    const presja = pressureAt(Fd, bx, by, bx, by);
    const last = n + 1 >= maxLen; // następna akcja jest ostatnią dozwoloną: tylko strzał
    OPTS.n = 0;
    if (header) {
      // Po udanym dośrodkowaniu: strzał głową (osobna akcja ciągu)
      const o = addOpt(OPT.HEADER, ci, -1, bx, by, 1);
      o.xg = xgAt(bx, by, presja, 'header');
    } else {
      if (goalDist(bx, by) <= (last ? ACT.shotMaxLast : ACT.shotMax)) {
        const o = addOpt(OPT.SHOT, ci, -1, bx, by, 1);
        o.xg = xgAt(bx, by, presja, thru ? 'through' : 'foot');
      }
      if (!last) addMoves(Fd, ci, x, bx, by, line, presja, gkWyj);
    }
    if (!OPTS.n) {
      // Brak strzału w ostatniej akcji: atak wygasa, piłkę przejmuje najbliższy obrońca
      const j = nearestDef(Fd, bx, by, bx, by);
      Object.assign(rec, { end: 'loss', kind: 'interception', def: j >= 0 ? Fd.def[j].id : null, stall: true });
      break;
    }
    for (let i = 0; i < OPTS.n; i++) utility(OPTS.list[i], riskMul, styleOf(OPTS.list[i].k, passing));
    const o = pickSoftmax(rng, tauFor(x, presja));
    n++; seq += o.k;
    if (o.k === OPT.SHOT || o.k === OPT.HEADER) {
      Object.assign(rec, { end: 'shot', kind: o.k === OPT.HEADER ? 'header' : thru ? 'through' : 'foot', xg: o.xg, shooter: x.id, assist: passer });
      break;
    }
    const ok = rng.next() < o.p;
    thru = false;
    if (ok) {
      if (o.k === OPT.SHORT || o.k === OPT.LONG || o.k === OPT.THROUGH) { passer = x.id; ci = o.j; thru = o.k === OPT.THROUGH; }
      else if (o.k === OPT.CROSS) { passer = x.id; ci = o.j; header = true; }
      bx = o.tx; by = o.ty;
      continue;
    }
    const dId = o.d >= 0 ? Fd.def[o.d].id : null;
    const pOff = o.k === OPT.THROUGH
      ? Math.max(0.05, Math.min(0.6, ACT.offsideShare * (1 - ACT.offsideRuc * (effAttr(Fd.att[o.j], 'RUC') - 10)))) : 0;
    if (o.k === OPT.THROUGH && rng.next() < pOff) {
      Object.assign(rec, { end: 'offside', offside: Fd.att[o.j].id });
    } else if (o.k === OPT.DRIBBLE && (inBox(bx, by) || inBox(o.tx, o.ty)) && rng.next() < ACT.boxFoul) {
      Object.assign(rec, { end: 'penaltyClaim', def: dId, fouled: x.id });
    } else if ((o.k === OPT.CROSS || o.tx >= CORNER_FROM) && rng.next() < ACT.cornerShare) {
      Object.assign(rec, { end: 'corner', def: dId });
    } else {
      const kind = o.k === OPT.CROSS ? 'clearance' : o.k === OPT.CARRY || o.k === OPT.DRIBBLE ? 'tackle' : 'interception';
      Object.assign(rec, { end: 'loss', kind, def: dId });
    }
    break;
  }
  rec.n = n; rec.seq = seq; rec.ax = r1(bx); rec.ay = r1(by);
  (M.shadow ??= { poz: [] }).poz.push(rec);
}

/** Opcje poza strzałem (rozdz. 3.2): podania krótkie, długie, prostopadłe, prowadzenie, drybling, dośrodkowanie. */
function addMoves(Fd, ci, x, bx, by, line, presja, gkWyj) {
  // Podania krótkie: do ACT.shortN najbliższych partnerów w ACT.shortMax m
  let nc = 0;
  for (let i = 0; i < Fd.na; i++) {
    if (i === ci) continue;
    const px = attX(Fd, i, bx, line); const py = attY(Fd, i, by);
    const d = Math.hypot(px - bx, py - by);
    if (d > 3 && d <= ACT.shortMax) nc = insertCand(nc, ACT.shortN, i, d, px, py);
  }
  for (let k = 0; k < nc; k++) {
    const b = lineDef(Fd, bx, by, CX[k], CY[k], bx, by);
    const blocked = NEAR.d < ACT.blockR;
    const p = pShort(x, b >= 0 ? Fd.def[b] : null, CV[k], blocked, presja);
    addOpt(OPT.SHORT, CI[k], b, CX[k], CY[k], p);
  }
  // Podania długie i zmiany strony: do ACT.longN partnerów dalej niż ACT.longMin m, najgroźniejsze miejsca
  nc = 0;
  for (let i = 0; i < Fd.na; i++) {
    if (i === ci) continue;
    const px = attX(Fd, i, bx, line); const py = attY(Fd, i, by);
    if (Math.hypot(px - bx, py - by) > ACT.longMin) nc = insertCand(nc, ACT.longN, i, -threatAt(px, py), px, py);
  }
  for (let k = 0; k < nc; k++) {
    const len = Math.hypot(CX[k] - bx, CY[k] - by);
    const b = lineDef(Fd, bx, by, CX[k], CY[k], bx, by);
    const blocked = NEAR.d < ACT.blockR;
    const p = pLong(x, b >= 0 ? Fd.def[b] : null, len, blocked, presja, false, inBox(CX[k], CY[k]) ? gkWyj : null);
    addOpt(OPT.LONG, CI[k], b, CX[k], CY[k], p);
  }
  // Prostopadłe: do ACT.thruN najdalej wysuniętych biegnących, punkt ACT.runAhead m za linią obrony
  nc = 0;
  const tx = Math.min(PITCH.length - 6, line + ACT.runAhead);
  if (tx > bx + 2) {
    for (let i = 0; i < Fd.na; i++) {
      if (i === ci || !RUNNERS.has(Fd.att[i].slot.pos)) continue;
      const px = attX(Fd, i, bx, line);
      if (tx > px + 2) nc = insertCand(nc, ACT.thruN, i, -px, tx, attY(Fd, i, by));
    }
  }
  for (let k = 0; k < nc; k++) {
    const len = Math.hypot(CX[k] - bx, CY[k] - by);
    const b = lineDef(Fd, bx, by, CX[k], CY[k], bx, by);
    const blocked = NEAR.d < ACT.blockR;
    const p = pLong(x, b >= 0 ? Fd.def[b] : null, len, blocked, presja, true, inBox(CX[k], CY[k]) ? gkWyj : null);
    addOpt(OPT.THROUGH, CI[k], b, CX[k], CY[k], p);
  }
  // Prowadzenie (wolne pole) albo drybling (rywal blisko)
  const nd = nearestDef(Fd, bx, by, bx, by);
  const dNear = NEAR.d;
  if (nd >= 0 && dNear > ACT.carryFree) {
    const cx = Math.min(PITCH.length - 2, bx + ACT.carryM);
    addOpt(OPT.CARRY, ci, nd, cx, by, pCarry(x, Fd.def[nd], dNear));
  }
  if (nd >= 0 && dNear <= ACT.dribNear) {
    const dx = Math.min(PITCH.length - 2, bx + ACT.dribM);
    nearestDef(Fd, dx, by, bx, by, nd);
    const cover = NEAR.d < ACT.coverR;
    addOpt(OPT.DRIBBLE, ci, nd, dx, by, pDribble(x, Fd.def[nd], cover));
  }
  // Dośrodkowanie: ze skrzydła w tercji ataku do najlepszego w powietrzu partnera blisko pola karnego
  if (bx >= CROSS_FROM && (by <= WING_Y0 || by >= WING_Y1)) {
    let t = -1; let ts = -Infinity;
    for (let i = 0; i < Fd.na; i++) {
      if (i === ci || attX(Fd, i, bx, line) < CROSS_FROM) continue; // partner w tercji ataku wbiega w pole karne
      const s = scoreOf(Fd.att[i], W.aerialA);
      if (s > ts) { ts = s; t = i; }
    }
    if (t >= 0) {
      const hx = PITCH.length - 9; const hy = Math.max(PITCH.width / 2 - 6, Math.min(PITCH.width / 2 + 6, attY(Fd, t, by)));
      const blk = nearestDef(Fd, bx, by, bx, by);
      const mk = nearestDef(Fd, hx, hy, bx, by);
      const p = pCross(x, blk >= 0 ? Fd.def[blk] : null, presja, Fd.att[t], mk >= 0 ? Fd.def[mk] : null);
      const o = addOpt(OPT.CROSS, t, mk, hx, hy, p);
      if (o) o.xg = xgAt(hx, hy, pressureAt(Fd, hx, hy, bx, by), 'header');
    }
  }
}
