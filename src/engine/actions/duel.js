// Pojedynek 1 na 1 na pustym boisku (krok M2, docs/plan-krok-m2.md; docs/silnik-akcje.md rozdz. 2.8, 3.2-3.3,
// „Krok M”; docs/fm2005-analiza.md sesja 2, S2.2 i S2.3). Zawodnik z piłką (atakujący) biegnie na obrońcę w stronę
// bramki rywala (x = 105, y = 34). Ruch obu zawodników to wyłącznie stepMotion z kroku M1 (te same limity prędkości,
// przyspieszenia i skrętu), piłka luźna toczy się funkcjami z ball.js. Losowanie tylko w decyzjach (softmax)
// i rozstrzygnięciach (zwód, odbiór, faul, kierunek wybitej piłki), z własnego generatora z ziarnem pojedynku.
// Silnik nie zna wyniku z góry: przebieg to skutek ruchu, decyzji i rozstrzygnięć chwila po chwili (zasada 9).
//
// Inspiracje z FM2005 (docs/fm2005-analiza.md, opisane własnymi słowami, bez kodu i liczb FM2005):
//   - 00b53ac0 (kontakt z piłką): jedna funkcja chwili kontaktu z odległością piłki, kątem i szybkością; obrońca
//     wybiera „atakuj” albo „trzymaj dystans”, gdy rywal jest szybszy i bliżej piłki; blok, gdy piłka w zasięgu kroku,
//     wślizg, gdy dalej. U nas: decyzja z czasów dotarcia (timeToReachFrom) i jawnych użyteczności, szansa jako
//     jeden sigmoid z różnicy atrybutów zamiast iloczynów losowań;
//   - 00b866b0 (skłonność do faulu): faul z agresji i kąta wejścia. U nas: osobny, czytelny sigmoid;
//   - 00bb3740 (punkt przechwytu): najwcześniejszy punkt toru piłki, do którego zawodnik zdąży. U nas: czasy dotarcia
//     z M1 dla obu zawodników, bez losowania, kto liczy dokładnie;
//   - 00b60e70 i plik ball_at_feet_offsets.mdt (S2.10 p. 3, szczegóły nieustalone): piłka przy nodze opisana
//     przesunięciem względem zawodnika. U nas: jawny wzór odskoku piłki od nogi zależny od prędkości i techniki.
//
// Atrybut efektywny w piaskownicy (wersja uproszczona, bez potoku meczu; w kroku B zastąpi go effAttr z resolve.js):
//   A_ef = atrybut (1-20) - efFat x zmęczenie chwilowe (0-1) - efCond x max(0, efCondFrom - kondycja)  [SZAC]
// Wyjątek SZY: bez tej kary, bo szybkość zmęczonego obniża już ruch M1 (jedna droga, bez liczenia dwa razy).
// Wszystkie liczby [SZAC] w ACT.duel (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { W } from './resolve.js';
import { Rng } from '../../core/rng.js';
import { moveParams, createState, stepMotion, timeToReachFrom, levelSpeed, wrapAngle } from './motion.js';
import { ballParams, touchBall, stepBall, ballPosAt, ballOut, stopTime, speedForStop, rollTime } from './ball.js';

const DU = ACT.duel;
const MV = ACT.move;
const DT = ACT.step;
const DEG = Math.PI / 180;

const sig = (v) => 1 / (1 + Math.exp(-v));
/** Liczba przycięta do [lo, hi]; wartość nieskończona albo nie-liczba daje dflt. */
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const clamp01 = (v) => clampNum(v, 0, 1, 0);
const r2 = (v) => Math.round(v * 100) / 100;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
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

/**
 * Wagi z tabeli rozdz. 3.3 [SZAC] (liczby w ACT.duel: wTackleD, wTackleA, wTouch): odbiór i wślizg (obrońca kontra
 * prowadzący), panowanie nad piłką przy prowadzeniu; drybling jak w resolve.js.
 */
export const DW = {
  tackleD: DU.wTackleD,
  tackleA: DU.wTackleA,
  dribA: W.dribA,
  dribD: W.dribD,
  touch: DU.wTouch,
};

/** Atrybut 1-20 (brak albo błędna wartość = 10). */
const rawAttr = (attr, k) => clampNum(attr?.[k], MV.attrMin, MV.attrMax, MV.attrDef);

/**
 * Atrybut efektywny w piaskownicy: atrybut minus kara za zmęczenie chwilowe i za kondycję meczową poniżej efCondFrom
 * (nie mniej niż ACT.duel.efMin). pl: { attr, cond, st: { fatigue } } albo { attr, cond, fatigue }.
 */
export function duelAttr(pl, k) {
  // SZY bez kary: szybkość obniżają już kondycja (condSpeed w moveParams) i zmęczenie chwilowe (levelSpeed) w ruchu M1;
  // kara w atrybucie liczyłaby to drugi raz (przegląd znawcy M2).
  if (k === 'SZY') return rawAttr(pl.attr, k);
  const fat = clamp01(pl.st ? pl.st.fatigue : pl.fatigue);
  const cond = clampNum(pl.cond, 0, MV.condMax, MV.condMax);
  const v = rawAttr(pl.attr, k) - DU.efFat * fat - DU.efCond * Math.max(0, DU.efCondFrom - cond);
  return v > DU.efMin ? v : DU.efMin;
}

/** S: średnia ważona atrybutów efektywnych; w = płaska lista [klucz, waga, ...]. */
export function duelScore(pl, w) {
  let s = 0; let n = 0;
  for (let i = 0; i < w.length; i += 2) { s += w[i + 1] * duelAttr(pl, w[i]); n += w[i + 1]; }
  return s / n;
}

/**
 * Szansa odbioru w chwili kontaktu (rozdz. 3.3): p = sig(b + c x (S_obrońca - S_prowadzący) - trudność).
 * g: { sep (odskok piłki od nogi prowadzącego, m), behind (0 z przodu, 0,5 z boku, 1 z tyłu), slide (wślizg),
 *      speed (prędkość prowadzącego m/s), shield (osłania piłkę), read (obrońca przejrzał zwód) }.
 * Trudność: piłka blisko nogi (do looseSep) trudniejsza, wejście z tyłu, szybki prowadzący, wślizg, osłona.
 */
export function tackleChance(def, att, g) {
  const near = 1 - clamp01(clampNum(g.sep, 0, DU.looseSep, 0) / DU.looseSep);
  const diff = DU.dNear * near + DU.dBehind * clamp01(g.behind)
    + DU.dSpeed * Math.max(0, clampNum(g.speed, 0, DU.speedMax, 0) - DU.speedRef)
    + (g.slide ? DU.dSlide : 0) + (g.shield ? DU.dShield : 0) - (g.read ? DU.dRead : 0);
  const b = g.slide ? DU.bSlide : DU.bStand;
  return sig(b + DU.c * (duelScore(def, DW.tackleD) - duelScore(att, DW.tackleA)) - diff);
}

/**
 * Szansa faulu przy próbie odbioru, osobno od szansy odbioru (czytelny wzór zamiast kaskady losowań FM2005):
 * p = sig(f0 + fAgr x (AGR_ef - 10) + fBehind x behind + fSlide [wślizg] + fFat x zmęczenie chwilowe obrońcy).
 * Agresja z dwoma nachyleniami (docs/kalibracja-m2.md, otwarta sprawa 1): fAgr na punkt ponad 10, fAgrLow na punkt
 * poniżej 10; przy AGR_ef = 10 obie gałęzie dają 0 (ciągłość).
 */
export function foulChance(def, g) {
  const fat = clamp01(def.st ? def.st.fatigue : def.fatigue);
  const agr = duelAttr(def, 'AGR') - MV.attrDef;
  return sig(DU.f0 + (agr > 0 ? DU.fAgr : DU.fAgrLow) * agr + DU.fBehind * clamp01(g.behind)
    + (g.slide ? DU.fSlide : 0) + DU.fFat * fat);
}

/**
 * Szansa udanego zwodu (drybling, rozdz. 3.3: DRY 0,45 ZWI 0,2 SZY 0,2 TEC 0,15 kontra ODB 0,4 UST 0,2 SZY 0,2 SIL 0,2).
 * g: { set (obrońca ustawiony, wolno się porusza: trudniej go zmylić), rush (obrońca wbiega szybko: łatwiej) }.
 */
export function dribbleChance(att, def, g) {
  const diff = DU.dSet * clamp01(g.set) - DU.dRush * clamp01(g.rush);
  return sig(DU.bDrib + DU.c * (duelScore(att, DW.dribA) - duelScore(def, DW.dribD)) - diff);
}

/** Mnożnik ryzyka urazu od zmęczenia chwilowego (przegląd fizjoterapeuty M1): 1 + k x max(0, f - f0)^2. Tylko zapis. */
export function injuryRiskMul(fatigue) {
  const e = Math.max(0, clamp01(fatigue) - DU.riskF0);
  return 1 + DU.riskK * e * e;
}

/** Losowanie jednostajne z [lo, hi]; zakres pusty albo odwrócony daje lo bez losowania (słabość FM2005). */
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

/**
 * Rekord próby odbioru (przegląd sędziego M2, docs/przeglad-sedzia-m2.md; tylko zapis do kroku D, bez wpływu na
 * przebieg). Wspólny dla pojedynku M2 i gry 2 na 2 (krok M3, przegląd QA M3: te same pola). kind: 'slide' (wślizg),
 * 'from_behind' (blok z kąta wejścia ponad behindTxt), 'tackle_stand' (blok); zarezerwowane do kroku D: 'hold_push',
 * 'block'. ballPlayable: piłka w zasięgu wejścia (blok standR, wślizg slideR); touchedBallFirst: w M2 zawsze false
 * (rozstrzygnięcie nie ustala kolejności kontaktu); oneOnOne: obrońca nie jest między piłką a bramką i żaden inny
 * obrońca z others też nie (w 1 na 1 brak innych obrońców za piłką); attCtl: napastnik prowadzi piłkę;
 * advantagePossible: napastnik prowadzi piłkę przy nodze (odskok do looseSep), więc po faulu mógłby grać dalej;
 * goalAngle: odchylenie napastnika od osi bramki w stopniach. A, D: zawodnicy { st, attr, cond }; ball: { x, y };
 * g: jak w tackleChance; index: numer próby; others: pozostali obrońcy (w M2 brak).
 */
export function tackleRecordOf(t, index, A, D, ball, g, pW, pF, attCtl, others = []) {
  const GX = PITCH.length;
  const GY = PITCH.width / 2;
  const dx = A.st.x - D.st.x; const dy = A.st.y - D.st.y; const n = hyp(dx, dy) || 1;
  const closing = ((D.st.vx - A.st.vx) * dx + (D.st.vy - A.st.vy) * dy) / n;
  const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
  const sep = clampNum(g.sep, 0, DU.speedMax, 0);
  const gdx = GX - ball.x; const gdy = GY - ball.y; const gn = hyp(gdx, gdy) || 1;
  const ux = gdx / gn; const uy = gdy / gn;
  const behindBall = (P) => (P.st.x - ball.x) * ux + (P.st.y - ball.y) * uy <= 0;
  const defBehindBall = behindBall(D) && others.every(behindBall);
  return {
    t: r2(t), tackleIndex: index,
    kind: g.slide ? 'slide' : clamp01(g.behind) > DU.behindTxt ? 'from_behind' : 'tackle_stand',
    slide: !!g.slide, behind: r2(clamp01(g.behind)), sep: r2(sep), pW: r2(pW), pF: r2(pF),
    vDef: r2(speedOf(D.st)), vAtt: r2(speedOf(A.st)), closing: r2(closing),
    ballPlayable: dBall <= (g.slide ? DU.slideR : DU.standR), touchedBallFirst: false,
    fatDef: r2(clamp01(D.st.fatigue)), agrDef: r2(duelAttr(D, 'AGR')),
    att: [r2(A.st.x), r2(A.st.y)], def: [r2(D.st.x), r2(D.st.y)],
    goalDist: r2(hyp(GX - A.st.x, GY - A.st.y)), goalAngle: r2(Math.atan2(Math.abs(A.st.y - GY), Math.max(MV.distEps, GX - A.st.x)) / DEG),
    oneOnOne: defBehindBall, attCtl: !!attCtl, advantagePossible: !!attCtl && sep <= DU.looseSep,
    foul: false, win: false, clean: false,
  };
}

/** Zamiary napastnika (indeksy użyteczności w attDecide). */
const KINDS_A = ['carry', 'pace', 'feint', 'shield', 'cut', 'knock'];

/** tau decyzji z DEC_ef (jak tauFor w decide.js): tau0 x (tauA - tauB x DEC_ef), nie mniej niż tauMin x tau0. */
const tauOf = (pl) => DU.tau0 * Math.max(DU.tauMin, DU.tauA - DU.tauB * duelAttr(pl, 'DEC'));

/** Zawodnik pojedynku z opisu { attr, cond, fatigue, x, y, face, v } i ustawień domyślnych start. */
function makePlayer(desc, start, weather, role, jx = 0, jy = 0) {
  const d = desc ?? {};
  const cond = clampNum(d.cond, 0, MV.condMax, MV.condMax);
  const par = moveParams(d.attr, { cond, weather });
  // Rozrzut startu (jx, jy) tylko dla pozycji domyślnej; pozycja podana w opisie zostaje dokładnie taka.
  const x = Number.isFinite(d.x) ? clampNum(d.x, 0, PITCH.length, start.x) : clampNum(start.x + jx, 0, PITCH.length, start.x);
  const y = Number.isFinite(d.y) ? clampNum(d.y, 0, PITCH.width, start.y) : clampNum(start.y + jy, 0, PITCH.width, start.y);
  const face = Number.isFinite(d.face) ? d.face : start.face;
  const st = createState(x, y, face);
  const v = clampNum(d.v, 0, par.vSprint, start.v);
  st.vx = Math.cos(face) * v;
  st.vy = Math.sin(face) * v;
  st.fatigue = clamp01(d.fatigue);
  return { role, attr: d.attr ?? {}, cond, par, st, label: d.label ?? role };
}

const speedOf = (st) => hyp(st.vx, st.vy);
/** Kąt kierunku biegu (przy staniu: ustawienie ciała). */
const headOf = (st) => (speedOf(st) > MV.vStill ? Math.atan2(st.vy, st.vx) : st.face);

/**
 * Pojedynek 1 na 1. attacker, defender: { attr, cond?, fatigue?, x?, y?, face?, v?, label? } (pozycje domyślne
 * z ACT.duel.start: napastnik w środku boiska biegnie truchtem na bramkę, obrońca kilkanaście metrów przed nim).
 * opts: { weather, pitch, maxT, record (domyślnie true: klatki do podglądu), attPlan (wymuszony pierwszy zamiar
 *   napastnika do scenariuszy: 'carry' | 'pace' | 'feint' | 'cut' | 'shield' | 'knock'), defMode (wymuszony pierwszy tryb
 *   obrońcy: 'jockey' | 'engage'), probe (funkcja (t, napastnik, obrońca) wołana po każdym kroku ruchu, do testów:
 *   zawodnik { st (stan ruchu M1), par (moveParams) }; nie wolno jej zmieniać stanu) }.
 * seed: ziarno generatora (liczba albo napis).
 * Zwraca { frames: { att, def } (klatki [t, x, y, v, face] co ACT.step), ball: [[t, x, y]], events: [[t, typ, tekst]],
 *   outcome, stats }. outcome: 'odbior' (obrońca ma piłkę), 'miniecie' (napastnik minął obrońcę z piłką), 'faul',
 *   'aut' (piłka poza boiskiem), 'pole' (napastnik doszedł do linii pola karnego, obrońca dalej przed nim),
 *   'czas' (koniec czasu bez rozstrzygnięcia).
 */
export function runDuel(attacker, defender, opts = {}, seed = 1) {
  const o = opts ?? {};
  const rng = new Rng(typeof seed === 'string' || Number.isFinite(seed) ? seed : 1);
  const record = o.record !== false;
  const probe = typeof o.probe === 'function' ? o.probe : null;
  const maxT = clampNum(o.maxT, DT, DU.maxTCap, DU.maxT);
  const bp = ballParams({ weather: o.weather ?? null, pitch: o.pitch ?? null });
  // Rozrzut ustawienia startowego (z generatora pojedynku, tylko przy pozycjach domyślnych): bez niego początek był
  // taki sam we wszystkich ziarnach, więc drobna zmiana atrybutu przesuwała próg (np. chwilę zatrzymania obrońcy na
  // siatce kroku) naraz we wszystkich pojedynkach i odsetki zmieniały się skokiem (przegląd QA M2, W1 i S1).
  const jAx = uniform(rng, -DU.startJit[0], DU.startJit[0]);
  const jAy = uniform(rng, -DU.startJit[1], DU.startJit[1]);
  const jDx = uniform(rng, -DU.startJit[0], DU.startJit[0]);
  const jDy = uniform(rng, -DU.startJit[1], DU.startJit[1]);
  const A = makePlayer(attacker, DU.start.att, o.weather ?? null, 'att', jAx, jAy);
  const D = makePlayer(defender, DU.start.def, o.weather ?? null, 'def', jDx, jDy);
  const GX = PITCH.length;
  const GY = PITCH.width / 2;
  const boxX = GX - PITCH.penaltyDepth;

  // Piłka i prowadzenie. ctl: 'att' (przy nodze napastnika), 'def' (obrońca ją ma) albo null (luźna, toczy się).
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: 'att' };
  let ctl = 'att';
  let lastTouch = 'att';
  // Rytm prowadzenia: ostatnie dotknięcie t0, odstęp T, największy odskok L (m ponad footR).
  const carry = { t0: 0, T: 0.5, L: 0, sep: 0 };
  const tec = () => duelScore(A, DW.touch);

  /** Nowe dotknięcie przy nodze: odstęp i odskok z prędkości i techniki (wzór jawny, bez losowania). */
  function newTouch(t) {
    const v = speedOf(A.st);
    const tq = tec() - MV.attrDef;
    const T = (DU.touch0 + DU.touchV * v) * clampNum(1 - DU.touchTec * tq, DU.touchMulMin, DU.touchMulMax, 1);
    let L = (DU.lead0 + DU.leadV2 * v * v) * clampNum(1 - DU.leadTec * tq, DU.leadMulMin, DU.leadMulMax, 1);
    if (attPlan.kind === 'shield') L = DU.shieldLead;
    // Piłka nie może się cofać względem stałej prędkości biegu: L <= leadCap x v x T / PI.
    const cap = DU.leadCap * v * T / Math.PI;
    if (L > cap) L = cap;
    carry.t0 = t; carry.T = T; carry.L = L;
    if (!inTail) stats.touches++;
  }

  /** Piłka przy nodze napastnika: przed nim w kierunku biegu w odległości footR + odskok. */
  function placeCarriedBall(t, h) {
    const ph = carry.T > 0 ? (t - carry.t0) / carry.T : 1;
    if (ph >= 1) { newTouch(t); }
    const ph2 = carry.T > 0 ? (t - carry.t0) / carry.T : 0;
    carry.sep = carry.L * Math.sin(Math.PI * clamp01(ph2));
    const a = headOf(A.st);
    const nx = A.st.x + Math.cos(a) * (DU.footR + carry.sep);
    const ny = A.st.y + Math.sin(a) * (DU.footR + carry.sep);
    if (h > 0) { ball.vx = (nx - ball.x) / h; ball.vy = (ny - ball.y) / h; }
    ball.x = nx; ball.y = ny;
  }

  // Wyniki i statystyki.
  const frames = { att: [], def: [] };
  const ballFrames = [];
  const events = [];
  const stats = {
    touches: 0, looseT: 0, tackles: [], fouls: [], blocks: [], loose: [], tackleN: 0, slideN: 0, foulN: 0, feints: 0, feintOk: 0, paceRuns: 0, knocks: 0,
    defDecisions: { jockey: 0, engage: 0, tackle: 0, slide: 0, chase: 0 }, defTime: { jockey: 0, engage: 0 },
    attDecisions: { carry: 0, pace: 0, feint: 0, shield: 0, cut: 0, knock: 0 }, beatBy: null, risk: [], lastTouch: null,
    endT: 0,
  };
  const ev = (t, type, text) => events.push([r2(t), type, text]);
  const risk = (t, who, kind) => {
    const pl = who === 'att' ? A : D;
    stats.risk.push([r2(t), who, kind, r2(injuryRiskMul(pl.st.fatigue))]);
  };

  // Plany ruchu. Opcje kroku zawsze w tym samym kształcie { speed, face, stop }.
  // attPlan: zamiar napastnika (kind), cel ruchu (tx, ty), poziom biegu i chwila następnej decyzji.
  const attPlan = { kind: 'carry', tx: GX, ty: GY, level: 'run', until: 0 };
  const attOpts = { speed: 0, face: 'run', stop: false };
  // defPlan.mode: 'jockey' (trzyma dystans), 'engage' (doskok), 'chase' (pościg za luźną piłką).
  const defPlan = { mode: 'jockey' };
  const defOpts = { speed: 'sprint', face: { x: 0, y: 0 }, stop: true };
  const defFacePt = { x: 0, y: 0 };
  const attFacePt = { x: 0, y: 0 };
  const defTarget = { x: 0, y: 0 };
  const attTarget = { x: 0, y: 0 };
  let attNext = 0;
  let defNext = 0;
  let defLagUntil = -1; // zmylony zwodem albo po chybionym odbiorze: trzyma stary cel, nie odbiera
  let groundUntil = -1; // po nieudanym wślizgu leży
  let readUntil = -1; // przejrzał zwód: bez opóźnienia reakcji, łatwiejszy odbiór
  let tackleReady = 0; // najbliższa chwila kolejnej próby odbioru
  let seenHead = headOf(A.st); // kierunek napastnika, jaki widzi obrońca
  let pendT = -1; // chwila, w której obrońca zareaguje na zmianę kierunku napastnika
  let lastAttAct = 'carry';
  let outcome = null;
  let inTail = false; // dobieg do podglądu po rozstrzygnięciu: bez wpływu na statystyki
  let defChaseNext = 0; // następne przeliczenie punktu przechwytu obrońcy
  let chasing = false; // obrońca ma już cel pościgu za tą luźną piłką
  let attPickAfter = 0; // po wypuszczeniu piłki napastnik zbiera ją dopiero za obrońcą
  let knockT = -1; // chwila ostatniego wypuszczenia (zapis blokowania drogi ciałem)
  const usD = new Array(5);
  const usA = new Array(6);

  /**
   * Chwila następnej decyzji: decideInt z rozrzutem +-decideJit (losowanie w decyzji). Bez rozrzutu wszystkie ziarna
   * miały ten sam początek pojedynku (stały start, decyzje co 0,4 s na siatce kroku), więc mała zmiana atrybutu
   * (np. SZY 10 i 11) przesuwała moment pierwszej decyzji względem odległości od obrońcy naraz we wszystkich
   * pojedynkach i zachowanie zmieniało się skokiem. Rozrzut rytmu decyzji wygładza tę zależność.
   */
  const nextDecision = (t) => t + DU.decideInt * (1 + uniform(rng, -DU.decideJit, DU.decideJit));

  /** Jednostkowy wektor od punktu (x, y) do bramki. */
  const toGoal = (x, y) => {
    const dx = GX - x; const dy = GY - y; const n = hyp(dx, dy) || 1;
    return [dx / n, dy / n];
  };
  /** Ile napastnik jest przed obrońcą w kierunku bramki (m; dodatnie = minął). */
  const gapPast = () => {
    const [ux, uy] = toGoal(D.st.x, D.st.y);
    return (A.st.x - D.st.x) * ux + (A.st.y - D.st.y) * uy;
  };
  /** Kąt wejścia obrońcy: 0 z przodu napastnika, 0,5 z boku, 1 z tyłu (względem kierunku biegu napastnika). */
  const behindOf = () => {
    const a = headOf(A.st);
    const dx = D.st.x - A.st.x; const dy = D.st.y - A.st.y; const n = hyp(dx, dy);
    if (n < MV.distEps) return 0;
    return (1 - (Math.cos(a) * dx + Math.sin(a) * dy) / n) / 2;
  };
  const distGoalA = () => hyp(GX - A.st.x, GY - A.st.y);
  /** Zagrożenie przy minięciu obrońcy: rośnie, gdy napastnik zbliża się do pola karnego. */
  const dangerOf = () => DU.dang0 + DU.dangGoal * clamp01(1 - (distGoalA() - DU.boxDist) / DU.dangRange);
  const urgencyOf = () => clamp01(1 - (distGoalA() - DU.boxDist) / DU.urgRange);
  /** Przewaga szybkości napastnika (różnica sprintów przy obecnym zmęczeniu, m/s; ujemna: szybszy obrońca), +-paceCap. */
  const paceDiff = () => clampNum(levelSpeed(A.par, 'sprint', A.st.fatigue) - levelSpeed(D.par, 'sprint', D.st.fatigue),
    -DU.paceCap, DU.paceCap, 0);
  const paceDis = () => Math.max(0, paceDiff());
  const clampY = (y) => clampNum(y, DU.edge, PITCH.width - DU.edge, GY);
  const clampX = (x) => clampNum(x, DU.edge, GX - DU.edge, GX / 2);

  const avA = { x: 0, y: 0 };
  const avD = { x: 0, y: 0 };
  /**
   * Cel z ominięciem drugiego zawodnika: gdy rywal stoi na drodze do celu (bliżej niż bodyR od prostej, przed nami
   * w zasięgu bodyLook m), cel przesuwa się w bok tak, żeby minąć go w odległości bodyR. Wynik do out.
   */
  function avoid(me, other, tg, out) {
    out.x = tg.x; out.y = tg.y;
    const dx = tg.x - me.x; const dy = tg.y - me.y;
    const L = hyp(dx, dy);
    if (L < MV.distEps) return;
    const ux = dx / L; const uy = dy / L;
    const ox = other.x - me.x; const oy = other.y - me.y;
    const along = ox * ux + oy * uy;
    if (along <= 0 || along > Math.min(L + DU.bodyR, DU.bodyLook)) return;
    const lat = -uy * ox + ux * oy; // rywal z lewej (> 0) albo z prawej (< 0) drogi
    if (Math.abs(lat) >= DU.bodyR) return;
    const side = lat > 0 ? -1 : 1;
    // Punkt obok rywala w odległości bodyR, potem dalej do celu: cel pośredni w kierunku tego punktu, na odległość L.
    const px = other.x + -uy * side * DU.bodyR;
    const py = other.y + ux * side * DU.bodyR;
    const qx = px - me.x; const qy = py - me.y; const q = hyp(qx, qy) || 1;
    out.x = me.x + qx / q * L; out.y = me.y + qy / q * L;
  }

  /** Najwcześniejszy punkt toru luźnej piłki, do którego zawodnik zdąży (inspiracja 00bb3740), albo miejsce zatrzymania. */
  function interceptPoint(pl, out, reach) {
    const ts = stopTime(hyp(ball.vx, ball.vy), bp);
    const n = Math.min(DU.chaseSteps, Math.ceil(ts / DT) + 1);
    for (let k = 0; k <= n; k++) {
      const p = ballPosAt(ball, k * DT, bp);
      if (timeToReachFrom(pl.st, p, pl.par, 'sprint', reach) <= k * DT) { out.x = p.x; out.y = p.y; return; }
    }
    const p = ballPosAt(ball, ts, bp);
    out.x = p.x; out.y = p.y;
  }

  // ---- Decyzja napastnika (przy piłce) ----
  function attDecide(t, forced) {
    const [ux, uy] = toGoal(A.st.x, A.st.y);
    const dx = D.st.x - A.st.x; const dy = D.st.y - A.st.y;
    const dDef = hyp(dx, dy);
    const front = dx * ux + dy * uy > 0;
    const lat = -uy * dx + ux * dy; // obrońca z lewej (> 0) czy z prawej (< 0) linii do bramki
    const side = lat > 0 ? -1 : lat < 0 ? 1 : (A.st.y < GY ? 1 : -1);
    // 0 carry, 1 pace, 2 feint, 3 shield, 4 cut
    for (let i = 0; i < 6; i++) usA[i] = -Infinity;
    usA[0] = DU.aCarry + DU.aCarrySpace * clampNum((dDef - DU.feintR) / DU.spaceRange, -1, 1, 0);
    let kx = 0; let ky = 0;
    if (front && dDef >= DU.paceMin && dDef <= DU.paceMax) {
      // Przyspieszenie z piłką obok obrońcy: punkt za jego plecami w wolniejszym pasie; wyścig czasów dotarcia
      // (timeToReachFrom z M1, napastnik z piłką wolniej o carryK, obrońca po czasie reakcji w zasięgu bloku), ocena
      // z błędem zależnym od DEC (losowanie w decyzji, nie w fizyce).
      const [gx, gy] = toGoal(D.st.x, D.st.y);
      kx = clampX(D.st.x + gx * DU.paceBehind - gy * side * DU.laneW);
      ky = clampY(D.st.y + gy * DU.paceBehind + gx * side * DU.laneW);
      // Wyścig w punkcie drogi napastnika najbliższym obrońcy (tam obrońca może sięgnąć piłki).
      segDist(ball.x, ball.y, kx, ky, D.st.x, D.st.y);
      const kp = { x: ball.x + (kx - ball.x) * segU, y: ball.y + (ky - ball.y) * segU };
      const tA = timeToReachFrom(A.st, kp, A.par, 'sprint', DU.pickR) / DU.carryK;
      const tD = timeToReachFrom(D.st, kp, D.par, 'sprint', DU.blockR) + D.par.reaction;
      const margin = tD - tA + (rng.next() - 0.5) * 2 * DU.judgeErr * Math.max(DU.tauMin, DU.tauA - DU.tauB * duelAttr(A, 'DEC'));
      usA[1] = DU.aPace + DU.aPaceK * clampNum(margin, -DU.marginCap, DU.marginCap, -DU.marginCap);
    }
    const set = 1 - clamp01(speedOf(D.st) / DU.rushV);
    if (front && dDef <= DU.feintR) {
      const p = dribbleChance(A, D, { set, rush: 1 - set });
      usA[2] = DU.aFeint + DU.aFeintK * (p - 0.5);
    }
    if (dDef <= DU.shieldR) usA[3] = DU.aShield + DU.aShieldSil * (duelAttr(A, 'SIL') - duelAttr(D, 'SIL')) / MV.attrDef;
    if (Math.abs(A.st.y - GY) > DU.cutY && dDef > DU.feintR && front) {
      usA[4] = DU.aCut + DU.aCutK * (Math.abs(A.st.y - GY) - DU.cutY) / DU.cutRange;
    }
    // Wypuszczenie piłki obok obrońcy i wyścig: tylko przy wyraźnej przewadze szybkości (knockPace m/s) i wolnym
    // miejscu za obrońcą (do linii pola karnego co najmniej knockSpace m). Wyścig z czasów dotarcia do punktu za
    // obrońcą (timeToReachFrom, obrońca po czasie reakcji w zasięgu bloku), ocena z błędem zależnym od DEC.
    let nx = 0; let ny = 0; let nv = 0; let nb = 0;
    // Bez progu-wyłącznika (przegląd QA M2, W1): pomysł wypuszczenia przychodzi napastnikowi do głowy z szansą rosnącą
    // liniowo od 0 przy przewadze knockPace - knockRamp do 1 przy knockPace (losowanie w decyzji). Kara w użyteczności
    // przy softmaxie z małym tau dawała nadal stromy próg, a liniowa szansa daje płynne odsetki.
    const pdK = paceDiff();
    const kAvail = clamp01((pdK - DU.knockPace + DU.knockRamp) / DU.knockRamp);
    if (front && dDef >= DU.knockMin && dDef <= DU.knockMax && kAvail > 0 && boxX - D.st.x >= DU.knockSpace
      && (kAvail >= 1 || rng.next() < kAvail)) {
      const [gx, gy] = toGoal(D.st.x, D.st.y);
      nx = clampX(D.st.x + gx * DU.knockBehind - gy * side * DU.knockLane);
      ny = clampY(D.st.y + gy * DU.knockBehind + gx * side * DU.knockLane);
      const kd = hyp(nx - ball.x, ny - ball.y);
      nv = Math.max(speedForStop(kd + DU.knockOver, bp), speedOf(A.st) + DU.knockDv);
      nb = rollTime(nv, kd, bp);
      const kp = { x: nx, y: ny };
      const tA = timeToReachFrom(A.st, kp, A.par, 'sprint', DU.pickR);
      const react = knockReact();
      const tD = timeToReachFrom(D.st, kp, D.par, 'sprint', DU.blockR) + react;
      // Obrońca może też zablokować piłkę w miejscu, gdzie mija go najbliżej (punkt toru piłki najbliższy obrońcy):
      // zapas w tym punkcie = jego czas dotarcia (po reakcji) minus czas toczenia piłki do tego punktu.
      segDist(ball.x, ball.y, nx, ny, D.st.x, D.st.y);
      const pp = { x: ball.x + (nx - ball.x) * segU, y: ball.y + (ny - ball.y) * segU };
      const tP = timeToReachFrom(D.st, pp, D.par, 'sprint', DU.blockR) + react - rollTime(nv, hyp(pp.x - ball.x, pp.y - ball.y), bp);
      const margin = Math.min(tD - Math.max(tA, nb), tP) + (rng.next() - 0.5) * 2 * DU.judgeErr * Math.max(DU.tauMin, DU.tauA - DU.tauB * duelAttr(A, 'DEC'));
      usA[5] = DU.aKnock + DU.aKnockK * clampNum(margin, -DU.marginCap, DU.marginCap, -DU.marginCap);
    }
    let k;
    const fk = forced ? KINDS_A.indexOf(forced) : -1;
    if (fk >= 0 && usA[fk] > -Infinity) k = fk;
    else k = softmax(rng, usA, 6, tauOf(A));
    const kind = KINDS_A[k];
    stats.attDecisions[kind]++;
    attPlan.kind = kind;
    if (kind === 'carry') {
      // Na bramkę, lekko od obrońcy, gdy ten jest przed nami.
      const off = front && dDef < DU.spaceRange ? side * DU.carrySide : 0;
      attPlan.tx = clampX(A.st.x + ux * DU.aimLen - uy * off);
      attPlan.ty = clampY(A.st.y + uy * DU.aimLen + ux * off);
      attPlan.level = dDef < DU.feintR * DU.slowK ? 'jog' : 'run';
      attPlan.until = nextDecision(t);
    } else if (kind === 'cut') {
      attPlan.tx = clampX(A.st.x + ux * DU.aimLen);
      attPlan.ty = clampY(GY + (A.st.y - GY) * DU.cutKeep);
      attPlan.level = 'run';
      attPlan.until = nextDecision(t);
    } else if (kind === 'pace') {
      // Sprint z piłką: dłuższe dotknięcia (odskok rośnie z prędkością), piłka częściej luźna, ale obrońca zostaje z tyłu.
      attPlan.tx = kx; attPlan.ty = ky;
      attPlan.level = 'sprint';
      attPlan.until = t + DU.paceT;
      stats.paceRuns++;
      lastAttAct = 'pace';
      ev(t, 'drybling', 'Napastnik przyspiesza z piłką obok obrońcy');
      risk(t, 'att', 'sprint');
    } else if (kind === 'knock') {
      // Wykonanie z rozrzutem kierunku zależnym od techniki (losowanie w rozstrzygnięciu, nie w fizyce toczenia).
      const err = clampNum(1 - DU.knockErrTec * (tec() - MV.attrDef), DU.knockErrMin, DU.knockErrMax, 1);
      const dir = Math.atan2(ny - ball.y, nx - ball.x) + uniform(rng, -DU.knockDir, DU.knockDir) * err * DEG;
      touchBall(ball, dir, nv, ball, null);
      stats.loose.push(looseRec(t));
      ctl = null; lastTouch = 'att';
      knockT = t;
      // Napastnik zbiera piłkę dopiero za obrońcą; obrońca reaguje na piłkę po swoim czasie reakcji.
      attPickAfter = t + DU.knockLockK * Math.min(nb, DU.knockLockMax);
      defLagUntil = Math.max(defLagUntil, t + knockReact());
      stats.knocks++;
      lastAttAct = 'pace';
      attPlan.level = 'sprint';
      attPlan.until = Infinity;
      ev(t, 'drybling', 'Napastnik wypuszcza piłkę obok obrońcy i ściga ją sprintem');
      risk(t, 'att', 'sprint');
    } else if (kind === 'feint') {
      stats.feints++;
      const p = dribbleChance(A, D, { set, rush: 1 - set });
      const ok = rng.next() < p;
      const a = Math.atan2(uy, ux) + side * DU.cutDeg * DEG;
      attPlan.tx = clampX(A.st.x + Math.cos(a) * DU.aimLen);
      attPlan.ty = clampY(A.st.y + Math.sin(a) * DU.aimLen);
      attPlan.until = t + DU.feintT;
      if (ok) {
        stats.feintOk++;
        lastAttAct = 'feint';
        attPlan.level = 'sprint';
        defLagUntil = Math.max(defLagUntil, t + DU.feintLag);
        ev(t, 'drybling', 'Zwód udany: obrońca zmylony, napastnik zmienia kierunek');
        risk(t, 'att', 'sprint');
      } else {
        attPlan.level = 'jog';
        readUntil = t + DU.readT;
        ev(t, 'drybling', 'Zwód nieudany: obrońca czyta zamiar');
        // Przejrzany zwód: obrońca od razu wchodzi w piłkę (decyzja w tym kroku, bez opóźnienia reakcji).
        if (t >= defLagUntil && t >= groundUntil) { defPlan.mode = 'engage'; defNext = t; tackleReady = Math.min(tackleReady, t); }
      }
    } else {
      // Osłona: zwolnij, ciało między obrońcą a piłką.
      attPlan.tx = A.st.x + ux * DU.shieldStep;
      attPlan.ty = A.st.y + uy * DU.shieldStep;
      attPlan.level = 'walk';
      attPlan.until = t + DU.shieldT;
    }
    attNext = attPlan.until;
  }

  // ---- Decyzja obrońcy ----
  function defDecide(t, forced) {
    const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
    const behind = behindOf();
    const g = { sep: ctl === 'att' ? carry.sep : hyp(ball.x - A.st.x, ball.y - A.st.y), behind, slide: false,
      speed: speedOf(A.st), shield: attPlan.kind === 'shield' && ctl === 'att', read: t < readUntil, loose: false };
    // Luźna piłka daleko od napastnika: wejście w piłkę bez kontaktu z rywalem (bez faulu).
    if (ctl === null && g.sep > DU.contactR) g.loose = true;
    const danger = dangerOf();
    const pdS = paceDiff();
    const pd = pdS > 0 ? pdS : 0;
    // 0 jockey, 1 engage, 2 tackle (blok), 3 wślizg, 4 pościg za luźną piłką
    for (let i = 0; i < 5; i++) usD[i] = -Infinity;
    if (ctl === 'att') {
      const pS = tackleChance(D, A, g);
      const tD = timeToReachFrom(D.st, ball, D.par, 'sprint', DU.standR);
      const tA = timeToReachFrom(A.st, ball, A.par, 'sprint', DU.footR);
      const margin = clampNum(tA - tD, -DU.marginDef, DU.marginDef, -DU.marginDef);
      // Wskazówki trenera (przegląd znawcy M2): dystans, gdy rywal szybszy, blisko własnej bramki i gdy napastnik biegnie
      // przodem na bramkę; doskok przy luźnej piłce i napastniku odwróconym tyłem do bramki.
      const [gx, gy] = toGoal(A.st.x, A.st.y);
      const faceGoal = Math.cos(A.st.face) * gx + Math.sin(A.st.face) * gy;
      const vA = speedOf(A.st);
      const runFwd = vA > MV.vStill ? Math.max(0, (A.st.vx * gx + A.st.vy * gy) / vA) * clamp01(vA / A.par.vJog) : 0;
      const loose = carry.sep > DU.looseSep ? 1 : 0;
      // Po przejrzanym zwodzie obrońca nie cofa się: wchodzi w piłkę (doskok, blok albo wślizg).
      if (t >= readUntil) usD[0] = DU.uJock + DU.uJockPace * pdS + DU.uJockGoal * urgencyOf() + DU.uJockFwd * runFwd;
      usD[1] = DU.uEng + DU.uEngP * (pS - 0.5) - DU.uEngRisk * (1 - pS) * danger * (1 + DU.paceRisk * pd)
        + DU.uMargin * margin + DU.uEngLoose * loose + DU.uEngBack * Math.max(0, -faceGoal) + agrPush()
        // Szybszy obrońca może doskoczyć, bo zdąży wrócić po minięciu (trener: dystans, gdy rywal szybszy).
        + DU.uEngRecover * Math.max(0, -pdS);
      if (t >= tackleReady && dBall <= DU.standR) {
        const pF = foulChance(D, g);
        usD[2] = DU.uTackle + pS - (1 - pS) * danger * DU.missCost - pF * DU.foulCost - behindCare(g.behind);
      }
    } else if (ctl === null) usD[4] = 0;
    // Wślizg jako ostateczność: piłka poza zasięgiem kroku, a napastnik ucieka (jest na wysokości obrońcy albo już
    // go mija, albo jest bliżej luźnej piłki); inaczej obrońca ma inne wyjścia (dystans, doskok, blok).
    const escaping = ctl === 'att' ? gapPast() > -DU.slideGap : hyp(ball.x - A.st.x, ball.y - A.st.y) < dBall;
    if (t >= tackleReady && dBall > DU.standR && dBall <= DU.slideR && escaping) {
      const gs = { ...g, slide: true };
      const pW = tackleChance(D, A, gs);
      const pF = gs.loose ? 0 : foulChance(D, gs);
      // Zmęczony obrońca rzadziej ryzykuje wślizg (trudniej wstać i wrócić, ryzyko urazu z przeglądu fizjoterapeuty).
      usD[3] = DU.uSlide + pW - (1 - pW) * danger * DU.slideCost - pF * DU.foulCost - behindCare(g.behind) + agrPush()
        - DU.uSlideFat * clamp01(D.st.fatigue);
    }
    let k;
    const fk = forced ? ['jockey', 'engage'].indexOf(forced) : -1;
    if (fk >= 0 && usD[fk] > -Infinity) k = fk;
    else k = softmax(rng, usD, 5, tauOf(D));
    const mode = ['jockey', 'engage', 'tackle', 'slide', 'chase'][k];
    stats.defDecisions[mode]++;
    if (mode === 'tackle' || mode === 'slide') { resolveTackle(t, mode === 'slide', g); return; }
    if (mode !== defPlan.mode) {
      if (mode === 'engage') { ev(t, 'doskok', 'Obrońca doskakuje do napastnika'); if (dBall > DU.engSprintR) risk(t, 'def', 'sprint'); }
      if (mode === 'jockey') ev(t, 'dystans', 'Obrońca cofa się i trzyma dystans');
    }
    defPlan.mode = mode;
    defNext = nextDecision(t);
  }

  /**
   * Reakcja obrońcy na wypuszczoną piłkę: obrońca trzymający dystans patrzy na piłkę i spodziewa się wypuszczenia,
   * więc reaguje szybciej (knockReactK x czas reakcji z M1); po doskoku pełny czas reakcji.
   */
  const knockReact = () => D.par.reaction * (defPlan.mode === 'jockey' ? DU.knockReactK : 1);

  /**
   * Agresja w decyzji (docs/kalibracja-m2.md, otwarta sprawa 4): agresywny obrońca chętniej doskakuje i wchodzi
   * wślizgiem mimo wyższego kosztu faulu: uAgr x (AGR_ef - 10) / 10 (przy AGR 10 zero).
   */
  const agrPush = () => DU.uAgr * (duelAttr(D, 'AGR') - MV.attrDef) / MV.attrDef;

  /** Rozważny obrońca (DEC, UST) rzadziej wybiera wejście od tyłu: kara uBehindCare x kąt x (DEC_ef + UST_ef) / 40. */
  function behindCare(behind) {
    return DU.uBehindCare * clamp01(behind) * clamp01((duelAttr(D, 'DEC') + duelAttr(D, 'UST')) / (4 * MV.attrDef));
  }

  // ---- Rozstrzygnięcie próby odbioru (blok albo wślizg) ----
  function resolveTackle(t, slide, g0) {
    const g = { ...g0, slide };
    const pF = g.loose ? 0 : foulChance(D, g);
    const pW = tackleChance(D, A, g);
    stats.tackleN++;
    if (slide) { stats.slideN++; risk(t, 'def', 'wslizg'); }
    const rec = tackleRecord(t, g, pW, pF);
    stats.tackles.push(rec);
    tackleReady = t + DU.tackleCd;
    if (rng.next() < pF) {
      rec.foul = true;
      stats.foulN++;
      stats.fouls.push(rec);
      const how = slide ? 'wślizgiem' : 'przy odbiorze';
      const from = g.behind > DU.behindTxt ? ' z tyłu' : '';
      ev(t, 'faul', `Faul obrońcy ${how}${from}`);
      outcome = 'faul';
      return;
    }
    if (rng.next() < pW) {
      rec.win = true;
      const clean = rng.next() < (slide ? DU.cleanSlide : DU.cleanStand);
      if (clean) {
        rec.clean = true;
        ctl = 'def'; ball.owner = 'def'; lastTouch = 'def';
        ball.vx = 0; ball.vy = 0;
        ev(t, 'odbior', slide ? 'Czysty wślizg: obrońca odbiera piłkę' : 'Czysty odbiór: obrońca zabiera piłkę');
        outcome = 'odbior';
        return;
      }
      // Piłka wybita w bok od linii biegu napastnika (strona losowana), z rozrzutem; siła z zakresu.
      const sideP = rng.next() < DU.pokeSideP ? 1 : -1;
      const a = headOf(A.st) + sideP * DU.pokeSide * DEG + uniform(rng, -DU.pokeSpread, DU.pokeSpread) * DEG;
      touchBall(ball, a, uniform(rng, DU.pokeV[0], DU.pokeV[1]), ball, null);
      ctl = null; lastTouch = 'def';
      ev(t, 'wybicie', g.loose ? 'Obrońca blokuje luźną piłkę, piłka odbija się w bok'
        : slide ? 'Wślizg wybija piłkę napastnikowi' : 'Obrońca wybija piłkę spod nóg napastnika');
      stats.loose.push(looseRec(t));
      // Po wybiciu przez obrońcę ewentualne minięcie nie jest już „szybkością” ani „zwodem”.
      lastAttAct = 'carry';
      defPlan.mode = 'chase';
      attNext = t; defNext = t;
      return;
    }
    // Napastnik wygrywa kontakt: obrońca traci czas (po wślizgu leży).
    if (slide) groundUntil = t + DU.groundT; else defLagUntil = Math.max(defLagUntil, t + DU.missLag);
    lastAttAct = 'miss';
    ev(t, 'drybling', g.loose ? 'Obrońca nie sięga luźnej piłki'
      : slide ? 'Napastnik przeskakuje wślizg i ucieka' : 'Napastnik utrzymuje piłkę mimo próby odbioru');
  }

  /** Stan luźnej piłki w chwili kopnięcia (do testu: tor luźnej piłki = ballPosAt od tego stanu, bez losowania). */
  function looseRec(t) {
    return { t: r2(t), x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
  }

  /**
   * Rekord próby odbioru (przegląd sędziego M2, docs/przeglad-sedzia-m2.md; tylko zapis do kroku D, bez wpływu na
   * przebieg). kind: 'slide' (wślizg), 'from_behind' (blok z kąta wejścia ponad behindTxt), 'tackle_stand' (blok);
   * zarezerwowane do kroku D: 'hold_push', 'block'. ballPlayable: piłka w zasięgu wejścia (blok standR, wślizg slideR);
   * touchedBallFirst: w M2 zawsze false (rozstrzygnięcie nie ustala kolejności kontaktu); oneOnOne: obrońca nie jest
   * między piłką a bramką (w 1 na 1 brak innych obrońców za piłką); attCtl: napastnik prowadzi piłkę; advantagePossible:
   * napastnik prowadzi piłkę przy nodze (odskok do looseSep), więc po faulu mógłby grać dalej; goalAngle: odchylenie
   * napastnika od osi bramki w stopniach.
   */
  function tackleRecord(t, g, pW, pF) {
    return tackleRecordOf(t, stats.tackleN, A, D, ball, g, pW, pF, ctl === 'att');
  }

  /** Cel i opcje ruchu obrońcy w obecnym trybie (z widzianego kierunku napastnika). */
  function defMove(t) {
    if (ctl !== null) chasing = false;
    const frozen = t < defLagUntil || t < groundUntil;
    if (t < groundUntil) return null;
    if (frozen) return defTarget;
    const vA = speedOf(A.st);
    const sx = Math.cos(seenHead); const sy = Math.sin(seenHead);
    if (defPlan.mode === 'chase' || ctl === null) {
      // Punkt przechwytu liczony przy wejściu w pościg i potem co chaseInt (osobny zegar od decyzji: decyzja „pościg”
      // ustawia defNext, więc wspólny zegar zostawiał obrońcę ze starym celem).
      if (t >= defChaseNext || defPlan.mode !== 'chase' || !chasing) {
        interceptPoint(D, defTarget, DU.blockR); defChaseNext = t + DU.chaseInt; chasing = true;
      }
      defPlan.mode = 'chase';
      defOpts.speed = 'sprint'; defOpts.face = 'run'; defOpts.stop = false;
      return defTarget;
    }
    const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
    if (defPlan.mode === 'engage') {
      const tau = Math.min(DU.lookMax, dBall / Math.max(D.par.vJog, MV.vStill) * DU.leadK);
      // Cel: przewidywane miejsce piłki, ale engStop m przed nią od strony obrońcy (wejście nogą, nie ciałem w piłkę).
      const bx = ball.x + sx * vA * tau; const by = ball.y + sy * vA * tau;
      const ex = D.st.x - bx; const ey = D.st.y - by; const e = hyp(ex, ey);
      const k = e > DU.engStop ? DU.engStop / e : 0;
      defTarget.x = bx + ex * k; defTarget.y = by + ey * k;
      defOpts.speed = dBall > DU.engSprintR ? 'sprint' : 'run';
      defFacePt.x = ball.x; defFacePt.y = ball.y;
      defOpts.face = defFacePt; defOpts.stop = false;
    } else {
      // Trzymanie dystansu: punkt między piłką a bramką, ciało półbokiem do piłki (bieg bokiem i tyłem z M1).
      // Daleko od piłki (dalej niż hold + jockNear): podchodzi truchtem najwyżej jockStep m naraz (bez doskoku); bliżej
      // staje i czeka (ustawiony, bez ruchu w stronę rywala), a gdy rywal podejdzie bliżej niż hold, cofa się sprintem.
      const [ux, uy] = toGoal(ball.x, ball.y);
      const hold = DU.hold0 + DU.holdPace * paceDis();
      const px = ball.x + sx * vA * DU.jockLook;
      const py = ball.y + sy * vA * DU.jockLook;
      const dCur = (D.st.x - px) * ux + (D.st.y - py) * uy;
      // Cel ciągły w dCur (bez skoku na progu hold + jockNear): podejście kończy się dokładnie na progu.
      const near = hold + DU.jockNear;
      const dj = dCur > near ? Math.max(near, dCur - DU.jockStep) : Math.max(hold, dCur);
      defTarget.x = clampX(px + ux * dj); defTarget.y = clampY(py + uy * dj);
      const lvl = dj < dCur ? 'jog' : 'sprint';
      const fa = Math.atan2(ball.y - D.st.y, ball.x - D.st.x);
      const turn = (D.st.y < GY ? 1 : -1) * DU.jockTurn * DEG;
      defFacePt.x = D.st.x + Math.cos(fa + turn) * DU.faceLen;
      defFacePt.y = D.st.y + Math.sin(fa + turn) * DU.faceLen;
      defOpts.speed = lvl; defOpts.face = defFacePt; defOpts.stop = true;
    }
    return defTarget;
  }

  function recordFrame(t) {
    if (!record) return;
    frames.att.push([r2(t), r2(A.st.x), r2(A.st.y), r2(speedOf(A.st)), r2(wrapAngle(A.st.face))]);
    frames.def.push([r2(t), r2(D.st.x), r2(D.st.y), r2(speedOf(D.st)), r2(wrapAngle(D.st.face))]);
    ballFrames.push([r2(t), r2(ball.x), r2(ball.y)]);
  }

  // ---- Start ----
  newTouch(0);
  placeCarriedBall(0, 0);
  attDecide(0, o.attPlan ?? null);
  if (ctl === 'att') placeCarriedBall(0, 0);
  defDecide(0, o.defMode ?? null);
  recordFrame(0);

  const n = Math.ceil(maxT / DT - MV.distEps);
  let t = 0;
  for (let i = 1; i <= n && outcome === null; i++) {
    // Reakcja obrońcy na zmianę kierunku napastnika (opóźnienie reakcji z M1; przejrzany zwód: od razu).
    // Przy luźnej piłce (po wybiciu) obaj biegną do piłki; opóźnienie reakcji dotyczy zmiany kierunku napastnika z piłką.
    const hA = headOf(A.st);
    if (ctl !== 'att') { seenHead = hA; pendT = -1; } else if (Math.abs(wrapAngle(hA - seenHead)) > DU.dirChange * DEG) {
      if (pendT < 0) pendT = t < readUntil ? t : Math.max(t + D.par.reaction, defLagUntil);
      if (t >= pendT) { seenHead = hA; pendT = -1; defNext = t; }
    } else { seenHead = hA; pendT = -1; }

    // Decyzje.
    if (ctl === 'att' && t >= attNext) attDecide(t, null);
    const canDef = t >= defLagUntil && t >= groundUntil && pendT < 0;
    if (outcome === null && canDef && ctl !== 'def') {
      const dBall = hyp(ball.x - D.st.x, ball.y - D.st.y);
      if (t >= defNext || (dBall <= DU.slideR && t >= tackleReady)) defDecide(t, null);
    }
    if (outcome !== null) break;

    // Ruch napastnika.
    let aT;
    if (ctl === null) {
      if (t >= attNext || attPlan.kind !== 'chase') { interceptPoint(A, attTarget, DU.pickR); attNext = t + DU.chaseInt; attPlan.kind = 'chase'; }
      aT = attTarget;
      attOpts.speed = levelSpeed(A.par, 'sprint', A.st.fatigue);
      attOpts.face = 'run';
    } else {
      attTarget.x = attPlan.tx; attTarget.y = attPlan.ty;
      aT = attTarget;
      attOpts.speed = levelSpeed(A.par, attPlan.level, A.st.fatigue) * DU.carryK;
      if (attPlan.kind === 'shield') {
        attFacePt.x = 2 * A.st.x - D.st.x; attFacePt.y = 2 * A.st.y - D.st.y;
        attOpts.face = attFacePt;
      } else attOpts.face = 'run';
    }
    attOpts.stop = false;
    const dT = defMove(t);
    // Omijanie rywala (cel, nie fizyka): droga do celu nie przechodzi przez ciało drugiego zawodnika.
    avoid(A.st, D.st, aT, avA);
    if (dT !== null) avoid(D.st, A.st, dT, avD);
    stepMotion(A.st, avA, DT, A.par, attOpts, A.st);
    if (dT === null) stepMotion(D.st, null, DT, D.par, defOpts, D.st);
    else stepMotion(D.st, avD, DT, D.par, defOpts, D.st);
    t = i * DT;
    if (probe) probe(t, A, D);
    if (defPlan.mode === 'jockey') stats.defTime.jockey += DT;
    else if (defPlan.mode === 'engage') stats.defTime.engage += DT;

    // Piłka.
    if (ctl === 'att') {
      placeCarriedBall(t, DT);
      if (carry.sep > DU.looseSep) stats.looseT += DT;
    } else if (ctl === null) {
      const bx0 = ball.x; const by0 = ball.y;
      stepBall(ball, DT, bp, ball);
      if (ballOut(ball)) {
        ev(t, 'aut', lastTouch === 'def' ? 'Piłka wybita przez obrońcę za linię' : 'Piłka uciekła napastnikowi za linię');
        outcome = 'aut';
      } else {
        // Kto pierwszy przy luźnej piłce: najmniejsza odległość zawodnika od odcinka drogi piłki w tym kroku
        // (szybka piłka nie przeskakuje obok nogi między klatkami).
        const sA = segDist(bx0, by0, ball.x, ball.y, A.st.x, A.st.y);
        const uA = segU; // położenie najbliższego punktu na odcinku (0-1): kto wcześniej na drodze piłki
        const sD = segDist(bx0, by0, ball.x, ball.y, D.st.x, D.st.y);
        const uD = segU;
        const vb = hyp(ball.vx, ball.vy);
        const defCan = t >= defLagUntil && t >= groundUntil;
        const defFirst = defCan && sD <= DU.blockR && (sA > DU.pickR || uD < uA);
        // Blokowanie drogi ciałem po wypuszczeniu (rodzaj 'block', przegląd sędziego): obrońca na drodze napastnika
        // do piłki, bliżej niż bodyR. W M2 tylko zapis, bez faulu i bez wpływu na ruch (faul z kontaktu w kroku D).
        if (knockT >= 0 && lastTouch === 'att' && hyp(A.st.x - D.st.x, A.st.y - D.st.y) <= DU.bodyR
          && (stats.blocks.length === 0 || stats.blocks[stats.blocks.length - 1].knockT !== r2(knockT))) {
          stats.blocks.push({ t: r2(t), kind: 'block', knockT: r2(knockT), foul: false,
            att: [r2(A.st.x), r2(A.st.y)], def: [r2(D.st.x), r2(D.st.y)] });
        }
        if (defFirst && sD <= DU.pickR && vb <= DU.trapV) {
          ctl = 'def'; ball.owner = 'def'; lastTouch = 'def'; ball.vx = 0; ball.vy = 0;
          ev(t, 'odbior', 'Obrońca przejmuje luźną piłkę');
          outcome = 'odbior';
        } else if (defFirst && t >= tackleReady) {
          // Piłka przechodzi w zasięgu nogi obrońcy: próba zablokowania (rozstrzygnięcie kontaktu, odskok od napastnika
          // to jego odległość od piłki; faul tylko, gdy napastnik jest przy piłce).
          const sep = hyp(ball.x - A.st.x, ball.y - A.st.y);
          resolveTackle(t, false, { sep, behind: sep <= DU.contactR ? behindOf() : 0, slide: false, speed: speedOf(A.st),
            shield: false, read: false, loose: sep > DU.contactR });
        } else if (sA <= DU.pickR && t >= attPickAfter) {
          ctl = 'att'; ball.owner = 'att'; lastTouch = 'att';
          newTouch(t);
          placeCarriedBall(t, DT);
          attNext = t; defNext = t;
          ev(t, 'drybling', 'Napastnik znów prowadzi piłkę');
        }
      }
    }

    // Koniec pojedynku.
    if (outcome === null && ctl === 'att') {
      if (gapPast() >= DU.beatGap) {
        outcome = 'miniecie';
        stats.beatBy = lastAttAct;
        ev(t, 'miniecie', lastAttAct === 'pace' ? 'Napastnik mija obrońcę szybkością'
          : lastAttAct === 'feint' ? 'Napastnik mija obrońcę zwodem' : 'Napastnik mija obrońcę');
      } else if (A.st.x >= boxX) {
        outcome = 'pole';
        ev(t, 'pole', 'Napastnik dochodzi do pola karnego, obrońca wciąż przed nim');
      }
    }
    recordFrame(t);
  }
  if (outcome === null) { outcome = 'czas'; ev(t, 'czas', 'Koniec czasu bez rozstrzygnięcia'); }
  stats.endT = r2(t);
  stats.lastTouch = lastTouch;

  // Dobieg po rozstrzygnięciu (do podglądu): zawodnicy hamują, piłka toczy się albo zostaje przy nodze.
  if (record) {
    inTail = true;
    const tail = Math.round(DU.tailT / DT);
    const opt = { speed: 'jog', face: 'run', stop: true };
    for (let i = 1; i <= tail; i++) {
      stepMotion(A.st, null, DT, A.par, opt, A.st);
      stepMotion(D.st, null, DT, D.par, opt, D.st);
      t += DT;
      if (ctl === 'att' && outcome !== 'faul') placeCarriedBall(t, DT);
      else if (ctl === 'def') {
        const a = headOf(D.st);
        ball.x = D.st.x + Math.cos(a) * DU.footR; ball.y = D.st.y + Math.sin(a) * DU.footR;
      } else if (ctl === null) stepBall(ball, DT, bp, ball);
      recordFrame(t);
    }
  }
  return { frames, ball: ballFrames, events, outcome, stats };
}
