// Silnik akcji, krok A.1 (docs/plan-krok-a1.md, docs/silnik-akcje.md rozdz. 5 "Krok A"): cień ataku pozycyjnego.
// Gdy dzisiejsza faza akcji (core.js phaseAction) wylosuje atak pozycyjny (POZ), ten sam atak liczy się obok akcja
// po akcji: start w środkowej tercji u zawodnika wybranego wagą roli, 2-8 akcji (ACT.chainLen: podanie, prowadzenie,
// drybling w kilku kierunkach, dośrodkowanie, wycofanie, strzał), każda rozstrzygana atrybutami efektywnymi
// konkretnej pary i kanałami taktycznymi dzisiejszego przełamania (rozdz. 3.4). Koniec: strzał (xG z miejsca, presji,
// zasłonięcia i wyjścia bramkarza; strzelec, asystent), strata u konkretnego obrońcy (odbiór, przechwyt, wybicie),
// rożny, spalony albo protest o karnego. Zapis tylko do M.shadow.poz. Cień ma własny generator losowy (ziarno ze stanu
// M.rng w tej chwili, odczyt stanu niczego nie losuje), więc nie zmienia M.rng, zawodników, drużyn, zdarzeń ani
// wyniku. Liczy tylko z bieżącego stanu meczu (atrybuty, ustawienie, bieżący wynik), bez wiedzy o kolejnych minutach
// (zasada 9).
import { Rng } from '../../core/rng.js';
import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { buildField, setStart, attX, attY, offsideLine, pressureAt, nearestDef, lineDef, shotBlockers, NEAR } from './sectors.js';
import { pShort, pLong, pCarry, pDribble, pCross, pCutback, xgAt, goalDist, effAttr, scoreOf, W, CH } from './resolve.js';
import { OPT, OPTS, addOpt, utility, tauFor, pickSoftmax, valueAt } from './decide.js';

const L = PITCH.length; const MIDY = PITCH.width / 2;
const BOX_X = L - PITCH.penaltyDepth;
const BOX_Y0 = (PITCH.width - PITCH.penaltyWidth) / 2; const BOX_Y1 = PITCH.width - BOX_Y0;
const inBox = (ax, ay) => ax >= BOX_X && ay >= BOX_Y0 && ay <= BOX_Y1;
const WING_Y0 = BOX_Y0; const WING_Y1 = BOX_Y1; // korytarze skrzydłowe (rozdz. 2.2) zgodne z liniami pola karnego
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

/**
 * Kanały taktyczne dzisiejszego przełamania POZ (core.js phaseAction: A.P.brk, matchupBrk(A, D, 'POZ'), M.mx.brk.POZ,
 * obrona D.P.D przez delta) jako przesunięcie b rozstrzygnięć ciągu (rozdz. 3.4). Kontry taktyczne czytane z pamięci
 * etapu matchup (A.mu), którą phaseAction policzyła tuż przed cieniem; odczyt tylko wtedy, gdy pamięć jest aktualna
 * dla tej pary drużyn (bez wywołania matchupBrk, które mogłoby ją przeliczyć i zapisać).
 */
function channelShift(M, A, D) {
  const mu = A.mu;
  const cb = mu && mu.s && mu.s.D === D && mu.av === A.zv && mu.dv === D.zv ? (mu.b.POZ ?? 0) : 0;
  return ACT.chanK * ((A.P?.brk ?? 0) + cb + (M.mx?.brk?.POZ ?? 0) - ACT.chanD * (D.P?.D ?? 0));
}

/** xG strzału w punkcie: miejsce, presja, zasłonięcie przez obrońców, po prostopadłym doskok obrońców i wyjście bramkarza. */
function shotXg(Fd, bx, by, presja, kind, gkWyj) {
  const through = kind === 'through';
  const pr = through ? Math.min(ACT.pressMax, presja + ACT.thruPress) : presja;
  return xgAt(bx, by, pr, kind, shotBlockers(Fd, bx, by), through ? gkWyj : null);
}

const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Cień ataku pozycyjnego (krok A.1). M, A, D: mecz i drużyny z phaseAction (tylko odczyt), ai: strona atakująca,
 * delta: dzisiejsza różnica siły ataku i obrony w tej minucie (tylko zapis, do pomiaru czułości).
 * Poza ciągiem zostają (bez zmian w kroku A.1): rzut karny podyktowany przed akcją, błąd obrony (defError) i protest
 * o karnego z VAR z gałęzi nieudanego przełamania; w kroku A.2 trzeba je zostawić w dzisiejszej postaci albo przenieść
 * do strat ciągu, żeby nie zniknęły z gry.
 */
export function shadowPoz(M, ai, A, D, delta) {
  const Fd = buildField(M, A, D);
  if (!Fd) return;
  const rng = new Rng(`${M.rng.state}:${M.tick}:${ai}:akcje`);
  const maxLen = ACT.chainLen[1];
  const riskMul = riskMulNow(M, ai);
  const passing = A.tactics?.instructions?.passing ?? 'mixed';
  const gkWyj = Fd.gkD ? effAttr(Fd.gkD, 'WYJ') : null;
  CH.s = channelShift(M, A, D);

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
  let thru = false; let forced = null; // forced: 'header' po dośrodkowaniu, 'cutback' po wycofaniu (strzał od razu)
  const rec = {
    t: M.tick, min: M.minute, side: ai, delta, ch: CH.s, n: 0, seq: '', end: '', kind: null, xg: 0, shooter: null,
    assist: null, def: null, offside: null, fouled: null, ax: 0, ay: 0, stall: false,
  };

  for (;;) {
    const x = Fd.att[ci];
    const line = offsideLine(Fd, bx);
    const presja = pressureAt(Fd, bx, by, bx, by);
    const last = n + 1 >= maxLen; // następna akcja jest ostatnią dozwoloną: tylko strzał
    OPTS.n = 0;
    if (forced) {
      // Po udanym dośrodkowaniu albo wycofaniu: strzał od razu (osobna akcja ciągu)
      const o = addOpt(forced === 'header' ? OPT.HEADER : OPT.SHOT, ci, -1, bx, by, 1);
      o.xg = shotXg(Fd, bx, by, presja, forced, gkWyj);
    } else {
      if (goalDist(bx, by) <= (last ? ACT.shotMaxLast : ACT.shotMax)) {
        const o = addOpt(OPT.SHOT, ci, -1, bx, by, 1);
        o.xg = shotXg(Fd, bx, by, presja, thru ? 'through' : 'foot', gkWyj);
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
      Object.assign(rec, { end: 'shot', kind: forced ?? (thru ? 'through' : 'foot'), xg: o.xg, shooter: x.id, assist: passer });
      break;
    }
    const ok = rng.next() < o.p;
    thru = false;
    if (ok) {
      if (o.k === OPT.SHORT || o.k === OPT.LONG || o.k === OPT.THROUGH) { passer = x.id; ci = o.j; thru = o.k === OPT.THROUGH; }
      else if (o.k === OPT.CROSS) { passer = x.id; ci = o.j; forced = 'header'; }
      else if (o.k === OPT.CUTBACK) { passer = x.id; ci = o.j; forced = 'cutback'; }
      bx = o.tx; by = o.ty;
      continue;
    }
    const dId = o.d >= 0 ? Fd.def[o.d].id : null;
    const pOff = o.k === OPT.THROUGH
      ? Math.max(0.05, Math.min(0.6, ACT.offsideShare * (1 - ACT.offsideRuc * (effAttr(Fd.att[o.j], 'RUC') - 10)))) : 0;
    const wide = o.k === OPT.CROSS || o.k === OPT.CUTBACK;
    if (o.k === OPT.THROUGH && rng.next() < pOff) {
      Object.assign(rec, { end: 'offside', offside: Fd.att[o.j].id });
    } else if (o.k === OPT.DRIBBLE && (inBox(bx, by) || inBox(o.tx, o.ty)) && rng.next() < ACT.boxFoul) {
      Object.assign(rec, { end: 'penaltyClaim', def: dId, fouled: x.id });
    } else if ((wide || o.tx >= ACT.cornerFrom || bx >= ACT.cornerFrom) && rng.next() < ACT.cornerShare) {
      Object.assign(rec, { end: 'corner', def: dId });
    } else {
      const kind = wide ? 'clearance' : o.k === OPT.CARRY || o.k === OPT.DRIBBLE ? 'tackle' : 'interception';
      Object.assign(rec, { end: 'loss', kind, def: dId });
    }
    break;
  }
  CH.s = 0;
  rec.n = n; rec.seq = seq; rec.ax = r1(bx); rec.ay = r1(by);
  (M.shadow ??= { poz: [] }).poz.push(rec);
}

/**
 * Opcje poza strzałem (rozdz. 3.2): podania krótkie, długie, prostopadłe, prowadzenie i drybling w kilku kierunkach,
 * dośrodkowanie i wycofanie. Wołane tylko, gdy zostały co najmniej dwie akcje, więc po dośrodkowaniu i wycofaniu
 * zawsze jest miejsce na strzał.
 */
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
  // Podania długie i zmiany strony: do ACT.longN partnerów dalej niż ACT.longMin m, najcenniejsze miejsca
  nc = 0;
  for (let i = 0; i < Fd.na; i++) {
    if (i === ci) continue;
    const px = attX(Fd, i, bx, line); const py = attY(Fd, i, by);
    if (Math.hypot(px - bx, py - by) > ACT.longMin) nc = insertCand(nc, ACT.longN, i, -valueAt(px, py), px, py);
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
  const tx = Math.min(L - 6, line + ACT.runAhead);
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
  // Prowadzenie (wolne pole) albo drybling (rywal blisko) w trzech kierunkach: prosto, po skosie do środka
  // (zejście skrzydłowego) i po skosie do linii bocznej (wzdłuż skrzydła do pasów 5-6)
  const nd = nearestDef(Fd, bx, by, bx, by);
  const dNear = NEAR.d;
  if (nd >= 0) {
    const inward = by <= MIDY ? 1 : -1;
    const ca = Math.cos(ACT.moveAng * Math.PI / 180); const sa = Math.sin(ACT.moveAng * Math.PI / 180);
    let prevY = NaN;
    for (let dir = 0; dir < 3; dir++) {
      const fx = dir === 0 ? 1 : ca; const fy = dir === 0 ? 0 : dir === 1 ? inward * sa : -inward * sa;
      if (dNear > ACT.carryFree) {
        const cy = clampY(by + fy * ACT.carryM); const cx = Math.min(maxX(cy), bx + fx * ACT.carryM);
        if (dir === 0 || Math.abs(cy - by) >= 1) addOpt(OPT.CARRY, ci, nd, cx, cy, pCarry(x, Fd.def[nd], dNear));
      }
      if (dNear <= ACT.dribNear) {
        const dy = clampY(by + fy * ACT.dribM); const dx = Math.min(maxX(dy), bx + fx * ACT.dribM);
        if (dir !== 0 && (Math.abs(dy - by) < 1 || Math.abs(dy - prevY) < 1)) continue;
        prevY = dy;
        nearestDef(Fd, dx, dy, bx, by, nd);
        const cover = NEAR.d < ACT.coverR;
        addOpt(OPT.DRIBBLE, ci, nd, dx, dy, pDribble(x, Fd.def[nd], cover));
      }
    }
  }
  // Dośrodkowanie i wycofanie: ze skrzydła w tercji ataku (ax >= ACT.crossFrom) do partnerów wbiegających w pole karne
  if (bx < ACT.crossFrom || (by > WING_Y0 && by < WING_Y1)) return;
  const near = by <= MIDY ? -1 : 1; // strona bliższego słupka
  let air = -1; let as = -Infinity; let fin = -1; let fs = -Infinity;
  for (let i = 0; i < Fd.na; i++) {
    if (i === ci || attX(Fd, i, bx, line) < ACT.boxRunFrom) continue;
    const sAir = scoreOf(Fd.att[i], W.aerialA);
    if (sAir > as) { as = sAir; air = i; }
    const sFin = scoreOf(Fd.att[i], W.finish);
    if (sFin > fs) { fs = sFin; fin = i; }
  }
  if (air >= 0) {
    const blk = nearestDef(Fd, bx, by, bx, by);
    for (let k = 0; k < 2; k++) {
      // Bliższy i dalszy słupek (rozdz. 3.2): punkt główki
      const pt = k === 0 ? ACT.crossNear : ACT.crossFar;
      const hx = L - pt[0]; const hy = MIDY + (k === 0 ? near : -near) * pt[1];
      const mk = nearestDef(Fd, hx, hy, bx, by);
      const p = pCross(x, blk >= 0 ? Fd.def[blk] : null, presja, Fd.att[air], mk >= 0 ? Fd.def[mk] : null);
      const o = addOpt(OPT.CROSS, air, mk, hx, hy, p);
      if (o) o.xg = shotXg(Fd, hx, hy, pressureAt(Fd, hx, hy, bx, by), 'header', gkWyj);
    }
  }
  if (fin >= 0 && bx >= ACT.cutbackFrom) {
    // Wycofanie z okolic linii końcowej na wbiegającego partnera (rozdz. 3.2), strzał nogą
    const hx = L - ACT.cutbackPt[0]; const hy = MIDY + near * ACT.cutbackPt[1];
    const b = lineDef(Fd, bx, by, hx, hy, bx, by);
    const p = pCutback(x, b >= 0 ? Fd.def[b] : null, presja);
    const o = addOpt(OPT.CUTBACK, fin, b, hx, hy, p);
    if (o) o.xg = shotXg(Fd, hx, hy, pressureAt(Fd, hx, hy, bx, by), 'cutback', gkWyj);
  }
}

// Najgłębszy punkt prowadzenia: w środku (do ACT.carryMidY m od osi) najwyżej ACT.carryMaxMid m przed linią końcową
// (dalej strzał albo podanie), przy skrzydle do linii końcowej (wycofanie, dośrodkowanie).
const maxX = (y) => L - (Math.abs(y - MIDY) < ACT.carryMidY ? ACT.carryMaxMid : 2);
const clampY = (y) => Math.max(1.5, Math.min(PITCH.width - 1.5, y));
