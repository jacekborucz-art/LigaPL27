// Gra 2 na 2 na pustym boisku (krok M3, docs/plan-krok-m3.md; docs/silnik-akcje.md rozdz. 2.3, 2.8, 2.9, 3.2-3.3,
// „Krok M”). Dwóch atakujących z piłką biegnie na bramkę rywala (x = 105, y = 34), dwóch obrońców broni. Zawodnik
// z piłką wybiera: prowadzić, zwód albo podanie (do nogi, na wolne pole przed biegnącym, górą); partner bez piłki
// szuka wolnego miejsca, po podaniu czasem „podaj i biegnij”. Obrońcy dzielą role: naciskający (trzyma dystans albo
// doskakuje i odbiera jak w M2) i drugi (krycie człowieka albo asekuracja strefą: jawny tryb opts.marking); role
// przechodzą po podaniu (naciska ten, kto szybciej dobiegnie do miejsca przyjęcia).
// Ruch: wyłącznie stepMotion z M1; piłka: tor z ball.js (toczenie M2 i lot górą M3). Losowanie tylko w decyzjach
// (softmax, ocena z błędem) i rozstrzygnięciach (rozrzut podania, odczyt toru, przyjęcie, przechwyt, zwód, odbiór,
// faul), z własnego generatora z ziarnem. Silnik nie zna wyniku z góry (zasada 9). Kto pierwszy dotknie piłki w locie
// albo luźnej: najmniejsze położenie na odcinku drogi piłki w danym kroku (jeden zawodnik, nigdy dwóch naraz).
//
// Rozstrzygnięcia pojedynku 1 na 1 (odbiór, faul, zwód) to funkcje z duel.js (M2): tackleChance, foulChance,
// dribbleChance, z asekuracją drugiego obrońcy jako dodatkową trudnością zwodu (rozdz. 3.3, „asekuracja drugiego
// obrońcy”) i jako składnik decyzji doskoku naciskającego.
// Liczby [SZAC] w ACT.offball, ACT.pass i ACT.duel (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { Rng } from '../../core/rng.js';
import { moveParams, createState, stepMotion, levelSpeed, wrapAngle } from './motion.js';
import { ballParams, ballPath, pathAt } from './ball.js';
import { duelAttr, duelScore, tackleChance, foulChance, dribbleChance, DW, tackleRecordOf } from './duel.js';
import {
  pressureOn, evalPass, scatterKick, kickPath, earliestReach, readDelay, controlChance, interceptChance, backOf,
  spacePoint, placeValue, passSkill,
} from './pass.js';
import {
  findSpace, passMoveChance, offInterval, pickPresser, markPoint, coverPoint, coverQuality, toGoal, laneSafety, blindOf,
} from './offball.js';

const OB = ACT.offball;
const PS = ACT.pass;
const DU = ACT.duel;
const MV = ACT.move;
const DT = ACT.step;
const DEG = Math.PI / 180;
const GX = PITCH.length;
const GY = PITCH.width / 2;

const sig = (v) => 1 / (1 + Math.exp(-v));
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const clamp01 = (v) => clampNum(v, 0, 1, 0);
const r2 = (v) => Math.round(v * 100) / 100;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const speedOf = (st) => hyp(st.vx, st.vy);
const headOf = (st) => (speedOf(st) > MV.vStill ? Math.atan2(st.vy, st.vx) : st.face);
const clampY = (y) => clampNum(y, DU.edge, PITCH.width - DU.edge, GY);
const clampX = (x) => clampNum(x, DU.edge, GX - DU.edge, GX / 2);

/** Położenie (0-1) najbliższego punktu odcinka z ostatniego wywołania segDist. */
let segU = 0;
/** Odległość punktu (px, py) od odcinka (ax, ay)-(bx, by); zapisuje segU. */
function segDist(ax, ay, bx, by, px, py) {
  const dx = bx - ax; const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let u = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  if (u < 0) u = 0; else if (u > 1) u = 1;
  segU = u;
  return hyp(ax + u * dx - px, ay + u * dy - py);
}

/** Losowanie jednostajne z [lo, hi]; zakres pusty albo odwrócony daje lo bez losowania. */
function uniform(rng, lo, hi) {
  if (!(hi > lo)) return lo;
  return lo + rng.next() * (hi - lo);
}

/** Softmax po użytecznościach: jedno losowanie; opcje z u = -Infinity pomijane. Zwraca indeks. */
function softmax(rng, us, n, tau) {
  let max = -Infinity;
  for (let i = 0; i < n; i++) if (us[i] > max) max = us[i];
  if (max === -Infinity) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) total += us[i] === -Infinity ? 0 : Math.exp((us[i] - max) / tau);
  let r = rng.next() * total;
  let last = 0;
  for (let i = 0; i < n; i++) {
    if (us[i] === -Infinity) continue;
    last = i;
    r -= Math.exp((us[i] - max) / tau);
    if (r < 0) return i;
  }
  return last;
}

/** tau decyzji (rozdz. 3.2): tau0 x (tauA - tauB x DEC_ef), pod presją x (1 + tauPress x presja x (1 - OPA_ef / 20)). */
const tauOf = (pl, press = 0) => DU.tau0 * Math.max(DU.tauMin, DU.tauA - DU.tauB * duelAttr(pl, 'DEC'))
  * (1 + OB.tauPress * clampNum(press, 0, ACT.pressMax, 0) * (1 - duelAttr(pl, 'OPA') / (2 * MV.attrDef)));
/**
 * tau wyboru zawodnika z piłką: jak tauOf, ale z wzroku i decyzji (WIZ 0,5 DEC 0,5) i własnym nachyleniem tauVis:
 * tau0 x max(tauMin, 1 - tauVis x (S - 10)); kto widzi grę, wybiera trafniej (przy tauVis 0,04 jak tauOf).
 */
const tauPassOf = (pl, press = 0) => DU.tau0 * Math.max(DU.tauMin, 1 - OB.tauVis * (duelScore(pl, PS.wVision) - MV.attrDef))
  * (1 + OB.tauPress * clampNum(press, 0, ACT.pressMax, 0) * (1 - duelAttr(pl, 'OPA') / (2 * MV.attrDef)));

/** Zawodnik z opisu { attr, cond, fatigue, x, y, face, v, label } i ustawienia domyślnego start (z rozrzutem). */
function makePlayer(desc, start, weather, id, team, jx, jy, jitAll) {
  const d = desc ?? {};
  const cond = clampNum(d.cond, 0, MV.condMax, MV.condMax);
  const par = moveParams(d.attr, { cond, weather });
  // Rozrzut startu dla pozycji domyślnej; dla podanej tylko przy opts.startJitter (serie z ustawienia scenariusza).
  const kx = jitAll ? jx : 0; const ky = jitAll ? jy : 0;
  const x = Number.isFinite(d.x) ? clampNum(d.x + kx, 0, GX, start.x) : clampNum(start.x + jx, 0, GX, start.x);
  const y = Number.isFinite(d.y) ? clampNum(d.y + ky, 0, PITCH.width, start.y) : clampNum(start.y + jy, 0, PITCH.width, start.y);
  const face = Number.isFinite(d.face) ? d.face : start.face;
  const st = createState(x, y, face);
  const v = clampNum(d.v, 0, par.vSprint, start.v);
  st.vx = Math.cos(face) * v;
  st.vy = Math.sin(face) * v;
  st.fatigue = clamp01(d.fatigue);
  return {
    id, team, label: d.label ?? id, attr: d.attr ?? {}, cond, par, st,
    tgt: { x, y }, opts: { speed: 'run', face: 'run', stop: false }, facePt: { x: 0, y: 0 }, av: { x: 0, y: 0 },
    next: 0, lagUntil: -1, readUntil: -1, downUntil: -1, runUntil: -1, chaseNext: 0, chase: { t: Infinity, x, y, z: 0 },
    mode: 'jockey', down: false,
  };
}

/**
 * Gra 2 na 2. attackers: [nosiciel piłki, partner], defenders: [obrońca 1, obrońca 2]; każdy { attr, cond?, fatigue?,
 * x?, y?, face?, v?, label? } (pozycje domyślne z ACT.offball.start z rozrzutem startu).
 * opts: { weather, pitch, maxT, record (domyślnie true), marking: 'zone' (domyślnie, asekuracja strefą) | 'man'
 *   (krycie człowieka), forcePass: 'feet' | 'space' | 'loft' (pierwsza decyzja nosiciela to podanie tego rodzaju, do
 *   scenariuszy i testów), passAt (chwila pierwszej decyzji przy forcePass, domyślnie 0), endAfterPass (koniec po
 *   rozstrzygnięciu pierwszego podania, wynik 'podanie'), looseBall: { x, y, vx, vy } (start z luźną piłką),
 *   endOnControl (koniec, gdy ktoś opanuje piłkę, wynik 'kontrola'), noCover (drugi obrońca nie asekuruje: stoi przy
 *   swoim rywalu jak przy kryciu człowieka, do testu asekuracji), startJitter (rozrzut startu także dla pozycji podanych
 *   w opisie: serie z jednego ustawienia bez wspólnego początku), probe (t, gracze) po każdym kroku, tylko odczyt }.
 * Zwraca { frames: { a1, a2, d1, d2 } ([t, x, y, v, face]), ball ([t, x, y, z]), events ([t, typ, tekst]),
 *   passes ([t0, x0, y0, t1, x1, y1, rodzaj]), outcome, stats }.
 * outcome: 'strzal' (atakujący z piłką na pozycji strzeleckiej; tylko zapis, bez bramkarza), 'przechwyt' (obrońca
 *   przejął podanie), 'odbior' (obrońca odebrał piłkę albo przejął luźną), 'aut', 'faul', 'czas', a przy opcjach
 *   testowych 'podanie' (endAfterPass) i 'kontrola' (endOnControl).
 */
export function runTwoVsTwo(attackers, defenders, opts = {}, seed = 1) {
  const o = opts ?? {};
  const rng = new Rng(typeof seed === 'string' || Number.isFinite(seed) ? seed : 1);
  const record = o.record !== false;
  const probe = typeof o.probe === 'function' ? o.probe : null;
  const maxT = clampNum(o.maxT, DT, OB.maxTCap, OB.maxT);
  const weather = o.weather ?? null;
  const bp = ballParams({ weather, pitch: o.pitch ?? null });
  const man = o.marking === 'man';
  const noCover = !!o.noCover;
  const at = Array.isArray(attackers) ? attackers : [];
  const df = Array.isArray(defenders) ? defenders : [];
  // Rozrzut startu (zawsze 8 losowań w tej samej kolejności, użyty tylko przy pozycjach domyślnych): płynne odsetki
  // przy małej zmianie atrybutu (dziennik Dec 2, 2026: wspólny początek dawał skoki wyników w M2).
  const jit = [];
  for (let i = 0; i < 4; i++) jit.push([uniform(rng, -OB.startJit[0], OB.startJit[0]), uniform(rng, -OB.startJit[1], OB.startJit[1])]);
  const S = OB.start;
  const jitAll = o.startJitter === true;
  const A1 = makePlayer(at[0], S.a1, weather, 'a1', 'att', jit[0][0], jit[0][1], jitAll);
  const A2 = makePlayer(at[1], S.a2, weather, 'a2', 'att', jit[1][0], jit[1][1], jitAll);
  const D1 = makePlayer(df[0], S.d1, weather, 'd1', 'def', jit[2][0], jit[2][1], jitAll);
  const D2 = makePlayer(df[1], S.d2, weather, 'd2', 'def', jit[3][0], jit[3][1], jitAll);
  const ATT = [A1, A2];
  const DEF = [D1, D2];
  const ALL = [A1, A2, D1, D2];
  const mateOf = (p) => (p === A1 ? A2 : p === A2 ? A1 : p === D1 ? D2 : D1);
  const rivalsOf = (p) => (p.team === 'att' ? DEF : ATT);

  // Piłka: ctl = zawodnik przy piłce albo null (w locie lub luźna: tor flight.path od chwili flight.t0).
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0 };
  let ctl = A1;
  const flight = { path: null, t0: 0, pass: null, recv: null, last: null, exclUntil: -1, why: 'luzna' };
  const carry = { t0: 0, T: OB.carryT0, L: 0, sep: 0 };
  let presser = 0; // indeks naciskającego w DEF
  let tackleReady = 0;
  let outcome = null;
  let feintPending = null; // { until, side } zmiana kierunku po zwodzie

  const frames = { a1: [], a2: [], d1: [], d2: [] };
  // Pamięć miejsc atakujących (do opóźnionego widzenia przez kryjącego), najwyżej histN klatek.
  const hist = { a1: [[A1.st.x, A1.st.y]], a2: [[A2.st.x, A2.st.y]] };
  const pushHist = () => {
    for (const p of ATT) { const h = hist[p.id]; h.push([p.st.x, p.st.y]); if (h.length > OB.histN) h.shift(); }
  };
  const ballFrames = [];
  const events = [];
  const passLines = [];
  const stats = {
    passes: [], recv: 0, recvBad: 0, intercepts: 0, deflects: 0, passMove: 0, passMoveOk: 0,
    attDecisions: { carry: 0, feint: 0, feet: 0, space: 0, loft: 0 }, feints: 0, feintOk: 0,
    defDecisions: { jockey: 0, engage: 0, tackle: 0 }, defTime: { jockey: 0, engage: 0 }, coverT: 0, pressT: 0,
    engageCover: 0, tackles: [], fouls: [], freeT: { a1: 0, a2: 0 }, offT: { a1: 0, a2: 0 }, contacts: [],
    firstControl: null, roleSwitch: 0, endT: 0, lastTouch: 'a1', shotPos: null, outBy: null,
  };
  const ev = (t, type, text) => events.push([r2(t), type, text]);
  const nextDecision = (t, base = DU.decideInt) => t + base * (1 + uniform(rng, -DU.decideJit, DU.decideJit));

  // ---- Prowadzenie piłki (jak w M2: odstęp dotknięć i odskok z prędkości i techniki, wzór jawny, bez losowania) ----
  const tecOf = (p) => duelScore(p, DW.touch);
  function newTouch(t) {
    const v = speedOf(ctl.st);
    const tq = tecOf(ctl) - MV.attrDef;
    const T = (DU.touch0 + DU.touchV * v) * clampNum(1 - DU.touchTec * tq, DU.touchMulMin, DU.touchMulMax, 1);
    let L = (DU.lead0 + DU.leadV2 * v * v) * clampNum(1 - DU.leadTec * tq, DU.leadMulMin, DU.leadMulMax, 1);
    const cap = DU.leadCap * v * T / Math.PI;
    if (L > cap) L = cap;
    carry.t0 = t; carry.T = T; carry.L = L;
  }
  function placeCarried(t, h) {
    if (carry.T > 0 && (t - carry.t0) / carry.T >= 1) newTouch(t);
    const ph = carry.T > 0 ? (t - carry.t0) / carry.T : 0;
    carry.sep = carry.L * Math.sin(Math.PI * clamp01(ph));
    const a = headOf(ctl.st);
    const nx = ctl.st.x + Math.cos(a) * (DU.footR + carry.sep);
    const ny = ctl.st.y + Math.sin(a) * (DU.footR + carry.sep);
    if (h > 0) { ball.vx = (nx - ball.x) / h; ball.vy = (ny - ball.y) / h; }
    ball.x = nx; ball.y = ny; ball.z = 0;
  }

  /** Nowy tor piłki od jej obecnego miejsca (podanie, odbicie, wybicie); ostatni dotykający bez kontaktu przez excl s. */
  function launch(t, path, by, pass, excl, why) {
    flight.why = why;
    flight.path = path; flight.t0 = t; flight.pass = pass; flight.recv = null; flight.last = by; flight.exclUntil = t + excl;
    ctl = null;
    stats.lastTouch = by.id;
    for (const p of ALL) p.chaseNext = t;
  }

  /** Przejęcie piłki przez zawodnika p (opanowana przy nodze). */
  function gainControl(t, p) {
    ctl = p;
    flight.path = null; flight.pass = null;
    stats.lastTouch = p.id;
    if (!stats.firstControl) stats.firstControl = p.id;
    ball.z = 0;
    if (p.team === 'att') {
      newTouch(t);
      p.next = nextDecision(t, OB.recvSettle);
      presser = pickPresser(DEF, ball.x, ball.y, presser);
      for (const d of DEF) d.next = Math.min(d.next, t + d.par.reaction);
      const m = mateOf(p);
      if (m.runUntil < t) m.next = t;
    }
  }

  // ---- Decyzja zawodnika z piłką ----
  const usA = new Array(5);
  const KINDS = ['carry', 'feint', 'feet', 'space', 'loft'];
  const cand = [null, null, null, null, null];
  let forcedPass = typeof o.forcePass === 'string' ? o.forcePass : null;
  const forceAt = clampNum(o.passAt, 0, OB.maxTCap, 0);

  function attDecide(t) {
    const A = ctl;
    const M = mateOf(A);
    const D = DEF[presser];
    const C = mateOf(D);
    const [ux, uy] = toGoal(A.st.x, A.st.y);
    const dx = D.st.x - A.st.x; const dy = D.st.y - A.st.y;
    const dDef = hyp(dx, dy);
    const front = dx * ux + dy * uy > 0;
    const press = pressureOn(A, DEF);
    for (let i = 0; i < 5; i++) { usA[i] = -Infinity; cand[i] = null; }
    // Prowadzenie: wolne pole przed sobą (jak M2), zysk miejsca 5 m dalej, kara za presję.
    const v0 = placeValue(A.st.x, A.st.y);
    usA[0] = OB.aCarry + DU.aCarrySpace * clampNum((dDef - DU.feintR) / DU.spaceRange, -1, 1, 0)
      + PS.gainK * (placeValue(A.st.x + ux * OB.carryLook, A.st.y + uy * OB.carryLook) - v0) - OB.aCarryPress * press;
    // Zwód: rywal blisko przed nami; asekuracja drugiego obrońcy utrudnia (dCover x jakość asekuracji).
    const cq = noCover ? 0 : coverQuality(C, ball.x, ball.y);
    let pFeint = 0;
    const set = 1 - clamp01(speedOf(D.st) / DU.rushV);
    if (front && dDef <= DU.feintR && t >= D.lagUntil) {
      const p0 = clampNum(dribbleChance(A, D, { set, rush: 1 - set }), 1e-6, 1 - 1e-6, 0.5);
      pFeint = sig(Math.log(p0 / (1 - p0)) - OB.dCover * cq);
      usA[1] = DU.aFeint + DU.aFeintK * (pFeint - 0.5);
    }
    // Podania do partnera: do nogi, na wolne pole przed biegnącym, górą (gdy rywal blisko linii i dość daleko).
    const dM = hyp(M.st.x - ball.x, M.st.y - ball.y);
    if (dM >= OB.passMin && dM <= OB.passMax) {
      // Do nogi: punkt, w którym partner będzie, gdy dojdzie piłka (przewidywanie najwyżej feetLead s).
      const tl = Math.min(OB.feetLead, dM / OB.laneV);
      const fx = clampX(M.st.x + M.st.vx * tl); const fy = clampY(M.st.y + M.st.vy * tl);
      cand[2] = evalPass(rng, A, ball.x, ball.y, M, DEF, 'feet', fx, fy, bp);
      const runDir = speedOf(M.st) > OB.runV ? [M.st.vx, M.st.vy] : null;
      const sp = runDir ? spacePoint(ball.x, ball.y, M, runDir, bp) : null;
      if (sp) cand[3] = evalPass(rng, A, ball.x, ball.y, M, DEF, 'space', sp.x, sp.y, bp);
      if (dM >= OB.loftMin) cand[4] = evalPass(rng, A, ball.x, ball.y, M, DEF, 'loft', sp ? sp.x : fx, sp ? sp.y : fy, bp);
      for (let k = 2; k < 5; k++) {
        const c = cand[k];
        if (!c) continue;
        usA[k] = OB.uPass[KINDS[k]] + PS.gainK * (placeValue(c.plan.tx, c.plan.ty) - v0) * c.pOk - OB.lossK * (1 - c.pOk);
      }
    }
    let k;
    if (forcedPass && t >= forceAt) {
      const fk = KINDS.indexOf(forcedPass);
      k = fk >= 2 && cand[fk] ? fk : cand[2] ? 2 : softmax(rng, usA, 5, tauPassOf(A, press));
      forcedPass = null;
    } else k = softmax(rng, usA, 5, tauPassOf(A, press));
    const kind = KINDS[k];
    stats.attDecisions[kind]++;
    if (k >= 2) { doPass(t, A, M, cand[k], press); return; }
    if (kind === 'feint') {
      stats.feints++;
      const ok = rng.next() < pFeint;
      const side = (-uy * dx + ux * dy) > 0 ? -1 : 1;
      const a = Math.atan2(uy, ux) + side * DU.cutDeg * DEG;
      A.tgt.x = clampX(A.st.x + Math.cos(a) * DU.aimLen); A.tgt.y = clampY(A.st.y + Math.sin(a) * DU.aimLen);
      A.opts.speed = levelSpeed(A.par, ok ? 'sprint' : 'jog', A.st.fatigue) * DU.carryK;
      feintPending = { until: t + DU.feintT };
      if (ok) {
        stats.feintOk++;
        D.lagUntil = Math.max(D.lagUntil, t + DU.feintLag);
        ev(t, 'drybling', `${A.label}: zwód udany, obrońca zmylony`);
      } else {
        D.readUntil = t + DU.readT;
        D.mode = 'engage'; D.next = t;
        ev(t, 'drybling', `${A.label}: zwód nieudany, obrońca czyta zamiar`);
      }
      A.next = t + DU.feintT;
      return;
    }
    // Prowadzenie: na bramkę, lekko od naciskającego, gdy jest przed nami.
    const side = (-uy * dx + ux * dy) > 0 ? -1 : 1;
    const off = front && dDef < DU.spaceRange ? side * DU.carrySide : 0;
    A.tgt.x = clampX(A.st.x + ux * DU.aimLen - uy * off);
    A.tgt.y = clampY(A.st.y + uy * DU.aimLen + ux * off);
    A.opts.speed = levelSpeed(A.par, dDef < DU.feintR * DU.slowK ? 'jog' : 'run', A.st.fatigue) * DU.carryK;
    A.next = nextDecision(t);
  }

  /** Wykonanie podania: rozrzut (losowanie), tor, odczyt toru przez rywali, „podaj i biegnij”. */
  function doPass(t, A, M, c, press) {
    const plan = scatterKick(rng, c.plan, A, press);
    const path = kickPath(ball.x, ball.y, plan, bp);
    const rec = {
      t: r2(t), kind: plan.kind, from: A.id, to: M.id, len: r2(c.plan.len), skill: r2(passSkill(A, plan.kind, c.plan.len)),
      press: r2(press), errDeg: r2(plan.errDeg), errV: r2(plan.errV), vh: plan.vh, vz: plan.vz, pOk: r2(c.pOk),
      pInt: r2(c.pInt), result: null, by: null, x0: r2(ball.x), y0: r2(ball.y), tx: r2(c.plan.tx), ty: r2(c.plan.ty),
      long: plan.kind === 'loft' || c.plan.len > PS.longLen, line: null, pm: false, dir: plan.dir, kx: ball.x, ky: ball.y,
    };
    stats.passes.push(rec);
    launch(t, path, A, rec, PS.kickExcl, `podanie-${plan.kind}`);
    flight.recv = M;
    // Rywale odczytują tor z opóźnieniem (błąd oceny toru zależny od UST i DEC); odbiorca spodziewa się podania.
    for (const d of DEF) d.readUntil = Math.max(d.lagUntil, t + readDelay(rng, d, A, plan.kind, c.plan.len));
    M.readUntil = t + OB.recvRead;
    M.runUntil = -1;
    const name = plan.kind === 'loft' ? 'górą' : plan.kind === 'space' ? 'na wolne pole' : 'do nogi';
    ev(t, 'podanie', `${A.label} podaje ${name} do ${M.label} (${Math.round(c.plan.len)} m)`);
    // Podaj i biegnij (RUC): bieg w wolne miejsce przed sobą po podanie zwrotne.
    if (rng.next() < passMoveChance(A)) {
      const sp = findSpace(rng, A, c.plan.tx, c.plan.ty, DEF, true);
      A.tgt.x = sp.x; A.tgt.y = sp.y;
      A.opts.speed = 'sprint'; A.opts.face = 'run'; A.opts.stop = true;
      A.runUntil = t + OB.pmT;
      A.next = A.runUntil;
      stats.passMove++;
      rec.pm = true;
      A.pmFrom = stats.passes.length;
      ev(t, 'podaj-i-biegnij', `${A.label} podaje i biegnie w wolne miejsce`);
    } else {
      A.next = t + A.par.reaction;
      A.runUntil = -1;
    }
    A.readUntil = t + A.par.reaction;
  }

  // ---- Decyzja naciskającego (jak M2: dystans, doskok, odbiór; asekuracja zwiększa chęć doskoku) ----
  const usD = new Array(3);
  function pressDecide(t) {
    const D = DEF[presser];
    const C = mateOf(D);
    const A = ctl;
    const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
    const a = headOf(A.st);
    const ddx = D.st.x - A.st.x; const ddy = D.st.y - A.st.y; const nd = hyp(ddx, ddy);
    const behind = nd < MV.distEps ? 0 : (1 - (Math.cos(a) * ddx + Math.sin(a) * ddy) / nd) / 2;
    const g = { sep: carry.sep, behind, slide: false, speed: speedOf(A.st), shield: false, read: t < D.readUntil, loose: false };
    const pS = tackleChance(D, A, g);
    const distGoal = hyp(GX - A.st.x, GY - A.st.y);
    const cq = noCover ? 0 : coverQuality(C, ball.x, ball.y);
    const danger = (DU.dang0 + DU.dangGoal * clamp01(1 - (distGoal - DU.boxDist) / DU.dangRange)) * (1 - OB.coverDanger * cq);
    const urg = clamp01(1 - (distGoal - DU.boxDist) / DU.urgRange);
    const pdS = clampNum(levelSpeed(A.par, 'sprint', A.st.fatigue) - levelSpeed(D.par, 'sprint', D.st.fatigue), -DU.paceCap, DU.paceCap, 0);
    // Przy asekuracji szybkość rywala mniej groźna (asekurujący przejmie go po minięciu): składniki szybkości z M2
    // (chęć trzymania dystansu i ryzyko doskoku) x (1 - coverPace x jakość asekuracji). Bez tego w 2 na 2 szybkość
    // atakujących działała podwójnie: w ruchu i w wycofywaniu się naciskającego mimo asekuracji.
    const paceK = 1 - OB.coverPace * cq;
    const pd = Math.max(0, pdS) * paceK;
    const agr = DU.uAgr * (duelAttr(D, 'AGR') - MV.attrDef) / MV.attrDef;
    usD[0] = t >= D.readUntil ? DU.uJock + DU.uJockPace * pdS * paceK + DU.uJockGoal * urg : -Infinity;
    usD[1] = DU.uEng + DU.uEngP * (pS - 0.5) - DU.uEngRisk * (1 - pS) * danger * (1 + DU.paceRisk * pd)
      + DU.uEngLoose * (carry.sep > DU.looseSep ? 1 : 0) + agr + DU.uEngRecover * Math.max(0, -pdS) * paceK + OB.uCoverEng * cq;
    usD[2] = -Infinity;
    if (t >= tackleReady && dBall <= DU.standR) {
      const pF = foulChance(D, g);
      const care = DU.uBehindCare * clamp01(behind) * clamp01((duelAttr(D, 'DEC') + duelAttr(D, 'UST')) / (4 * MV.attrDef));
      usD[2] = DU.uTackle + pS - (1 - pS) * danger * DU.missCost - pF * DU.foulCost - care;
    }
    const k = softmax(rng, usD, 3, tauOf(D));
    const mode = ['jockey', 'engage', 'tackle'][k];
    stats.defDecisions[mode]++;
    if (mode === 'engage' && cq > OB.coverOk) stats.engageCover++;
    if (mode === 'tackle') { resolveTackle(t, D, A, g); return; }
    if (mode !== D.mode) {
      if (mode === 'engage') ev(t, 'doskok', `${D.label} doskakuje do ${A.label}`);
      else ev(t, 'dystans', `${D.label} cofa się i trzyma dystans`);
    }
    D.mode = mode;
    D.next = nextDecision(t);
  }

  function resolveTackle(t, D, A, g) {
    const pF = foulChance(D, g);
    const pW = tackleChance(D, A, g);
    // Rekord jak w M2 (wspólny tackleRecordOf, pola dla sędziego w kroku D) plus zawodnicy i jakość asekuracji.
    const rec = tackleRecordOf(t, stats.tackles.length + 1, A, D, ball, g, pW, pF, true, [mateOf(D)]);
    rec.attId = A.id; rec.defId = D.id;
    rec.cover = r2(noCover ? 0 : coverQuality(mateOf(D), ball.x, ball.y));
    stats.tackles.push(rec);
    tackleReady = t + DU.tackleCd;
    if (rng.next() < pF) {
      rec.foul = true;
      stats.fouls.push(rec);
      ev(t, 'faul', `Faul: ${D.label} przy odbiorze${g.behind > DU.behindTxt ? ' z tyłu' : ''}`);
      outcome = 'faul';
      return;
    }
    if (rng.next() < pW) {
      rec.win = true;
      if (rng.next() < DU.cleanStand) {
        rec.clean = true;
        ev(t, 'odbior', `${D.label} odbiera piłkę ${A.label}`);
        gainControl(t, D);
        outcome = 'odbior';
        return;
      }
      const sideP = rng.next() < DU.pokeSideP ? 1 : -1;
      const a = headOf(A.st) + sideP * DU.pokeSide * DEG + uniform(rng, -DU.pokeSpread, DU.pokeSpread) * DEG;
      launch(t, ballPath(ball.x, ball.y, a, uniform(rng, DU.pokeV[0], DU.pokeV[1]), 0, bp), D, null, PS.touchExcl, 'wybicie-odbior');
      ev(t, 'wybicie', `${D.label} wybija piłkę spod nóg ${A.label}`);
      return;
    }
    D.lagUntil = Math.max(D.lagUntil, t + DU.missLag);
    ev(t, 'drybling', `${A.label} utrzymuje piłkę mimo próby odbioru`);
  }

  // ---- Ruch ----
  /** Cel naciskającego przy piłce prowadzonej (jak M2: doskok do piłki albo trzymanie dystansu półbokiem). */
  function pressMove(t, D) {
    if (t < D.lagUntil) return;
    const A = ctl;
    const vA = speedOf(A.st);
    const a = headOf(A.st);
    const sx = Math.cos(a); const sy = Math.sin(a);
    const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
    if (D.mode === 'engage') {
      const tau = Math.min(DU.lookMax, dBall / Math.max(D.par.vJog, MV.vStill) * DU.leadK);
      const bx = ball.x + sx * vA * tau; const by = ball.y + sy * vA * tau;
      const ex = D.st.x - bx; const ey = D.st.y - by; const e = hyp(ex, ey);
      const k = e > DU.engStop ? DU.engStop / e : 0;
      D.tgt.x = bx + ex * k; D.tgt.y = by + ey * k;
      D.opts.speed = dBall > DU.engSprintR ? 'sprint' : 'run';
      D.facePt.x = ball.x; D.facePt.y = ball.y; D.opts.face = D.facePt; D.opts.stop = false;
      return;
    }
    const [ux, uy] = toGoal(ball.x, ball.y);
    const pdS = levelSpeed(A.par, 'sprint', A.st.fatigue) - levelSpeed(D.par, 'sprint', D.st.fatigue);
    const cq = noCover ? 0 : coverQuality(mateOf(D), ball.x, ball.y);
    const hold = DU.hold0 + DU.holdPace * clampNum(pdS, 0, DU.paceCap, 0) * (1 - OB.coverPace * cq);
    const px = ball.x + sx * vA * DU.jockLook; const py = ball.y + sy * vA * DU.jockLook;
    const dCur = (D.st.x - px) * ux + (D.st.y - py) * uy;
    const near = hold + DU.jockNear;
    const dj = dCur > near ? Math.max(near, dCur - DU.jockStep) : Math.max(hold, dCur);
    D.tgt.x = clampX(px + ux * dj); D.tgt.y = clampY(py + uy * dj);
    const fa = Math.atan2(ball.y - D.st.y, ball.x - D.st.x);
    const turn = (D.st.y < GY ? 1 : -1) * DU.jockTurn * DEG;
    D.facePt.x = D.st.x + Math.cos(fa + turn) * DU.faceLen; D.facePt.y = D.st.y + Math.sin(fa + turn) * DU.faceLen;
    D.opts.speed = dj < dCur ? 'jog' : 'sprint'; D.opts.face = D.facePt; D.opts.stop = true;
  }

  /**
   * Gdzie obrońca C widzi atakującego att: miejsce sprzed lagT s (pamięć klatek ruchu), lagT = czas reakcji C x
   * (1 + markLagRuc x (RUC_ef atakującego - 10) - markLagUst x (UST_ef obrońcy - 10)), w granicach markLagMin-markLagMax.
   * Atakujący z dobrym RUC zmienia kierunek tak, że kryjący reaguje później (bez losowania, ciągle z atrybutami).
   */
  const seen = { st: { x: 0, y: 0 } };
  function seenPos(C, att) {
    // Rywal za plecami (poza polem widzenia) widziany jeszcze później: x (1 + blindLag x blindOf).
    const k = clampNum(1 + OB.markLagRuc * (duelAttr(att, 'RUC') - MV.attrDef) - OB.markLagUst * (duelAttr(C, 'UST') - MV.attrDef),
      OB.markLagMin, OB.markLagMax, 1) * (1 + OB.blindLag * blindOf(C, att.st.x, att.st.y));
    const h = hist[att.id];
    const lagF = (C.par.reaction * k) / DT;
    const i0 = Math.floor(lagF);
    const f = lagF - i0;
    const a = h[Math.max(0, h.length - 1 - i0)]; const b = h[Math.max(0, h.length - 2 - i0)];
    seen.st.x = a[0] + (b[0] - a[0]) * f; seen.st.y = a[1] + (b[1] - a[1]) * f;
    return seen;
  }

  /** Cel drugiego obrońcy: krycie człowieka albo asekuracja strefą względem punktu piłki (bx, by). */
  function supportMove(C, bx, by) {
    const att2 = ctl && ctl.team === 'att' ? mateOf(ctl) : (flight.pass ? flight.recv : nearestAtt(C));
    const sp = seenPos(C, att2);
    if (man || noCover) {
      const pace = levelSpeed(att2.par, 'sprint', att2.st.fatigue) - levelSpeed(C.par, 'sprint', C.st.fatigue);
      markPoint(sp, bx, by, C.tgt, pace);
    } else coverPoint(bx, by, sp, C.tgt);
    C.tgt.x = clampX(C.tgt.x); C.tgt.y = clampY(C.tgt.y);
    const d = hyp(C.tgt.x - C.st.x, C.tgt.y - C.st.y);
    C.opts.speed = d > OB.supportSprint ? 'sprint' : d > OB.supportRun ? 'run' : 'jog';
    C.facePt.x = bx; C.facePt.y = by;
    C.opts.face = d > OB.supportSprint ? 'run' : C.facePt; C.opts.stop = true;
  }
  const nearestAtt = (p) => (hyp(A1.st.x - p.st.x, A1.st.y - p.st.y) <= hyp(A2.st.x - p.st.x, A2.st.y - p.st.y) ? A1 : A2);

  /** Atakujący bez piłki (partner nosiciela): wolne miejsce co offInterval s (z rozrzutem), bieg do niego. */
  function offMove(t, M) {
    if (t < M.runUntil) return; // podaj i biegnij: trzyma bieg
    if (t >= M.next) {
      const sp = findSpace(rng, M, ball.x, ball.y, DEF, false);
      M.tgt.x = sp.x; M.tgt.y = sp.y;
      M.next = nextDecision(t, offInterval(M));
    }
    const d = hyp(M.tgt.x - M.st.x, M.tgt.y - M.st.y);
    M.opts.speed = d > OB.offSprint ? 'sprint' : d > OB.supportRun ? 'run' : 'jog';
    M.facePt.x = ball.x; M.facePt.y = ball.y;
    M.opts.face = d > OB.offSprint ? 'run' : M.facePt; M.opts.stop = true;
  }

  /** Pościg za piłką w locie albo luźną: najwcześniejszy osiągalny punkt toru (co chaseInt s). */
  function chaseMove(t, p, reach, zMax, margin = 0, stop = false, stay = 0) {
    if (t >= p.chaseNext) {
      earliestReach(p, flight.path, t - flight.t0, margin, reach, zMax, p.chase, stay);
      p.chaseNext = t + DU.chaseInt;
    }
    p.tgt.x = p.chase.x; p.tgt.y = p.chase.y;
    const d = hyp(p.tgt.x - p.st.x, p.tgt.y - p.st.y);
    p.opts.speed = 'sprint';
    p.facePt.x = ball.x; p.facePt.y = ball.y;
    p.opts.face = d < OB.faceBallR ? p.facePt : 'run';
    p.opts.stop = stop;
  }

  /** Ruch wszystkich przy piłce w locie albo luźnej. */
  function flightMoves(t) {
    const pass = flight.pass;
    // Atakujący: odbiorca podania (albo szybszy do luźnej piłki) goni piłkę, drugi szuka miejsca.
    let attChaser = null;
    if (pass) attChaser = flight.recv;
    else {
      let best = Infinity;
      for (const p of ATT) {
        if (t >= p.chaseNext) { earliestReach(p, flight.path, t - flight.t0, 0, DU.pickR, PS.ctrlZ, p.chase); p.chaseNext = t + DU.chaseInt; }
        if (p.chase.t < best) { best = p.chase.t; attChaser = p; }
      }
      if (!attChaser) attChaser = A1;
    }
    for (const p of ATT) {
      if (t < p.readUntil) continue;
      // Odbiorca celuje w punkt toru, do którego zdąży z zapasem recvMargin s, bliżej linii piłki (recvAim m).
      // Przy podaniu i luźnej piłce staje w tym punkcie przodem do piłki (bez przebiegnięcia obok toru).
      if (p === attChaser) chaseMove(t, p, OB.recvAim, PS.ctrlZ, OB.recvMargin, true, OB.recvStay);
      else if (t >= p.runUntil) {
        const ex = pass ? pass.tx : ball.x; const ey = pass ? pass.ty : ball.y;
        if (t >= p.next) {
          const sp = findSpace(rng, p, ex, ey, DEF, false);
          p.tgt.x = sp.x; p.tgt.y = sp.y; p.next = nextDecision(t, offInterval(p));
        }
        p.opts.speed = 'run'; p.facePt.x = ball.x; p.facePt.y = ball.y; p.opts.face = p.facePt; p.opts.stop = true;
      }
    }
    // Obrońcy: po odczycie toru każdy sprawdza, czy zdąży przeciąć tor przed odbiorcą; kto nie, ten przejmuje rolę:
    // naciskający biegnie do miejsca przyjęcia, drugi kryje albo asekuruje.
    const rx = attChaser.chase.x; const ry = attChaser.chase.y;
    const tR = attChaser.chase.t;
    const np = pickPresser(DEF, rx, ry, presser);
    if (np !== presser) { presser = np; stats.roleSwitch++; }
    for (let i = 0; i < 2; i++) {
      const d = DEF[i];
      if (t < d.readUntil || t < d.lagUntil) continue;
      if (t >= d.chaseNext) {
        earliestReach(d, flight.path, t - flight.t0, 0, PS.intR, PS.headZ, d.chase);
        d.chaseNext = t + DU.chaseInt;
      }
      const goes = d.chase.t < Infinity && (!pass || d.chase.t <= tR + OB.intSlack || i === presser);
      if (goes) {
        d.tgt.x = d.chase.x; d.tgt.y = d.chase.y;
        d.opts.speed = 'sprint'; d.facePt.x = ball.x; d.facePt.y = ball.y;
        // Przechwyt podania w wypadzie (bez hamowania); do luźnej piłki dobiega i staje przy niej.
        d.opts.face = hyp(d.tgt.x - d.st.x, d.tgt.y - d.st.y) < OB.faceBallR ? d.facePt : 'run'; d.opts.stop = !pass;
        d.mode = 'engage';
      } else if (i === presser) {
        // Do miejsca przyjęcia, pressStop m przed nim od strony bramki.
        const [gx, gy] = toGoal(rx, ry);
        d.tgt.x = clampX(rx + gx * OB.pressStop); d.tgt.y = clampY(ry + gy * OB.pressStop);
        d.opts.speed = 'sprint'; d.opts.face = 'run'; d.opts.stop = true;
        d.mode = 'jockey';
      } else supportMove(d, rx, ry);
    }
  }

  /** Cel z ominięciem najbliższego innego zawodnika na drodze (jak M2: odległość bodyR, zasięg bodyLook). */
  function avoid(me) {
    const out = me.av;
    out.x = me.tgt.x; out.y = me.tgt.y;
    const dx = me.tgt.x - me.st.x; const dy = me.tgt.y - me.st.y;
    const L = hyp(dx, dy);
    if (L < MV.distEps) return out;
    const ux = dx / L; const uy = dy / L;
    let other = null; let lat = 0; let best = Infinity;
    for (const p of ALL) {
      if (p === me) continue;
      const ox = p.st.x - me.st.x; const oy = p.st.y - me.st.y;
      const along = ox * ux + oy * uy;
      if (along <= 0 || along > Math.min(L + DU.bodyR, DU.bodyLook)) continue;
      const l = -uy * ox + ux * oy;
      if (Math.abs(l) >= DU.bodyR || along >= best) continue;
      best = along; other = p; lat = l;
    }
    if (!other) return out;
    const side = lat > 0 ? -1 : 1;
    const px = other.st.x - uy * side * DU.bodyR; const py = other.st.y + ux * side * DU.bodyR;
    const qx = px - me.st.x; const qy = py - me.st.y; const q = hyp(qx, qy) || 1;
    out.x = me.st.x + qx / q * L; out.y = me.st.y + qy / q * L;
    return out;
  }

  // ---- Kontakt z piłką w locie albo luźną: kto pierwszy na odcinku drogi piłki w tym kroku ----
  const pA = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  const pB = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  function contacts(t) {
    const pass = flight.pass;
    let who = null; let bu = Infinity; let bd = Infinity; let breach = 1;
    const fast = hyp(pB.vx, pB.vy) > DU.trapV;
    for (const p of ALL) {
      if (p === flight.last && t < flight.exclUntil) continue;
      if (t < p.downUntil) continue;
      if (p.team === 'def' && t < p.lagUntil) continue;
      // Obrońca, który jeszcze nie odczytał toru podania, sięga piłki tylko odruchowo (reflexR).
      const reach = !fast ? DU.pickR : p.team === 'att' ? PS.recvR : t < p.readUntil ? PS.reflexR : PS.intR;
      const d = segDist(pA.x, pA.y, pB.x, pB.y, p.st.x, p.st.y);
      if (d > reach) continue;
      const u = segU;
      const z = pA.z + (pB.z - pA.z) * u;
      if (z > (p.team === 'att' ? PS.ctrlZ : PS.headZ)) continue;
      if (u < bu || (u === bu && d < bd)) { who = p; bu = u; bd = d; breach = reach; }
    }
    if (!who) return;
    // Piłka w punkcie kontaktu.
    const ft = t - DT + bu * DT - flight.t0;
    const c = pathAt(flight.path, ft, pA);
    ball.x = c.x; ball.y = c.y; ball.z = c.z;
    const vb = hyp(c.vx, c.vy);
    const g = { v: vb, z: c.z, air: c.air && c.z > PS.zFoot, press: pressureOn(who, rivalsOf(who)),
      back: backOf(who.st, c.vx, c.vy), stretch: clamp01(bd / breach),
      off: pass && who.team === 'att' ? Math.abs(pass.errDeg) / PS.offDeg + Math.abs(pass.errV) / PS.offV : 0 };
    const crec = { t: r2(t), id: who.id, u: r2(bu), v: r2(vb), z: r2(c.z), pass: !!pass, ok: false };
    stats.contacts.push(crec);
    const tc = t - DT + bu * DT;
    if (pass && !pass.line) pass.line = [pass.t, pass.x0, pass.y0, r2(tc), r2(c.x), r2(c.y), passKindName(pass)];
    if (who.team === 'att') {
      const p = vb <= DU.trapV && c.z <= PS.zFoot ? 1 : controlChance(who, g);
      if (rng.next() < p) {
        crec.ok = true;
        if (pass) {
          pass.result = 'ok'; pass.by = who.id;
          stats.recv++;
          ev(t, 'przyjecie', `${who.label} przyjmuje podanie`);
        } else ev(t, 'drybling', `${who.label} opanowuje luźną piłkę`);
        markReturnPass(who);
        gainControl(t, who);
        if (o.endOnControl) outcome = 'kontrola';
        return;
      }
      if (pass) { pass.result = 'zle-przyjecie'; pass.by = who.id; stats.recvBad++; }
      ev(t, 'zle-przyjecie', `${who.label} źle przyjmuje piłkę, odskakuje`);
      deflect(t, who, c, OB.badDeg, OB.badV, 'zle-przyjecie');
      return;
    }
    // Obrońca.
    // Trącenie (głową albo nogą bez opanowania): piłka luźna, atakujący może ją odzyskać; osobny wynik podania
    // 'tracenie' i licznik deflects, nie przechwyt (przegląd QA M3).
    if (c.z > PS.ctrlZ) {
      if (pass) { pass.result = 'tracenie'; pass.by = who.id; stats.deflects++; }
      ev(t, 'tracenie', `${who.label} trąca podanie głową, piłka luźna`);
      clearance(t, who, c);
      return;
    }
    const p = vb <= DU.trapV && c.z <= PS.zFoot ? 1 : interceptChance(who, g);
    if (rng.next() < p) {
      crec.ok = true;
      if (pass) {
        pass.result = 'przechwyt'; pass.by = who.id; stats.intercepts++;
        ev(t, 'przechwyt', `${who.label} przechwytuje podanie`);
        gainControl(t, who);
        outcome = o.endOnControl ? 'kontrola' : 'przechwyt';
      } else {
        ev(t, 'odbior', `${who.label} przejmuje luźną piłkę`);
        gainControl(t, who);
        outcome = o.endOnControl ? 'kontrola' : 'odbior';
      }
      return;
    }
    if (pass) { pass.result = 'tracenie'; pass.by = who.id; stats.deflects++; }
    ev(t, 'tracenie', `${who.label} trąca ${pass ? 'podanie' : 'piłkę'}, piłka odbija się`);
    deflect(t, who, c, OB.defDeg, OB.defV, 'tracenie-obronca');
  }

  /** Udane podanie zwrotne po „podaj i biegnij” (zapis do statystyk). */
  function markReturnPass(who) {
    if (who.pmFrom && who.pmFrom < stats.passes.length) { stats.passMoveOk++; who.pmFrom = 0; }
  }

  /** Piłka odbita od zawodnika (nieudane przyjęcie albo przechwyt): nowy tor po ziemi z rozrzutem kierunku i siły. */
  function deflect(t, who, c, spreadDeg, vRange, why) {
    const vb = hyp(c.vx, c.vy);
    const a0 = vb > MV.vStill ? Math.atan2(c.vy, c.vx) : who.st.face;
    const a = a0 + uniform(rng, -spreadDeg, spreadDeg) * DEG;
    const v = Math.max(OB.deflMin, vb * uniform(rng, vRange[0], vRange[1]));
    launch(t, ballPath(c.x, c.y, a, v, 0, bp), who, null, PS.touchExcl, why);
  }

  /** Wybicie głową przez obrońcę: od własnej bramki, z rozrzutem; piłka luźna. */
  function clearance(t, who, c) {
    const a = Math.atan2(c.y - GY, c.x - GX) + uniform(rng, -OB.headDeg, OB.headDeg) * DEG;
    const v = uniform(rng, OB.headV[0], OB.headV[1]);
    launch(t, ballPath(c.x, c.y, a, v * Math.cos(OB.headUp * DEG), v * Math.sin(OB.headUp * DEG), bp), who, null, PS.touchExcl, 'glowa-obronca');
  }

  /** Rodzaj linii podania w podglądzie: górą, prostopadłe (na wolne pole), długie po ziemi (ponad longLen), krótkie. */
  const passKindName = (rec) => (rec.kind === 'loft' ? 'gora' : rec.kind === 'space' ? 'prostopadle'
    : rec.len > PS.longLen ? 'dlugie' : 'krotkie');

  function recordFrame(t) {
    if (!record) return;
    for (const p of ALL) frames[p.id].push([r2(t), r2(p.st.x), r2(p.st.y), r2(speedOf(p.st)), r2(wrapAngle(p.st.face))]);
    ballFrames.push([r2(t), r2(ball.x), r2(ball.y), r2(ball.z)]);
  }

  // ---- Start ----
  if (o.looseBall && typeof o.looseBall === 'object') {
    const lb = o.looseBall;
    ball.x = clampNum(lb.x, 0, GX, GX / 2); ball.y = clampNum(lb.y, 0, PITCH.width, GY);
    const vx = clampNum(lb.vx, -PS.vMax, PS.vMax, 0); const vy = clampNum(lb.vy, -PS.vMax, PS.vMax, 0);
    ctl = null;
    flight.path = ballPath(ball.x, ball.y, Math.atan2(vy, vx), hyp(vx, vy), 0, bp);
    flight.t0 = 0; flight.last = null; flight.exclUntil = -1;
  } else {
    newTouch(0);
    placeCarried(0, 0);
  }
  presser = pickPresser(DEF, ball.x, ball.y, -1);
  if (ctl) {
    if (!forcedPass || forceAt === 0) attDecide(0);
    if (ctl) placeCarried(0, 0);
  }
  A2.next = 0;
  recordFrame(0);

  const n = Math.ceil(maxT / DT - MV.distEps);
  let t = 0;
  for (let i = 1; i <= n && outcome === null; i++) {
    // Decyzje i cele.
    if (ctl && ctl.team === 'att') {
      const A = ctl;
      if (t >= A.next && (!feintPending || t >= feintPending.until)) { feintPending = null; if (!forcedPass || t >= forceAt) attDecide(t); else { A.next = forceAt; } }
      if (ctl === A) {
        A.opts.face = 'run'; A.opts.stop = false;
        const D = DEF[presser];
        const dB = hyp(ball.x - D.st.x, ball.y - D.st.y);
        if (t >= D.lagUntil && (t >= D.next || (dB <= DU.standR && t >= tackleReady))) pressDecide(t);
        if (outcome !== null) break;
        if (ctl === A) {
          pressMove(t, D);
          supportMove(mateOf(D), ball.x, ball.y);
          offMove(t, mateOf(A));
        }
      }
    }
    if (outcome !== null) break;
    if (!ctl && flight.path) flightMoves(t);

    // Ruch.
    for (const p of ALL) {
      if (t < p.downUntil) { stepMotion(p.st, null, DT, p.par, p.opts, p.st); continue; }
      stepMotion(p.st, avoid(p), DT, p.par, p.opts, p.st);
    }
    const t0 = t;
    t = i * DT;
    pushHist();
    if (probe) probe(t, { A1, A2, D1, D2, ctl, presser: DEF[presser], ball });

    // Statystyki ról i wolnego miejsca.
    if (ctl && ctl.team === 'att') {
      const D = DEF[presser];
      if (D.mode === 'jockey') stats.defTime.jockey += DT; else stats.defTime.engage += DT;
      stats.pressT += DT;
      if (!noCover && coverQuality(mateOf(D), ball.x, ball.y) > OB.coverOk) stats.coverT += DT;
      const M = mateOf(ctl);
      stats.offT[M.id] += DT;
      let dmin = Infinity;
      for (const d of DEF) dmin = Math.min(dmin, hyp(d.st.x - M.st.x, d.st.y - M.st.y));
      if (dmin >= OB.freeDist && laneSafety(ball.x, ball.y, M.st.x, M.st.y, DEF) >= OB.freeLane) stats.freeT[M.id] += DT;
    }

    // Piłka.
    if (ctl) {
      if (ctl.team === 'att') placeCarried(t, DT);
      else { const a = headOf(ctl.st); ball.x = ctl.st.x + Math.cos(a) * DU.footR; ball.y = ctl.st.y + Math.sin(a) * DU.footR; }
    } else if (flight.path) {
      pathAt(flight.path, t0 - flight.t0, pA);
      pathAt(flight.path, t - flight.t0, pB);
      ball.x = pB.x; ball.y = pB.y; ball.z = pB.z; ball.vx = pB.vx; ball.vy = pB.vy;
      if (ball.x < 0 || ball.x > GX || ball.y < 0 || ball.y > PITCH.width) {
        const pass = flight.pass;
        if (pass && !pass.result) { pass.result = 'aut'; pass.line = [pass.t, pass.x0, pass.y0, r2(t), r2(ball.x), r2(ball.y), passKindName(pass)]; }
        // Skąd aut (zapis do analizy): ostatnie kopnięcie piłki i kto jej dotknął.
        stats.outBy = { why: flight.why, last: flight.last ? flight.last.id : null };
        ev(t, 'aut', 'Piłka wychodzi poza boisko');
        outcome = 'aut';
      } else contacts(t);
    }

    // Koniec akcji: pozycja strzelecka (tylko zapis, bez bramkarza).
    if (outcome === null && ctl && ctl.team === 'att') {
      const dG = hyp(GX - ctl.st.x, GY - ctl.st.y);
      if (dG <= OB.shotDist && Math.abs(ctl.st.y - GY) <= OB.shotHalfW) {
        outcome = 'strzal';
        stats.shotPos = { id: ctl.id, x: r2(ctl.st.x), y: r2(ctl.st.y), dist: r2(dG) };
        ev(t, 'pole', `${ctl.label} na pozycji strzeleckiej (${Math.round(dG)} m od bramki)`);
      }
    }
    if (outcome === null && o.endAfterPass && stats.passes.length > 0 && stats.passes[0].result) outcome = 'podanie';
    recordFrame(t);
  }
  if (outcome === null) { outcome = 'czas'; ev(t, 'czas', 'Koniec czasu bez rozstrzygnięcia'); }
  stats.endT = r2(t);
  for (const ps of stats.passes) {
    if (!ps.result) ps.result = 'brak';
    if (ps.line) passLines.push(ps.line);
    else passLines.push([ps.t, ps.x0, ps.y0, r2(t), r2(ball.x), r2(ball.y), passKindName(ps)]);
  }
  // Jeden-dwa (jedna definicja dla narzędzi i testów): podanie, po którym podający w ciągu oneTwoT s od swojego
  // podania przyjmuje udane podanie zwrotne od tego samego partnera (chwila przyjęcia z linii podania).
  stats.oneTwo = 0;
  stats.passes.forEach((ps, i) => {
    const q = stats.passes[i + 1];
    ps.oneTwo = ps.result === 'ok' && !!q && q.from === ps.to && q.to === ps.from && q.result === 'ok' && !!q.line
      && q.line[3] - ps.t <= OB.oneTwoT + MV.distEps;
    if (ps.oneTwo) stats.oneTwo++;
  });

  // Dobieg do podglądu: zawodnicy hamują, piłka toczy się albo zostaje przy nodze.
  if (record) {
    const tail = Math.round(DU.tailT / DT);
    const opt = { speed: 'jog', face: 'run', stop: true };
    for (let i = 1; i <= tail; i++) {
      for (const p of ALL) stepMotion(p.st, null, DT, p.par, opt, p.st);
      t += DT;
      if (ctl && outcome !== 'faul') {
        const a = headOf(ctl.st);
        ball.x = ctl.st.x + Math.cos(a) * DU.footR; ball.y = ctl.st.y + Math.sin(a) * DU.footR; ball.z = 0;
      } else if (!ctl && flight.path && outcome !== 'aut') {
        const p = pathAt(flight.path, t - flight.t0, pA);
        ball.x = p.x; ball.y = p.y; ball.z = p.z;
      }
      recordFrame(t);
    }
  }
  return { frames, ball: ballFrames, events, passes: passLines, outcome, stats };
}
