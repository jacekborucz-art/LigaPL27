// Prototyp pełnego meczu 2D (etap 1, docs/plan-prototyp-mecz.md) z regułami zespołu AI (docs/zespol-ai-2d.md,
// gałąź wip-mecz-2, rozdz. 10 MUST, taktyka średnia). 22 zawodników w formacji, piłka, rozpoczęcie, posiadanie, stany
// drużyny (ATAK, OBRONA, PO_STRACIE, PO_ODBIORZE, WOLNA), ustawienie z linii obrony L i przesunięcia bocznego, pressing
// z wyzwalaczami, wybór akcji z piłką (strzał A-D, podania bezpieczne, do przodu, prostopadłe, długie, prowadzenie,
// pojedynek, dośrodkowanie), spalony z błędem oceny, stałe fragmenty w wersji prostej (aut, od bramki, rożny, wolny).
// Mur przy rzucie wolnym i rzut karny (setpieces.js, docs/plan-mecz-mur-karne-taktyki.md); bez kartek i zmian.
//
// Składane z istniejących klocków (bez zmian w nich): ruch M1 (motion.js), piłka M2/M3 (ball.js), pojedynek M2
// (duel.js: tackleChance, foulChance, dribbleChance), podanie, przechwyt i przyjęcie M3 (pass.js), bramkarz i bramka M4
// (keeper.js resolveShot, goal.js), strzał (shots.js scatterShot). Ruch wyłącznie stepMotion, piłka z torów ballPath.
// Układ symulacji: gospodarze zawsze atakują w prawo (x = 105); w zapisie druga połowa jest odbita (zmiana stron).
// Losowanie tylko z generatorów z ziarna (strumienie obszarów): ten sam mecz dla tego samego ziarna. Wynik wyłącznie z przebiegu
// (zasada 9): nie ma tu żadnej „szansy na gola” ani sterowania wynikiem. Liczby [SZAC] w ACT.match2d (config.js).

import { ACT } from '../actions/config.js';
import { PITCH, slotToMeters, threatAt } from '../actions/pitch.js';
import { Rng, hashString } from '../../core/rng.js';
import { moveParams, createState, stepMotion, levelSpeed, wrapAngle, timeToReachFrom } from '../actions/motion.js';
import { ballParams, ballPath, pathAt } from '../actions/ball.js';
import { duelAttr, duelScore, tackleChance, foulChance, dribbleChance, DW } from '../actions/duel.js';
import {
  evalPass, scatterKick, pressureOn, kickPath, earliestReach, readDelay, controlChance, interceptChance, backOf, spacePoint,
  planKick,
} from '../actions/pass.js';
import { quickTime } from '../actions/offball.js';
import { goalOf, inBox } from '../actions/goal.js';
import { keeperParams, resolveShot } from '../actions/keeper.js';
import { planShot, scatterShot } from '../actions/shots.js';
import { formationById } from '../../data/formations.js';
import { wallSize, wallSpots, wallBlock, bodyBlock, jumpHeight, penTaker, penaltyPlan } from './setpieces.js';
import { fkClock, fkInZone, fkPlan, fkOptions, lieBlock } from './freekick.js';
import { pathTimeAtDist } from '../actions/ball.js';
import { viewRange, inView, scanChance, reactLag, memSee, memRead, tauOf, softPick, approachOf, openFace } from './flow.js';
import { headReach, aerialDuel, goalSide, gkCrossGo, gkCrossErr, gkCatchP, gkStaySpot } from './aerial.js';

const PS = ACT.pass;
const DU = ACT.duel;
const MV = ACT.move;
const OB = ACT.offball;
const KP = ACT.keeper;
const DT = ACT.step;
const GX = PITCH.length;
const GW = PITCH.width;
const GY = GW / 2;
const DEG = Math.PI / 180;

const sig = (v) => 1 / (1 + Math.exp(-v));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const r2 = (v) => Math.round(v * 100) / 100;
const speedOf = (st) => hyp(st.vx, st.vy);
const headOf = (st) => (speedOf(st) > MV.vStill ? Math.atan2(st.vy, st.vx) : st.face);
const WING = new Set(['BP', 'SN']);
const FULLB = new Set(['BO', 'WB']);
export const STATES = ['ATAK', 'OBRONA', 'PO_STRACIE', 'PO_ODBIORZE', 'WOLNA'];

/** Minuta meczu (tekst) z czasu symulacji t i początku drugiej połowy h2. */
function minuteOf(t, h2, halfT) {
  if (t < h2) { const m = Math.floor(t / 60) + 1; return m > 45 ? `45+${m - 45}` : `${m}`; }
  const m = 45 + Math.floor((t - h2) / 60) + 1;
  return m > 90 ? `90+${m - 90}` : `${m}`;
}

/**
 * Rodzaj radości po golu (cieszynki, ACT.match2d.ce): s = { own gol samobójczy, diff różnica bramek drużyny strzelca po
 * golu, minute minuta meczu, goals gole strzelca w meczu (z tym), first pierwszy gol meczu, fav drużyna strzelca to wielki
 * faworyt, derby }. Zwraca 'wielka', 'pierwsza', 'pelna', 'cicha', 'brak' albo 'pospiech'.
 */
export function celebrationKind(s, CE = ACT.match2d.ce) {
  const d = s.diff; const m = s.minute;
  if ((d === -1 && m >= CE.hurry[0]) || (d === -2 && m >= CE.hurry[1] && m < CE.hurry[2])) return 'pospiech';
  if (d <= -CE.none || (d <= -2 && m >= CE.hurry[2])) return 'brak';
  let k = 'pelna';
  if ((d === 0 || d === 1) && (m >= CE.late || s.derby)) k = 'wielka';
  else if (s.goals === 3) k = 'wielka';
  else if (d >= CE.quiet || (d >= CE.favLead && s.fav)) k = 'cicha';
  else if (s.first) k = m >= CE.firstStrong ? 'wielka' : 'pierwsza';
  if (s.own) k = k === 'wielka' || k === 'pierwsza' ? 'pelna' : k === 'cicha' ? 'brak' : 'cicha';
  return k;
}

/**
 * Pięć miejsc radości strzelca przy atakowanej bramce w układzie drużyny atakującej w prawo (x = 105); sN strona boiska
 * strzelca (1 górna, -1 dolna). Kolejność jak wagi ACT.match2d.ce.spotW: narożnik po stronie strzelca, dalszy narożnik,
 * pod trybuną farY m od środka bramki po stronie strzelca, obok bliższego słupka, obok dalszego słupka.
 */
export function celebrationSpots(sN, CE = ACT.match2d.ce) {
  const GXs = PITCH.length; const GYs = PITCH.width / 2;
  return [[GXs - CE.cornerIn, GYs + sN * (GYs - CE.cornerIn)], [GXs - CE.cornerIn, GYs - sN * (GYs - CE.cornerIn)],
    [GXs - CE.lineIn, GYs + sN * CE.farY], [GXs - CE.lineIn, GYs + sN * CE.postY], [GXs - CE.lineIn, GYs - sN * CE.postY]];
}

/**
 * Mecz 2D. home, away: { name, formation (id z formations.js), players: 11 opisów { id?, name, attr, cond? } w kolejności
 * slotów formacji (slot 0 = bramkarz) }. seed: ziarno. Zwraca { score, stats, events, meta, rec } (rec: zapis klatek
 * co krok do podglądu, patrz viewer.js).
 */
export function playMatch({ home, away, seed = 1, record = true, ctx = {} } = {}) {
  const C = ACT.match2d;
  const SEED = Number.isFinite(seed) || typeof seed === 'string' ? seed : 1;
  const rng = new Rng(SEED);
  // Strumienie losowe (C.strumienie, tylko przy przepływie): osobny generator na obszar meczu, każdy z ziarna i nazwy
  // obszaru (hashString „ziarno|nazwa”), więc nowe losowanie w jednym obszarze nie przesuwa liczb w pozostałych. Bez
  // strumieni wszystkie nazwy to jeden generator rng (kolejność losowań jak dotąd, bit w bit). Ustawienie meczu nie losuje.
  const STRM = C.flow && C.strumienie;
  const stream = (name) => (STRM ? new Rng(hashString(`${SEED}|${name}`)) : rng);
  const rDec = stream('decyzje'); // wybór akcji z piłką i bez, ocena podań i spalonego, rytm decyzji
  const rRuch = stream('ruch'); // szum ustawienia, wsparcie, opóźnienie odczytu podania przez obrońców, ruch w przerwach
  const rPoj = stream('pojedynki'); // odbiór, zwód, faule, kartki, przywilej korzyści, spalone (sędzia asystent)
  const rWyk = stream('wykonanie'); // rozrzut podań i strzałów, cel strzału i dośrodkowania, bloki, przyjęcie, przechwyt
  const rBr = stream('bramkarz'); // obrona strzału (keeper.js), odbicie na rożny, chwyt dośrodkowania, wyjście przy rożnym
  const rSt = stream('stale'); // rzuty rożne, wolne, karne, auty
  const rCel = stream('cieszynki'); // radość po golu
  // Fazy meczu 2D (wyłączniki ACT.match2d, tylko przy przepływie decyzji): kartki (cards). Kontekst meczu ctx jak w pełnym
  // silniku (core.js): refStrict surowość sędziego (średnio 1).
  // Faule poza odbiorem (fouls) zmieniają też część liczb kartek i atutu boiska (C.fo.cd, C.fo.hm): więcej fauli przy tej
  // samej szansie kartki dałoby za dużo kartek i za dużo rzutów wolnych dla gospodarzy.
  const FOULS = C.flow && C.fouls;
  const CD = FOULS ? { ...C.cd, ...C.fo.cd } : C.cd; const CARDS = C.flow && C.cards;
  const REF = clamp(Number.isFinite(ctx?.refStrict) ? ctx.refStrict : 1, 0.5, 1.6);
  // Atut boiska (home): siła kibiców HC = pierwiastek z frekwencji (ctx.attendance, domyślnie 0,8), 0 na neutralnym boisku.
  const HM = FOULS ? { ...C.hm, ...C.fo.hm } : C.hm; const HOMEADV = C.flow && C.home;
  const HC = HOMEADV && !ctx?.neutral ? Math.sqrt(clamp(Number.isFinite(ctx?.attendance) ? ctx.attendance : 0.8, 0, 1)) : 0;
  /** Mnożnik sędziego dla drużyny strony side (gospodarze 0): 1 -+ k x HC (goście częściej). */
  const homeRef = (side, k) => (HOMEADV ? 1 + (side ? 1 : -1) * k * HC : 1);
  // Faule poza odbiorem (fouls): taktyczny, główkowy, trzymanie, spóźnione wejście po stracie.
  const FO = C.fo;
  // Rożne (setp: wybicia na rożny), spalone (offs: sędzia asystent, pułapka ofsajdowa) i długość bloku w ataku (blk).
  const SP = C.sp; const SETP = C.flow && C.setp; const BLK = C.flow && C.blk;
  const OF = C.of; const OFFS = C.flow && C.offs; // spalone: sędzia asystent i pułapka ofsajdowa
  const GC = C.gc; const GKC = C.flow && C.gkc; // bramkarz przy rożnym
  const GL = C.gl; const GLOWA = C.flow && C.glowa; // gra w powietrzu: pojedynek główkowy, bramkarz przy dośrodkowaniu (aerial.js)
  const CE = C.ce; const CEL = C.flow && C.cieszynki; // radość po golu (cieszynki)
  const WO = C.wo; const FKP = C.flow && C.wolne; // ustawienie przy rzucie wolnym blisko bramki (freekick.js)
  const BODY = C.flow && C.bodyBlock; // blok strzału z ustawienia ciała (krok 3, setpieces.js bodyBlock)
  const bp = ballParams({});
  const T0 = makeTeam(home, 0, 1);
  const T1 = makeTeam(away, 1, -1);
  const TEAMS = [T0, T1];
  const ALL = [...T0.players, ...T1.players];
  const other = (T) => (T === T0 ? T1 : T0);
  const H2 = C.halfT + C.addT;
  const END = 2 * H2;

  function makeTeam(desc, side, dir) {
    const d = desc ?? {};
    const f = formationById(d.formation);
    const T = {
      side, dir, name: d.name ?? (side ? 'Goście' : 'Gospodarze'), formation: f.id, players: [], gk: null,
      goal: goalOf(dir > 0 ? 'right' : 'left'), own: goalOf(dir > 0 ? 'left' : 'right'),
      state: 'OBRONA', stateT: 0, attW: 0, lossAx: 50, cpBroken: false, L: 30, lineOpp: 52.5, lastSwitch: -99, lastGkPass: -99,
      score: 0,
      st: { goals: 0, shots: 0, onTarget: 0, saves: 0, fouls: 0, corners: 0, throwIns: 0, goalKicks: 0, freeKicks: 0,
        offsides: 0, passes: 0, passesOk: 0, longPasses: 0, crosses: 0, through: 0, intercepts: 0, tackles: 0,
        tacklesWon: 0, possT: 0, headers: 0, blocked: 0, presses: 0, walls: 0, fkShots: 0, wallBlocked: 0, penalties: 0, penGoals: 0,
        spGoals: 0 },
      spT: -99,
      // Taktyka (instrukcje gry: line, pressing, tempo, passing; width tylko w meczu 2D): liczby ACT.match2d z nadpisaniami
      // z ACT.match2d.tac dla wybranych opcji; brak albo nieznana opcja = wartość średnia (bez nadpisań).
      tactics: {}, k: { ...C },
    };
    for (const [key, opts] of Object.entries(C.tac)) {
      const v = d.tactics?.[key];
      if (v !== undefined && Object.hasOwn(opts, v)) { T.tactics[key] = v; Object.assign(T.k, opts[v]); }
    }
    // Atut boiska: gospodarze grają odważniej (hInt 0,4 + 0,6 HC: chętniej strzał i podanie do przodu), linia obrony wyżej
    // o HM.line x hInt m.
    T.hInt = HOMEADV && side === 0 && HC > 0 ? 0.4 + 0.6 * HC : 0;
    if (T.hInt > 0) {
      const up = HM.line * T.hInt; const hi = (v) => [v[0] - up, v[1] + up, v[2] + up];
      T.k.lineDef = hi(T.k.lineDef); T.k.lineDefOwn = hi(T.k.lineDefOwn); T.k.lineAtt = hi(T.k.lineAtt);
    }
    const pl = Array.isArray(d.players) ? d.players : [];
    f.slots.forEach((slot, i) => {
      const pd = pl[i] ?? {};
      let attr = pd.attr ?? {};
      // Atut boiska: doping i obce boisko, opanowanie i decyzje gospodarzy wyżej, gości niżej (kopia atrybutów).
      if (HOMEADV && HC > 0) {
        const dv = (side ? -1 : 1) * Math.min(HM.mentalMax, HM.mental * HC / 2);
        attr = { ...attr };
        for (const k of HM.attrs) if (Number.isFinite(attr[k])) attr[k] += dv;
      }
      const cond = Number.isFinite(pd.cond) ? pd.cond : MV.condMax;
      const gk = slot.pos === 'BR';
      const dom = slotToMeters(slot);
      const p = {
        id: `${side ? 'g' : 'd'}${i + 1}`, num: i + 1, name: pd.name ?? `${slot.pos} ${i + 1}`, pos: slot.pos, gk, attr, foot: pd.foot ?? 'P',
        cond, par: moveParams(attr, { cond, gk }), kp: gk ? keeperParams({ attr, cond }) : null, team: T, dom,
        st: createState(0, 0, 0), tgt: { x: 0, y: 0 }, des: { x: 0, y: 0, run: false }, markQ: null, tgtT: -9,
        supA: 0, supY: 0, supNext: 0, showUntil: -1, supForce: false, nzA: 0, nzY: 0, nzTA: 0, nzTY: 0, nzNext: 0, opts: { speed: 'jog', face: 'run', stop: true },
        facePt: { x: 0, y: 0 }, chase: { t: Infinity, x: 0, y: 0, z: 0 }, chaseNext: 0, readUntil: -1, lagUntil: -1,
        role: '', pressStart: -1, pressRest: -1, runUntil: -1, runAx: 0, runAy: 0, lastShot: -99, dive: null,
      };
      p.label = `${p.name} (${p.num})`;
      // Atut boiska: podróż gości, zmęczenie chwilowe narasta szybciej (niezależnie od kibiców).
      if (HOMEADV && side === 1 && !ctx?.neutral) p.par = { ...p.par, effGain: p.par.effGain * (1 + HM.travel) };
      T.players.push(p);
      if (gk) T.gk = p;
    });
    if (!T.gk) { T.gk = T.players[0]; T.gk.gk = true; T.gk.kp = keeperParams({ attr: T.gk.attr, cond: T.gk.cond }); }
    T.hasDP = T.players.some((q) => q.pos === 'DP'); // przepływ: ŚP przed defensywnym pomocnikiem (FL.spUp)
    T.roster = T.players.slice(); // pełny skład (zawodnik wykluczony schodzi z T.players, zostaje w zapisie)
    if (CARDS) { T.st.yellow = 0; T.st.red = 0; }
    // Gra w powietrzu: pojedynki główkowe w polach karnych (obie drużyny liczą każdy), wygrane, wyjścia bramkarza do
    // dośrodkowania i przejęte przez niego dośrodkowania (złapane albo wypiąstkowane).
    if (GLOWA) { T.st.aerDuels = 0; T.st.aerWon = 0; T.st.gkOut = 0; T.st.gkClaims = 0; }
    return T;
  }

  // Układ drużyny <-> układ boiska (odbicie dla drużyny atakującej w lewo).
  const fx = (T, x) => (T.dir > 0 ? x : GX - x);
  const fy = (T, y) => (T.dir > 0 ? y : GW - y);
  const outfield = (T) => T.players.filter((p) => !p.gk);

  // ---- Stan meczu ----
  const ball = { x: GX / 2, y: GY, z: 0, vx: 0, vy: 0 };
  let ctl = null; let ctlSince = 0; let carryFrom = 0;
  let lastCtl = null; let lastCtlT = 0; let possTeam = T0;
  const flight = { path: null, t0: 0, pass: null, last: null, exclUntil: -1, why: '', shot: null, recv: null };
  const carry = { t0: 0, T: 0.4, L: 0, sep: 0 };
  let dead = null; let tackleReady = 0; let t = 0; let half = 1;
  const events = [];
  const keyEv = []; // kluczowe zdarzenia do klipów: [t, typ, tekst, team]
  const ev = (type, text, key = false, T = null) => {
    const txt = `${minuteOf(t, H2, C.halfT)}' ${text}`;
    events.push([r2(t), type, txt]);
    if (key) keyEv.push([r2(t), type, txt, T ? T.side : -1]);
  };
  const S = { possSwitch: 0, decisions: { shot: 0, safe: 0, fwd: 0, through: 0, long: 0, carry: 0, drib: 0, cross: 0, clear: 0 } };
  // Przepływ decyzji (wyłącznik C.flow, flow.js): pamięć widzianych zawodników (obserwator x zawodnik), historia stanów
  // histN kroków do opóźnienia reakcji, duchy (widziane położenia) do oceny opcji. Przy wyłączonym nic nie powstaje.
  const FL = C.fl; const NP = ALL.length;
  const MEM = C.flow ? new Float64Array(NP * NP * 5).fill(-1e10) : null;
  const HN = FL.histN; const HIST = C.flow ? new Float64Array(HN * NP * 4) : null;
  let histK = 0; let histC = 0;
  const GH = C.flow ? ALL.map((q) => ({ st: { x: 0, y: 0, vx: 0, vy: 0, face: 0, fatigue: 0 }, par: q.par, attr: q.attr, cond: q.cond, gk: q.gk, pos: q.pos, team: q.team, real: q })) : null;
  if (C.flow) ALL.forEach((p, i) => { p.gi = i; p.fNext = 0; p.fAct = ''; p.fPress = 0; p.fLag = 0; });

  // ---- Zapis klatek (co krok, typowane tablice) ----
  // Radość po golu: sędzia nie kończy połowy w trakcie radości (najdłużej maxT s na połowę), zapas klatek.
  const nSteps = Math.ceil(END / DT) + 2 + (CEL ? Math.ceil(2 * (CE.maxT + 5) / DT) : 0);
  const NF = 4 + ALL.length * 4;
  const buf = record ? new Float32Array(nSteps * NF) : null;
  // Faza klatki do pomiarów (tools/mecz2d-diag.mjs): 0 piłka martwa, 1 posiadanie gospodarzy, 2 gości.
  const phase = record ? new Uint8Array(nSteps) : null;
  let nRec = 0;
  function recordFrame() {
    if (!buf) return;
    phase[nRec] = dead ? 0 : possTeam === T0 ? 1 : 2;
    let o = nRec * NF;
    buf[o++] = t; buf[o++] = ball.x; buf[o++] = ball.y; buf[o++] = ball.z;
    for (const p of ALL) { buf[o++] = p.st.x; buf[o++] = p.st.y; buf[o++] = speedOf(p.st); buf[o++] = p.st.face; }
    nRec++;
  }

  // ---- Pomocnicze ----
  const dist = (p, x, y) => hyp(p.st.x - x, p.st.y - y);
  /** Ostatni (przedostatni licząc bramkarza) zawodnik rywala w układzie drużyny T: linia spalonego (ax). */
  function offLine(T) {
    const O = other(T);
    let a = -1; let b = -1;
    for (const q of O.players) {
      const v = fx(T, q.st.x);
      if (v > a) { b = a; a = v; } else if (v > b) b = v;
    }
    return b;
  }
  /** Presja P (spec 4.1): rywale w 3 m; czasowa: rywal z Dt <= 0,8 s. */
  function pressOf(A) {
    let n = 0; let tmin = Infinity;
    for (const q of other(A.team).players) {
      const d = dist(q, A.st.x, A.st.y);
      if (d <= 3) n++;
      if (d < 12) { const tq = q.par.reaction + quickTime(q, A.st.x, A.st.y, DU.standR); if (tq < tmin) tmin = tq; }
    }
    return { n, tmin };
  }
  function nearestOpp(A) {
    let best = null; let bd = Infinity;
    for (const q of other(A.team).players) { const d = dist(q, A.st.x, A.st.y); if (d < bd) { bd = d; best = q; } }
    return { q: best, d: bd };
  }
  /** Kąt widzenia bramki (stopnie) i odległość od jej środka z punktu (x, y) dla drużyny T. */
  function goalView(T, x, y) {
    const g = T.goal;
    const a0 = Math.atan2(g.y0 - y, (g.x - x) * g.dir); const a1 = Math.atan2(g.y1 - y, (g.x - x) * g.dir);
    const dg = hyp(g.x - x, g.yc - y);
    const front = (g.x - x) * g.dir > 0;
    return { ang: front ? Math.abs(a1 - a0) / DEG : 0, dist: dg };
  }
  const angMul = (a) => (a >= 40 ? 1 : a >= 20 ? 0.7 : a >= 10 ? 0.4 : 0.15);
  /** xG z tabeli spec 4.7 (odległość, centralnie) x mnożnik kąta względem kąta centralnego z tej odległości. */
  function xgOf(T, x, y) {
    const { ang, dist: d } = goalView(T, x, y);
    const tab = C.xgTab;
    let v = tab[tab.length - 1][1];
    if (d <= tab[0][0]) v = tab[0][1];
    else for (let i = 1; i < tab.length; i++) {
      if (d <= tab[i][0]) { const [d0, v0] = tab[i - 1]; const [d1, v1] = tab[i]; v = v0 + (v1 - v0) * (d - d0) / (d1 - d0); break; }
    }
    const cen = 2 * Math.atan(PITCH.goalWidth / 2 / Math.max(d, 0.5)) / DEG;
    return { xg: v * Math.min(1, angMul(ang) / angMul(cen)), ang, dist: d };
  }

  // ---- Prowadzenie piłki (jak M2: odstęp dotknięć i odskok z prędkości i techniki) ----
  function newTouch(tt) {
    const v = speedOf(ctl.st);
    const tq = duelScore(ctl, DW.touch) - MV.attrDef;
    const T = (DU.touch0 + DU.touchV * v) * clamp(1 - DU.touchTec * tq, DU.touchMulMin, DU.touchMulMax);
    let L = (DU.lead0 + DU.leadV2 * v * v) * clamp(1 - DU.leadTec * tq, DU.leadMulMin, DU.leadMulMax);
    const cap = DU.leadCap * v * T / Math.PI;
    if (L > cap) L = cap;
    carry.t0 = tt; carry.T = T; carry.L = L;
  }
  function placeCarried(h) {
    if (carry.T > 0 && (t - carry.t0) / carry.T >= 1) newTouch(t);
    const ph = carry.T > 0 ? (t - carry.t0) / carry.T : 0;
    carry.sep = carry.L * Math.sin(Math.PI * clamp01(ph));
    const a = headOf(ctl.st);
    const nx = clamp(ctl.st.x + Math.cos(a) * (DU.footR + carry.sep), 0, GX);
    const ny = clamp(ctl.st.y + Math.sin(a) * (DU.footR + carry.sep), 0, GW);
    if (h > 0) { ball.vx = (nx - ball.x) / h; ball.vy = (ny - ball.y) / h; }
    ball.x = nx; ball.y = ny; ball.z = 0;
  }

  // ---- Stany drużyny (spec 2.4) ----
  function setState(T, s) { if (T.state !== s) { T.state = s; T.stateT = t; } }
  function gainControl(p, why = '') {
    const T = p.team; const O = other(T);
    // Od kogo przyszło podanie (A1: kara za natychmiastowy zwrot do podającego).
    p.gotFrom = flight.pass && flight.pass.from.team === T ? flight.pass.from : null; p.gotT = t;
    ctl = p; ctlSince = t; carryFrom = t;
    flight.path = null; flight.pass = null; flight.shot = null; flight.recv = null;
    ball.z = 0;
    if (lastCtl && lastCtl.team !== T) {
      O.spT = -99; // stały fragment rywala skończony (przejęcie piłki)
      setState(T, 'PO_ODBIORZE'); setState(O, 'PO_STRACIE');
      O.lossAx = fx(O, ball.x); O.cpBroken = false;
      S.possSwitch++;
      startCounterRuns(T);
    } else {
      if (T.state !== 'PO_ODBIORZE') setState(T, 'ATAK');
      if (O.state !== 'PO_STRACIE') setState(O, 'OBRONA');
    }
    lastCtl = p; lastCtlT = t; possTeam = T;
    newTouch(t);
    // Czas z piłką (spec 4): co najmniej minBall s, dłużej gdy wolny (brak rywala w freeR m).
    const free = nearestOpp(p).d > C.freeR;
    p.next = why === 'restart' ? t : t + T.k.minBall + (free ? T.k.freeExtra : 0) + rDec.next() * C.decideInt;
    p.runUntil = -1; p.carryFree = false;
    for (const q of O.players) q.next = Math.min(q.next ?? 0, t + q.par.reaction);
    // Zespół 2D: partnerzy blisko nowego posiadacza od razu szukają miejsca do podania (ruch po odbiór podania).
    if (C.a2) for (const m of T.players) {
      if (m !== p && !m.gk && dist(m, p.st.x, p.st.y) <= C.showR) m.supNext = Math.min(m.supNext, t + C.showDelay[0] + rRuch.next() * C.showDelay[1]);
    }
  }
  function updateStates() {
    for (const T of TEAMS) {
      if ((T.state === 'PO_STRACIE' || T.state === 'PO_ODBIORZE') && t - T.stateT >= C.transT) {
        setState(T, possTeam === T && (ctl || flight.pass) ? 'ATAK' : 'OBRONA');
      }
    }
    if (!dead && !ctl && !(flight.pass && flight.last && flight.last.team === possTeam) && t - lastCtlT > C.freeT) {
      setState(T0, 'WOLNA'); setState(T1, 'WOLNA');
    }
  }
  const attacking = (T) => T.state === 'ATAK' || T.state === 'PO_ODBIORZE' || (T.state === 'WOLNA' && possTeam === T);

  /** Kontra (spec 5.2): NAP i SN sprintują w wolne pole do ax = piłka + 25 (najwyżej 100). */
  function startCounterRuns(T) {
    const bx = fx(T, ball.x);
    if (bx < 30 || bx > 75) return;
    for (const p of T.players) {
      if (p.pos !== 'NAP' && p.pos !== 'SN') continue;
      p.runUntil = t + C.runT + 1;
      p.runAx = Math.min(100, bx + C.ctrRun);
      p.runAy = clamp(fy(T, p.st.y) + (GY - fy(T, p.st.y)) * 0.3, C.ayMin + 4, C.ayMax - 4);
    }
  }

  // ---- Linia obrony L (spec 2.1-2.2) ----
  function updateLine(T) {
    const bx = fx(T, ball.x);
    let tgt; const K = T.k;
    if (attacking(T)) tgt = clamp(bx - K.lineAtt[0], K.lineAtt[1], K.lineAtt[2]);
    else if (bx > GX / 2) tgt = clamp(bx - K.lineDef[0], K.lineDef[1], K.lineDef[2]);
    else tgt = clamp(bx - K.lineDefOwn[0], K.lineDefOwn[1], K.lineDefOwn[2]);
    // Linia nigdy przed piłką (strona bramki, prog.): L <= max(piłka - lineBehind, lineFloor); cofanie szybciej.
    // Pułapka ofsajdowa (offs): posiadacz rywala pod naciskiem albo podanie rywala do tyłu, linia wychodzi wyżej.
    let vUp = C.lineV;
    if (OFFS && !attacking(T) && bx >= OF.trapAx) {
      const O = other(T);
      const back = flight.pass && flight.pass.from.team === O && fx(O, flight.path.xEnd) < fx(O, flight.pass.from.st.x) - 2;
      if (back || (OF.trapPress && ctl && ctl.team === O && pressOf(ctl).n >= 1)) { tgt += OF.trapUp; vUp = OF.trapV; }
    }
    if (!attacking(T)) tgt = Math.min(tgt, Math.max(bx - C.lineBehind, C.lineFloor));
    T.L += clamp(tgt - T.L, -C.lineVBack * C.decideInt, vUp * C.decideInt);
    T.lineOpp = offLine(T);
  }

  // ---- Cel zawodnika bez piłki (spec 1, 2) w układzie drużyny; zapis w out (układ boiska) ----
  const tmpT = { x: 0, y: 0 };
  let shapeRun = false; // ostatni shapeTarget to bieg za linię albo w kontrze (sprint)
  /**
   * Cel bez piłki (A2, wzorzec docs/fm2005-pozycjonowanie.md rozdz. 3 i 9, własna implementacja): punkt kotwicy roli
   * dla punktu odniesienia piłki (przewidywany: koniec toru podania, wygładzony w czasie, refTau) w fazie bez piłki
   * i z piłką, fazy mieszane płynnie (attW narasta w phaseT s po zmianie posiadania), potem poprawki: krycie
   * przydzielonego rywala (obrona), wyjście do podania w wolne miejsce (atak, supportOffset), wolnozmienny błąd
   * pozycji malejący z UST (posNoise). Wynik w układzie boiska.
   */
  function shapeTarget(p) {
    const T = p.team;
    shapeRun = p.runUntil > t;
    if (shapeRun) return toWorld(T, p.runAx, p.runAy);
    if (!C.a2) { T.refA = fx(T, ball.x); T.refY = fy(T, ball.y); T.attW = attacking(T) ? 1 : 0; } // jak przed A2: stan bieżący
    const w = T.attW;
    let a = 0; let y = 0;
    if (w < 1) { defShape(p); a = (1 - w) * shA; y = (1 - w) * shY; }
    if (w > 0) { attShape(p); a += w * shA; y += w * shY; }
    // Obrońcy bez piłki trzymają wspólną linię (FM2005 rozdz. 3 p. 3): błąd głębokości tylko w fazie z piłką.
    a += (p.pos === 'ŚO' || FULLB.has(p.pos) ? w : 1) * p.nzA; y += p.nzY;
    a = clamp(a, 2, GX - 2); y = clamp(y, C.ayMin, C.ayMax);
    return toWorld(T, a, y);
  }
  let shA = 0; let shY = 0;
  /** Kotwica bez piłki (spec 1, 2) w układzie drużyny: wynik w shA, shY. */
  function defShape(p) {
    const T = p.team; const pos = p.pos; const d = p.dom;
    const bx = T.refA; const by = T.refY;
    const L = T.L;
    const ballSide = (by < GY) === (d.ay < GY);
    const up = C.defUp[pos] ?? 16;
    let a = L + up;
    // B1: NAP na L + defUp.NAP (nie L + 28 jak OP), żeby obaj nie stali w jednym punkcie.
    if (pos === 'NAP') a = Math.min(L + C.defLen, Math.max(L + C.defUp.NAP, C.napMin));
    if (FULLB.has(pos) && !ballSide) a = L - 2;
    if (a > L + C.defLen) a = L + C.defLen;
    const k = WING.has(pos) ? C.kWing.def[ballSide ? 0 : 1] : (C.kSide[pos] ?? [0.4, 0.3])[0];
    let y = GY + (d.ay - GY) * T.k.defNarrow + k * (by - GY);
    // Krycie strefowe: rywal przydzielony w assignMarks (jeden kryjący na rywala), 2 m od niego od strony bramki.
    if (markOff) { p.zA = a; p.zY = y; } else {
      const mk = markTarget(p);
      if (mk) { a = mk[0]; y = mk[1]; }
    }
    shA = a; shY = y;
  }
  /** Kotwica z piłką (spec 1.3-1.9) w układzie drużyny plus wyjście do podania: wynik w shA, shY. */
  function attShape(p) {
    const T = p.team; const pos = p.pos; const d = p.dom;
    const bx = T.refA; const by = T.refY;
    const L = T.L;
    const ballSide = (by < GY) === (d.ay < GY);
    let a; let y;
    const line = Math.max(T.lineOpp, bx, GX / 2);
    const wingBall = (by <= C.wingAy || by >= GW - C.wingAy) && bx >= C.runInAx;
    switch (pos) {
      case 'ŚO': a = Math.min(L, 52); break;
      case 'BO': case 'WB': a = ballSide && bx > 40 ? Math.min(bx - 8, pos === 'WB' ? 78 : 55) : L; break;
      case 'DP': a = bx >= 40 ? bx - 12 : L + 16; if (bx >= 52) a = Math.min(a, bx - 8); break;
      case 'ŚP': a = clamp(bx - 2 + (d.ax - 50) * 0.3, L + (C.flow && T.hasDP ? FL.spUp : 12), L + 40);
        // Blok w ataku (blk): wyżej ustawiony ŚP zostaje między liniami rywala, najmniej spFloor m przed własną linią obrony
        // (nie cofa się po piłkę do obrońców), najwyżej gap m pod linią spalonego.
        if (BLK && p === T.boxMid) a = Math.max(a, Math.min(L + C.bk.spFloor, line - C.bk.gap));
        break;
      // Zespół 2D: OP między liniami, najwyżej opGap m pod linią spalonego (nie w punkcie NAP przy wysokiej linii L).
      case 'OP': a = Math.min(Math.max(L + 18, line - 8), line - C.opGap); break;
      case 'BP': case 'SN': a = Math.min(line - 1, Math.max(L + (pos === 'SN' ? 40 : 30), bx + (pos === 'SN' ? 10 : 2))); break;
      // Zespół 2D: napastnik na ramieniu ostatniego obrońcy, napLine m pod linią spalonego (było 1 m).
      case 'NAP': a = line - C.napLine; break;
      default: a = L + 20;
    }
    const k = WING.has(pos) ? C.kWing.att[ballSide ? 0 : 1] : (C.kSide[pos] ?? [0.4, 0.3])[1];
    y = GY + (d.ay - GY) * T.k.attSpread + k * (by - GY);
    if (WING.has(pos) && !ballSide) y = d.ay < GY ? T.k.wingWide[0] : T.k.wingWide[1];
    if (FULLB.has(pos) && ballSide && bx > 40) y = d.ay < GY ? T.k.fbWide : GW - T.k.fbWide;
    let box = false;
    // Wbiegi w pole karne przy piłce na skrzydle (spec 1.6-1.9, 4.6): NAP, SN, OP i ŚP o wyższym ustawieniu.
    if (wingBall && p !== ctl && (pos === 'NAP' || pos === 'SN' || pos === 'OP' || (pos === 'ŚP' && p === T.boxMid))) {
      const s2 = C.boxAtt[p.boxIdx ?? 0];
      a = s2[0]; y = s2[1] + (by > GY ? 1 : -1) * 1.5; box = true;
    }
    if (a > L + C.attLen) a = L + C.attLen;
    if (!(wingBall && a > line)) a = Math.min(a, line - 0.5);
    // A2: wyjście do podania (spec 1.6-1.7: oferuje się w wolnym miejscu z czystą linią podania).
    if (C.a2 && !box && attacking(T) && p !== ctl && SUPPORT.has(pos)) {
      if (t >= p.supNext) supportOffset(p, a, y, line);
      a += p.supA; y += p.supY;
      if (!(wingBall && a > line)) a = Math.min(a, line - 0.5);
    }
    shA = a; shY = y;
  }
  /**
   * A2: wyjście do podania (pomysł find_best_space z FM2005, docs/fm2005-pozycjonowanie.md rozdz. 6; własna punktacja).
   * Co supInt s (faza przesunięta losowo dla każdego) zawodnik ocenia punkty wokół kotwicy (pierścienie supR m, 8
   * kierunków): wolne miejsce (najbliższy rywal, do 10 m), czysta linia podania od piłki (rywal najbliżej toru, do 5 m),
   * postęp do przodu, odległość od piłki supLen m, bez spalonego; kara za odejście od kotwicy i za partnera bliżej
   * niż 6 m; obecne przesunięcie z premią supKeep (bez skakania między podobnymi punktami). Wynik: przesunięcie
   * względem kotwicy (cel płynie z kotwicą).
   */
  const SUPPORT = new Set(['DP', 'ŚP', 'OP', 'BP', 'SN', 'NAP', 'BO', 'WB']);
  const MIDS = new Set(['DP', 'ŚP', 'OP']);
  const RING = [];
  for (const r of C.supR) for (let k = 0; k < (r ? 8 : 1); k++) RING.push([r * Math.cos(k * Math.PI / 4), r * Math.sin(k * Math.PI / 4)]);
  function supportOffset(p, a0, y0, line) {
    const T = p.team; const O = other(T);
    p.supNext = t + C.supInt * (0.8 + 0.4 * rRuch.next());
    const ha = T.refA; const hy = T.refY;
    let best = -Infinity; let bA = 0; let bY = 0;
    // Zespół 2D: pomocnicy oferują się między liniami, ostatnią linię zajmują napastnicy i skrzydłowi.
    const top = MIDS.has(p.pos) ? line - C.supMidGap : line - 0.5;
    for (const [da, dy] of RING) {
      const a = a0 + da; const y = y0 + dy;
      if (a < 2 || a > GX - 2 || y < C.ayMin || y > C.ayMax || a > top) continue;
      // Zespół 2D: NAP trzyma ostatnią linię (cofa się najwyżej napBack m), miejsce za nim należy do OP i pomocników.
      if (p.pos === 'NAP' && da < -C.napBack) continue;
      const L2 = hyp(a - ha, y - hy);
      if (L2 < C.supLen[0] || L2 > C.supLen[1]) continue;
      let open = 10; let lane = 5;
      for (const q of O.players) {
        if (q.gk) continue;
        const qa = fx(T, q.st.x); const qy = fy(T, q.st.y);
        const dq = hyp(qa - a, qy - y); if (dq < open) open = dq;
        const dl = segDist(ha, hy, a, y, qa, qy); if (dl < lane) lane = dl;
      }
      let crowd = 0;
      for (const m of T.players) {
        if (m === p || m.gk) continue;
        if (hyp(fx(T, m.tgt.x) - a, fy(T, m.tgt.y) - y) < 6) crowd++;
      }
      const sc = C.supW[0] * open / 10 + C.supW[1] * lane / 5 + C.supW[2] * clamp((a - ha) / 20, -0.5, 1)
        - C.supW[3] * hyp(da, dy) / C.supR[2] - C.supW[4] * crowd
        + (Math.abs(da - p.supA) < 1e-6 && Math.abs(dy - p.supY) < 1e-6 ? C.supKeep : 0);
      if (sc > best) { best = sc; bA = da; bY = dy; }
    }
    if (best > -Infinity) {
      // Zespół 2D: ruch po odbiór podania blisko piłki zdecydowany (bieg) i od razu (bez histerezy celu).
      if (hyp(bA - p.supA, bY - p.supY) > C.showMin && dist(p, ball.x, ball.y) <= C.showR) { p.showUntil = t + C.showT; p.supForce = true; }
      p.supA = bA; p.supY = bY;
    }
  }
  /**
   * Punkt odniesienia piłki drużyny (A2): przewidywany (przy podaniu koniec toru, przy przerwie miejsce wznowienia),
   * wygładzony filtrem refTau s, w układzie drużyny; waga fazy z piłką attW narasta lub maleje w phaseT s.
   * Błąd pozycji (posNoise): co ok. noiseT s nowy losowy cel przesunięcia o zasięgu noise x (1 - UST / 25),
   * przesunięcie dochodzi do niego płynnie (bez drgań celu).
   */
  function updateRef(T) {
    let px = ball.x; let py = ball.y;
    if (dead) { px = dead.x; py = dead.y; } else if (flight.path && flight.pass) { px = clamp(flight.path.xEnd, 0, GX); py = clamp(flight.path.yEnd, 0, GW); }
    if (!C.a2) {
      // A2 wyłączone (stan po B1-B3): piłka bez przewidywania i wygładzania, faza przełączana od razu, bez błędu pozycji.
      T.refA = fx(T, ball.x); T.refY = fy(T, ball.y); T.attW = attacking(T) ? 1 : 0;
      return;
    }
    const ra = fx(T, px); const ry = fy(T, py);
    const k = Math.min(1, DT / C.refTau);
    if (T.refA === undefined) { T.refA = ra; T.refY = ry; } else { T.refA += (ra - T.refA) * k; T.refY += (ry - T.refY) * k; }
    const wt = attacking(T) ? 1 : 0;
    T.attW += clamp(wt - T.attW, -DT / C.phaseT, DT / C.phaseT);
    for (const p of T.players) {
      if (t >= p.nzNext) {
        p.nzNext = t + C.noiseT * (0.5 + rRuch.next());
        const amp = C.noise * clamp(1 - duelAttr(p, 'UST') / 25, 0.2, 1);
        p.nzTA = (rRuch.next() * 2 - 1) * amp; p.nzTY = (rRuch.next() * 2 - 1) * amp;
      }
      const kn = Math.min(1, DT / C.noiseT);
      p.nzA += (p.nzTA - p.nzA) * kn; p.nzY += (p.nzTY - p.nzY) * kn;
    }
  }
  /**
   * Separacja partnerów (spec 1.1 p. 3, B1) na celach wyliczonych przed histerezą w setTarget: dwa cele bliżej niż
   * sepMin m rozsuwane symetrycznie do sepMin (sepIter przejść), więc dwóch zawodników nie dostaje tego samego punktu;
   * cel nie zależy od chwilowej pozycji partnera (bez drgań celu, A3). Cele biegów za linię bez zmian.
   */
  const desBuf = [[], []];
  function sepTargets(list) {
    for (let it = 0; it < C.sepIter; it++) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i].des;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j].des;
          const dx = b.x - a.x; const dy = b.y - a.y; let d = hyp(dx, dy);
          if (d >= C.sepMin) continue;
          let ux = dx; let uy = dy;
          if (d < 1e-6) { ux = 0; uy = 1; d = 1; } // ten sam punkt: rozsunięcie w poprzek
          const k = (C.sepMin - hyp(dx, dy)) / 2 / d;
          const ka = a.run ? 0 : b.run ? 2 * k : k; const kb = b.run ? 0 : a.run ? 2 * k : k;
          a.x -= ux * ka; a.y -= uy * ka; b.x += ux * kb; b.y += uy * kb;
        }
      }
    }
  }
  function toWorld(T, a, y) { tmpT.x = fx(T, a); tmpT.y = fy(T, y); return tmpT; }
  /** Krycie: rywal najbliżej punktu strefy (a, y) w promieniu 10 m: punkt 2 m od niego w stronę własnej bramki. */
  function markTarget(p) {
    const q = p.markQ;
    if (!q || q === ctl) return null;
    const T = p.team;
    const qs = C.flow ? seenSt(p, q) : q.st; // przepływ: kryjący widzi rywala z opóźnieniem reakcji (albo z pamięci)
    const best = [fx(T, qs.x), fy(T, qs.y)];
    const ga = -best[0]; const gy = GY - best[1]; const n = hyp(ga, gy) || 1;
    return [best[0] + ga / n * 2, best[1] + gy / n * 2];
  }
  /**
   * B1: przydział krycia całą drużyną naraz (pomysł z docs/fm2005-pozycjonowanie.md rozdz. 4 i 9 p. 5): para
   * zawodnik-rywal w promieniu (DP 8 m, inni 7 m) od punktu strefy zawodnika, koszt = odległość, obecny rywal tańszy
   * o markKeep m (pamięć wyboru); zachłannie od najtańszej pary, każdy rywal i każdy zawodnik najwyżej raz.
   */
  let markOff = false;
  const markPairs = [];
  function assignMarks(T) {
    for (const p of T.players) { p.markPrev = p.markQ ?? null; p.markQ = null; }
    if (attacking(T)) return;
    const O = other(T);
    markOff = true; markPairs.length = 0;
    for (const p of T.players) {
      if (p.gk || p === ctl || p.role) continue;
      shapeTarget(p);
      if (p.runUntil > t) continue;
      const R = p.pos === 'DP' ? 8 : 7;
      for (const q of O.players) {
        if (q.gk || q === ctl) continue;
        const d = hyp(fx(T, q.st.x) - p.zA, fy(T, q.st.y) - p.zY);
        if (d < R) markPairs.push([d - (q === p.markPrev ? C.markKeep : 0), p, q]);
      }
    }
    markOff = false;
    markPairs.sort((u, v) => u[0] - v[0] || u[1].idx - v[1].idx || u[2].idx - v[2].idx);
    const taken = new Set();
    for (const [, p, q] of markPairs) { if (p.markQ || taken.has(q)) continue; p.markQ = q; taken.add(q); }
  }

  /** Bramkarz (spec 1.2) w układzie drużyny. */
  function keeperTarget(p) {
    const T = p.team; const bx = fx(T, ball.x); const by = fy(T, ball.y);
    let a; let y;
    if (attacking(T)) {
      let n = 0;
      for (const q of other(T).players) if (fx(T, q.st.x) < 30) n++;
      a = n >= 2 ? C.gkOwn[1] : C.gkOwn[0]; y = GY;
    } else {
      const dg = hyp(bx, by - GY);
      if (dg > C.gkNear) { a = C.gkAx; y = GY + C.gkAyK * (by - GY); } else {
        // W 30 m spec 1.2 (prostą piłka-środek bramki). Próba z keeperSpot (M4) dała więcej goli z bliska (dziennik).
        const g = C.gkD;
        const dd = clamp(g[0] + g[1] * (dg - g[2]), g[3], g[4]);
        a = dd * bx / Math.max(dg, 0.1); y = GY + dd * (by - GY) / Math.max(dg, 0.1);
        y = clamp(y, GY - PITCH.goalWidth / 2 + 0.5, GY + PITCH.goalWidth / 2 - 0.5);
        a = Math.max(0.5, a);
      }
    }
    return toWorld(T, a, y);
  }

  /**
   * Strefa piłki drużyny T (A3): komórka zoneW x zoneH m punktu odniesienia piłki (przy podaniu miejsce końca toru,
   * jak przewidywana piłka w FM2005, docs/fm2005-pozycjonowanie.md rozdz. 2) z histerezą zoneHys m i faza (z piłką albo
   * bez). Liczona raz na krok; klucz zmienia się tylko po wyraźnym wejściu piłki w inną komórkę albo zmianie fazy.
   */
  function updateZone(T) {
    const px = flight.path && flight.pass ? clamp(flight.path.xEnd, 0, GX) : ball.x;
    const py = flight.path && flight.pass ? clamp(flight.path.yEnd, 0, GW) : ball.y;
    const zx = Math.floor(px / C.zoneW); const zy = Math.floor(py / C.zoneH);
    if (T.zx === undefined || zx !== T.zx || zy !== T.zy) {
      // Histereza: nowa komórka dopiero, gdy piłka jest w niej głębiej niż zoneHys m od granicy ze starą.
      const inX = T.zx === undefined || zx === T.zx || (zx > T.zx ? px - zx * C.zoneW : (zx + 1) * C.zoneW - px) > C.zoneHys;
      const inY = T.zy === undefined || zy === T.zy || (zy > T.zy ? py - zy * C.zoneH : (zy + 1) * C.zoneH - py) > C.zoneHys;
      if (inX && inY) { T.zx = zx; T.zy = zy; }
    }
    const key = T.zx * 100 + T.zy + (attacking(T) ? 10000 : 0) + (dead ? 20000 : 0);
    if (key !== T.zKey) { T.zKey = key; T.zN = (T.zN ?? 0) + 1; }
  }
  /**
   * Ustaw cel (A3, spec 1.1 poprawione): zawodnik trzyma cel, dopóki strefa piłki i faza drużyny się nie zmieniają,
   * a nowy cel nie odszedł o więcej niż tgtHyst m (krycie, ruch rywala). Prędkość z odległości i czasu dojścia:
   * v = odległość / arriveT (płynne zwalnianie przed celem, bez zatrzymań na każdej zmianie), najwyżej bieg; sprint
   * tylko w biegu za linię i przy powrocie, gdy dojście biegiem (timeToReachFrom, M1) trwa ponad recoverT s.
   */
  function setTarget(p, x, y, force = false, urgent = false) {
    const dx = x - p.tgt.x; const dy = y - p.tgt.y;
    const T = p.team;
    if (force || p.supForce || p.zN !== T.zN || hyp(dx, dy) > C.tgtHyst) {
      p.tgt.x = x; p.tgt.y = y; p.tgtT = t; p.zN = T.zN; p.supForce = false;
      p.urgent = urgent;
      if (!urgent && !attacking(T) && !dead && !C.flow) { // przy przepływie powrót sprintem z decyzji (flowOffBall)
        // Powrót za piłkę: zawodnik przed piłką (od strony bramki rywala) z daleką drogą biegnie sprintem.
        const ahead = fx(T, p.st.x) > fx(T, ball.x) + C.recoverAhead;
        if (ahead && timeToReachFrom(p.st, p.tgt, p.par, 'run') > C.recoverT) p.urgent = true;
      }
    }
    const d = dist(p, p.tgt.x, p.tgt.y);
    const cap = levelSpeed(p.par, p.urgent ? 'sprint' : 'run', p.st.fatigue);
    // Zespół 2D: ruch po odbiór podania (showUntil) biegiem do nowego miejsca, hamowanie przed celem w stepMotion.
    p.opts.speed = p.urgent || t < p.showUntil ? cap : Math.min(cap, d / C.arriveT);
    p.opts.stop = true;
    p.facePt.x = ball.x; p.facePt.y = ball.y;
    p.opts.face = d > C.spdMid ? 'run' : p.facePt;
    // Przepływ decyzji: drużyna z piłką, bliżej niż openR m od celu, nie w sprincie: ciało otwarte w stronę piłki (widzi grę).
    if (C.flow && d > C.spdMid && d < FL.openR && !p.urgent && attacking(T)) { const a = openFace(p.st, p.tgt.x, p.tgt.y, ball.x, ball.y, FL.openMax); if (a !== null) p.opts.face = a; }
  }
  function sprintTo(p, x, y, stop = true) {
    p.tgt.x = clamp(x, 0.3, GX - 0.3); p.tgt.y = clamp(y, 0.3, GW - 0.3); p.tgtT = t;
    p.opts.speed = 'sprint'; p.opts.stop = stop;
    p.facePt.x = ball.x; p.facePt.y = ball.y;
    p.opts.face = dist(p, p.tgt.x, p.tgt.y) < OB.faceBallR ? p.facePt : 'run';
  }

  // ---- Pressing (spec 3, 5.1) ----
  function assignPress() {
    for (const p of ALL) p.role = '';
    pressCore();
    for (const p of ALL) if (p.role !== 'press' && p.role !== 'cut' && p.role !== 'hold') p.pressStart = -1;
  }
  function pressCore() {
    if (!ctl || dead) return;
    const H = ctl; const T = other(H.team); const K = T.k;
    const bx = fx(T, ball.x);
    const cand = outfield(T).filter((p) => t >= p.pressRest).map((p) => ({ p, dt: p.par.reaction + quickTime(p, ball.x, ball.y, DU.standR), d: dist(p, ball.x, ball.y) }));
    cand.sort((a, b) => a.dt - b.dt);
    if (!cand.length) return;
    const give = (c, role) => { c.p.role = role; if (c.p.pressStart < 0) { c.p.pressStart = t; if (role === 'press') T.st.presses++; } };
    // Kontrpressing po stracie (do 3 w 12 m), bez niego po stracie we własnej tercji.
    // Przepływ: niski blok (pressing niski, cpN 1) bez kontrpressingu, jak w opisie taktyki (ACT.match2d.tac): po stracie
    // drużyna od razu wraca do ustawienia, a na posiadacza wychodzi tylko najbliższy z bloku (niżej).
    if (T.state === 'PO_STRACIE' && T.lossAx >= C.s1Ax && !T.cpBroken && !(C.flow && K.cpN <= 1)) {
      if (cand[0].d > C.cpBreak && t - T.stateT > 1) T.cpBroken = true;
      else {
        let n = 0;
        for (const c of cand) { if (c.d <= (C.flow ? FL.cpR : C.cpR) && n < K.cpN) { give(c, n === 0 ? 'press' : 'cut'); n++; } }
        if (n) return;
      }
    }
    let near = 0;
    for (const c of cand) if (c.d <= C.needR) near++;
    const first = cand.find((c) => c.p.pos !== 'ŚO') ?? cand[0];
    const inZone = bx >= K.LP && bx <= K.LPmax;
    const hb = headOf(H.st); const hg = Math.cos(hb) * T.dir; // H w układzie T: ruch do bramki T = -dir
    const back = hg > 0.3; // posiadacz zwrócony do własnej bramki (tyłem do naszej)
    const D = first.d;
    const trig = D <= K.trigFront || (back && D <= K.trigBack) || (carry.sep > C.trigBad && D <= K.trigBack);
    if (inZone && first.dt <= K.pressDt && trig && near >= C.needN) {
      give(first, 'press');
      const second = cand.find((c) => c !== first && c.d <= K.press2R);
      if (second) give(second, 'cut');
      return;
    }
    // Blok: najbliższy trzyma dystans, gdy rywal jest bliżej niż 6 m; przy polu karnym także DP odcina.
    if (cand[0].d <= C.trigFront) give(cand[0], bx <= 28 ? 'press' : 'hold');
    if (bx <= 28) { const dp = cand.find((c) => c.p.pos === 'DP' && c.d <= 12 && c !== cand[0]); if (dp) give(dp, 'cut'); }
    // Zespół 2D: przy własnym polu karnym jeden wolny zawodnik zasłania linię strzału (między piłką a środkiem bramki,
    // laneD m od piłki); najbliższy temu punktowi, bez zawodnika z rolą. Tylko gdy linii strzału nie zasłania już
    // naciskający (w laneFree m od prostej piłka - środek bramki), żeby dwóch nie stało jeden za drugim.
    if (bx <= C.laneAx) {
      const g = T.own; const ux = g.x - ball.x; const uy = g.yc - ball.y; const n = hyp(ux, uy) || 1;
      const k = Math.min(C.laneD, n * 0.5) / n;
      laneX = ball.x + ux * k; laneY = ball.y + uy * k;
      for (const c of cand) if (c.p.role && segDist(ball.x, ball.y, g.x, g.yc, c.p.st.x, c.p.st.y) < C.laneFree) return;
      let lb = null; let ld = Infinity;
      for (const c of cand) { if (c.p.role) continue; const d = dist(c.p, laneX, laneY); if (d < ld) { ld = d; lb = c; } }
      if (lb) lb.p.role = 'lane';
    }
  }
  let laneX = 0; let laneY = 0;
  function pressMove(p) {
    const H = ctl; const T = p.team;
    if (t < p.lagUntil) return;
    if (p.pressStart >= 0 && t - p.pressStart > C.pressMaxT) { p.role = ''; p.pressStart = -1; p.pressRest = t + 3; return; }
    const g = T.own;
    const ux = g.x - ball.x; const uy = g.yc - ball.y; const n = hyp(ux, uy) || 1;
    if (p.role === 'press') {
      const a = headOf(H.st); const vA = speedOf(H.st);
      const tau = Math.min(DU.lookMax ?? 0.6, dist(p, ball.x, ball.y) / Math.max(p.par.vJog, 0.5) * (DU.leadK ?? 0.5));
      sprintTo(p, ball.x + Math.cos(a) * vA * tau + ux / n * DU.engStop, ball.y + Math.sin(a) * vA * tau + uy / n * DU.engStop, false);
    } else if (p.role === 'hold') {
      p.tgt.x = ball.x + ux / n * C.holdD; p.tgt.y = ball.y + uy / n * C.holdD; p.tgtT = t;
      p.opts.speed = 'run'; p.opts.stop = true; p.facePt.x = ball.x; p.facePt.y = ball.y; p.opts.face = p.facePt;
    } else if (p.role === 'lane') {
      p.tgt.x = laneX; p.tgt.y = laneY; p.tgtT = t;
      p.opts.speed = 'run'; p.opts.stop = true; p.facePt.x = ball.x; p.facePt.y = ball.y; p.opts.face = p.facePt;
    } else if (p.role === 'cut') {
      // Odcina podanie do najbliższego partnera posiadacza (punkt 40 % drogi od posiadacza).
      let m = null; let bd = Infinity;
      // Przepływ: odcinający nie bierze partnera posiadacza, którego linię odcina już inny odcinający albo przy którego
      // punkcie odcięcia stoi już nasz zawodnik (do FL.cutFree m); bierze następnego najbliższego, a gdy takiego nie ma,
      // zostaje w ustawieniu (przy kontrpressingu z cpR 15 m dwóch biegło w jedno miejsce i stało obok siebie).
      for (const q of H.team.players) {
        if (q === H || q.gk) continue;
        if (C.flow && cutCovered(p, q)) continue;
        const d = dist(q, p.st.x, p.st.y); if (d < bd) { bd = d; m = q; }
      }
      if (C.flow) p.cutM = m;
      // Zespół 2D: punkt odcięcia najmniej cutMin m od piłki (najwyżej 75 % drogi), żeby odcinający nie stał na plecach
      // naciskającego przy bliskim partnerze posiadacza (asekuracja kilka metrów za pierwszym). [SZAC]
      const len = m ? hyp(m.st.x - ball.x, m.st.y - ball.y) : 0;
      const k = Math.max(0.45, Math.min(0.75, C.cutMin / Math.max(len, 0.1)));
      if (m) sprintTo(p, ball.x + (m.st.x - ball.x) * k, ball.y + (m.st.y - ball.y) * k, true);
    }
  }
  /** Przepływ: linia podania do q już odcięta (inny odcinający na q albo nasz zawodnik do FL.cutFree m od punktu odcięcia). */
  function cutCovered(p, q) {
    const len = hyp(q.st.x - ball.x, q.st.y - ball.y);
    const k = Math.max(0.45, Math.min(0.75, C.cutMin / Math.max(len, 0.1)));
    const cx = ball.x + (q.st.x - ball.x) * k; const cy = ball.y + (q.st.y - ball.y) * k;
    for (const r of p.team.players) {
      if (r === p || r.gk) continue;
      if ((r.role === 'cut' && r.cutM === q) || dist(r, cx, cy) < FL.cutFree) return true;
    }
    return false;
  }
  function maybeTackle(p) {
    const H = ctl;
    if (!H || t < tackleReady || t < p.lagUntil || t < (p.next ?? 0)) return false;
    const d = dist(p, ball.x, ball.y);
    const range = p.role === 'hold' ? C.duelD : DU.standR;
    if (d > range) return false;
    p.next = t + C.decideInt * (1 + (rPoj.next() - 0.5) * DU.decideJit);
    // Kartki: zawodnik z żółtą kartką rzadziej próbuje odbioru (bookTackle) i ostrożniej wchodzi (bookFoul).
    const booked = CARDS && p.yel > 0;
    // Faul taktyczny: kontra rywala (obiecujący atak), naciskający bez kartki przerywa ją faulem zamiast odbioru.
    if (FOULS && !p.yel && H.team.state === 'PO_ODBIORZE' && t - H.team.stateT < C.counterT && promising(p, H)
      && rPoj.next() < FO.tacP * agrK(p) * refW(p.team.side)) {
      tackleReady = t + DU.tackleCd;
      extraFoul(p, H, 'tacfoul', ball.x, ball.y, 'faul taktyczny');
      return true;
    }
    if (rPoj.next() >= C.tackleP * (booked ? CD.bookTackle : 1)) return false;
    const a = headOf(H.st);
    const ddx = p.st.x - H.st.x; const ddy = p.st.y - H.st.y; const nd = hyp(ddx, ddy);
    const behind = nd < MV.distEps ? 0 : (1 - (Math.cos(a) * ddx + Math.sin(a) * ddy) / nd) / 2;
    const g = { sep: carry.sep, behind, slide: false, speed: speedOf(H.st), shield: false, read: t < p.readUntil, loose: false };
    const pF = foulChance(p, g) * (CARDS ? (booked ? CD.bookFoul : 1) * (1 + CD.refFoul * (REF - 1)) : 1) * homeRef(p.team.side, HM.refFoul); const pW = tackleChance(p, H, g);
    tackleReady = t + DU.tackleCd;
    p.team.st.tackles++;
    if (rPoj.next() < pF) {
      p.team.st.fouls++;
      ev('faul', `Faul: ${p.label} na ${H.label}${behind > DU.behindTxt ? ' (z tyłu)' : ''}`, true, H.team);
      const kind = behind > CD.recklessB && speedOf(p.st) >= CD.recklessV ? 'reckless' : behind > DU.behindTxt ? 'behind' : 'tackle';
      if (CARDS) foulCard(p, H, kind);
      // Faule (fouls): przywilej korzyści, posiadacz zostaje przy piłce (próba odbioru nieudana), gra toczy się dalej.
      if (FOULS && kind !== 'reckless' && !H.off && advantage(p, H, H, 0)) { p.lagUntil = t + DU.missLag; return false; }
      awardFree(H.team, ball.x, ball.y);
      return true;
    }
    if (rPoj.next() < pW) {
      p.team.st.tacklesWon++;
      // Zespół 2D: odbiór przy linii bocznej (posiadacz do pokeOutY m od niej) często kończy się autem: piłka po
      // wślizgu albo wybiciu spod nóg wychodzi za linię (szansa pokeOutP x (1 - odległość / pokeOutY): im bliżej linii,
      // tym częściej), aut dla drużyny posiadacza. [SZAC]
      // Zespół 2D: tak samo przy linii końcowej (posiadacz do pokeOutY m od bramki rywala): piłka wybita spod nóg
      // za linię końcową, rzut rożny dla drużyny posiadacza. [SZAC]
      const dEnd = GX - fx(H.team, H.st.x);
      if (dEnd < C.pokeOutY && dEnd < Math.min(H.st.y, GW - H.st.y) && rPoj.next() < C.pokeOutP * (1 - dEnd / C.pokeOutY)) {
        ev('wybicie', `${p.label} wybija piłkę spod nóg ${H.label} na rzut rożny`);
        awardCorner(H.team, H.st.y < GY ? 0 : GW);
        return true;
      }
      const dSide = Math.min(H.st.y, GW - H.st.y);
      if (dSide < C.pokeOutY && rPoj.next() < C.pokeOutP * (1 - dSide / C.pokeOutY)) {
        ev('wybicie', `${p.label} wybija piłkę spod nóg ${H.label} na aut`);
        H.team.st.throwIns++;
        ev('aut', `Aut dla ${H.team.name}`);
        setDead('throw', H.team, clamp(ball.x, 0.5, GX - 0.5), H.st.y < GY ? 0 : GW, '');
        return true;
      }
      if (rPoj.next() < DU.cleanStand) { ev('odbior', `${p.label} odbiera piłkę ${H.label}`); gainControl(p); if (FOULS) lateFoul(H, p); return true; }
      const side = rPoj.next() < DU.pokeSideP ? 1 : -1;
      const ang = a + side * DU.pokeSide * DEG + (rPoj.next() * 2 - 1) * DU.pokeSpread * DEG;
      launch(ballPath(ball.x, ball.y, ang, DU.pokeV[0] + rPoj.next() * (DU.pokeV[1] - DU.pokeV[0]), 0, bp), p, null, PS.touchExcl, 'wybicie');
      ev('wybicie', `${p.label} wybija piłkę spod nóg ${H.label}`);
      return true;
    }
    p.lagUntil = t + DU.missLag;
    ev('drybling', `${H.label} utrzymuje piłkę mimo próby odbioru ${p.label}`);
    return false;
  }

  // ---- Kartki (faza 1, wyłącznik C.cards, tylko przy przepływie; liczby w ACT.match2d.cd) ----
  const cardLog = [];
  let cardWait = 0; // faule (fouls): dodatkowa przerwa po kartce przy najbliższym wznowieniu
  const DEFS = new Set(['ŚO', 'BO', 'WB']);
  const minuteNow = () => (t < H2 ? t / 60 : 45 + (t - H2) / 60);
  /**
   * Faul przerwał obiecujący atak (przepisy: kierunek gry, liczba obrońców, odległość od bramki): posiadacz H w pasie
   * tacAx m od własnej bramki rywala i jego drużyna w kontrze (counterT s po odbiorze) albo bliżej bramki faulującego
   * stoi najwyżej tacBehind obrońców z pola (poza faulującym).
   */
  function promising(p, H) {
    const A = H.team; const ax = fx(A, H.st.x);
    if (ax < CD.tacAx[0] || ax > CD.tacAx[1] || H.st.vx * A.dir < CD.tacV) return false;
    let n = 0;
    for (const q of p.team.players) if (q !== p && !q.gk && fx(A, q.st.x) > ax) n++;
    return n <= CD.tacBehind + (A.state === 'PO_ODBIORZE' && t - A.stateT < C.counterT ? CD.tacCtr : 0);
  }
  /**
   * DOGSO: posiadacz blisko bramki (dogsoD m, do dogsoY m od osi), biegnie na bramkę (co najmniej dogsoV m/s), żaden obrońca
   * z pola poza faulującym nie jest bliżej bramki w pasie dogsoW m.
   */
  function dogso(p, H) {
    const A = H.team; const g = A.goal;
    if (hyp(g.x - H.st.x, g.yc - H.st.y) > CD.dogsoD || Math.abs(H.st.y - GY) > CD.dogsoY || H.st.vx * A.dir < CD.dogsoV) return false;
    const ax = fx(A, H.st.x);
    for (const q of p.team.players) if (q !== p && !q.gk && fx(A, q.st.x) > ax && Math.abs(q.st.y - H.st.y) < CD.dogsoW) return false;
    return true;
  }
  /**
   * Ocena faulu p na posiadaczu H (rodzaj kind: tackle, behind, reckless): DOGSO (poza polem karnym czerwona), użycie
   * nadmiernej siły, faul taktyczny, nierozważny od tyłu, zwykły. Kartki obowiązkowe x s^refMand, z oceny x s. Potem
   * protest faulującej drużyny (dissentP x s). Kartka przed rzutem wolnym (wykluczony nie staje w murze).
   */
  function foulCard(p, H, kind) {
    const mand = REF ** CD.refMand;
    const inPen = inBox(ball.x, ball.y, H.team.goal);
    let cls = kind; let pY; let pR = 0;
    const onBall = kind === 'tackle' || kind === 'behind' || kind === 'reckless' || kind === 'late' || kind === 'tacfoul';
    if (onBall && dogso(p, H)) { cls = 'dogso'; pY = 1; pR = inPen ? 0 : Math.min(1, CD.dogsoRed * mand); } else if (kind === 'reckless') {
      pY = Math.min(1, CD.yReckless * mand); pR = Math.min(1, CD.rReckless * mand);
    } else if (kind === 'tacfoul' || (onBall && promising(p, H))) { cls = 'tac'; pY = Math.min(1, CD.yTac * mand); } else {
      pY = Math.min(1, (kind === 'behind' ? CD.yBehind : kind === 'late' ? FO.yLate : kind === 'aer' ? FO.yAer : kind === 'hold' ? FO.yHold : CD.yN) * REF);
    }
    // Sędzia ostrożniej daje drugą żółtą (wyklucza zawodnika) za faul bez nadmiernej siły i bez DOGSO: x second.
    if (p.yel && cls !== 'dogso' && cls !== 'reckless') pY *= CD.second;
    // Atut boiska: sędzia pod presją trybun częściej karze gości.
    const hb = homeRef(p.team.side, HM.refCard); pY = Math.min(1, pY * hb); pR = Math.min(1, pR * hb);
    let card = '';
    if (pR > 0 && rPoj.next() < pR) {
      card = 'red';
      if (FOULS) cardWait = FO.cardT;
      p.team.st.red++;
      ev('czerwona', `Czerwona kartka: ${p.label} (${cls === 'dogso' ? 'pozbawienie szansy na bramkę' : 'faul z użyciem nadmiernej siły'})`, true, p.team);
      sendOff(p);
    } else if (rPoj.next() < pY) {
      card = p.yel ? 'red2' : 'yellow';
      booking(p, cls === 'dogso' ? 'przerwanie szansy na bramkę' : cls === 'tac' ? 'faul taktyczny' : cls === 'behind' || cls === 'reckless' || cls === 'late' ? 'nierozważny faul' : 'faul');
    }
    cardLog.push({ t: r2(t), side: p.team.side, cls, card });
    if (rPoj.next() < CD.dissentP * REF * hb) {
      const cand = p.team.players.filter((q) => !q.gk && !q.yel);
      if (cand.length) booking(cand[Math.floor(rPoj.next() * cand.length)], 'protest');
    }
  }
  /** Żółta kartka; druga żółta to czerwona (wykluczenie). */
  function booking(p, why) {
    const T = p.team;
    if (FOULS) cardWait = FO.cardT;
    T.st.yellow++;
    p.yel = (p.yel ?? 0) + 1;
    ev('zolta', `Żółta kartka: ${p.label} (${why})`);
    if (p.yel >= 2) {
      T.st.red++;
      ev('czerwona', `Druga żółta i czerwona kartka: ${p.label}`, true, T);
      sendOff(p);
    }
  }
  /**
   * Wykluczenie: zawodnik schodzi z T.players (cała logika drużyny gra dziesięcioma), w zapisie zostaje i idzie truchtem
   * do linii bocznej przy linii środkowej po stronie swojej połowy. Potem ustawienie dziesięciu (tenMen).
   */
  function sendOff(p) {
    const T = p.team;
    p.off = true; p.role = ''; p.markQ = null; p.runUntil = -1; p.sp = null; p.wall = false;
    const i = T.players.indexOf(p); if (i >= 0) T.players.splice(i, 1);
    p.tgt.x = GX / 2 - T.dir * 8; p.tgt.y = 0.3;
    p.opts = { speed: 'jog', face: 'run', stop: true };
    tenMen(T, p);
  }
  /**
   * Dziesięciu (znawca): obrona zostaje cała, oddaje się ofensywnego pomocnika albo skrzydłowego (4-4-1). Za obrońcę,
   * defensywnego pomocnika albo jedynego napastnika jego miejsce w ustawieniu (pozycja i strefa) zajmuje najbliższy
   * w poprzek z listy ról; za środkowego pomocnika lub skrzydłowego ofensywny pomocnik. Linia obrony tenLine m niżej,
   * pressing krótszy (pressDt x tenPress), bez drugiego naciskającego i kontrpressingu.
   */
  function tenMen(T, gone) {
    const pos = gone.pos;
    const order = DEFS.has(pos) ? ['OP', 'SN', 'BP', 'ŚP', 'DP'] : pos === 'DP' || pos === 'ŚP' ? ['OP', 'SN', 'BP']
      : pos === 'BP' || pos === 'SN' ? ['OP'] : pos === 'NAP' && !T.players.some((q) => q.pos === 'NAP') ? ['OP', 'SN', 'BP'] : [];
    let fill = null;
    for (const r of order) {
      for (const q of T.players) if (q.pos === r && (!fill || Math.abs(q.dom.ay - gone.dom.ay) < Math.abs(fill.dom.ay - gone.dom.ay))) fill = q;
      if (fill) break;
    }
    if (fill) {
      fill.pos = gone.pos; fill.dom = gone.dom;
      if (gone.boxIdx !== undefined) fill.boxIdx = gone.boxIdx;
      fill.supA = 0; fill.supY = 0; fill.zN = -1;
    }
    if (T.boxMid === gone) T.boxMid = fill && fill.pos === 'ŚP' ? fill : null;
    T.hasDP = T.players.some((q) => q.pos === 'DP');
    const K = T.k = { ...T.k };
    const deep = (v) => [v[0] + CD.tenLine, Math.max(10, v[1] - CD.tenLine), Math.max(14, v[2] - CD.tenLine)];
    K.lineDef = deep(K.lineDef); K.lineDefOwn = deep(K.lineDefOwn); K.lineAtt = deep(K.lineAtt);
    K.pressDt *= CD.tenPress; K.press2R = 0; K.cpN = 1;
    ev('dziesieciu', `${T.name} gra w dziesiątkę${fill ? `: ${fill.label} na pozycji ${fill.pos}` : ''}`);
  }

  // ---- Faule poza odbiorem (faza 3, wyłącznik C.fouls, tylko przy przepływie; liczby w ACT.match2d.fo) ----
  const agrK = (p) => clamp(1 + FO.agr * (duelAttr(p, 'AGR') - 10) / 10, 0.5, 1.5);
  /** Szansa odgwizdania przez sędziego: surowość (przy kartkach) i atut boiska (przy home). */
  const refW = (side) => (CARDS ? 1 + CD.refFoul * (REF - 1) : 1) * homeRef(side, HM.refFoul);
  /** Faul p na V w punkcie (x, y): statystyka, zdarzenie, kartka (przy kartkach), rzut wolny albo karny dla drużyny V. */
  function extraFoul(p, V, kind, x, y, txt, adv = -1) {
    p.team.st.fouls++;
    ev('faul', `Faul: ${p.label} na ${V.label} (${txt})`, true, V.team);
    if (CARDS) foulCard(p, V, kind);
    if (adv >= 0 && ctl && !ctl.off && advantage(p, V, ctl, adv)) return;
    awardFree(V.team, clamp(x, 0.5, GX - 0.5), clamp(y, 0.5, GW - 0.5));
  }
  /**
   * Przywilej korzyści (znawca: ok. 8-12 % fauli, rzadko na własnej trzeciej części boiska drużyny faulowanej): drużyna
   * faulowanego V ma piłkę (posiadacz H), H co najmniej advAx m od własnej bramki i bez rywala poza faulującym p
   * do advR m (miejsce do gry); wtedy sędzia nie przerywa gry z szansą advP[k] (k: 0 faul na posiadaczu, 1 spóźnione
   * wejście po stracie piłki, 2 trzymanie wbiegającego). Faul liczy się w statystyce, kartka jak przy przerwanej grze. [SZAC]
   */
  function advantage(p, V, H, k) {
    if (H.team !== V.team || fx(H.team, H.st.x) < FO.advAx) return false;
    for (const q of p.team.players) if (q !== p && dist(q, H.st.x, H.st.y) < FO.advR) return false;
    if (rPoj.next() >= FO.advP[k]) return false;
    ev('korzysc', `Sędzia stosuje przywilej korzyści dla ${V.team.name}`);
    return true;
  }
  /** Szansa faulu w punkcie (x, y) przez p: we własnym polu karnym (karny) sędzia gwiżdże rzadziej (boxK). */
  const boxW = (p, x, y) => (inBox(x, y, p.team.own) ? FO.boxK : 1);
  /** Zawodnik L stracił piłkę na rzecz W: od razu próbuje ją odzyskać i spóźnia się z wejściem (lateP). */
  function lateFoul(L, W) {
    if (L.gk || L.off || W.gk || dist(L, W.st.x, W.st.y) > FO.lateR) return;
    if (rPoj.next() < FO.lateP * agrK(L) * (L.yel ? CD.bookFoul : 1) * refW(L.team.side) * boxW(L, W.st.x, W.st.y)) {
      extraFoul(L, W, 'late', W.st.x, W.st.y, 'spóźnione wejście', 1);
    }
  }
  /** Trzymanie wbiegającego za linię przez obrońcę do holdR m od niego (raz na decyzję drużyny). */
  function holdingCheck() {
    for (const T of TEAMS) {
      if (!attacking(T)) continue;
      for (const r of T.players) {
        if (!(r.runUntil > t) || r === ctl || r.gk) continue;
        const q = nearestOpp(r);
        if (!q.q || q.q.gk || q.d > FO.holdR) continue;
        if (rPoj.next() < FO.holdP * agrK(q.q) * (q.q.yel ? CD.bookFoul : 1) * refW(q.q.team.side) * boxW(q.q, r.st.x, r.st.y)) {
          extraFoul(q.q, r, 'hold', r.st.x, r.st.y, 'trzymanie', 2);
          return;
        }
      }
    }
  }

  // ---- Piłka w locie ----
  function launch(path, by, pass, excl, why, off = 0) {
    flight.path = path; flight.t0 = t - off; flight.pass = pass; flight.last = by; flight.exclUntil = t + excl;
    flight.why = why; flight.shot = null; flight.recv = pass ? pass.recv : null; flight.gkc = null;
    ctl = null;
    for (const p of ALL) p.chaseNext = t;
  }

  // ---- Przepływ decyzji (wyłącznik C.flow): percepcja, decyzja z piłką i bez piłki ----
  /** Zapis stanów wszystkich zawodników po kroku ruchu (historia do opóźnienia reakcji). */
  function histPush() {
    const o = histK * NP * 4;
    for (let j = 0; j < NP; j++) { const s = ALL[j].st; HIST[o + 4 * j] = s.x; HIST[o + 4 * j + 1] = s.y; HIST[o + 4 * j + 2] = s.vx; HIST[o + 4 * j + 3] = s.vy; }
    histK = (histK + 1) % HN; if (histC < HN) histC++;
  }
  /** Początek połowy: każdy zna ustawienie wszystkich (pamięć z bieżących pozycji), historia od nowa. */
  function flowReset() {
    histK = 0; histC = 0; histPush();
    for (const p of ALL) for (const q of ALL) if (p !== q) memSee(MEM, NP, p.gi, q.gi, q.st.x, q.st.y, q.st.vx, q.st.vy, t);
  }
  /** Przesunięcie w historii (indeks bazowy) dla opóźnienia lag s. */
  function histBase(lag) {
    const k = Math.min(histC - 1, Math.round(lag / DT));
    return (((histK - 1 - k) % HN) + HN) % HN * NP * 4;
  }
  /**
   * Percepcja zawodnika p w chwili decyzji: obraz sprzed opóźnienia reakcji (reactLag: czas reakcji, presja,
   * opanowanie); widziani (pole widzenia, zasięg, rywal tuż za plecami albo obejrzenie się) zapisani w pamięci.
   */
  function perceive(p) {
    const press = pressureOn(p, other(p.team).players);
    const lag = reactLag(p, press, FL);
    const scan = rDec.next() < scanChance(p, press, FL);
    const R = viewRange(p, FL);
    const b = histBase(lag);
    for (let j = 0; j < NP; j++) {
      if (j === p.gi) continue;
      const x = HIST[b + 4 * j]; const y = HIST[b + 4 * j + 1];
      if (scan || inView(p.st, x, y, R, FL)) memSee(MEM, NP, p.gi, j, x, y, HIST[b + 4 * j + 2], HIST[b + 4 * j + 3], t - Math.round(lag / DT) * DT);
    }
    p.fPress = press; p.fLag = lag;
  }
  /** Duch zawodnika q tak, jak widzi go p (pamięć z przesunięciem), albo null, gdy p go nie zna. */
  function ghostOf(p, q) {
    const g = GH[q.gi];
    if (!memRead(MEM, NP, p.gi, q.gi, t, FL, g.st)) return null;
    g.st.face = q.st.face; g.st.fatigue = q.st.fatigue;
    return g;
  }
  /**
   * Śledzenie jednego zawodnika na bieżąco (krycie): gdy q jest w polu widzenia p, obraz spóźniony o czas reakcji p
   * trafia do pamięci; zwraca stan widziany (duch) albo prawdziwy, gdy p nie zna q.
   */
  function seenSt(p, q) {
    const b = histBase(p.fLag);
    const x = HIST[b + 4 * q.gi]; const y = HIST[b + 4 * q.gi + 1];
    if (inView(p.st, x, y, viewRange(p, FL), FL)) memSee(MEM, NP, p.gi, q.gi, x, y, HIST[b + 4 * q.gi + 2], HIST[b + 4 * q.gi + 3], t - p.fLag);
    const g = ghostOf(p, q);
    return g ? g.st : q.st;
  }
  /** Linia spalonego widziana przez p (przedostatni widziany rywal), gdy widzi co najmniej dwóch; inaczej linia drużyny. */
  function seenLine(T, rivs) {
    if (rivs.length < 2) return T.lineOpp;
    let a = -1; let b = -1;
    for (const g of rivs) { const v = fx(T, g.st.x); if (v > a) { b = a; a = v; } else if (v > b) b = v; }
    return b;
  }
  const flMates = []; const flRivs = []; const flPre = [];
  /**
   * Decyzja z piłką w grze (wyłącznik C.flow): percepcja, potem jedna lista opcji (podanie do wskazanego partnera,
   * prostopadłe, strzał, dośrodkowanie, prowadzenie, drybling, wybicie, przytrzymanie), każda z użytecznością
   * U = szansa x zysk - (1 - szansa) x strata + skłonność (FL), wybór softmaxem (tauOf: decyzje, presja). Bez progów:
   * opcja jest na liście, gdy jest fizycznie możliwa (zasięg, widziany partner, kąt na bramkę).
   */
  function flowDecide() {
    const A = ctl; const T = A.team; const O = other(T); const K = T.k;
    perceive(A);
    const ax = fx(T, A.st.x); const ay = fy(T, A.st.y);
    const mates = flMates; const rivs = flRivs; mates.length = 0; rivs.length = 0;
    for (const q of ALL) { if (q === A || q.off) continue; const g = ghostOf(A, q); if (g) (q.team === T ? mates : rivs).push(g); }
    let Pn = 0; let near = null; let nd = Infinity;
    for (const g of rivs) { const d = hyp(g.st.x - A.st.x, g.st.y - A.st.y); if (d <= 3) Pn++; if (d < nd) { nd = d; near = g; } }
    const press = A.fPress;
    const lossAt = (x, y) => FL.loss[0] + FL.loss[1] * threatAt(fx(O, x), fy(O, y)) / 0.25;
    const valAt = (x, y) => threatAt(fx(T, x), fy(T, y)) / 0.25;
    const opts = optsBuf; opts.length = 0;
    // Strzał: xG miejsca x (1 - kBlk x blok z widzianych rywali na linii do środka bramki).
    if (t - A.lastShot >= C.shotGap) {
      const q = xgOf(T, A.st.x, A.st.y);
      if (q.dist <= FL.shotMax && q.ang > 0) {
        const g = T.goal; const L0 = hyp(g.x - A.st.x, g.yc - A.st.y) || 1;
        const ux = (g.x - A.st.x) / L0; const uy = (g.yc - A.st.y) / L0;
        let blk = 0;
        for (const r of rivs) {
          if (r.gk) continue;
          const qx = r.st.x - A.st.x; const qy = r.st.y - A.st.y; const al = qx * ux + qy * uy;
          if (al < C.blockMin || al > L0 - 1) continue;
          const lat = Math.abs(-uy * qx + ux * qy);
          if (lat < C.blockR) blk = Math.max(blk, C.blockP * (1 - lat / C.blockR));
        }
        opts.push({ kind: 'shot', u: FL.uShot + FL.kXg * q.xg * (1 - FL.kBlk * blk) + T.hInt * HM.shot });
      }
    }
    // Podania: widziani partnerzy w zasięgu, nie na spalonym w ocenie podającego (linia z widzianych rywali).
    const line = Math.max(seenLine(T, rivs), ax, GX / 2);
    const offErr = C.offSd * (1 - duelAttr(A, 'WIZ') / 150);
    const pre = flPre; pre.length = 0;
    for (const m of mates) {
      const d = hyp(m.st.x - A.st.x, m.st.y - A.st.y);
      if (d < C.passLen[0] || d > C.longLen[1]) continue;
      if (m.gk && (d > C.gkPassMax || t - T.lastGkPass < C.gkGap)) continue;
      if (m.st.age > FL.passSeen) continue; // partnera dawno niewidzianego podający nie bierze pod uwagę
      const ma = fx(T, m.st.x);
      if (ma + rDec.gauss(0, 1) * offErr > line && ma > GX / 2) continue;
      const gain = ma - ax;
      let open = Infinity;
      for (const r of rivs) { const dq = hyp(r.st.x - m.st.x, r.st.y - m.st.y); if (dq < open) open = dq; }
      const ret = m.real === A.gotFrom && t - A.gotT < C.retT;
      const vf = ret ? m.st.vx * T.dir : Math.max(m.st.vx * T.dir, C.showK * speedOf(m.st));
      pre.push({ m, d, gain, vf, ret, sc: 0.35 * clamp(gain, -10, 20) / 20 + 0.5 * Math.min(open, 10) / 10 - 0.004 * d
        + C.preMove * clamp(vf / 4, -0.5, 1) - (ret ? C.preRet : 0) });
    }
    pre.sort((a, b) => b.sc - a.sc);
    const nC = Math.min(pre.length, FL.cand);
    for (let i = 0; i < nC; i++) {
      const { m, d, gain, vf, ret } = pre[i];
      const long = d >= C.longLen[0];
      const kind = long && gain >= 0 ? 'loft' : 'feet';
      const { x: tx, y: ty } = aimAt(A, m.st, m.pos, kind, long && gain >= 0, line, Pn, m.st.age <= A.fLag + FL.leadFresh);
      const c = evalPass(rDec, A, ball.x, ball.y, m, rivs, kind, tx, ty, bp);
      const gainU = FL.pass[0] + (FL.pass[1] + T.hInt * HM.fwd) * clamp(gain, -10, 25) / 25 + FL.pass[2] * valAt(tx, ty) + FL.pass[3] * clamp(vf / 4, 0, 1);
      // Instrukcja podań drużyny (taktyka passing): skłonność do długiej piłki przesunięta o różnicę K.vLong względem gry
      // mieszanej, a długie do przodu bez presji (przyrost od K.longGain m) o różnicę K.vLongProg; krótkie podania: mniej
      // długich, długie podania: więcej (przy grze mieszanej bez zmian).
      const u = c.pOk * gainU - (1 - c.pOk) * lossAt(tx, ty) - (ret ? FL.ret : 0)
        + (long ? FL.bLong + (K.vLong - C.vLong) + (Pn === 0 && gain >= K.longGain ? K.vLongProg - C.vLongProg : 0) : Math.max(0, C.vLong - K.vLong));
      const sw = long && Math.abs(fy(T, m.st.y) - ay) > 30;
      opts.push({ kind: long ? 'long' : gain >= C.fwdGain ? 'fwd' : 'safe', m: m.real, c, u, sw });
    }
    // Prostopadłe: partner w biegu za linię (widziany w biegu), piłka w wolne pole przed nim.
    for (const { m, gain } of pre) {
      if (!(m.real.runUntil > t) || m.gk || speedOf(m.st) <= OB.runV) continue;
      const sp = spacePoint(ball.x, ball.y, m, [m.st.vx, m.st.vy], bp);
      if (!sp) continue;
      const L2 = hyp(sp.x - ball.x, sp.y - ball.y);
      if (L2 < C.throughLen[0] || L2 > C.throughLen[1]) continue;
      const c2 = evalPass(rDec, A, ball.x, ball.y, m, rivs, 'space', sp.x, sp.y, bp);
      const gainU = FL.pass[0] + FL.pass[1] * clamp(gain + 10, -10, 25) / 25 + FL.pass[2] * valAt(sp.x, sp.y) + FL.pass[3];
      opts.push({ kind: 'through', m: m.real, c: c2, u: c2.pOk * gainU - (1 - c2.pOk) * lossAt(sp.x, sp.y) + FL.bThrough });
    }
    // Dośrodkowanie ze skrzydła w tercji ataku: wartość najlepszego miejsca w polu karnym.
    const wing = ay <= C.wingAy || ay >= GW - C.wingAy;
    if (wing && ax >= C.crossAx) {
      const cr = crossSpots(A, ax, ay, mates, rivs, line, offErr);
      if (cr.length) { let v = 0; for (const s of cr) if (s.u > v) v = s.u; opts.push({ kind: 'cross', u: FL.uCross + FL.kCross * v, cr }); }
    }
    // Prowadzenie: wolna droga w korytarzu 3 m wzdłuż kierunku na bramkę (widziani rywale).
    const [gx, gy] = dirToGoal(T, A.st.x, A.st.y, wing && ax >= C.s3Ax);
    let free = 15;
    for (const r of rivs) {
      const qx = r.st.x - A.st.x; const qy = r.st.y - A.st.y; const al = qx * gx + qy * gy;
      if (al > 0 && al < free && Math.abs(-gy * qx + gx * qy) < 3) free = al;
    }
    const ahX = A.st.x + gx * 8; const ahY = A.st.y + gy * 8;
    opts.push({ kind: 'carry', u: FL.uCarry + FL.kFree * clamp((free - 3) / 12, 0, 1) - FL.kCarryP * press
      + FL.pass[2] * (valAt(ahX, ahY) - valAt(A.st.x, A.st.y)) - FL.carryLong * Math.max(0, t - carryFrom - C.carryMax),
    gx, gy, free: Pn === 0 && nd >= C.freeR });
    // Drybling: widziany rywal przed sobą w zasięgu zwodu.
    if (near && nd <= DU.feintR && t >= near.real.lagUntil) {
      const dx = near.st.x - A.st.x; const dy = near.st.y - A.st.y;
      if (dx * gx + dy * gy > 0) {
        const set = 1 - clamp01(speedOf(near.real.st) / DU.rushV);
        const pF = dribbleChance(A, near.real, { set, rush: 1 - set });
        opts.push({ kind: 'drib', u: pF * (FL.pass[0] + FL.pass[2] * valAt(ahX, ahY) + FL.uDrib) - (1 - pF) * lossAt(A.st.x, A.st.y), pF, D: near.real, gx, gy });
      }
    }
    // Wybicie: zagrożenie rywala w tym miejscu (przy własnej bramce) razy presja.
    if (ax < C.s1Ax + 5) opts.push({ kind: 'clear', u: FL.uClear + FL.kClear * (threatAt(fx(O, A.st.x), fy(O, A.st.y)) / 0.25) * Math.min(press, 1.5) });
    // Wybicie za własną linię końcową (rzut rożny zamiast straty pod bramką): obrońca pod naciskiem blisko własnej linii
    // końcowej (ax do outAx m) z boku bramki (dalej niż outY m od osi boiska); im większy nacisk, tym chętniej.
    if (ax < FL.outAx && Math.abs(ay - GY) > FL.outY) opts.push({ kind: 'out', u: FL.uOut + FL.kOut * Math.min(press, 1.5) });
    // Faule (fouls): obrońca pod naciskiem przy linii bocznej na własnej połowie wybija piłkę na aut (bezpieczeństwo);
    // przy własnej linii końcowej (do outAx m) zostaje wybicie za linię końcową.
    if (FOULS && ax >= FL.outAx && ax < FO.touchAx && Math.min(ay, GW - ay) < FO.touchY) opts.push({ kind: 'touch', u: FO.uTouch + FO.kTouch * Math.min(press, 1.5) });
    // Przytrzymanie (osłona piłki, czekanie na ruch partnerów).
    opts.push({ kind: 'hold', u: FL.uHold - FL.kHoldP * press, near });
    const ch = softPick(rDec, opts, tauOf(A, press, FL));
    S.decisions[ch.kind] = (S.decisions[ch.kind] ?? 0) + 1;
    switch (ch.kind) {
      case 'shot': shoot(A, Pn, false); return;
      case 'cross': { const s = softPick(rDec, ch.cr, FL.crossTau); doCross(A, !s.loft, s); return; }
      case 'clear': doClear(A); return;
      case 'touch': {
        // Wybicie na aut do przodu, za bliższą linię boczną (jak wybicie z boku boiska w doClear).
        const tx = fx(T, ax + 10 + rDec.next() * 15); const ty = A.st.y < GY ? -8 : GW + 8;
        const plan = scatter(planKick(ball.x, ball.y, tx, ty, 'loft', bp), A, press);
        launch(kickPath(ball.x, ball.y, plan, bp), A, null, PS.kickExcl, 'wybicie');
        ev('wybicie', `${A.label} wybija piłkę na aut`);
        return;
      }
      case 'out': {
        // Piłka za własną linię końcową po stronie, na której stoi obrońca, poza światłem bramki.
        const side = ay < GY ? -1 : 1;
        const tx = fx(T, -6); const ty = fy(T, clamp(ay + side * (2 + rDec.next() * 6), 0, GW));
        const plan = scatter(planKick(ball.x, ball.y, tx, ty, 'feet', bp), A, press);
        launch(kickPath(ball.x, ball.y, plan, bp), A, null, PS.kickExcl, 'wybicie');
        ev('wybicie', `${A.label} wybija piłkę za linię końcową`);
        return;
      }
      case 'hold': {
        // Osłona: krok od widzianego najbliższego rywala, plecami do niego; nowa decyzja po holdT s.
        let hx = -gx; let hy = -gy;
        if (ch.near) { const dx = A.st.x - ch.near.st.x; const dy = A.st.y - ch.near.st.y; const n = hyp(dx, dy) || 1; hx = dx / n; hy = dy / n; }
        A.tgt.x = clamp(A.st.x + hx * 1.5, 1, GX - 1); A.tgt.y = clamp(A.st.y + hy * 1.5, 1, GW - 1);
        A.opts.speed = 'walk'; A.opts.stop = true; A.opts.face = Math.atan2(hy, hx); A.tgtT = t;
        A.next = t + FL.holdT * (1 + (rDec.next() - 0.5) * DU.decideJit);
        return;
      }
      case 'carry': case 'drib': {
        if (ch.kind === 'drib') {
          const ok = rPoj.next() < ch.pF;
          if (ok) { ch.D.lagUntil = Math.max(ch.D.lagUntil, t + DU.feintLag); ev('drybling', `${A.label}: zwód udany, mija ${ch.D.label}`); } else { ch.D.readUntil = t + DU.readT; ev('drybling', `${A.label}: zwód nieudany`); }
          const side = rPoj.next() < 0.5 ? -1 : 1; const a0 = Math.atan2(ch.gy, ch.gx) + side * DU.cutDeg * DEG;
          A.tgt.x = clamp(A.st.x + Math.cos(a0) * DU.aimLen, 1, GX - 1); A.tgt.y = clamp(A.st.y + Math.sin(a0) * DU.aimLen, 1, GW - 1);
          A.opts.speed = levelSpeed(A.par, ok ? 'sprint' : 'jog', A.st.fatigue) * DU.carryK;
          A.next = t + DU.feintT;
        } else {
          A.tgt.x = clamp(A.st.x + ch.gx * DU.aimLen, 1, GX - 1); A.tgt.y = clamp(A.st.y + ch.gy * DU.aimLen, 1, GW - 1);
          A.opts.speed = levelSpeed(A.par, 'run', A.st.fatigue) * DU.carryK;
          A.next = t + (ch.free ? C.carryHold : C.decideInt) * (1 + (rDec.next() - 0.5) * DU.decideJit);
          A.carryFree = !!ch.free;
        }
        A.opts.face = 'run'; A.opts.stop = false; A.tgtT = t;
        return;
      }
      default: {
        // Przed podaniem podający patrzy na adresata: cel liczony od nowa z jego obrazu sprzed czasu reakcji (ocena
        // ryzyka zostaje z decyzji); prostopadłe zostaje w wolne pole wybrane przy decyzji.
        if (ch.kind !== 'through') {
          const b = histBase(A.fLag); const j = ch.m.gi; const s = flSeen;
          s.x = HIST[b + 4 * j]; s.y = HIST[b + 4 * j + 1]; s.vx = HIST[b + 4 * j + 2]; s.vy = HIST[b + 4 * j + 3];
          const k = ch.c.plan.kind; const long = ch.kind === 'long' && k === 'loft';
          const a = aimAt(A, s, ch.m.pos, k, long, Math.max(seenLine(T, rivs), ax, GX / 2), Pn, true);
          ch.c.plan = planKick(ball.x, ball.y, a.x, a.y, k, bp);
        }
        doPass(A, ch.m, ch.c, ch.kind, press, ch.sw, true);
      }
    }
  }
  const flSeen = { x: 0, y: 0, vx: 0, vy: 0 };
  const flAim = { x: 0, y: 0 };
  /**
   * Cel podania do partnera o stanie st (widzianym): z wyprzedzeniem o prędkość x czas lotu piłki x lead (dwa
   * przybliżenia, najwyżej leadMax m), tylko gdy obraz świeży (fresh), najmniej leadEdge m od linii (do wewnętrznej
   * nogi, nie za linię); długie do przodu do napastnika lub skrzydłowego na linii spalonego w wolne pole za obrońców
   * (longAhead, jak bez przepływu). Wynik w flAim.
   */
  function aimAt(A, st, pos, kind, longFwd, line, Pn, fresh) {
    const T = A.team; const K = T.k;
    let tx = st.x; let ty = st.y;
    for (let it = 0; it < 2; it++) {
      const pl = planKick(ball.x, ball.y, tx, ty, kind, bp);
      const tf = pathTimeAtDist(kickPath(ball.x, ball.y, pl, bp), pl.len);
      const tl = Number.isFinite(tf) && fresh ? tf * FL.lead : 0;
      let lx = st.vx * tl; let ly = st.vy * tl; const ln = hyp(lx, ly);
      if (ln > FL.leadMax) { lx *= FL.leadMax / ln; ly *= FL.leadMax / ln; }
      tx = clamp(st.x + lx, FL.leadEdge, GX - FL.leadEdge); ty = clamp(st.y + ly, FL.leadEdge, GW - FL.leadEdge);
    }
    if (longFwd && RUNNERS.has(pos) && fx(T, st.x) >= line - 5) {
      const ahead = Math.max(0, Math.min(Pn >= 1 ? Math.min(K.longAhead, C.longAheadP) : K.longAhead, 99 - fx(T, st.x)));
      tx = clamp(st.x + T.dir * ahead, 1, GX - 1);
    }
    flAim.x = tx; flAim.y = ty;
    return flAim;
  }
  /**
   * Miejsca dośrodkowania (FL.crossSpots, układ drużyny, strona piłki): wartość = waga miejsca x szansa, że nasz
   * widziany zawodnik dojdzie tam przed widzianym obrońcą (sig((t_obrońca - t_nasz) / crossS)); wycofanie płasko
   * tylko z ax >= cutAx. Odbiorcą nie jest partner na spalonym w ocenie dośrodkowującego (linia z widzianych rywali
   * z błędem oceny FL.crossOff razy większym niż przy podaniu; wcześniej dośrodkowanie szło też do napastnika stojącego
   * za obrońcami i ok. 3 na mecz kończyły się spalonym, bez przepływu ok. 1,5). Wynik: lista { u, x, y, loft, M } (M: zamierzony odbiorca).
   */
  function crossSpots(A, ax, ay, mates, rivs, line, offErr) {
    const T = A.team; const out = [];
    for (const g of mates) g.fOn = !g.gk && fx(T, g.st.x) + rDec.gauss(0, 1) * offErr * FL.crossOff <= line;
    for (const s of FL.crossSpots) {
      if (!s[3] && ax < C.cutAx) continue;
      const w = toWorld(T, s[0], ay < GY ? s[1] : GW - s[1]); const x = w.x; const y = w.y;
      let tA = Infinity; let M = null;
      for (const g of mates) { if (!g.fOn) continue; const tq = quickTime(g, x, y, 1); if (tq < tA) { tA = tq; M = g.real; } }
      if (!M) continue;
      let tD = Infinity;
      for (const g of rivs) { const tq = g.par.reaction + quickTime(g, x, y, 1); if (tq < tD) tD = tq; }
      out.push({ u: s[2] * sig((tD - tA) / FL.crossS), x, y, loft: !!s[3], M });
    }
    return out;
  }
  /**
   * Decyzja bez piłki (wyłącznik C.flow), co offInt s dla każdego zawodnika z pola, po percepcji. Obrona: wezwany do
   * pressingu (rola z assignPress) porównuje użyteczność doskoku (pracowitość, zmęczenie) z powrotem do ustawienia
   * (odpuszcza: pressRest); bez roli porównuje powrót sprintem (przed piłką, daleko) z ustawieniem/kryciem. Atak: napastnik
   * i skrzydłowy przy linii porównują bieg za linię (gra bez piłki, wolne pole za obrońcami, wolny posiadacz, zmęczenie)
   * z utrzymaniem pozycji (softmax, jeden wbiegający naraz); reszta wychodzi do podania (supportOffset).
   */
  function flowOffBall() {
    for (const T of TEAMS) {
      const att = attacking(T);
      for (const p of T.players) {
        if (p.gk || p === ctl || t < p.fNext) continue;
        p.fNext = t + FL.offInt * (0.75 + 0.5 * rDec.next());
        perceive(p);
        const fat = p.st.fatigue; const pra = (duelAttr(p, 'PRA') - 10) / 10;
        const prev = p.fAct;
        if (!att) {
          if (p.role === 'press' || p.role === 'cut' || p.role === 'hold' || p.role === 'lane') {
            const uCall = FL.uCall + FL.kPra * pra - FL.kFat * fat;
            if (uCall < FL.uShape) { p.role = ''; p.pressStart = -1; p.pressRest = t + FL.offInt; p.fAct = 'shape'; } else p.fAct = 'call';
          } else {
            // Blisko piłki (do trackNear m) zawodnik przed piłką zostaje i przeszkadza (kontrpressing), dalej wraca.
            const ahead = fx(T, p.st.x) - fx(T, ball.x);
            const uT = FL.uTrack + FL.kAhead * clamp((ahead - C.recoverAhead) / 20, 0, 1) + FL.kPra * pra - FL.kFat * fat;
            p.fAct = ahead > C.recoverAhead && dist(p, ball.x, ball.y) > FL.trackNear && uT > FL.uShape ? 'track' : 'shape';
          }
        } else {
          p.fAct = 'support';
          if (ctl && ctl.team === T && RUNNERS.has(p.pos) && p.runUntil <= t && !T.players.some((m) => m.runUntil > t)) {
            const pa = fx(T, p.st.x);
            const O = other(T); const rivs = flRivs; rivs.length = 0;
            for (const q of O.players) { const g = ghostOf(p, q); if (g) rivs.push({ st: { x: g.st.x, y: g.st.y }, gk: q.gk }); }
            const ln = seenLine(T, rivs);
            if (pa <= ln - 0.3 && pa >= ln - 15) {
              let gkA = GX;
              for (const g of rivs) if (g.gk) gkA = fx(T, g.st.x);
              const space = gkA - ln;
              const hf = pressOf(ctl).n === 0 ? 1 : 0;
              const uRun = FL.uRun + FL.kRuc * (duelAttr(p, 'RUC') - 10) / 10 + FL.kSpace * clamp(space / 25, 0, 1) + FL.kFreeH * hf - FL.kFat * fat;
              const pick = softPick(rDec, [{ u: uRun, run: true }, { u: FL.uStay, run: false }], FL.tau0);
              if (pick.run) {
                p.runUntil = t + C.runT; p.runAx = Math.min(100, ln + C.runLen);
                const py = fy(T, p.st.y);
                p.runAy = clamp(p.pos === 'NAP' ? py + clamp(fy(T, ball.y) - py, -C.runCh, C.runCh) : py, C.ayMin, C.ayMax);
                p.fAct = 'run';
              }
            }
          }
        }
        if (p.fAct === 'track' && prev !== 'track') p.zN = -1; // nowy cel od razu (sprint powrotny)
      }
    }
  }

  // ---- Wybór akcji z piłką (spec 4) ----
  function holderDecide(mode = 'open') {
    if (C.flow && mode === 'open') { flowDecide(); return; } // przepływ decyzji: gra z piłką; wznowienia bez zmian
    const A = ctl; const T = A.team; const O = other(T); const K = T.k;
    const ax = fx(T, A.st.x); const ay = fy(T, A.st.y);
    const P = pressOf(A);
    const counter = T.state === 'PO_ODBIORZE' && t - T.stateT < C.counterT;
    const inS3 = ax >= C.s3Ax; const inS1 = ax < C.s1Ax;
    const ballT = t - ctlSince;
    // Strzał (4.7).
    if (mode === 'open' && t - A.lastShot >= C.shotGap) {
      const q = xgOf(T, A.st.x, A.st.y);
      const k = P.n >= 1 && inS3 ? 0.8 : 1;
      void k;
      if (q.dist <= C.shotA[0] && q.ang >= C.shotA[1]) { S.decisions.shot++; shoot(A, P.n, false); return; }
      if (q.dist > C.shotC[0] && q.dist <= C.shotD[0] && q.ang >= C.shotD[1] && P.n === 0 && (A.pos === 'NAP' || A.pos === 'OP')
        && ballT > C.shotD[3] && rDec.next() < C.shotD[2]) { S.decisions.shot++; shoot(A, P.n, false); return; }
    }
    // A2: biegi za linię przy każdej decyzji wolnego posiadacza (nie tylko przy prowadzeniu), spec 1.8-1.9, 4.4.
    if (C.a2runs && mode === 'open' && P.n <= 1 && ax >= C.s1Ax) startRuns(T, C.a2RunK);
    const opts = optsBuf; opts.length = 0;
    if (mode === 'open' && t - A.lastShot >= C.shotGap && P.n < 2) {
      const q = xgOf(T, A.st.x, A.st.y);
      const k = P.n >= 1 && inS3 ? 0.8 : 1;
      let v = -Infinity;
      if (q.dist > C.shotA[0] && q.dist <= C.shotB[0] && q.ang >= C.shotB[1] && P.n <= 1 && q.xg >= C.shotB[2] * k) v = q.xg * C.xgK;
      else if (q.dist > C.shotB[0] && q.dist <= C.shotC[0] && q.ang >= C.shotC[1] && (P.n === 0 || P.tmin >= 0.8)
        && q.xg >= C.shotC[2] * k * (counter ? 0.8 : 1)) v = -(q.xg * C.xgK); // wiersz C: dopiero po ocenie podań
      if (v > -Infinity) opts.push({ kind: 'shot', v, rowC: v < 0 });
    }
    // Podania: wstępny wybór kandydatów, ocena pass.js.
    const maxLen = mode === 'throw' ? C.throwMax : mode === 'gk' ? C.longLen[1] + 5 : C.longLen[1];
    const line = Math.max(T.lineOpp, ax, GX / 2);
    const offErr = C.offSd * (1 - duelAttr(A, 'WIZ') / 150);
    const pre = [];
    for (const m of T.players) {
      if (m === A) continue;
      const d = dist(m, A.st.x, A.st.y);
      if (d < C.passLen[0] || d > maxLen) continue;
      if (m.gk && (mode !== 'open' || d > C.gkPassMax || t - T.lastGkPass < C.gkGap || pressOf(m).tmin <= C.gkPressDt)) continue;
      const ma = fx(T, m.st.x);
      // Zespół 2D: podający widzi wbiegającego z opóźnieniem offLag s (podanie wychodzi chwilę po decyzji), więc
      // napastnik w biegu do przodu wydaje mu się o tyle bliżej, ile przebiegł w tym czasie (spóźnione podanie = spalony).
      const seen = ma - Math.max(0, m.st.vx * T.dir) * C.offLag;
      if (seen + rDec.gauss(0, 1) * offErr > line && ma > GX / 2) continue; // oceniony jako spalony
      if (mode === 'throw' && inS1 && T.throwBack && ma - ax > 2) continue;
      const gain = ma - ax;
      let open = Infinity;
      for (const q of O.players) { const dq = dist(q, m.st.x, m.st.y); if (dq < open) open = dq; }
      // A1: ruch odbiorcy do przodu (m/s w stronę bramki rywala) premiowany, zwrot do podającego w retT s karany.
      // Zespół 2D: ruch w poprzek albo do piłki (zgubienie krycia) też liczy się jako ruch odbiorcy (showK x prędkość);
      // zwrot do podającego premiowany tylko, gdy ten biegnie do przodu (klepka „podaj i biegnij”).
      const ret = m === A.gotFrom && t - A.gotT < C.retT;
      const vf = ret ? m.st.vx * T.dir : Math.max(m.st.vx * T.dir, C.showK * speedOf(m.st));
      pre.push({ m, d, gain, vf, ret, sc: 0.35 * clamp(gain, -10, 20) / 20 + 0.5 * Math.min(open, 10) / 10 - 0.004 * d
        + C.preMove * clamp(vf / 4, -0.5, 1) - (ret ? C.preRet : 0) });
    }
    // Prostopadłe (4.4): odbiorca w biegu za linię, w chwili podania nie na spalonym, P <= 1. Przy A2 każdy biegnący
    // z listy kandydatów (nie tylko z najlepszych passCand) i także tuż po starcie biegu (kierunek do celu biegu).
    const tryThrough = (m) => {
      if (!(mode === 'open' && m.runUntil > t && P.n <= 1 && !m.gk)) return;
      const runDir = speedOf(m.st) > OB.runV ? [m.st.vx, m.st.vy] : C.a2runs ? [fx(T, m.runAx) - m.st.x, fy(T, m.runAy) - m.st.y] : null;
      const sp = runDir ? spacePoint(ball.x, ball.y, m, runDir, bp) : null;
      if (sp) {
        const L2 = hyp(sp.x - ball.x, sp.y - ball.y);
        if (L2 >= C.throughLen[0] && L2 <= C.throughLen[1]) {
          const c2 = evalPass(rDec, A, ball.x, ball.y, m, O.players, 'space', sp.x, sp.y, bp);
          if (c2.pOk >= (counter ? C.throughOkCtr : C.throughOk)) opts.push({ kind: 'through', m, c: c2, v: C.vThrough + C.qualK * (0.5 * c2.pOk + 0.35 + 0.15 * threatAt(fx(T, sp.x), fy(T, sp.y)) / 0.25) });
        }
      }
    };
    pre.sort((a, b) => b.sc - a.sc);
    let bestOk = 0; let bestC = null;
    const nC = Math.min(pre.length, C.passCand);
    for (let i = 0; i < nC; i++) {
      const { m, d, gain, vf, ret } = pre[i];
      const tl = Math.min(OB.feetLead, d / OB.laneV);
      const long = d >= C.longLen[0];
      // Zespół 2D: długie do przodu do napastnika lub skrzydłowego na linii spalonego idzie za plecy obrońców, longAhead m
      // przed niego w stronę bramki (najdalej do ax 99), nie do nogi: wbiega na piłkę, a za mocne podanie zbiera bramkarz
      // albo wychodzi na rzut od bramki. [SZAC]
      // Zespół 2D: długość z taktyki (K.longAhead, krótkie podania bliżej); podający pod presją (P >= 1) nie ma czasu
      // wyważyć piłki w wolne pole i gra bliżej napastnika, najwyżej longAheadP m. [SZAC]
      const ahead = long && gain >= 0 && mode === 'open' && RUNNERS.has(m.pos) && fx(T, m.st.x) >= line - 5
        ? Math.max(0, Math.min(P.n >= 1 ? Math.min(K.longAhead, C.longAheadP) : K.longAhead, 99 - fx(T, m.st.x))) : 0;
      const tx = clamp(m.st.x + m.st.vx * tl + T.dir * ahead, 1, GX - 1); const ty = clamp(m.st.y + m.st.vy * tl, 1, GW - 1);
      // Długie do tyłu (w stronę własnej bramki) po ziemi, nie górą: górne podanie wsteczne z rozrzutem dawało samobóje.
      const kind = (long && gain >= 0) || mode === 'gk' && d > 30 ? 'loft' : 'feet';
      const c = evalPass(rDec, A, ball.x, ball.y, m, O.players, kind, tx, ty, bp);
      if (c.pOk > bestOk) { bestOk = c.pOk; bestC = { m, c }; }
      const qual = 0.5 * c.pOk + 0.35 * clamp(gain, -10, 20) / 20 + 0.15 * threatAt(fx(T, tx), fy(T, ty)) / 0.25;
      const pp = P.n >= 1 ? 1 : 0;
      const mv = C.vMove * clamp(vf / 4, 0, 1);
      if (long) {
        const switchW = Math.abs(fy(T, m.st.y) - ay) > 30 && pressOf(m).n === 0 && ax >= C.s1Ax && ax < C.s3Ax
          && d <= C.switchLen[1] && t - T.lastSwitch >= C.switchGap && laneFree(A, m, C.switchLane);
        let highPress = 0;
        for (const q of O.players) if (dist(q, ball.x, ball.y) < 30) highPress++;
        const exitP = (ax < 45 && (P.n >= 1 || highPress >= 2)) || mode === 'gk';
        // A1: długie do przodu bez presji (przerzut na wbiegającego, gra za linię), nie tylko wyjście spod pressingu.
        const prog = mode === 'open' && P.n === 0 && gain >= K.longGain && !m.gk;
        if ((switchW || exitP || prog) && c.pOk >= K.longOk) opts.push({ kind: 'long', m, c, v: K.vLong + C.vLongP2 * (P.n >= 2 ? 1 : 0) + C.vLongHigh * (highPress >= 2 ? 1 : 0) + (prog ? K.vLongProg : 0) + mv + C.qualK * qual, sw: switchW, prog });
      } else if (gain >= C.fwdGain && c.pOk >= C.fwdOk && !(P.n >= 1 && inS3 && c.pOk < 0.8)) {
        opts.push({ kind: 'fwd', m, c, v: K.vFwd - C.vFwdP * pp + mv + C.qualK * qual });
      } else if (d <= C.safeLen && c.pOk >= C.safeOk) {
        opts.push({ kind: 'safe', m, c, v: K.vSafe + C.vSafeP * pp - (ret ? C.vRet : 0) + C.qualK * qual });
      } else if (mode !== 'open') {
        opts.push({ kind: 'safe', m, c, v: K.vSafe - 0.3 + C.qualK * qual });
      }
      if (!C.a2runs) tryThrough(m);
    }
    if (C.a2runs) for (const { m } of pre) tryThrough(m);
    // Strzał z wiersza C (4.7) tylko bez podania do przodu z s >= 1,2 s (fwd, prostopadłe).
    const sc = opts.findIndex((o) => o.kind === 'shot' && o.rowC);
    if (sc >= 0) {
      if (opts.some((o) => o.kind === 'fwd' || o.kind === 'through')) opts.splice(sc, 1); else opts[sc].v = -opts[sc].v;
    }
    // Podanie długie jako wyjście spod presji tylko bez bezpiecznego krótkiego (spec 4.8 p. 1); zmiana skrzydła (p. 2)
    // i długie do przodu bez presji (A1) zostają mimo opcji bezpiecznej.
    if (opts.some((o) => o.kind === 'safe' || o.kind === 'fwd' || o.kind === 'through')) {
      for (let i = opts.length - 1; i >= 0; i--) if (opts[i].kind === 'long' && !opts[i].sw && !opts[i].prog && mode === 'open') opts.splice(i, 1);
    }
    if (mode === 'open') {
      // Dośrodkowanie (4.6).
      const wing = ay <= C.wingAy || ay >= GW - C.wingAy;
      if (wing && ax >= C.crossAx) {
        let inBoxN = 0;
        for (const m of T.players) if (m !== A && fx(T, m.st.x) >= C.boxAx - 4 && Math.abs(fy(T, m.st.y) - GY) <= 20.16) inBoxN++;
        if (inBoxN >= K.crossNeed && (P.n <= 1 || ballT >= 2)) opts.push({ kind: 'cross', v: C.vCross });
      }
      // Prowadzenie (4.5) i pojedynek 1 na 1 (M2).
      const no = nearestOpp(A);
      const freeLen = inS1 && ax < 25 ? C.freeAheadS1 : C.freeAhead;
      const [gx, gy] = dirToGoal(T, A.st.x, A.st.y, wing && inS3);
      let blocked = false;
      for (const q of O.players) {
        const qx = q.st.x - A.st.x; const qy = q.st.y - A.st.y;
        const al = qx * gx + qy * gy;
        if (al > 0 && al < freeLen && Math.abs(-gy * qx + gx * qy) < 3) { blocked = true; break; }
      }
      const carryOk = !blocked && P.n <= (inS1 && ax < 25 ? 0 : 1) && no.d >= C.carryNear && t - carryFrom < C.carryMax
        && !(inS1 && P.tmin <= 0.8);
      // A1: wolny posiadacz (bez rywala w freeR m) z wolną drogą prowadzi piłkę do przodu przed podaniem w bok (spec 4.2 p. 5-6).
      if (carryOk) opts.push({ kind: 'carry', v: C.vCarry - C.vCarryP * (P.n >= 1 ? 1 : 0) + (P.n === 0 && no.d >= C.freeR ? C.vCarryFree : 0), gx, gy, free: P.n === 0 && no.d >= C.freeR });
      if (no.d <= DU.feintR && P.n <= 1 && !inS1 && t - carryFrom < C.carryMax) {
        const D = no.q;
        const dx = D.st.x - A.st.x; const dy = D.st.y - A.st.y;
        if (dx * gx + dy * gy > 0 && t >= D.lagUntil) {
          const set = 1 - clamp01(speedOf(D.st) / DU.rushV);
          const pF = dribbleChance(A, D, { set, rush: 1 - set });
          opts.push({ kind: 'drib', v: C.vDrib + (pF - 0.5), pF, D, gx, gy });
        }
      }
      // Wybicie (4.2 p. 8): P >= 2 w S1 bez partnera z pOk >= 0,7.
      // Zespół 2D: także P >= 1 blisko własnej bramki (ax < clearAx): obrońca pod naciskiem wybija, nie rozgrywa.
      if (inS1 && (P.n >= 2 || (P.n >= 1 && ax < C.clearAx)) && bestOk < 0.7) opts.push({ kind: 'clear', v: 0.6 });
    }
    if (!opts.length) {
      if (mode !== 'open') { opts.push({ kind: 'clear', v: 0 }); } else {
        // Brak opcji: osłona i prowadzenie wolno przy nodze (najwyżej do limitu prowadzenia), potem najlepsze podanie.
        if (t - carryFrom < C.carryMax) { const [gx, gy] = dirToGoal(T, A.st.x, A.st.y, false); opts.push({ kind: 'carry', v: 0, gx, gy, slow: true }); } else if (bestC) opts.push({ kind: 'safe', m: bestC.m, c: bestC.c, v: 0 }); else opts.push({ kind: 'clear', v: 0 });
      }
    }
    let mx = -Infinity;
    for (const o of opts) if (o.v > mx) mx = o.v;
    let tot = 0;
    for (const o of opts) { o.w = Math.exp((o.v - mx) / C.tau); tot += o.w; }
    let r = rDec.next() * tot; let ch = opts[opts.length - 1];
    for (const o of opts) { r -= o.w; if (r < 0) { ch = o; break; } }
    S.decisions[ch.kind] = (S.decisions[ch.kind] ?? 0) + 1;
    switch (ch.kind) {
      case 'shot': shoot(A, P.n, false); return;
      case 'cross': doCross(A, ax >= C.cutAx); return;
      case 'clear': doClear(A); return;
      case 'carry': case 'drib': {
        if (ch.kind === 'drib') {
          const ok = rPoj.next() < ch.pF;
          if (ok) { ch.D.lagUntil = Math.max(ch.D.lagUntil, t + DU.feintLag); ev('drybling', `${A.label}: zwód udany, mija ${ch.D.label}`); } else { ch.D.readUntil = t + DU.readT; ev('drybling', `${A.label}: zwód nieudany`); }
          const side = rPoj.next() < 0.5 ? -1 : 1; const a0 = Math.atan2(ch.gy, ch.gx) + side * DU.cutDeg * DEG;
          A.tgt.x = clamp(A.st.x + Math.cos(a0) * DU.aimLen, 1, GX - 1); A.tgt.y = clamp(A.st.y + Math.sin(a0) * DU.aimLen, 1, GW - 1);
          A.opts.speed = levelSpeed(A.par, ok ? 'sprint' : 'jog', A.st.fatigue) * DU.carryK;
          A.next = t + DU.feintT;
        } else {
          A.tgt.x = clamp(A.st.x + ch.gx * DU.aimLen, 1, GX - 1); A.tgt.y = clamp(A.st.y + ch.gy * DU.aimLen, 1, GW - 1);
          A.opts.speed = levelSpeed(A.par, ch.slow ? 'jog' : 'run', A.st.fatigue) * DU.carryK;
          // A1: wolny prowadzący trzyma decyzję carryHold s (bez nowego losowania co 0,4 s), chyba że rywal dojdzie na nearR m.
          A.next = t + (ch.free ? C.carryHold : C.decideInt) * (1 + (rDec.next() - 0.5) * DU.decideJit);
          A.carryFree = !!ch.free;
        }
        A.opts.face = 'run'; A.opts.stop = false; A.tgtT = t;
        // Bieg za linię partnerów przy wolnym posiadaczu (spec 1.8-1.9).
        if (P.n <= 1 && ax >= C.s1Ax) startRuns(T);
        return;
      }
      default: doPass(A, ch.m, ch.c, ch.kind, P.n, ch.sw);
    }
  }
  /** Brak rywala w pasie w m od toru podania A -> m (spec 4.8 p. 2, zmiana skrzydła). */
  function laneFree(A, m, w) {
    for (const q of other(A.team).players) if (segDist(A.st.x, A.st.y, m.st.x, m.st.y, q.st.x, q.st.y) < w) return false;
    return true;
  }
  const optsBuf = [];
  const shotLog = [];
  // Ustawienie przy stałych fragmentach w chwili wykonania (do pomiarów i testów): mur i rzut karny.
  const spLog = [];
  const passLog = [];
  /** Kierunek prowadzenia: na bramkę rywala; na skrzydle w S3 wzdłuż linii do ax 95. */
  function dirToGoal(T, x, y, wing) {
    let tx = T.goal.x; let ty = T.goal.yc;
    if (wing && fx(T, x) < 95) { tx = fx(T, 96); ty = y; }
    const dx = tx - x; const dy = ty - y; const n = hyp(dx, dy) || 1;
    return [dx / n, dy / n];
  }
  // Zespół 2D (biegi a2runs): OP nie wbiega za linię (zostaje między liniami, wcześniej tłok z NAP).
  const RUNNERS = new Set(['NAP', 'SN', 'BP']);
  function startRuns(T, k = 1) {
    // Zespół 2D (a2runs): wbiega jeden naraz, reszta trzyma szerokość i linię (wcześniej kilku biegło do środka naraz).
    if (C.a2runs && T.players.some((m) => m.runUntil > t)) return;
    for (const p of T.players) {
      if (p === ctl || p.runUntil > t || !RUNNERS.has(p.pos)) continue;
      const pa = fx(T, p.st.x);
      if (pa > T.lineOpp - 0.3 || pa < T.lineOpp - 15) continue; // start tylko ze strony dozwolonej, blisko linii
      if (rDec.next() < k * T.k.runP * duelAttr(p, 'RUC') / MV.attrDef) {
        p.runUntil = t + C.runT;
        p.runAx = Math.min(100, T.lineOpp + C.runLen);
        // Zespół 2D (a2runs): skrzydłowy biegnie w swoim pasie, napastnik w kanał między obrońcami po stronie piłki.
        const py = fy(T, p.st.y);
        p.runAy = !C.a2runs ? clamp(py + (GY - py) * 0.25, C.ayMin, C.ayMax)
          : clamp(p.pos === 'NAP' ? py + clamp(fy(T, ball.y) - py, -C.runCh, C.runCh) : py, C.ayMin, C.ayMax);
        if (C.a2runs) return;
      }
    }
  }

  /**
   * Rozrzut wykonania z pass.js (scatterKick); dla kopnięć dłuższych niż scatterLen m rozrzut liczony jak dla scatterLen m
   * (M3 kalibrowano do ok. 25-30 m: dirLong dawał przy 40 m górą odchylenie ok. 48 st., piłka leciała do tyłu), tor
   * z prawdziwą długością.
   */
  function scatter(plan, A, press) {
    if (!(plan.len > C.scatterLen)) return scatterKick(rWyk, plan, A, press);
    const out = scatterKick(rWyk, { ...plan, len: C.scatterLen }, A, press);
    out.len = plan.len;
    return out;
  }
  /**
   * Zespół 2D: błąd podania w meczu większy passErrK razy niż w czystym kopnięciu z M3 (podanie w biegu, po obrocie,
   * piłka nie ułożona do nogi); kierunek i siła z tego samego losowania, przeliczone od planu bazowego.
   */
  function passErr(plan, base) {
    const K = C.passErrK;
    if (K === 1) return plan;
    const eDir = plan.errDeg * K; const eV = plan.errV * K;
    const k = base.kind === 'loft' ? Math.sqrt(Math.max(0, 1 + eV)) : 1 + eV;
    return { ...plan, dir: base.dir + eDir * DEG, vh: base.vh * k, vz: base.vz * k, errDeg: eDir, errV: eV };
  }
  /**
   * Przepływ decyzji: błąd wykonania podania lub dośrodkowania K x (1 + bodyK x kąt między ciałem a kierunkiem kopnięcia
   * / 180 st.) x (1 + spdK x nadwyżka prędkości ponad spd0 m/s / 5): podanie za siebie i w pełnym biegu mniej dokładne.
   */
  function flowErr(plan, base, A, K) {
    const body = Math.abs(wrapAngle(base.dir - A.st.face)) / Math.PI;
    const k = K * (1 + FL.bodyK * body) * (1 + FL.spdK * Math.max(0, speedOf(A.st) - FL.spd0) / 5);
    const eDir = plan.errDeg * k; const eV = plan.errV * k;
    const kv = base.kind === 'loft' ? Math.sqrt(Math.max(0, 1 + eV)) : 1 + eV;
    return { ...plan, dir: base.dir + eDir * DEG, vh: base.vh * kv, vz: base.vz * kv, errDeg: eDir, errV: eV };
  }
  function doPass(A, M, c, kind, press, sw, fl = false) {
    const T = A.team;
    const plan = fl ? flowErr(scatter(c.plan, A, press), c.plan, A, FL.passK) : passErr(scatter(c.plan, A, press), c.plan);
    const path = kickPath(ball.x, ball.y, plan, bp);
    // Zespół 2D: sędzia ocenia spalonego wobec linii w chwili podania (offLine), nie wobec linii z ostatniej decyzji
    // drużyny (co decideInt s); podający widzi linię z opóźnieniem, więc obrona wychodząca do przodu łapie na spalonym.
    const line = Math.max(offLine(T), fx(T, ball.x), GX / 2);
    const off = !M.gk && fx(T, M.st.x) > line;
    const rec = { t, kind, from: A, recv: M, len: c.plan.len, errDeg: plan.errDeg, errV: plan.errV, result: null, offside: off, pOk: c.pOk };
    // Sędzia asystent (offs): odległość od linii w chwili podania; błędna chorągiewka tylko przy linii obrońców (nie piłki).
    if (OFFS) rec.offM = M.gk || offLine(T) < Math.max(fx(T, ball.x), GX / 2) ? (off ? 99 : -99) : fx(T, M.st.x) - line;
    passLog.push(rec);
    T.st.passes++;
    if (kind === 'long') T.st.longPasses++;
    if (kind === 'through') T.st.through++;
    if (sw) T.lastSwitch = t;
    if (M.gk) T.lastGkPass = t;
    launch(path, A, rec, PS.kickExcl, `podanie-${plan.kind}`);
    for (const d of other(T).players) d.readUntil = Math.max(d.lagUntil, t + readDelay(rRuch, d, A, plan.kind, c.plan.len));
    M.readUntil = t + OB.recvRead; M.runUntil = Math.min(M.runUntil, t);
    const name = kind === 'through' ? 'prostopadle' : kind === 'long' ? (sw ? 'długo na drugie skrzydło' : 'długo') : plan.kind === 'loft' ? 'górą' : kind === 'fwd' ? 'do przodu' : 'krótko';
    ev('podanie', `${A.label} podaje ${name} do ${M.label} (${Math.round(c.plan.len)} m)`);
    A.next = t + A.par.reaction;
  }
  function doCross(A, cut, aim = null) {
    const T = A.team; const O = other(T);
    T.st.crosses++;
    let tx; let ty; let kind;
    if (aim) { tx = aim.x; ty = aim.y; kind = aim.loft ? 'loft' : 'feet'; } else
    if (cut) { tx = fx(T, 86 + rWyk.next() * 4); ty = fy(T, GY + (rWyk.next() * 2 - 1) * 6); kind = 'feet'; } else {
      const g = C.crossArea;
      tx = fx(T, g[0] + (rWyk.next() * 2 - 1) * g[2]); ty = fy(T, g[1] + (rWyk.next() * 2 - 1) * g[3]); kind = 'loft';
    }
    let M = null; let bd = Infinity;
    if (aim) M = aim.M; else
    for (const m of T.players) { if (m === A || m.gk) continue; const d = dist(m, tx, ty); if (d < bd) { bd = d; M = m; } }
    const plan0 = planKick(ball.x, ball.y, tx, ty, kind, bp);
    // Przepływ decyzji: dośrodkowanie w wybrane miejsce, błąd z DOS (dobry dośrodkowujący dokładniej) i presji.
    const plan = aim ? flowErr(scatter(plan0, A, pressureOn(A, O.players)), plan0, A,
      FL.passK * clamp(1 - FL.crossDos * (duelAttr(A, 'DOS') - 10), FL.crossK[0], FL.crossK[1]))
      : passErr(scatter(plan0, A, pressOf(A).n), plan0);
    // Zespół 2D: spalony także przy dośrodkowaniu z gry (przepis 11: zamierzony odbiorca przed piłką i przedostatnim rywalem
    // w chwili zagrania); wcześniej dośrodkowanie nigdy nie dawało spalonego. Rzut rożny bez spalonego (cornerCross).
    const offL = Math.max(offLine(T), fx(T, ball.x), GX / 2);
    const off = !M.gk && fx(T, M.st.x) > offL;
    const rec = { t, kind: 'cross', from: A, recv: M, len: plan0.len, errDeg: plan.errDeg, errV: plan.errV, result: null, offside: off, loft: kind === 'loft' };
    if (OFFS) rec.offM = M.gk || offLine(T) < Math.max(fx(T, ball.x), GX / 2) ? (off ? 99 : -99) : fx(T, M.st.x) - offL;
    T.st.passes++;
    // Zespół 2D: dośrodkowanie zablokowane przez rywala tuż przed dośrodkowującym (na torze piłki do crossBlock[0] m
    // przed nią, do crossBlock[1] m w bok, szansa crossBlock[2] x (1 - odległość / crossBlock[1])); zablokowana piłka
    // wychodzi za linię końcową (rożny) z szansą crossBlock[3], inaczej odbija się od nogi do tyłu albo w bok. [SZAC]
    const CB = C.crossBlock; const ux = Math.cos(plan.dir); const uy = Math.sin(plan.dir);
    for (const q of O.players) {
      if (q.gk) continue;
      const qx = q.st.x - ball.x; const qy = q.st.y - ball.y;
      const al = qx * ux + qy * uy;
      if (al < 0.3 || al > CB[0]) continue;
      const lat = Math.abs(-uy * qx + ux * qy);
      if (lat < CB[1] && rWyk.next() < CB[2] * (1 - lat / CB[1])) {
        rec.result = 'blok';
        ev('dosrodkowanie', `${A.label} ${cut ? 'zagrywa płasko wzdłuż pola bramkowego' : 'dośrodkowuje w pole karne'}`);
        ev('blok-dosr', `${q.label} blokuje dośrodkowanie ${A.label}`);
        if (rWyk.next() < (SETP ? SP.crossOutP : CB[3])) { awardCorner(T, ball.y < GY ? 0 : GW); return; }
        const a = plan.dir + Math.PI + (rWyk.next() * 2 - 1) * C.blockDeg * DEG;
        launch(ballPath(ball.x, ball.y, a, plan.vh * (C.blockV[0] + rWyk.next() * (C.blockV[1] - C.blockV[0])), 0, bp), q, null, PS.touchExcl, 'blok');
        lastCtlT = t;
        return;
      }
    }
    launch(kickPath(ball.x, ball.y, plan, bp), A, rec, PS.kickExcl, 'dosrodkowanie');
    if (GLOWA && GL.gk && GL.gkOpen) gkCrossCall(T, GL.stay[1]);
    for (const d of O.players) d.readUntil = Math.max(d.lagUntil, t + readDelay(rRuch, d, A, plan.kind, plan0.len));
    ev('dosrodkowanie', `${A.label} ${cut ? 'zagrywa płasko wzdłuż pola bramkowego' : 'dośrodkowuje w pole karne'}`);
  }
  function doClear(A) {
    const T = A.team;
    let tx = fx(T, 60 + rWyk.next() * 15); let ty = fy(T, 12 + rWyk.next() * 44);
    // Zespół 2D: wybicie z boku boiska (do clearWide m od linii bocznej) na aut, do przodu za linię boczną. [SZAC]
    if (Math.min(A.st.y, GW - A.st.y) < C.clearWide) { tx = fx(T, fx(T, A.st.x) + 15 + rWyk.next() * 20); ty = A.st.y < GY ? -8 : GW + 8; }
    const plan = scatter(planKick(ball.x, ball.y, tx, ty, 'loft', bp), A, 1);
    launch(kickPath(ball.x, ball.y, plan, bp), A, null, PS.kickExcl, 'wybicie');
    ev('wybicie', `${A.label} wybija piłkę daleko`);
  }

  // ---- Strzał (M4: resolveShot) ----
  /**
   * Zespół 2D: strzał z gry mniej celny K razy niż czyste uderzenie z M4 (w biegu, piłka nie ułożona, obrońca blisko,
   * słabsza noga); odchylenie kierunku i wysokości z tego samego losowania, plan przeliczony od celu. Rzut wolny i karny
   * bez zmian (piłka ułożona). Bez rozrzutu kierunek po rozrzucie przecina linię bramkową jak w scatterShot.
   */
  function shotErr(plan, x0, y0, ty, tz, g, K) {
    if (K === 1) return plan;
    const GS = ACT.goal.shot;
    const a0 = Math.atan2(ty - y0, g.x - x0);
    const a = a0 + wrapAngle(plan.dir - a0) * K;
    const z = tz > 0 && plan.reach ? Math.max(GS.zLow, tz + (plan.tz - tz) * K) : plan.tz;
    if (Math.cos(a) * (g.x - x0) > GS.dirEps) return planShot(x0, y0, y0 + Math.tan(a) * (g.x - x0), z, plan.speed, g);
    const out = planShot(x0, y0, ty, z, plan.speed, g);
    out.dir = a;
    out.ty = null;
    return out;
  }
  /**
   * Strzał zawodnika A. aim { ty, tz, v }: cel podany z decyzji stałego fragmentu (rzut wolny, karny), inaczej wybór
   * strony, rogu, wysokości i siły jak dotąd. wall { men, jump }: mur przy rzucie wolnym (blok z toru piłki, bez
   * losowania; zawodnicy muru nie biorą udziału w zwykłym bloku). pen { guess }: rzut karny (bramkarz w chwili
   * strzału sunie w stronę, którą wybrał).
   */
  function shoot(A, press, header, fkick = false, aim = null, wall = null, pen = null) {
    const T = A.team; const O = other(T); const gk = O.gk; const g = T.goal;
    A.lastShot = t;
    let ty; let tz; let v;
    if (aim) { ty = aim.ty; tz = aim.tz; v = aim.v; } else {
      const half = (g.y1 - g.y0) / 2;
      const gapL = Math.abs(gk.st.y - g.y0); const gapR = Math.abs(g.y1 - gk.st.y);
      const side = rWyk.next() < sig((gapR - gapL) / 0.8) ? 1 : -1;
      const am = rWyk.next() < C.aimCornerP ? C.aimIn : C.aimMid;
      ty = g.yc + side * half * (am[0] + rWyk.next() * (am[1] - am[0]));
      const zr = header ? C.headZ : rWyk.next() < C.highP ? C.zHigh : C.zLow;
      tz = zr[0] + rWyk.next() * (zr[1] - zr[0]);
      const vr = header ? C.headV : C.shotV;
      v = vr[0] + rWyk.next() * (vr[1] - vr[0]);
      // Gra w powietrzu: główka z rywalem na plecach, w pochyleniu, szczupakiem albo wolej z opadającej piłki: mnożnik
      // prędkości shotMod.v.
      if (shotMod) v *= shotMod.v;
    }
    const x0 = ball.x; const y0 = ball.y;
    // Gra w powietrzu: rozrzut takiego uderzenia shotMod.e razy większy niż zwykłego strzału z gry.
    const errK = fkick || pen ? 1 : (BODY ? C.bbShotErrK : C.shotErrK) * (shotMod ? shotMod.e : 1);
    const plan = shotErr(scatterShot(rWyk, A, x0, y0, ty, tz, v, g, pressureOn(A, O.players)), x0, y0, ty, tz, g, errK);
    const F = { path: ballPath(plan.x, plan.y, plan.dir, plan.vh, plan.vz, bp), off: 0 };
    if (pen) {
      // Bramkarz przy karnym: w chwili strzału już sunie w wybraną stronę (albo stoi na środku).
      gk.st.vx = 0; gk.st.vy = pen.guess * C.penDiveV;
    }
    // Mur (spec 6.4): pierwszy zawodnik muru na torze piłki na wysokości ciała blokuje strzał.
    // Leżący za murem (opcja fkLie): strzał po ziemi pod skaczącym murem zatrzymuje leżący (freekick.js lieBlock).
    const wb = wall ? (wallBlock(F.path, x0, y0, plan.dir, wall.men, wall.jump) ?? (wall.lie ? lieBlock(F.path, x0, y0, plan.dir, wall.lie) : null)) : null;
    if (wb) {
      const L0 = hyp(g.x - x0, g.yc - y0);
      T.st.shots++; T.st.blocked++; T.st.wallBlocked++;
      shotLog.push({ t: r2(t), team: T.side, dist: r2(L0), header, fk: fkick, onTarget: false, outcome: 'mur' });
      ev('strzal', `${A.label} strzela z rzutu wolnego z ${Math.round(L0)} m`, true, T);
      const a = plan.dir + Math.PI + (rWyk.next() * 2 - 1) * C.blockDeg * DEG;
      const vb = v * (C.blockV[0] + rWyk.next() * (C.blockV[1] - C.blockV[0]));
      launch(F.path, A, null, 9, 'strzal');
      flight.shot = { block: { q: wb.q, a, v: vb, wall: true, z: wb.z, jump: wall.jump }, T, A, tEv: wb.tb };
      return;
    }
    // Krok 3 (bodyBlock): blok strzału z ustawienia ciała obrońcy z pola (setpieces.js bodyBlock, bez losowania bloku);
    // piłka leci torem strzału do blokującego, odbicie (kierunek, prędkość, rożny) według tego, czym trafiła (bbOut).
    if (!header && !pen && BODY) {
      const L0 = hyp(g.x - x0, g.yc - y0);
      const men = [];
      for (const q of O.players) if (!q.gk && !q.wall) men.push(q);
      const bb = bodyBlock(F.path, x0, y0, plan.dir, men, C.blockMin, L0 - 1);
      if (bb) {
        T.st.shots++; T.st.blocked++;
        shotLog.push({ t: r2(t), team: T.side, dist: r2(L0), header, fk: fkick, onTarget: false, outcome: 'blok' });
        ev('strzal', `${A.label} strzela z ${Math.round(L0)} m`, true, T);
        const R = C.bbOut[bb.how !== 'cialo' ? 'leg' : bb.face === 'przod' ? 'body' : 'turned'];
        const dg = hyp(g.x - bb.q.st.x, g.yc - bb.q.st.y);
        const out = R[0] + (dg < C.bbOutD[0] ? C.bbOutD[2] : dg > C.bbOutD[1] ? -C.bbOutD[2] : 0);
        const side = rWyk.next() < 0.5 ? -1 : 1;
        const a = plan.dir + Math.PI + side * (R[1] + rWyk.next() * (R[2] - R[1])) * DEG;
        const vb = v * (R[3] + rWyk.next() * (R[4] - R[3]));
        launch(F.path, A, null, 9, 'strzal');
        flight.shot = { block: { q: bb.q, a, v: vb, out, how: bb.how }, T, A, tEv: bb.tb };
        return;
      }
    }
    // Blok strzału (prog.): rywal z pola na linii strzału (rzut na kierunek lotu przed bramką, odległość od linii
    // do blockR m) blokuje z szansą blockP x (1 - odległość / blockR); piłka odbija się w bok albo do tyłu.
    if (!header && !pen && !BODY) {
      const ux = Math.cos(plan.dir); const uy = Math.sin(plan.dir);
      const L0 = hyp(g.x - x0, g.yc - y0);
      for (const q of O.players) {
        if (q.gk || q.wall) continue;
        const qx = q.st.x - x0; const qy = q.st.y - y0;
        const al = qx * ux + qy * uy;
        if (al < C.blockMin || al > L0 - 1) continue;
        const lat = Math.abs(-uy * qx + ux * qy);
        if (lat < C.blockR && rWyk.next() < C.blockP * (1 - lat / C.blockR)) {
          T.st.shots++; T.st.blocked++;
          shotLog.push({ t: r2(t), team: T.side, dist: r2(L0), header, fk: fkick, onTarget: false, outcome: 'blok' });
          ev('strzal', `${A.label} strzela z ${Math.round(L0)} m`, true, T);
          // B2: piłka leci torem strzału do blokującego (bez przeniesienia w punkt bloku); odbicie w chwili dojścia.
          // B3: kierunek odbicia od odwrotnego do strzału +- blockDeg st. (najmniej 180 - blockDeg od kierunku na bramkę).
          const a = plan.dir + Math.PI + (rWyk.next() * 2 - 1) * C.blockDeg * DEG;
          const vb = v * (C.blockV[0] + rWyk.next() * (C.blockV[1] - C.blockV[0]));
          let tb = 0;
          for (; tb < C.blockTMax; tb += 0.02) { const c = pathAt(F.path, tb, pA); if ((c.x - x0) * ux + (c.y - y0) * uy >= al) break; }
          launch(F.path, A, null, 9, 'strzal');
          flight.shot = { block: { q, a, v: vb }, T, A, tEv: tb };
          return;
        }
      }
    }
    const blockers = [];
    for (const p of ALL) if (p !== A && !p.gk && !p.off) blockers.push({ x: p.st.x, y: p.st.y });
    const res = resolveShot(gk.st, gk.kp, F, { goal: g, bp, origin: { x: x0, y: y0 }, blockers, header: GLOWA && header, near: GLOWA && !header && !fkick && !pen }, rBr);
    T.st.shots++;
    shotLog.push({ t: r2(t), team: T.side, dist: r2(hyp(g.x - x0, g.yc - y0)), header, fk: fkick, pen: !!pen, onTarget: res.onTarget, outcome: res.outcome });
    if (header) T.st.headers++;
    if (res.onTarget) T.st.onTarget++;
    const dd = Math.round(hyp(g.x - x0, g.yc - y0));
    const how = header ? 'strzela głową' : pen ? 'strzela z rzutu karnego' : fkick ? 'strzela z rzutu wolnego' : 'strzela';
    ev('strzal', `${A.label} ${how}${pen ? '' : ` z ${dd} m`}${res.onTarget ? ' (celnie)' : ''}`, true, T);
    let tEv = res.contact ? res.contact.t : res.res0.cross ? res.res0.t : null;
    launch(F.path, A, null, 9, 'strzal');
    flight.shot = { res, T, A, tEv, F, pen: !!pen };
    if (tEv === null) {
      flight.shot = null; flight.exclUntil = t + PS.touchExcl;
      if (pen) ev('karny-wynik', `Rzut karny niewykorzystany: ${A.label} ${res.outcome === 'nad' ? 'nad bramką' : 'obok bramki'}`, true, T);
    }
    if (res.contact) gk.dive = { x: res.contact.x, y: res.contact.y };
  }
  function resolveShotEvent() {
    const sh = flight.shot;
    if (sh.block) {
      const { q, a, v } = sh.block;
      flight.shot = null;
      if (sh.block.wall) ev('blok', `Mur: ${q.label} blokuje strzał ${sh.block.jump ? 'w wyskoku' : 'stojąc'}`, true, sh.T);
      else ev('blok', `${q.label} blokuje strzał`);
      // Zespół 2D: zablokowany strzał często wychodzi za linię końcową (rzut rożny), z szansą blockOutP; przy bloku
      // z ciała (krok 3) z szansą out według tego, czym trafiła piłka i jak blisko bramki (bbOut, bbOutD).
      if (rWyk.next() < (sh.block.out ?? C.blockOutP)) { awardCorner(sh.T, ball.y < GY ? 0 : GW); return; }
      launch(ballPath(ball.x, ball.y, a, v, 0, bp), q, null, PS.touchExcl, 'blok');
      lastCtlT = t;
      return;
    }
    const { res, T } = sh; const O = other(T); const gk = O.gk;
    flight.shot = null;
    gk.dive = null;
    const out = res.outcome;
    if (res.saved && out !== 'gol') { O.st.saves++; } // gol mimo dotknięcia bramkarza nie jest obroną
    if (sh.pen) {
      if (out === 'gol') T.st.penGoals++;
      const txt = out === 'gol' ? `Rzut karny wykorzystany: ${sh.A.label}` : res.saved ? `Rzut karny obroniony: ${gk.label}`
        : `Rzut karny niewykorzystany: ${sh.A.label} ${out === 'slupek' ? 'w słupek' : out === 'poprzeczka' ? 'w poprzeczkę' : out === 'nad' ? 'nad bramką' : 'obok bramki'}`;
      ev('karny-wynik', txt, true, T);
    }
    if (out === 'gol') { goalScored(T, sh.A, res.touched ? ' (mimo dotknięcia bramkarza)' : ''); return; }
    if (out === 'zlapanie') {
      ev('obrona', `${gk.label} łapie piłkę`, true, T);
      gk.dive = null;
      ball.x = gk.st.x; ball.y = gk.st.y; ball.z = 0;
      gainControl(gk);
      setDead('gk', O, gk.st.x, gk.st.y, '');
      return;
    }
    if (out === 'rozny') {
      if (res.saved) ev('obrona', `${gk.label} broni na rzut rożny`, true, T);
      else ev('niecelny', `Strzał obok, ${gk.label} jeszcze trąca piłkę`);
      awardCorner(T, ball.y < GY ? 0 : GW);
      return;
    }
    if (out === 'slupek' || out === 'poprzeczka') {
      // Obrona liczona w statystyce ma swoje zdarzenie także przy piłce trąconej na słupek lub poprzeczkę.
      if (res.saved) ev('obrona', `${gk.label} trąca piłkę`, true, T);
      ev(out === 'slupek' ? 'slupek' : 'poprzeczka', `Piłka trafia w ${out === 'slupek' ? 'słupek' : 'poprzeczkę'}`, true, T);
    } else if (out === 'odbicie') {
      ev('obrona', `${gk.label} odbija strzał`, true, T);
      // Zespół 2D: bramkarz odbija strzał w bok, za linię końcową (rzut rożny), z szansą parryOutP. [SZAC]
      if (rBr.next() < C.parryOutP) { awardCorner(T, ball.y < GY ? 0 : GW); return; }
    } else if (out === 'obok' || out === 'nad') {
      ev('niecelny', `Strzał ${out === 'obok' ? 'obok bramki' : 'nad bramką'}`);
    }
    if (res.F2) {
      const off = res.F2.off ?? 0;
      launch(res.F2.path, res.touched ? gk : sh.A, null, PS.touchExcl, 'odbicie', off);
      flight.t0 = t - off; // tor po kontakcie od tej chwili
      lastCtlT = t;
      return;
    }
    // Strzał obok lub nad: piłka leci dalej, wyjście z boiska rozstrzyga ballOutCheck.
    launch(sh.F.path, sh.A, null, 99, 'strzal-obok');
    flight.t0 = t - sh.tEv;
  }

  // ---- Kontakt z piłką w locie albo luźną (jak M3: kto pierwszy na odcinku drogi piłki) ----
  const pA = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  const pB = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };
  const flightT = (tt) => tt - flight.t0;
  function contacts() {
    const pass = flight.pass;
    const passT = pass ? pass.from.team : flight.last ? flight.last.team : null;
    const fast = hyp(pB.vx, pB.vy) > DU.trapV;
    let who = null; let bu = Infinity; let bd = Infinity; let breach = 1;
    const letGo = letGoOut(passT);
    for (const p of ALL) {
      if (p.off) continue; // wykluczony (kartki)
      if (p === flight.last && t < flight.exclUntil) continue;
      if (letGo && p.team !== passT) continue;
      if (t < p.lagUntil && p.team !== passT) continue;
      const inOwnBox = p.gk && passT !== p.team && inBox(pB.x, pB.y, p.team.own);
      let reach; let zMax;
      if (inOwnBox) { reach = KP.claimR; zMax = (GKC || GLOWA) && flight.gkc && flight.gkc.go && flight.gkc.K === p ? (flight.gkc.glowa ? GL.gkZ : GC.claimZ) : KP.claimZ; } else {
        reach = !fast ? DU.pickR : p.team === passT ? PS.recvR : t < p.readUntil ? PS.reflexR : PS.intR;
        // Gra w powietrzu: zasięg głowy z skoczności (headReach) zamiast jednego headZ dla wszystkich.
        const hz = GLOWA && !p.gk ? headReach(p) : PS.headZ;
        zMax = p.team === passT ? (inBox(pB.x, pB.y, p.team.goal) ? hz : PS.ctrlZ) : hz;
      }
      const d = segDist(pA.x, pA.y, pB.x, pB.y, p.st.x, p.st.y);
      if (d > reach) continue;
      const u = segU;
      const z = pA.z + (pB.z - pA.z) * u;
      if (z > zMax) continue;
      if (u < bu || (u === bu && d < bd)) { who = p; bu = u; bd = d; breach = reach; }
    }
    if (!who) return;
    const c = pathAt(flight.path, flightT(t - DT + bu * DT), pA);
    ball.x = c.x; ball.y = c.y; ball.z = c.z;
    const vb = hyp(c.vx, c.vy);
    // Gra w powietrzu: pojedynek główkowy w polu karnym; zwycięzca przejmuje kontakt (bez przenoszenia zawodników).
    let duel = null;
    if (GLOWA && GL.duel && c.z > GL.headMin) { duel = aerialContest(who, c, passT); if (duel) who = duel.win; }
    const T = who.team;
    // Bramkarz we własnym polu karnym: łapie albo odbija.
    if (who.gk && passT !== T && inBox(c.x, c.y, T.own)) {
      // Bramkarz przy rożnym (gkc): łapie częściej bez tłoku, w tłoku (rywale do crowdR m) piąstkuje.
      let pC = C.gkCatch;
      const crossGl = GLOWA && flight.gkc && flight.gkc.glowa && flight.gkc.K === who;
      if (crossGl) {
        // Gra w powietrzu: dośrodkowanie łapie z CHW, w tłoku (rywale do catchR m) częściej piąstkuje.
        let n = 0; for (const q of other(T).players) if (!q.gk && !q.off && dist(q, who.st.x, who.st.y) < GL.catchR) n++;
        pC = gkCatchP(who, n);
      } else if (GKC && flight.gkc && flight.gkc.K === who) {
        let n = 0; for (const q of other(T).players) if (!q.gk && dist(q, who.st.x, who.st.y) < GC.crowdR) n++;
        pC = clamp(GC.catch[0] + GC.catch[1] * (duelAttr(who, 'CHW') - 10) - GC.catch[2] * n, 0.1, 0.95);
      }
      if (crossGl) T.st.gkClaims++;
      if (rBr.next() < pC) {
        if (pass) pass.result = pass.from.team === T ? 'ok' : 'przechwyt';
        if (pass && pass.from.team === T) T.st.passesOk++;
        ev('obrona', `${who.label} ${c.z > PS.ctrlZ ? 'łapie piłkę w powietrzu' : 'zbiera piłkę'}`);
        gainControl(who);
        if (pass && pass.from.team !== T) T.st.intercepts++;
        setDead('gk', T, who.st.x, who.st.y, '');
        return;
      }
      if (crossGl) {
        // Gra w powietrzu: piąstkowanie od bramki (w bok od osi bramka - piłka), daleko i wysoko.
        const own = T.own;
        const a = Math.atan2(c.y - own.yc, c.x - own.x) + (rBr.next() * 2 - 1) * GL.punchDeg * DEG;
        const v = KP.punchV[0] + rBr.next() * (KP.punchV[1] - KP.punchV[0]);
        launch(ballPath(c.x, c.y, a, v * Math.cos(KP.punchUp * DEG), v * Math.sin(KP.punchUp * DEG), bp), who, null, PS.touchExcl, 'piastkowanie');
      } else deflect(who, c, OB.defDeg, OB.defV, 'piastkowanie');
      ev('obrona', `${who.label} wybija piłkę pięściami`);
      return;
    }
    const g = { v: vb, z: c.z, air: c.air && c.z > PS.zFoot, press: 0, back: backOf(who.st, c.vx, c.vy), stretch: clamp01(bd / breach),
      off: pass && T === passT ? Math.abs(pass.errDeg ?? 0) / PS.offDeg + Math.abs(pass.errV ?? 0) / PS.offV : 0 };
    // Spalony: zamierzony odbiorca dotyka podania, które w chwili zagrania zastało go na spalonym.
    if (OFFS && pass && who === pass.recv && pass.offM !== undefined) {
      // Sędzia asystent (offs): przy spalonym blisko linii czasem nie widzi, przy odbiorcy tuż przed linią czasem
      // podnosi chorągiewkę błędnie; dalej od linii bez błędu.
      const m = pass.offM; const k = Math.abs(m) <= OF.tight[0] ? 0 : Math.abs(m) <= OF.tight[1] ? 1 : -1;
      const flag = pass.offside ? (k < 0 || rPoj.next() >= OF.miss[k]) : k >= 0 && rPoj.next() < OF.ff[k];
      if (flag) {
        T.st.offsides++;
        ev('spalony', `Spalony: ${who.label}`);
        setDead('offside', other(T), who.st.x, who.st.y, 'free');
        return;
      }
    } else if (pass && pass.offside && who === pass.recv) {
      if (rPoj.next() < C.refSee) {
        T.st.offsides++;
        ev('spalony', `Spalony: ${who.label}`);
        setDead('offside', other(T), who.st.x, who.st.y, 'free');
        return;
      }
    }
    // Faule (fouls): pojedynek główkowy, rywal z pola do aerR m od zawodnika przy piłce w powietrzu; faulujący atakujący
    // (drużyna zagrywająca) z szansą aerAtt, inaczej obrońca.
    if (FOULS && c.z > FO.aerZ && !who.gk) {
      let q = null; let qd = FO.aerR;
      for (const r of other(T).players) { if (r.gk) continue; const d = dist(r, who.st.x, who.st.y); if (d < qd) { qd = d; q = r; } }
      if (q) {
        const attFoul = rPoj.next() < FO.aerAtt;
        const fp = (T === (passT ?? possTeam)) === attFoul ? who : q; const vp = fp === who ? q : who;
        if (rPoj.next() < FO.aerP * agrK(fp) * (fp.yel ? CD.bookFoul : 1) * refW(fp.team.side) * boxW(fp, c.x, c.y)) {
          if (pass) pass.result = 'faul';
          extraFoul(fp, vp, 'aer', c.x, c.y, 'w walce o górną piłkę');
          return;
        }
      }
    }
    if (T === passT) {
      // Strzał głową w polu karnym rywala (spec 4.7 E).
      // Gra w powietrzu: główka już od headMin m; po wygranym pojedynku zawodnik odwrócony od bramki (ponad faceMax st.)
      // nie strzela, tylko przedłuża piłkę głową w stronę dalszego słupka.
      if (c.z > (GLOWA ? GL.headMin : PS.ctrlZ) && inBox(c.x, c.y, T.goal)) {
        if (pass) pass.result = 'glowa';
        if (duel && Math.abs(wrapAngle(Math.atan2(T.goal.yc - who.st.y, T.goal.x - who.st.x) - who.st.face)) > GL.faceMax * DEG) {
          flickOn(who, c);
          return;
        }
        shootHeader(who, duel ? GL.modDuel : null);
        return;
      }
      // Gra w powietrzu: piłka opadająca po dośrodkowaniu górą, do lowD m od bramki, rywal do lowOpp m: napastnik nie ma
      // czasu przyjąć, uderza od razu. lowZ[1]-headMin m główka w pochyleniu; lowZ[0]-lowZ[1] m szczupak z szansą
      // dive[0] + dive[1] x (GLO - 10), inaczej wolej (strzał nogą).
      if (GLOWA && pass && pass.kind === 'cross' && pass.loft && c.vz < 0 && c.z >= GL.lowZ[0] && inBox(c.x, c.y, T.goal)
        && hyp(T.goal.x - c.x, T.goal.yc - c.y) <= GL.lowD && nearestOpp(who).d <= GL.lowOpp) {
        pass.result = 'glowa';
        if (c.z >= GL.lowZ[1]) { shootHeader(who, GL.modStoop); return; }
        if (rWyk.next() < GL.dive[0] + GL.dive[1] * (duelAttr(who, 'GLO') - 10)) { shootHeader(who, GL.modDive); return; }
        shootHeader(who, GL.modVolley, false);
        return;
      }
      const p = C.flow ? flowRecv(who, g, c, vb) : vb <= DU.trapV && c.z <= PS.zFoot ? 1 : controlChance(who, g);
      if (rWyk.next() < p) {
        if (pass) { pass.result = 'ok'; T.st.passesOk++; }
        gainControl(who);
        return;
      }
      if (pass) pass.result = 'zle-przyjecie';
      ev('zle-przyjecie', `${who.label} źle przyjmuje piłkę`);
      deflect(who, c, OB.badDeg, OB.badV, 'zle-przyjecie');
      return;
    }
    if (c.z > PS.ctrlZ) {
      if (pass) pass.result = 'glowa-rywal';
      const own = T.own;
      // Zespół 2D: obrońca wybijający głową dośrodkowanie we własnym polu karnym często wybija za linię końcową
      // (rzut rożny), z szansą headOutP.
      if (inBox(c.x, c.y, own) && rWyk.next() < (SETP ? SP.headOutP : C.headOutP)) {
        ev('wybicie', `${who.label} wybija piłkę głową na rzut rożny`);
        awardCorner(other(T), c.y < GY ? 0 : GW);
        return;
      }
      const a = Math.atan2(c.y - own.yc, c.x - own.x) + (rWyk.next() * 2 - 1) * OB.headDeg * DEG;
      // Gra w powietrzu: wybicie po pojedynku krótsze (rywal przeszkadza), clearK prędkości.
      const v = (OB.headV[0] + rWyk.next() * (OB.headV[1] - OB.headV[0])) * (duel ? GL.clearK : 1);
      launch(ballPath(c.x, c.y, a, v * Math.cos(OB.headUp * DEG), v * Math.sin(OB.headUp * DEG), bp), who, null, PS.touchExcl, 'glowa');
      ev('wybicie', `${who.label} wybija piłkę głową`);
      return;
    }
    const p = vb <= DU.trapV && c.z <= PS.zFoot ? 1 : interceptChance(who, g);
    if (rWyk.next() < p) {
      if (pass) { pass.result = 'przechwyt'; T.st.intercepts++; ev('przechwyt', `${who.label} przechwytuje podanie`); } else ev('odbior', `${who.label} przejmuje luźną piłkę`);
      gainControl(who);
      if (FOULS && pass && pass.recv && pass.recv.team !== T) lateFoul(pass.recv, who);
      return;
    }
    if (pass) pass.result = 'tracenie';
    ev('tracenie', `${who.label} trąca piłkę`);
    deflect(who, c, OB.defDeg, OB.defV, 'tracenie');
  }
  /**
   * Przepływ decyzji: przyjęcie podania. Presja rywali na odbiorcy (x recvP) wchodzi do trudności; ruch odbiorcy na
   * piłkę (składowa prędkości przeciw kierunkowi lotu piłki, approachOf, do 1) poprawia logit szansy o kAppr; czekanie
   * w miejscu nic nie daje, odbiorca uciekający od piłki traci najwyżej połowę tej premii (piłka zagrana na wolne pole
   * w tempo biegu to normalne przyjęcie). Wolna, niska piłka przyjęta zawsze (jak bez przepływu).
   */
  function flowRecv(who, g, c, vb) {
    if (vb <= DU.trapV && c.z <= PS.zFoot) return 1;
    g.press = FL.recvP * pressureOn(who, other(who.team).players);
    const p0 = clamp(controlChance(who, g), 1e-6, 1 - 1e-6);
    const ap = Math.max(-0.5, approachOf(who.st, who.st.x - c.vx, who.st.y - c.vy));
    return sig(Math.log(p0 / (1 - p0)) + FL.kAppr * ap);
  }
  /**
   * Zespół 2D: piłka po ziemi zmierza za linię (koniec toru poza boiskiem, punkt wyjścia do letGoD m), ostatnio dotknięta
   * przez drużynę passT, a żaden jej zawodnik nie jest bliżej piłki niż letGoOpp m: rywal nie przyjmuje, tylko odprowadza
   * ją ciałem za linię (aut, od bramki albo rożny dla swojej drużyny). Nigdy przy piłce lecącej w światło bramki. [SZAC]
   */
  function letGoOut(passT) {
    if (!passT || pB.z > C.letGoZ) return false;
    const ex = flight.path.xEnd; const ey = flight.path.yEnd;
    if (ex >= 0 && ex <= GX && ey >= 0 && ey <= GW) return false;
    const dx = ex - pB.x; const dy = ey - pB.y;
    let u = 1;
    if (dx > 1e-9) u = Math.min(u, (GX - pB.x) / dx); else if (dx < -1e-9) u = Math.min(u, -pB.x / dx);
    if (dy > 1e-9) u = Math.min(u, (GW - pB.y) / dy); else if (dy < -1e-9) u = Math.min(u, -pB.y / dy);
    const ox = pB.x + dx * u; const oy = pB.y + dy * u;
    if ((ox <= 0.01 || ox >= GX - 0.01) && Math.abs(oy - GY) <= PITCH.goalWidth / 2 + 1) return false;
    if (hyp(ox - pB.x, oy - pB.y) > C.letGoD) return false;
    for (const q of passT.players) if (dist(q, pB.x, pB.y) < C.letGoOpp) return false;
    return true;
  }
  /** Uderzenie z powietrza od razu: główka (header) albo wolej; mod { v, e }: mnożnik prędkości i rozrzutu (gra w powietrzu). */
  function shootHeader(p, mod = null, header = true) {
    ctl = p; flight.path = null; flight.pass = null;
    lastCtl = p; lastCtlT = t; possTeam = p.team;
    shotMod = mod;
    shoot(p, pressOf(p).n, header);
    shotMod = null;
  }
  let shotMod = null; // gra w powietrzu: uderzenie z rywalem na plecach, w pochyleniu, szczupakiem, wolej
  /**
   * Gra w powietrzu (aerial.js): pojedynek główkowy o piłkę wyżej niż headMin m w polu karnym. who: pierwszy przy piłce;
   * rywal (także bramkarz we własnym polu karnym) do duelR m od punktu kontaktu, sięgający tej wysokości i spóźniony
   * najwyżej duelT s. Zwraca { win } albo null (czysta główka, bez pojedynku). Liczy pojedynki i wygrane drużyn.
   */
  function aerialContest(who, c, passT) {
    const box = inBox(c.x, c.y, T0.goal) ? T0.goal : inBox(c.x, c.y, T1.goal) ? T1.goal : null;
    if (!box) return null;
    const Ta = box === T0.goal ? T0 : T1; // drużyna atakująca tę bramkę
    const gc = flight.gkc;
    const zOf = (p) => (!p.gk ? headReach(p) : p.team !== Ta ? (gc && gc.glowa && gc.go && gc.K === p ? GL.gkZ : KP.claimZ) : -1);
    if (c.z > zOf(who)) return null;
    const lag = (p) => Math.max(0, dist(p, c.x, c.y) - (p.gk ? KP.claimR : PS.intR)) / Math.max(1, levelSpeed(p.par, 'sprint', p.st.fatigue));
    let q = null; let lq = Infinity;
    for (const r of other(who.team).players) {
      if (r.off || (r === flight.last && t < flight.exclUntil) || (t < r.lagUntil && r.team !== passT)) continue;
      if (gc && r === gc.cover) continue; // obrońca wołany przez bramkarza asekuruje bramkę, nie skacze
      if (dist(r, c.x, c.y) > GL.duelR || c.z > zOf(r)) continue;
      const l = lag(r);
      if (l <= GL.duelT && l < lq) { lq = l; q = r; }
    }
    if (!q) return null;
    const role = (p) => (p.team === Ta ? 'att' : 'def');
    const sit = (p, lead) => {
      const d = dist(p, c.x, c.y) || 1;
      return { lead, pos: role(p) === 'def' && goalSide(p, c.x, c.y, box),
        run: role(p) === 'att' && (p.st.vx * (c.x - p.st.x) + p.st.vy * (c.y - p.st.y)) / d > GL.runV };
    };
    const D = aerialDuel(rPoj, who, role(who), sit(who, lq), q, role(q), sit(q, 0), GL);
    who.team.st.aerDuels++; q.team.st.aerDuels++; D.win.team.st.aerWon++;
    if (D.win === q) ev('glowka-pojedynek', `${q.label} wygrywa walkę w powietrzu z ${who.label}`);
    return { win: D.win };
  }
  /** Gra w powietrzu: przedłużenie piłki głową w stronę dalszego słupka, flickD m przed linią bramkową. */
  function flickOn(who, c) {
    const g = who.team.goal; const far = c.y < g.yc ? 1 : -1;
    const tx = g.x - g.dir * GL.flickD; const ty = g.yc + far * (1 + rWyk.next() * 4);
    const a = Math.atan2(ty - c.y, tx - c.x);
    const v = GL.flickV[0] + rWyk.next() * (GL.flickV[1] - GL.flickV[0]);
    launch(ballPath(c.x, c.y, a, v * Math.cos(GL.flickUp * DEG), v * Math.sin(GL.flickUp * DEG), bp), who, null, PS.touchExcl, 'glowa');
    ev('przedluzenie', `${who.label} przedłuża piłkę głową`);
  }
  function deflect(who, c, spreadDeg, vRange, why) {
    const vb = hyp(c.vx, c.vy);
    const a0 = vb > MV.vStill ? Math.atan2(c.vy, c.vx) : who.st.face;
    const a = a0 + (rWyk.next() * 2 - 1) * spreadDeg * DEG;
    const v = Math.max(OB.deflMin, vb * (vRange[0] + rWyk.next() * (vRange[1] - vRange[0])));
    launch(ballPath(c.x, c.y, a, v, 0, bp), who, null, PS.touchExcl, why);
  }
  let segU = 0;
  function segDist(ax, ay, bx, by, px, py) {
    const dx = bx - ax; const dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let u = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    if (u < 0) u = 0; else if (u > 1) u = 1;
    segU = u;
    return hyp(ax + u * dx - px, ay + u * dy - py);
  }

  /** Ruch przy piłce w locie: odbiorca i najszybsi do toru z obu drużyn gonią, reszta trzyma ustawienie. */
  function flightMoves() {
    if (flight.shot) return;
    if (GLOWA && flight.gkc) gkCrossRedo();
    const pass = flight.pass;
    const tf = flightT(t);
    // Zespół 2D: piłka już leży (koniec toru): earliestReach szuka tylko w czasie toczenia, więc nikt jej nie gonił
    // i mecz stał (np. ziarno 2: piłka leżała na boisku kilkanaście minut). Leżącą piłkę zbiera najbliższy z każdej drużyny.
    const still = tf >= flight.path.tEnd;
    const sx = clamp(flight.path.xEnd, 0, GX); const sy = clamp(flight.path.yEnd, 0, GW);
    for (const T of TEAMS) {
      const mine = pass && pass.from.team === T;
      if (mine && pass.recv) {
        const r = pass.recv;
        if (t >= r.chaseNext) { earliestReach(r, flight.path, tf, OB.recvMargin, OB.recvAim, inBox(flight.path.xEnd, flight.path.yEnd, T.goal) ? PS.headZ : PS.ctrlZ, r.chase, OB.recvStay); r.chaseNext = t + DU.chaseInt; }
        if (Number.isFinite(r.chase.t)) { sprintTo(r, r.chase.x, r.chase.y, true); r.role = 'chase'; } else if (still) { sprintTo(r, sx, sy, true); r.role = 'chase'; }
        // Przepływ decyzji: odbiorca, który nie zdąży czysto (recvAim), wychodzi na linię piłki: najbliższy punkt jej drogi
        // na boisku (do końca toru albo do linii), żeby sięgnąć podania nogą (recvR); nie stoi, gdy piłka mija go o metr.
        if (C.flow && !Number.isFinite(r.chase.t) && !still) {
          const lx = clamp(flight.path.xEnd, 0.5, GX - 0.5); const ly = clamp(flight.path.yEnd, 0.5, GW - 0.5);
          segDist(ball.x, ball.y, lx, ly, r.st.x, r.st.y);
          sprintTo(r, ball.x + (lx - ball.x) * segU, ball.y + (ly - ball.y) * segU, true); r.role = 'chase';
        }
        // Przepływ decyzji: odbiorca w drodze do piłki ustawia ciało otwarcie (między kierunkiem biegu a piłką).
        if (C.flow && r.role === 'chase' && r.opts.face === 'run') { const a = openFace(r.st, r.tgt.x, r.tgt.y, ball.x, ball.y, FL.openMax); if (a !== null) r.opts.face = a; }
        // Przepływ decyzji: gdy adresat nie zdąży, po piłkę rusza też najbliższy partner (jak rywale niżej), nie tylko on.
        if (!(C.flow && !Number.isFinite(r.chase.t) && !still)) continue;
      }
      // Kandydaci: 3 najbliżej odcinka piłka-koniec toru (bez bramkarza poza polem karnym).
      const ex = flight.path.xEnd; const ey = flight.path.yEnd;
      const list = [];
      // Bramkarz przy rożnym (gkc): decyzja dotyczy piłki w powietrzu; piłkę już toczącą się bramkarz zbiera jak zwykle.
      const gkc = (GKC || GLOWA) && flight.gkc && flight.gkc.K.team === T && (flight.gkc.go || ball.z >= PS.zFoot) ? flight.gkc : null;
      if (gkc) gkCornerMoves(gkc);
      for (const p of T.players) {
        if (gkc && (p.gk || p === gkc.cover)) continue;
        if (p.gk && !inBox(clamp(ex, 0, GX), clamp(ey, 0, GW), T.own)) continue;
        if (C.flow && mine && pass.recv && p !== pass.recv && dist(p, pass.recv.st.x, pass.recv.st.y) < FL.backupGap) continue; // nie dwóch obok siebie
        list.push([segDist(ball.x, ball.y, ex, ey, p.st.x, p.st.y), p]);
      }
      list.sort((a, b) => a[0] - b[0]);
      let best = null; let bt = Infinity;
      for (let i = 0; i < Math.min(3, list.length); i++) {
        const p = list[i][1];
        if (t < p.readUntil || t < p.lagUntil) continue;
        if (t >= p.chaseNext) { earliestReach(p, flight.path, tf, 0, p.gk ? KP.claimR : PS.intR, p.gk ? KP.claimZ : PS.headZ, p.chase); p.chaseNext = t + DU.chaseInt; }
        if (p.chase.t < bt) { bt = p.chase.t; best = p; }
      }
      if (best && Number.isFinite(bt)) { sprintTo(best, best.chase.x, best.chase.y, !pass); best.role = 'chase'; } else if (still) {
        const q = list.find((e) => t >= e[1].lagUntil);
        if (q) { sprintTo(q[1], sx, sy, true); q[1].role = 'chase'; }
      }
    }
  }

  // ---- Stałe fragmenty (spec 6) ----
  function setDead(type, T, x, y, sub) {
    ctl = type === 'gk' ? ctl : null;
    flight.path = null; flight.pass = null; flight.shot = null;
    const bx = clamp(x, 0, GX); const by = clamp(y, 0, GW);
    // B2: piłka nie przenosi się od razu w miejsce wznowienia; jest tam donoszona (deadBallV m/s) w czasie przerwy.
    if (type !== 'gk') { ball.z = 0; ball.vx = 0; ball.vy = 0; }
    let taker = null;
    const key = type === 'offside' ? 'free' : type;
    if (type === 'gk' || type === 'goalKick') taker = T.gk;
    else if (type === 'penalty') taker = penTaker(T.players);
    else if (type === 'kickoff') taker = nearestOf(outfield(T), GX / 2, GY);
    else if (type === 'throw') {
      // Wykonawca: boczny obrońca albo BP z tej strony, jeśli jest w takerR m (inaczej najbliższy z pola, bez biegu przez pół boiska).
      const cands = outfield(T).filter((p) => (FULLB.has(p.pos) || p.pos === 'BP') && (p.dom.ay < GY) === (fy(T, by) < GY) && dist(p, bx, by) <= C.takerR);
      taker = nearestOf(cands.length ? cands : outfield(T), bx, by);
    } else if (type === 'corner') {
      const cands = outfield(T).filter((p) => WING.has(p.pos) || p.pos === 'OP');
      taker = (cands.length ? cands : outfield(T)).reduce((a, b) => (duelAttr(b, 'DOS') > duelAttr(a, 'DOS') ? b : a));
    } else {
      const near = outfield(T).filter((p) => dist(p, bx, by) <= 25);
      taker = (near.length ? near : outfield(T)).reduce((a, b) => (duelAttr(b, 'SFR') > duelAttr(a, 'SFR') ? b : a));
    }
    // Faule (fouls): przerwa po faulu bez kartki freeT s (opatrywanie i kartki liczone osobno), po kartce dłużej o cardT s.
    const dT = FOULS && (type === 'free' || type === 'penalty') ? (type === 'free' ? FO.freeT : C.deadT.penalty) + cardWait : C.deadT[key] ?? 5;
    cardWait = 0;
    dead = { type, team: T, x: bx, y: by, until: t + dT, taker, sub, start: t };
    possTeam = T;
    for (const p of ALL) { p.role = ''; p.runUntil = -1; p.pressStart = -1; p.dive = null; }
    setState(T, 'ATAK'); setState(other(T), 'OBRONA');
    assignSetPiece();
  }
  function nearestOf(list, x, y) {
    let b = list[0]; let bd = Infinity;
    for (const p of list) { const d = dist(p, x, y); if (d < bd) { bd = d; b = p; } }
    return b;
  }
  /**
   * Mur przy rzucie wolnym (spec 6.4, setpieces.js): liczba z odległości i kąta, miejsca 9,15 m od piłki, do muru
   * najbliżsi zawodnicy z pola rywala (środkowy obrońca liczony jako dalszy o wallCbPen m), najwyżej skaczący przy
   * słupku. Zapis w dead.wall { men, gk } i p.sp (miejsce w murze).
   */
  function buildWall(D) {
    const T = D.team; const O = other(T);
    const q = goalView(T, D.x, D.y);
    const n = wallSize(q.dist, q.ang);
    if (!n) return;
    const W = wallSpots(D.x, D.y, T.goal, n);
    const cx = W.spots[(n - 1) >> 1][0]; const cy = W.spots[(n - 1) >> 1][1];
    const men = outfield(O).map((p) => [dist(p, cx, cy) + (p.pos === 'ŚO' ? C.wallCbPen : 0), p])
      .sort((a, b) => a[0] - b[0] || a[1].idx - b[1].idx).slice(0, n).map((e) => e[1])
      .sort((a, b) => jumpHeight(b) - jumpHeight(a) || a.idx - b.idx);
    men.forEach((p, i) => { p.sp = W.spots[i]; p.wall = true; });
    D.wall = { men, gk: W.gk, near: W.near };
    O.st.walls++;
    ev('mur', `Mur ${O.name}: ${n} zawodników, ${Math.round(q.dist)} m od bramki`);
  }
  /** Role przy stałym fragmencie w pole karne (rożny, wolny z dośrodkowaniem): atakujący i obrońcy w polu. */
  function assignSetPiece() {
    for (const p of ALL) { p.sp = null; p.wall = false; p.fk = null; }
    const D = dead; const T = D.team; const O = other(T);
    // Rzut wolny blisko bramki (przepływ, wolne): pełne ustawienie obu drużyn z tarczy zegara (freekick.js).
    if (FKP && (D.type === 'free' || D.type === 'offside') && fkInZone(fkClock(T.goal, D.x, D.y))) { fkSetup(D); return; }
    if (D.type === 'free' || D.type === 'offside') buildWall(D);
    const into = D.type === 'corner' || ((D.type === 'free' || D.type === 'offside') && fx(T, D.x) >= 65 && hyp(T.goal.x - D.x, T.goal.yc - D.y) <= C.fkCross[0] + 5);
    if (!into) return;
    // Faule (fouls): rzut wolny z dośrodkowaniem to nie rożny: obrona stoi linią fkLine m od własnej bramki (spalony),
    // co fkGap m w poprzek, dwóch głębiej przed bramkarzem; atakujący na tej samej linii między obrońcami. [SZAC]
    const fkL = FOULS && D.type !== 'corner';
    const G = FO.fkGap; const LA = GX - FO.fkLine;
    const spA = fkL ? [-2, -1, 0, 1, 2].map((i) => [LA + 0.3, GY + i * G]) : C.boxAtt;
    let spD = fkL ? [[LA - 0.3, GY - 2.5 * G], [LA - 0.3, GY - 1.5 * G], [LA - 0.3, GY - 0.5 * G], [LA - 0.3, GY + 0.5 * G],
      [LA - 0.3, GY + 1.5 * G], [LA - 0.3, GY + 2.5 * G], [GX - 7, GY - 4], [GX - 7, GY + 4]] : C.boxDef;
    // Bramkarz przy rożnym (gkc): rodzaj dośrodkowania z nogi wykonawcy i strony (prawa noga z lewej strony boiska, patrząc
    // na bramkę rywala, kręci piłkę do bramki), bliższy słupek pilnuje obrońca strefowy postD m przed linią i postD[1] m
    // na zewnątrz słupka (zamiast miejsca 4 m przed bliższym słupkiem); słupki nie są zadaniem bramkarza.
    if (GKC && D.type === 'corner') {
      const left = fy(T, D.y) > GY; const f = D.taker.foot ?? 'P';
      D.swing = f === 'LP' || (f === 'P') === left ? 0 : 1;
      const sN = fy(T, D.y) > GY ? 1 : -1; const near = sN > 0 ? 1 : 0;
      spD = spD.slice(); spD[near] = [GX - GC.postD[0], GY + sN * (PITCH.goalWidth / 2 + GC.postD[1])];
    }
    const pri = ['ŚO', 'NAP', 'SN', 'OP', 'ŚP', 'BP', 'DP'];
    const att = outfield(T).filter((p) => p !== D.taker).sort((a, b) => pri.indexOf(a.pos) - pri.indexOf(b.pos) || duelAttr(b, 'GLO') - duelAttr(a, 'GLO'));
    let oneCB = false; let k = 0;
    for (const p of att) {
      if (k >= spA.length) break;
      if (p.pos === 'ŚO') { if (oneCB) continue; oneCB = true; }
      const s = spA[k++];
      p.sp = [fx(T, s[0]), fy(T, s[1])];
    }
    const defPri = ['ŚO', 'BO', 'WB', 'DP', 'ŚP', 'BP', 'OP', 'SN', 'NAP'];
    const def = outfield(O).filter((p) => !p.wall).sort((a, b) => defPri.indexOf(a.pos) - defPri.indexOf(b.pos));
    def.forEach((p, i) => {
      if (i < spD.length) { const s = spD[i]; p.sp = [fx(T, s[0]), fy(T, s[1])]; }
    });
  }
  /**
   * Ustawienie przy rzucie wolnym blisko bramki (freekick.js, docs/mecz2d-wolne.md): role i miejsca obu drużyn w p.fk,
   * mur 2+ w dead.wall (jak buildWall), zasłona jednoosobowa i leżący za murem jako role; wbiegający, blokujący i zawodnik
   * na skraju pola także w p.sp (pole karne przy dośrodkowaniu).
   */
  function fkSetup(D) {
    const T = D.team; const O = other(T);
    const F = fkPlan({ goal: T.goal, bx: D.x, by: D.y, taker: D.taker, att: outfield(T).filter((p) => p !== D.taker), def: outfield(O),
      optA: fkOptions(T.tactics), optD: fkOptions(O.tactics), cbPen: C.wallCbPen });
    for (const [p, r] of F.roles) { p.fk = r; if (p.team === T && (r.role === 'run' || r.role === 'block' || r.role === 'edge')) p.sp = [r.x, r.y]; }
    if (F.n >= 2) {
      for (const p of F.wallMen) { p.sp = [p.fk.x, p.fk.y]; p.wall = true; }
      D.wall = { men: F.wallMen, gk: F.gk, near: F.near, lie: F.lie };
      O.st.walls++;
      ev('mur', `Mur ${O.name}: ${F.n} zawodników, ${Math.round(F.c.d)} m od bramki`);
    }
    D.fk = F;
  }
  /** Rzut wolny blisko bramki: sędzia czeka, aż obrońcy stoją 9,15 m od piłki, a napastnicy 1 m od muru 3+. */
  function fkUnready(D) {
    const T = D.team; const O = other(T);
    for (const p of outfield(O)) if (dist(p, D.x, D.y) < 9.15) return true;
    if (D.wall && D.wall.men.length >= 3) {
      for (const p of outfield(T)) { if (p === D.taker) continue; for (const w of D.wall.men) if (dist(p, w.st.x, w.st.y) < 1) return true; }
    }
    return false;
  }
  /** Zapis ustawienia w chwili wykonania (setPieces[].fk, sprawdzenie freekick.js fkCheck). */
  function fkLog(D) {
    const F = D.fk; const T = D.team; const O = other(T); const g = T.goal;
    const ps = [...outfield(T), ...outfield(O)].map((p) => {
      const f = p === D.taker ? { role: 'taker', x: D.x, y: D.y, mark: null } : p.fk;
      return [p.id, p.team === T ? 0 : 1, f ? f.role : '', r2(p.st.x), r2(p.st.y), r2(f ? f.x : p.st.x), r2(f ? f.y : p.st.y), f && f.mark ? f.mark.id : null];
    });
    return { hour: F.c.hour, th: r2(F.c.th), d: r2(F.c.d), n: F.n, line: r2(F.line), lie: !!F.lie, optA: fkOptions(T.tactics), optD: fkOptions(O.tactics),
      ball: [r2(D.x), r2(D.y)], gx: g.x, gdir: g.dir, gyc: g.yc, gkPos: [r2(O.gk.st.x), r2(O.gk.st.y)], ps };
  }
  function deadMoves() {
    const D = dead; const T = D.team;
    for (const p of ALL) {
      if (p.off) continue; // wykluczony (kartki): idzie do linii bocznej
      if (CEL && D.cel && celMove(p, D)) continue; // radość po golu: świętujący, niosący piłkę, bramkarz po piłkę
      if (p === D.taker) {
        const ox = D.type === 'throw' ? 0 : -T.dir * 0.5;
        sprintTo(p, D.x + ox, D.y, true); p.opts.speed = 'run';
        continue;
      }
      if (p.gk) {
        // Bramkarz za murem na linii piłka - środek bramki (spec 6.4); przy karnym na linii bramkowej (spec 6.5).
        if (D.wall && p.team !== T) { sprintTo(p, D.wall.gk[0], D.wall.gk[1], true); p.opts.speed = 'run'; continue; }
        if (D.type === 'penalty' && p.team !== T) { const w = toWorld(p.team, C.penGkD, GY); sprintTo(p, w.x, w.y, true); p.opts.speed = 'run'; continue; }
        // Bramkarz przy rożnym (gkc): miejsce względem bramki, nie względem siebie: przy dokręcanej piłce bliżej linii i bliższego
        // słupka, przy wykręcanej dalej od linii i bliżej środka; małe kroki (bez sprintu).
        if (GKC && D.type === 'corner' && p.team !== T && D.swing !== undefined) {
          const sN = fy(p.team, D.y) > GY ? 1 : -1; const w = toWorld(p.team, GC.line[D.swing], GY + sN * GC.lat[D.swing]);
          setTarget(p, w.x, w.y, true); continue;
        }
        const k = keeperTarget(p); setTarget(p, k.x, k.y); continue;
      }
      // Rzut wolny blisko bramki: miejsce roli bez błądzenia; zasłona i leżący jak mur (także zawodnik muru, któremu
      // wykonanie poprzedniego rzutu zdjęło p.wall), daleko od miejsca szybciej.
      if (D.fk && p.fk && !p.wall) {
        const f = p.fk;
        if (f.role === 'blk1' || f.role === 'lie' || f.role === 'wall') { sprintTo(p, f.x, f.y, true); p.opts.speed = 'run'; } else setTarget(p, f.x, f.y, true, dist(p, f.x, f.y) > WO.urgD);
        continue;
      }
      // Mur: dokładnie na swoje miejsce (bez histerezy celu), biegiem.
      if (p.wall) { sprintTo(p, p.sp[0], p.sp[1], true); p.opts.speed = 'run'; continue; }
      if (p.sp) { const w = deadWander(p, D, p.sp[0], p.sp[1]); setTarget(p, w[0], w[1], true); continue; }
      const s = shapeTarget(p);
      let x = s.x; let y = s.y;
      // Rozpoczęcie: wszyscy na własnej połowie, rywale 9,15 m od środka.
      if (D.type === 'kickoff') {
        const a = Math.min(fx(p.team, x), GX / 2 - 1);
        x = fx(p.team, a);
        if (p.team !== T && hyp(x - GX / 2, y - GY) < 9.5) x = fx(p.team, GX / 2 - 10);
      } else if (D.type === 'penalty') {
        // Karny (spec 6.5): obie drużyny poza polem karnym (penOut m od linii bramkowej) i poza łukiem penArc m od punktu.
        const a = Math.min(fx(T, x), GX - C.penOut);
        x = fx(T, a);
        const dx = x - D.x; const dy = y - D.y; const n = hyp(dx, dy) || 1;
        if (n < C.penArc) { x = D.x + dx / n * C.penArc; y = D.y + dy / n * C.penArc; x = fx(T, Math.min(fx(T, x), GX - C.penOut)); }
        // Przepływ: droga do celu nie przecina łuku. Gdy odcinek zawodnik - cel wchodzi w łuk (np. kryjący idzie za
        // rywalem po cięciwie), zawodnik idzie wokół łuku: punkt pośredni najwyżej FL.penStep st. dalej w stronę celu, na
        // promieniu penArc / cos(penStep), żeby i droga do niego (cięciwa) została co najmniej penArc m od punktu
        // (wcześniej zawodnik stał w łuku do gwizdka po deadMax s).
        if (C.flow && segDist(p.st.x, p.st.y, x, y, D.x, D.y) < C.penArc) {
          const a0 = Math.atan2(p.st.y - D.y, p.st.x - D.x); let da = Math.atan2(y - D.y, x - D.x) - a0;
          if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
          const a1 = a0 + clamp(da, -FL.penStep * DEG, FL.penStep * DEG); const R = C.penArc / Math.cos(FL.penStep * DEG);
          x = fx(T, Math.min(fx(T, D.x + Math.cos(a1) * R), GX - C.penOut)); y = D.y + Math.sin(a1) * R;
        }
        setTarget(p, x, y, true); // bez histerezy celu: wyjście z pola karnego nawet o mniej niż tgtHyst m
        continue;
      } else {
        [x, y] = deadWander(p, D, x, y);
        if (p.team !== T && hyp(x - D.x, y - D.y) < 9.15 && D.type !== 'throw') {
          const dx = x - D.x; const dy = y - D.y; const n = hyp(dx, dy) || 1; x = D.x + dx / n * 9.5; y = D.y + dy / n * 9.5;
        }
      }
      setTarget(p, x, y, D.type !== 'kickoff');
    }
    if (CEL && D.cel) { celPace(D); celTick(D); }
  }
  /**
   * Zespół 2D: w przerwie (aut, od bramki, rożny, wolny, spalony) zawodnik nie stoi w miejscu jak słup: co ok.
   * deadWander[1] s wybiera nowy punkt do deadWander[0] m od swojego miejsca i idzie do niego (gubienie krycia, poprawki
   * ustawienia, rozmowa z partnerem). Bez tego zawodnicy w przerwach przechodzili ok. 0,75 m/s, w lidze ok. 1 m/s. [SZAC]
   */
  function deadWander(p, D, x, y) {
    const W = C.deadWander;
    if (D.type === 'kickoff' || D.type === 'penalty' || t - D.start < W[2]) return [x, y];
    if (t >= (p.dwNext ?? 0)) {
      p.dwNext = t + W[1] * (0.6 + 0.8 * rRuch.next());
      const a = rRuch.next() * 2 * Math.PI; const r = W[0] * Math.sqrt(rRuch.next());
      p.dwX = Math.cos(a) * r; p.dwY = Math.sin(a) * r;
    }
    return [clamp(x + (p.dwX ?? 0), 0.5, GX - 0.5), clamp(y + (p.dwY ?? 0), 0.5, GW - 0.5)];
  }
  function executeRestart() {
    const D = dead; const T = D.team; const A = D.taker;
    // Rzut wolny blisko bramki: sędzia czeka na odległości z przepisów najdłużej waitMax s dłużej niż zwykle.
    if (D.fk && t - D.until < C.deadMax + WO.waitMax && fkUnready(D)) return;
    // Wykonawca jeszcze dochodzi albo piłka jeszcze nie jest na miejscu wznowienia (B2).
    // Sędzia czeka też na mur (zawodnicy muru i bramkarz na miejscach, wallReady m).
    const wallWait = D.wall && (D.wall.men.some((p) => dist(p, p.sp[0], p.sp[1]) > C.wallReady)
      || dist(other(T).gk, D.wall.gk[0], D.wall.gk[1]) > C.wallReady);
    // Przy karnym: wszyscy poza polem karnym i łukiem 9,15 m od punktu (spec 6.5).
    const penWait = D.type === 'penalty' && ALL.some((p) => p !== A && !p.gk && (dist(p, D.x, D.y) < 9.15 || fx(T, p.st.x) > GX - 16.5));
    if ((dist(A, D.x, D.y) > 1.5 || (D.type !== 'gk' && hyp(ball.x - D.x, ball.y - D.y) > 0.3) || wallWait || penWait) && t - D.until < C.deadMax) return;
    dead = null;
    if (CEL && D.cel) D.cel.log.kickT = r2(t - D.cel.start);
    // Kartki: gra na czas drużyny prowadzącej przy wznowieniu od wasteMin minuty (wasteP x s), tylko zawodnik bez kartki.
    if (CARDS && !A.yel && (D.type === 'throw' || D.type === 'goalKick' || D.type === 'gk' || D.type === 'free')
      && T.score > other(T).score && minuteNow() >= CD.wasteMin && rPoj.next() < CD.wasteP * REF * homeRef(T.side, HM.refCard)) booking(A, 'gra na czas');
    if (D.type !== 'gk') {
      A.st.x = clamp(D.x, 0, GX); A.st.y = clamp(D.y, 0, GW); A.st.vx = 0; A.st.vy = 0;
      ball.x = D.x; ball.y = D.y; ball.z = 0;
    }
    if (D.wall || D.fk || D.type === 'penalty') {
      const O = other(T); const r = (p) => [r2(p.st.x), r2(p.st.y)];
      const e = { t: r2(t), type: D.type, team: T.side, ball: [r2(D.x), r2(D.y)], taker: A.id, gk: r(O.gk) };
      if (D.wall) { e.wall = D.wall.men.map((p) => p.id); e.wallPos = D.wall.men.map(r); e.spots = D.wall.men.map((p) => p.sp.map(r2)); e.gkSpot = D.wall.gk.map(r2); }
      else if (D.type === 'penalty') e.others = ALL.filter((p) => p !== A && !p.gk && !p.off).map(r);
      if (D.fk) e.fk = fkLog(D);
      spLog.push(e);
    }
    gainControl(A, 'restart');
    if (D.type !== 'kickoff') lastCtlT = t;
    placeCarried(0);
    ball.x = D.x; ball.y = D.y;
    const g = T.goal;
    switch (D.type) {
      case 'kickoff': holderDecide('kick'); break;
      case 'throw': T.throwBack = fx(T, D.x) < C.s1Ax && rSt.next() < C.throwBack; holderDecide('throw'); break;
      case 'goalKick': case 'gk': holderDecide('gk'); break;
      case 'penalty': {
        // Rzut karny (spec 6.5): decyzje strzelca i bramkarza (setpieces.js), wynik z keeper.js i goal.js.
        const K = other(T).gk;
        const P = penaltyPlan(rSt, A, K, g);
        T.st.penalties++;
        shoot(A, 0, false, false, { ty: P.ty, tz: P.tz, v: P.v }, null, { guess: P.guess });
        break;
      }
      case 'corner': {
        const r = rSt.next(); const mix = SETP ? SP.cornerMix : C.cornerMix;
        if (r < mix[0]) { cornerCross(A, GKC && D.swing === 0 ? [C.goalArea[0] + GC.inShift, C.goalArea[1], C.goalArea[2], C.goalArea[3]] : C.goalArea, 'loft'); } else if (r < mix[0] + mix[1]) { cornerCross(A, C.edgeBox, 'feet'); } else holderDecide('throw');
        if (GKC && !GLOWA && flight.path && flight.pass && flight.pass.kind === 'cross') gkCornerCall(T);
        break;
      }
      default: {
        // Rzut wolny (6.4): strzał z bliska, centra z dala, inaczej podanie.
        const q = goalView(T, D.x, D.y);
        const ax = fx(T, D.x);
        if (q.dist <= C.fkShoot[0] && q.ang >= C.fkShoot[1]) {
          const r = rSt.next();
          if (r < C.fkShoot[2]) { fkShot(A, D); break; }
          if (r < C.fkShoot[2] + C.fkShoot[3]) { holderDecide('throw'); break; }
          cornerCross(A, C.goalArea, 'loft'); break;
        }
        if (q.dist <= C.fkCross[0] && ax >= C.fkCross[1] && rSt.next() < C.fkCross[2]) { cornerCross(A, C.goalArea, 'loft'); break; }
        holderDecide('free');
      }
    }
    if (D.type === 'corner' || D.type === 'free' || D.type === 'offside' || D.type === 'penalty') T.spT = t;
    if (ctl === A && D.type !== 'gk' && D.type !== 'goalKick') {
      // Brak podania przy wznowieniu: podanie do najbliższego partnera.
      const M = nearestOf(outfield(T).filter((p) => p !== A), A.st.x, A.st.y);
      const c = evalPass(rSt, A, ball.x, ball.y, M, other(T).players, 'feet', M.st.x, M.st.y, bp);
      doPass(A, M, c, 'safe', 0, false);
    }
    if (D.wall) for (const p of D.wall.men) p.wall = false; // mur rozchodzi się po wykonaniu
    // Role rzutu wolnego znikają po wykonaniu, chyba że wykonanie od razu dało nowy stały fragment (faul przy dośrodkowaniu).
    if (D.fk && !dead) for (const p of ALL) p.fk = null;
    void g;
  }
  /**
   * Bramkarz przy rożnym (gkc, znawca bramkarzy): jedna decyzja w chwili kopnięcia, bez zawracania. Wychodzi, gdy dojdzie
   * do piłki w powietrzu (zasięg rąk claimR, wysokość do claimZ m przy wybiciu z jednej nogi) w swoim polu karnym
   * co najmniej margin s przed najszybszym rywalem; czas własny oceniany z błędem err[0] s (przeciętny bramkarz) do err[1] s
   * (najlepszy, WYJ i DEC 20). Przy wyjściu woła: obrońca najbliżej punktu nie skacze do piłki, tylko asekuruje bramkę
   * coverD m przed środkiem linii. Gdy zostaje: stayD m od linii, przesunięty w poprzek za piłką (shiftK), w świetle bramki.
   * Rykoszet albo główka (nowy tor) kończą decyzję.
   */
  function gkCornerCall(T) {
    const O = other(T); const K = O.gk;
    if (!K || K.off) return;
    const path = flight.path;
    const k = earliestReach(K, path, 0, 0, KP.claimR, GC.claimZ, { t: Infinity, x: 0, y: 0, z: 0 });
    let aT = Infinity;
    for (const q of T.players) {
      if (q.gk || q.off || q === flight.last) continue;
      const e = earliestReach(q, path, 0, 0, PS.intR, PS.headZ, { t: Infinity, x: 0, y: 0, z: 0 });
      if (e.t < aT) aT = e.t;
    }
    const S = clamp((duelAttr(K, 'WYJ') + duelAttr(K, 'DEC')) / 2 - 10, 0, 10) / 10;
    const err = (rBr.next() + rBr.next() + rBr.next() - 1.5) * 2 * (GC.err[0] - (GC.err[0] - GC.err[1]) * S);
    const go = Number.isFinite(k.t) && inBox(k.x, k.y, O.own) && k.t + err < aT - GC.margin;
    const gc = { K, go, x: k.x, y: k.y, cover: null };
    if (go) {
      let bd = Infinity;
      for (const q of O.players) { if (q.gk) continue; const d = dist(q, k.x, k.y); if (d < bd) { bd = d; gc.cover = q; } }
      ev('bramkarz', `${K.label} wychodzi do dośrodkowania i woła „moja”`);
    }
    flight.gkc = gc;
  }
  /**
   * Gra w powietrzu (glowa, aerial.js): bramkarz drużyny broniącej przed dośrodkowaniem drużyny T (z gry albo ze stałego
   * fragmentu) decyduje w chwili kopnięcia: wychodzi (punkt blisko bramki, zdąży z zapasem przed rywalem) albo zostaje
   * stayD m od linii na środku kąta z przewidywanego miejsca główki. Poprawka decyzji raz, po GL.redo s (flightMoves).
   */
  function gkCrossCall(T, stayD) {
    const K = other(T).gk;
    if (!K || K.off || !flight.path) return;
    flight.gkc = gkCrossDecide(K, T, 0, stayD, false);
    if (flight.gkc.go) { K.team.st.gkOut++; ev('bramkarz', `${K.label} wychodzi do dośrodkowania i woła „moja”`); }
  }
  /** Poprawka decyzji bramkarza przy dośrodkowaniu (raz, po GL.redo s lotu), gdy tor jest już jasny. */
  function gkCrossRedo() {
    const g0 = flight.gkc;
    if (!g0 || !g0.glowa || g0.redone || t < g0.redoT || g0.K.off) return;
    const g1 = gkCrossDecide(g0.K, other(g0.K.team), flightT(t), g0.stayD, true);
    if (g1.go && !g0.go) { g0.K.team.st.gkOut++; ev('bramkarz', `${g0.K.label} wychodzi do dośrodkowania i woła „moja”`); }
    flight.gkc = g1;
  }
  const tmpE = { t: Infinity, x: 0, y: 0, z: 0 };
  function gkCrossDecide(K, T, tf, stayD, redone) {
    const path = flight.path; const own = K.team.own;
    const k = earliestReach(K, path, tf, 0, KP.claimR, GL.gkZ, { t: Infinity, x: 0, y: 0, z: 0 });
    let aT = Infinity; let hx = clamp(path.xEnd, 0, GX); let hy = clamp(path.yEnd, 0, GW);
    for (const q of T.players) {
      if (q.gk || q.off || q === flight.last) continue;
      const e = earliestReach(q, path, tf, 0, PS.intR, headReach(q), tmpE);
      if (e.t < aT) { aT = e.t; hx = e.x; hy = e.y; }
    }
    let crowd = 0;
    if (Number.isFinite(k.t)) for (const q of ALL) if (q !== K && !q.off && dist(q, k.x, k.y) < GL.crowdR) crowd++;
    const err = gkCrossErr(K, [rBr.next(), rBr.next(), rBr.next()]);
    const go = inBox(k.x, k.y, own) && gkCrossGo(k, aT, crowd, err, own);
    const gc = { K, go, x: k.x, y: k.y, cover: null, hx, hy, stayD, redoT: t + GL.redo, redone, glowa: true };
    if (go) {
      let bd = Infinity;
      for (const q of K.team.players) { if (q.gk || q.off) continue; const d = dist(q, k.x, k.y); if (d < bd) { bd = d; gc.cover = q; } }
    }
    return gc;
  }
  /** Ruch przy dośrodkowaniu z rożnego (gkc): bramkarz według decyzji, obrońca wołany przez bramkarza asekuruje bramkę. */
  function gkCornerMoves(gc) {
    const K = gc.K; const O = K.team;
    if (gc.go) { sprintTo(K, gc.x, gc.y, true); K.role = 'chase'; } else if (gc.glowa) {
      // Gra w powietrzu: zostaje na środku kąta słupków z miejsca główki, stayD m od linii, gotowy do obrony (staySpot);
      // bez staySpot zostaje w zwykłym ustawieniu za piłką (keeperTarget z pętli meczu), bez biegu do toru piłki.
      if (GL.staySpot) { const w = gkStaySpot(O.own, gc.hx, gc.hy, gc.stayD); setTarget(K, w.x, w.y, true, true); }
    } else {
      const ey = clamp(flight.path.yEnd, 0, GW);
      const w = toWorld(O, GC.stayD, GY + clamp(GC.shiftK * (fy(O, ey) - GY), -PITCH.goalWidth / 2 + 0.5, PITCH.goalWidth / 2 - 0.5));
      setTarget(K, w.x, w.y, true, true);
    }
    if (gc.cover && !gc.cover.off) { const w = toWorld(O, GC.coverD, GY); sprintTo(gc.cover, w.x, w.y, true); gc.cover.role = 'cover'; gc.cover.lagUntil = Math.max(gc.cover.lagUntil, t + DT * 2); }
  }
  /**
   * Strzał bezpośredni z rzutu wolnego (spec 6.4, decyzja wykonawcy): przy murze nad murem w stronę bliższego słupka
   * (szansa fkOverP, wyżej i wolniej) albo obok muru w stronę dalszego słupka (nisko, zwykła prędkość); bez muru jak
   * zwykły strzał. Mur skacze albo stoi (wallRead), blok z toru piłki (setpieces.js wallBlock).
   */
  function fkShot(A, D) {
    const W = D.wall;
    if (!W) { shoot(A, 0, false, true); return; }
    const g = A.team.goal; const half = (g.y1 - g.y0) / 2;
    const sN = W.near < g.yc ? -1 : 1;
    const over = rSt.next() < C.fkOverP;
    const f = C.fkIn[0] + rSt.next() * (C.fkIn[1] - C.fkIn[0]);
    const zr = over ? C.fkOverZ : C.fkLowZ; const vr = over ? C.fkOverV : C.shotV;
    const tz = zr[0] + rSt.next() * (zr[1] - zr[0]);
    const v = vr[0] + rSt.next() * (vr[1] - vr[0]);
    const high = tz > C.wallHighZ;
    const jump = rSt.next() < (high ? C.wallRead : 1 - C.wallRead);
    A.team.st.fkShots++;
    shoot(A, 0, false, true, { ty: g.yc + (over ? sN : -sN) * half * f, tz, v }, { men: W.men, jump, lie: W.lie });
  }
  function cornerCross(A, spot, kind) {
    const T = A.team;
    // Faule (fouls): przepychanie i trzymanie w polu karnym przy dośrodkowaniu ze stałego fragmentu (zwykle atakujący).
    if (FOULS) {
      const box = T.players.filter((p) => p.sp && p !== A && !p.gk);
      if (box.length) {
        const a = box[Math.floor(rPoj.next() * box.length)]; const d = nearestOpp(a).q;
        const att = rPoj.next() < FO.spAtt; const fp = att ? a : d; const vp = att ? d : a;
        if (d && !d.gk && rPoj.next() < FO.holdSP * agrK(fp) * (fp.yel ? CD.bookFoul : 1) * refW(fp.team.side) * boxW(fp, vp.st.x, vp.st.y)) {
          extraFoul(fp, vp, 'hold', vp.st.x, vp.st.y, 'przepychanie przy stałym fragmencie');
          return;
        }
      }
    }
    const tx = fx(T, spot[0] + (rSt.next() * 2 - 1) * spot[2]); const ty = fy(T, spot[1] + (rSt.next() * 2 - 1) * spot[3]);
    let M = null; let bd = Infinity;
    for (const m of T.players) { if (m === A || m.gk) continue; const d = dist(m, tx, ty); if (d < bd) { bd = d; M = m; } }
    const plan0 = planKick(ball.x, ball.y, tx, ty, kind, bp);
    const plan = scatter(plan0, A, 0);
    const rec = { t, kind: 'cross', from: A, recv: M, len: plan0.len, errDeg: plan.errDeg, errV: plan.errV, result: null, offside: false, loft: kind === 'loft' };
    T.st.passes++; T.st.crosses++;
    launch(kickPath(ball.x, ball.y, plan, bp), A, rec, PS.kickExcl, 'centra');
    // Gra w powietrzu: bramkarz decyduje przy każdym dośrodkowaniu ze stałego fragmentu (przy rożnym zostając stoi bliżej linii).
    if (GLOWA && GL.gk) gkCrossCall(T, Math.abs(ball.x - T.goal.x) < 3 ? GL.stay[0] : GL.stay[1]);
    for (const d of other(T).players) d.readUntil = t + readDelay(rRuch, d, A, plan.kind, plan0.len);
    ev('dosrodkowanie', `${A.label} ${kind === 'loft' ? 'dośrodkowuje w pole karne' : 'zagrywa na skraj pola karnego'}`);
  }
  function awardFree(T, x, y) {
    if (inBox(x, y, T.goal)) {
      // Faul w polu karnym: rzut karny z punktu penSpot m od linii bramkowej (spec 6.5).
      ev('karny', `Rzut karny dla ${T.name}`, true, T);
      setDead('penalty', T, fx(T, GX - C.penSpot), GY, '');
      return;
    }
    T.st.freeKicks++;
    ev('rzut-wolny', `Rzut wolny dla ${T.name}`);
    setDead('free', T, x, y, '');
  }
  function awardCorner(T, yEdge) {
    T.st.corners++;
    const x = T.goal.x - T.goal.dir * 0.3; const y = yEdge <= 0 ? 0.3 : GW - 0.3;
    ev('rozny', `Rzut rożny dla ${T.name}`, true, T);
    setDead('corner', T, x, y, '');
  }
  function goalScored(T, scorer, note = '') {
    T.score++; T.st.goals++;
    if (t - T.spT <= C.spGoalT) T.st.spGoals++;
    ev('gol', `GOL! ${scorer ? scorer.label : T.name} (${T0.name} ${T0.score}:${T1.score} ${T1.name})${note}`, true, T);
    setDead('kickoff', other(T), GX / 2, GY, '');
    dead.until = t + C.deadT.goal;
    if (CEL) celebrate(T, scorer);
  }

  // ---- Radość po golu (wyłącznik C.cieszynki, tylko przy przepływie; liczby w C.ce; docs/decyzje-zawodnika.md) ----
  const celLog = [];
  // Wielki faworyt: średnia atrybutów zawodników z pola (bez bramkarskich) wyższa o favD; ctx.fav (0, 1) nadpisuje.
  const GKA = new Set(['REF', 'CHW', 'WYJ', 'JNJ', 'NOG']);
  const strengthOf = (T) => {
    const v = T.players.filter((p) => !p.gk).map((p) => {
      const a = Object.entries(p.attr).filter(([k, x]) => Number.isFinite(x) && !GKA.has(k)).map((e) => e[1]);
      return a.length ? a.reduce((u, x) => u + x, 0) / a.length : 10;
    });
    return v.length ? v.reduce((u, x) => u + x, 0) / v.length : 10;
  };
  const celStr = CEL ? [strengthOf(T0), strengthOf(T1)] : null;
  const favOf = () => (ctx?.fav === 0 || ctx?.fav === 1 ? TEAMS[ctx.fav]
    : celStr[0] - celStr[1] >= CE.favD ? T0 : celStr[1] - celStr[0] >= CE.favD ? T1 : null);
  const celV = (p, k) => k * levelSpeed(p.par, 'sprint', p.st.fatigue);
  const celIn = (x, y) => [clamp(x, 0.3, GX - 0.3), clamp(y, 0.3, GW - 0.3)];
  /** Asystent: autor ostatniego udanego podania (albo dośrodkowania na głowę) do strzelca w ostatnich asst s. */
  function assistOf(T, S) {
    for (let i = passLog.length - 1; i >= 0; i--) {
      const q = passLog[i];
      if (t - q.t > CE.asst) break;
      if (q.recv === S && q.from !== S && q.from.team === T && (q.result === 'ok' || q.result === 'glowa')) return q.from;
    }
    return null;
  }
  /**
   * Radość drużyny T po golu (wynik już po golu): rodzaj z sytuacji (celebrationKind), cel strzelca (pięć miejsc przy
   * wielkiej, pierwszej i pełnej), koledzy według rodzaju i odległości, przy pośpiechu niosący piłkę. Wznowienie czeka
   * (dead.until), aż ostatni świętujący dobiegnie, uścisk się skończy i wszyscy wrócą na własną połowę (celTick).
   */
  function celebrate(T, scorer) {
    const own = !scorer; const O = other(T); const D = dead; const m = minuteNow();
    if (scorer) scorer.celG = (scorer.celG ?? 0) + 1;
    const sit = { own, diff: T.score - O.score, minute: m, goals: scorer ? scorer.celG : 0, first: T.score + O.score === 1,
      fav: favOf() === T, derby: !!ctx?.derby };
    const kind = celebrationKind(sit, CE);
    const S = scorer && !scorer.off ? scorer : nearestOf(outfield(T), ball.x, ball.y);
    const c = { kind, T, S, men: [], grab: null, carrier: null, ballFree: false, gkRun: null, end: Infinity, back: false,
      backT: 0, ready: false, start: t,
      log: { t: r2(t), kind, side: T.side, scorer: S.id, ...sit, spot: -1, to: null, men: 0, lastAt: null, celT: null, kickT: null, shirt: false } };
    D.cel = c; D.until = Infinity;
    celLog.push(c.log);
    const sN = fy(T, S.st.y) > GY ? 1 : -1; // strona boiska strzelca (układ drużyny T)
    let sx = S.st.x; let sy = S.st.y;
    if (!own && (kind === 'wielka' || kind === 'pierwsza' || kind === 'pelna')) {
      const r = rCel.next(); let i = 0; let acc = CE.spotW[0];
      while (i < CE.spotW.length - 1 && r >= acc) acc += CE.spotW[++i];
      const s = celebrationSpots(sN, CE)[i];
      [sx, sy] = celIn(fx(T, s[0]), fy(T, s[1])); c.log.spot = i;
    } else if (!own && kind === 'cicha') {
      const L = CE.quietRun[0] + rCel.next() * (CE.quietRun[1] - CE.quietRun[0]);
      [sx, sy] = celIn(S.st.x, S.st.y + (S.st.y > GY ? 1 : -1) * L);
    } else [sx, sy] = celIn(sx, sy);
    if (kind === 'pospiech') c.grab = nearestOf(outfield(T), ball.x, ball.y);
    else if (kind !== 'brak') {
      c.men.push({ p: S, x: sx, y: sy, v: celV(S, CE.vS[kind]), at: -1 });
      const A = assistOf(T, S); const all = kind === 'wielka' || kind === 'pierwsza'; const R = CE.joinR[kind];
      for (const p of T.players) {
        if (p === S || p.gk || p.off) continue;
        const d = dist(p, S.st.x, S.st.y);
        if (!(p === A || (all ? kind === 'wielka' || p.pos !== 'ŚO' || d <= CE.cbFar : d <= R))) continue;
        const a = rCel.next() * 2 * Math.PI; const rr = CE.ring[0] + rCel.next() * (CE.ring[1] - CE.ring[0]);
        const [x, y] = celIn(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
        c.men.push({ p, x, y, v: celV(p, CE.vM[kind]), at: -1 });
      }
      if (kind === 'wielka' && m >= CE.gkJoin[0] && T.gk && !T.gk.off && rCel.next() < CE.gkJoin[1]) c.gkRun = celIn(fx(T, GX / 2 - CE.gkRunX), GY);
    }
    c.log.to = [r2(sx), r2(sy)]; c.log.men = Math.max(0, c.men.length - 1);
    const names = { wielka: 'wielka radość', pierwsza: 'radość całej drużyny', pelna: 'radość', cicha: 'krótka radość', brak: 'bez radości',
      pospiech: 'bez radości, piłka z siatki i szybko na środek' };
    ev('radosc', `${own ? T.name : S.label}: ${names[kind]}${c.log.men ? `, dobiega ${c.log.men} kolegów` : ''}`);
  }
  /** Cel zawodnika w czasie radości; true, gdy ma tu swój cel (świętujący, niosący piłkę, bramkarz po piłkę z siatki). */
  function celMove(p, D) {
    const c = D.cel;
    const go = (x, y, v) => { p.tgt.x = x; p.tgt.y = y; p.tgtT = t; p.opts.speed = v; p.opts.stop = true; p.opts.face = 'run'; p.celStep = t; return true; };
    if (c.grab === p) {
      // Pośpiech: po piłkę do siatki, potem z piłką na środek.
      if (!c.carrier) { const [bx, by] = celIn(ball.x, ball.y); return go(bx, by, celV(p, CE.vS.pospiech)); }
      return go(GX / 2, GY, celV(p, CE.vS.pospiech));
    }
    if (!c.back) {
      for (const e of c.men) if (e.p === p) return go(e.x, e.y, e.v);
      if (c.gkRun && p === c.T.gk) return go(c.gkRun[0], c.gkRun[1], celV(p, CE.vGkRun));
    }
    if (p.gk && p.team !== c.T && !c.ballFree && !c.grab) {
      // Bramkarz, który stracił gola, wyjmuje piłkę z siatki (szybko, gdy jego drużyna przegrywa w końcówce).
      const [bx, by] = celIn(ball.x, ball.y);
      return go(bx, by, celV(p, CE.vGk[c.T.score > p.team.score && minuteNow() >= CE.late ? 1 : 0]));
    }
    return false;
  }
  /** Tempo pozostałych w czasie radości i powrotu: drużyna strzelca truchtem (przy pośpiechu biegiem), rywale marszem. */
  function celPace(D) {
    const c = D.cel; const lateLead = c.T.score > other(c.T).score && minuteNow() >= CE.late;
    for (const p of ALL) {
      if (p.off || p.celStep === t) continue;
      const cap = p === D.taker ? celV(p, CE.vKick) : p.team !== c.T ? celV(p, CE.vOpp)
        : c.kind === 'pospiech' ? levelSpeed(p.par, 'run', p.st.fatigue) : celV(p, CE.vBack[c.kind === 'cicha' || c.kind === 'brak' ? 2 : lateLead ? 1 : 0]);
      const cur = typeof p.opts.speed === 'number' ? p.opts.speed : levelSpeed(p.par, p.opts.speed, p.st.fatigue);
      p.opts.speed = Math.min(cur, cap);
    }
  }
  /** Przebieg radości: piłka z siatki, dobiegnięcia, kartka za koszulkę, uścisk, powrót na połowę i czas gwizdka. */
  function celTick(D) {
    const c = D.cel;
    if (c.grab) {
      if (!c.carrier && dist(c.grab, ball.x, ball.y) <= CE.reach) c.carrier = c.grab;
      if (c.grab.off || (c.carrier && dist(c.carrier, GX / 2, GY) <= 1)) { c.grab = null; c.carrier = null; c.ballFree = true; ball.x = GX / 2; ball.y = GY; }
    } else if (!c.ballFree) {
      const K = other(c.T).gk;
      if (!K || K.off || dist(K, ball.x, ball.y) <= CE.reach) c.ballFree = true;
    }
    if (!c.back) {
      for (const e of c.men) {
        if (e.at >= 0 || !(e.p.off || dist(e.p, e.x, e.y) <= CE.arriveR)) continue;
        e.at = t;
        // Zdjęcie koszulki (przepis 12): żółta kartka strzelca po dobiegnięciu (przerwa po kartce bez zmian: liczy się radość).
        if (e.p === c.S && CARDS && !e.p.off && !c.log.own) {
          const o = duelAttr(e.p, 'OPA'); let pS = CE.shirt[c.kind] ?? 0;
          if (o <= CE.opaLo[0]) pS *= CE.opaLo[1]; else if (o >= CE.opaHi[0]) pS *= CE.opaHi[1];
          if (duelAttr(e.p, 'AGR') >= CE.agrHi[0]) pS *= CE.agrHi[1];
          if (e.p.yel) pS *= CE.yelK;
          if (pS > 0 && rCel.next() < pS) { const w = cardWait; booking(e.p, 'zdjęcie koszulki po golu'); cardWait = w; c.log.shirt = true; }
        }
      }
      if (c.end === Infinity && c.men.every((e) => e.at >= 0)) {
        const h = CE.hug[c.kind]; c.end = t + h[0] + rCel.next() * (h[1] - h[0]); c.log.lastAt = r2(t - c.start);
      }
      if (t >= c.end || t - c.start >= CE.maxT) { c.back = true; c.backT = t; c.log.celT = r2(t - c.start); }
      return;
    }
    if (c.ready) return;
    // Powrót: wszyscy na własnej połowie (przepis 8), wykonawca przy środku, piłka na środku; najdłużej backMax s.
    const A = D.taker;
    const ok = c.ballFree && !c.grab && dist(A, D.x, D.y) <= 1.5 && hyp(ball.x - D.x, ball.y - D.y) <= 0.3
      && ALL.every((p) => p.off || fx(p.team, p.st.x) <= GX / 2 + 0.3);
    if (ok || t - c.backT >= CE.backMax) {
      c.ready = true;
      const r = CE.ready[c.kind];
      D.until = Math.max(t + r[0] + rCel.next() * (r[1] - r[0]), c.start + CE.varMin);
    }
  }

  /** Piłka poza boiskiem (z lotu): aut, od bramki, rożny albo gol (przejście przez światło bramki). */
  function outCheck() {
    if (ball.x >= 0 && ball.x <= GX && ball.y >= 0 && ball.y <= GW) return false;
    const lastT = flight.last ? flight.last.team : possTeam;
    if (ball.y < 0 || ball.y > GW) {
      if (ball.x >= 0 && ball.x <= GX) {
        const T = other(lastT);
        T.st.throwIns++;
        ev('aut', `Aut dla ${T.name}`);
        setDead('throw', T, clamp(ball.x, 0.5, GX - 0.5), ball.y < 0 ? 0 : GW, '');
        return true;
      }
    }
    // Linia bramkowa: punkt przecięcia między pA (poprzednie położenie) i pB.
    const right = ball.x > GX;
    const lx = right ? GX : 0;
    const u = (lx - pA.x) / ((pB.x - pA.x) || 1e-9);
    const cy = pA.y + (pB.y - pA.y) * clamp01(u); const cz = pA.z + (pB.z - pA.z) * clamp01(u);
    const att = right ? T0 : T1; // drużyna atakująca tę bramkę
    const g = att.goal;
    if (cy > g.y0 && cy < g.y1 && cz < g.h) {
      const scorer = flight.last && flight.last.team === att ? flight.last : null;
      goalScored(att, scorer, scorer ? '' : ' (samobój)');
      return true;
    }
    if (lastT === att) {
      const D = other(att); D.st.goalKicks++;
      ev('od-bramki', `Rzut od bramki dla ${D.name}`);
      setDead('goalKick', D, fx(D, 5.5), cy > GY ? GY + 9 : GY - 9, '');
    } else awardCorner(att, cy < GY ? 0 : GW);
    return true;
  }

  // ---- Start połowy ----
  function kickoffSetup(T) {
    for (const Tm of TEAMS) {
      Tm.L = 30;
      for (const p of Tm.players) {
        let a = Math.min(p.dom.ax * 0.9, GX / 2 - 2); let y = p.dom.ay;
        if (p.gk) a = 4;
        const w = toWorld(Tm, a, y);
        p.st = createState(w.x, w.y, Tm.dir > 0 ? 0 : Math.PI);
        p.tgt.x = w.x; p.tgt.y = w.y; p.role = ''; p.runUntil = -1; p.next = 0; p.lagUntil = -1; p.readUntil = -1;
      }
    }
    ctl = null; lastCtl = null;
    ball.x = GX / 2; ball.y = GY; ball.z = 0; // początek połowy: piłka na środku (ustawienie, jak zawodnicy)
    setDead('kickoff', T, GX / 2, GY, '');
    const tk = dead.taker; tk.st.x = GX / 2 - T.dir * 0.6; tk.st.y = GY;
    if (C.flow) flowReset();
  }

  // ---- Pętla ----
  T0.players.forEach((p, i) => { p.idx = i; }); T1.players.forEach((p, i) => { p.idx = i; });
  for (const T of TEAMS) {
    // Pole karne przy dośrodkowaniu: ŚP o wyższym ustawieniu wbiega, kolejność miejsc w polu.
    const mids = T.players.filter((p) => p.pos === 'ŚP').sort((a, b) => b.dom.ax - a.dom.ax);
    T.boxMid = mids[0] ?? null;
    let k = 0;
    for (const p of T.players) if (['NAP', 'SN', 'OP'].includes(p.pos) || p === T.boxMid) p.boxIdx = Math.min(k++, C.boxAtt.length - 1);
  }
  ev('poczatek', `Początek meczu: ${T0.name} - ${T1.name}`);
  kickoffSetup(T0);
  recordFrame();
  let nextTick = 0;
  const halfEnd = [H2, END];
  // Karny przyznany tuż przed końcem meczu i strzał w locie są dokończone (wcześniej mecz kończył się przed wykonaniem / rozstrzygnięciem).
  // Radość po golu: sędzia nie kończy połowy ani meczu w trakcie radości (po uścisku już tak, bez rozpoczęcia).
  while (t < END - 1e-9 || (dead && dead.type === 'penalty') || flight.shot || (CEL && dead && dead.cel && !dead.cel.back)) {
    // Decyzje co decideInt s: linie, pressing.
    if (t >= nextTick - 1e-9) {
      for (const T of TEAMS) updateLine(T);
      assignPress();
      if (C.flow && !dead) flowOffBall();
      if (FOULS && !dead) holdingCheck();
      nextTick = t + C.decideInt;
    }
    updateStates();
    for (const T of TEAMS) updateRef(T);
    if (dead) {
      deadMoves();
      if (t >= dead.until) executeRestart();
    }
    if (!dead) {
      for (const T of TEAMS) { updateZone(T); assignMarks(T); }
      // Cele bez piłki.
      for (const T of TEAMS) {
        const list = desBuf[T.side]; list.length = 0;
        for (const p of T.players) {
          if (p === ctl) continue;
          if (p.gk) {
            if (p.dive) { sprintTo(p, p.dive.x, p.dive.y, true); continue; }
            // Bramkarz śledzi piłkę na bieżąco (bez strefy i histerezy), w obronie z pełną prędkością do celu (hamuje przed nim).
            const k = keeperTarget(p); setTarget(p, k.x, k.y, true, !attacking(p.team)); continue;
          }
          const s = shapeTarget(p);
          const d = p.des; d.x = s.x; d.y = s.y; d.run = shapeRun;
          list.push(p);
        }
        sepTargets(list);
        for (const p of list) setTarget(p, p.des.x, p.des.y, false, p.des.run || (C.flow && p.fAct === 'track' && !attacking(T)));
      }
      if (ctl) {
        const A = ctl; const D = other(A.team);
        for (const p of D.players) if (p.role === 'press' || p.role === 'hold' || p.role === 'cut' || p.role === 'lane') pressMove(p);
        let done = false;
        for (const p of D.players) if (!done && (p.role === 'press' || p.role === 'hold')) done = maybeTackle(p);
        if (!dead && ctl === A && (t >= A.next || (A.carryFree && t >= ctlSince + A.team.k.minBall && nearestOpp(A).d < C.carryNear + 1))) holderDecide('open');
      } else if (flight.path) flightMoves();
    }
    // Ruch.
    for (const p of ALL) {
      p.tgt.x = clamp(p.tgt.x, 0.2, GX - 0.2); p.tgt.y = clamp(p.tgt.y, 0.2, GW - 0.2);
      stepMotion(p.st, p.tgt, DT, p.par, p.opts, p.st);
      if (p.st.x < 0) p.st.x = 0; else if (p.st.x > GX) p.st.x = GX;
      if (p.st.y < 0) p.st.y = 0; else if (p.st.y > GW) p.st.y = GW;
    }
    if (C.flow) histPush();
    const tPrev = t;
    t = r2(tPrev + DT);
    // Piłka.
    if (dead) {
      if (dead.type === 'gk' && ctl) { const a = headOf(ctl.st); ball.x = clamp(ctl.st.x + Math.cos(a) * 0.4, 0, GX); ball.y = clamp(ctl.st.y + Math.sin(a) * 0.4, 0, GW); ball.z = 1; } else if (CEL && dead.cel && !dead.cel.ballFree) {
        // Radość po golu: piłka leży w siatce, aż bramkarz ją wyjmie; przy pośpiechu niesie ją zawodnik na środek.
        const q = dead.cel.carrier;
        if (q) { ball.x = q.st.x; ball.y = q.st.y; }
        ball.z = 0; ball.vx = 0; ball.vy = 0;
      } else if (dead.type !== 'gk') {
        // B2: piłka donoszona na miejsce wznowienia z prędkością deadBallV (bez skoku), po deadWait s od przerwy.
        const dx = dead.x - ball.x; const dy = dead.y - ball.y; const d = hyp(dx, dy);
        const st = t - dead.start >= C.deadWait ? Math.min(d, C.deadBallV * DT) : 0;
        if (d > 1e-6) { ball.x += dx / d * st; ball.y += dy / d * st; }
        ball.z = 0; ball.vx = dx / (d || 1) * st / DT; ball.vy = dy / (d || 1) * st / DT;
      }
    } else if (ctl) {
      placeCarried(DT);
      possTeam.st.possT += DT;
    } else if (flight.path) {
      pathAt(flight.path, flightT(tPrev), pA);
      pathAt(flight.path, flightT(t), pB);
      ball.x = pB.x; ball.y = pB.y; ball.z = pB.z; ball.vx = pB.vx; ball.vy = pB.vy;
      if (possTeam) possTeam.st.possT += DT;
      if (flight.shot && flightT(t) >= flight.shot.tEv) {
        const c = pathAt(flight.path, flight.shot.tEv, pA);
        ball.x = c.x; ball.y = c.y; ball.z = c.z;
        resolveShotEvent();
      } else if (!flight.shot) {
        if (!outCheck()) contacts();
      } else if (outCheck()) { /* strzał bez rozstrzygnięcia wychodzi poza boisko */ }
    }
    if (!Number.isFinite(ball.x + ball.y + ball.z)) throw new Error(`NaN piłki w t=${t}`);
    recordFrame();
    // Koniec połowy.
    if (half === 1 && t >= halfEnd[0] - 1e-9 && !(CEL && dead && dead.cel && !dead.cel.back)) {
      ev('przerwa', `Koniec pierwszej połowy: ${T0.name} ${T0.score}:${T1.score} ${T1.name}`);
      half = 2;
      kickoffSetup(T1);
      recordFrame();
    }
  }
  ev('koniec', `Koniec meczu: ${T0.name} ${T0.score}:${T1.score} ${T1.name}`);

  const possSum = T0.st.possT + T1.st.possT || 1;
  const teamStats = (T) => ({ ...T.st, possession: Math.round(1000 * T.st.possT / possSum) / 10, possT: Math.round(T.st.possT) });
  return {
    score: [T0.score, T1.score],
    // Zawodnik wykluczony (kartki): zapis ma stałe 22 miejsca na boisku, więc stoi przy linii bocznej; w wyniku poza zawodnikami
    // z pola (pos 'BR' jak bramkarz, off: true), żeby pomiary drużyny (szerokość, linia, tłok, dystans) go pomijały.
    teams: TEAMS.map((T) => ({ name: T.name, formation: T.formation, tactics: T.tactics, players: T.roster.map((p) => (p.off
      ? { id: p.id, label: `${p.label}, czerwona kartka`, pos: 'BR', off: true }
      : { id: p.id, label: p.label, pos: p.pos })) })),
    stats: [teamStats(T0), teamStats(T1)],
    decisions: S.decisions,
    shots: shotLog,
    setPieces: spLog,
    passes: passLog.map((q) => ({ t: r2(q.t), team: q.from.team.side, kind: q.kind, len: r2(q.len), pOk: r2(q.pOk), result: q.result ?? 'brak', from: q.from.id, to: q.recv ? q.recv.id : null })),
    possSwitch: S.possSwitch,
    ...(CARDS ? { cards: cardLog } : {}),
    ...(CEL ? { celebrations: celLog } : {}),
    events,
    keyEvents: keyEv,
    meta: { seed, dt: DT, half2: H2, end: END, nFrames: nRec, nf: NF, ids: ALL.map((p) => p.id) },
    rec: buf ? buf.subarray(0, nRec * NF) : null,
    phase: phase ? phase.subarray(0, nRec) : null,
  };
}
