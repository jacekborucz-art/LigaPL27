// Ruch jednego zawodnika na pustym boisku (krok M1, docs/plan-krok-m1.md; docs/silnik-akcje.md rozdz. 2.8; pomysły
// z docs/fm2005-analiza.md sesja 2, obszar S2.1, opisane własnymi słowami, bez kodu i stałych FM2005).
// Czyste funkcje, bez dostępu do meczu (M) i bez losowania: ten sam stan, cel, krok i parametry dają zawsze ten sam
// tor. Losowość należy do decyzji i rozstrzygnięć, nie do fizyki ruchu.
//
// Stan zawodnika: { x, y, vx, vy, face, fatigue, head, hvx, hvy }
//   x, y      pozycja w metrach (x wzdłuż boiska 0-105, y w poprzek 0-68; funkcje nie przycinają do boiska),
//   vx, vy    prędkość w m/s (kierunek biegu = kierunek prędkości),
//   face      ustawienie ciała w radianach, osobno od kierunku biegu (patrzy na piłkę, na rywala albo przed siebie),
//   fatigue   zmęczenie chwilowe 0-1 (po serii sprintów; wraca w marszu i truchcie), osobne od kondycji meczowej,
//   head      zapamiętany kąt kierunku biegu w radianach (pamięć podręczna, decyzja architekta Dec 1, 2026, pomiar
//             kosztu): ważny tylko, gdy hvx, hvy są równe obecnym vx, vy (stepMotion zapisuje je razem); po zmianie
//             vx, vy poza stepMotion pamięć sama traci ważność i kąt liczy się od nowa. Nie zmienia toru.
//
// Jeden krok (stepMotion), kolejność:
//   1. kierunek do celu; przy staniu (prędkość do vStill) kierunek biegu dowolny, w biegu obrót kierunku najwyżej
//      o omega_max(v) x dt, omega_max(v) = omega0 / (1 + v / vRef) (rozdz. 2.8);
//   2. ustawienie ciała obraca się do żądanego (kierunek biegu, punkt albo kąt) najwyżej o omega0 x dt;
//   3. prędkość docelowa = poziom (marsz, trucht, bieg, sprint, obniżony zmęczeniem chwilowym) x kara za bieg bokiem
//      lub tyłem (kąt między ciałem a kierunkiem biegu, mniejsza przy wysokiej ZWI) x zwolnienie na zakręcie (kąt,
//      który został do obrócenia) i limit promienia skrętu (bez krążenia wokół bliskiego celu), a przy zatrzymaniu
//      na celu także limit hamowania (zawodnik zawsze zdąży stanąć przed celem, bez przestrzelenia i oscylacji);
//   4. prędkość zmienia się najwyżej o aMax x dt (rozpędzanie) albo decel x dt (hamowanie, 1,5 raza szybciej);
//   5. pozycja ze średniej starej i nowej prędkości (dokładne dla stałego przyspieszenia, zgodne z timeToReach);
//   6. zmęczenie chwilowe (effortStep).
// Wszystkie liczby [SZAC] w ACT.move (src/engine/actions/config.js).

import { ACT } from './config.js';
import { condSpeed } from '../match/teams.js';

const MV = ACT.move;
const TAU = 2 * Math.PI;
const HALF_PI = Math.PI / 2;

/**
 * Szybkie ścieżki stepMotion (decyzja architekta Dec 1, 2026): zapamiętany kąt kierunku biegu (head) i krok
 * zawodnika stojącego bez celu do biegu (tylko regeneracja zmęczenia). Dają ten sam stan co pełny krok (test
 * w tests/motion.m1.test.mjs); wyłącznik tylko do testów porównawczych.
 */
export const MOTION_FAST = { on: true };
const DEG = Math.PI / 180;

/** Liczba przycięta do [lo, hi]; wartość nieskończona albo nie-liczba daje dflt. */
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
/** Atrybut przycięty do 1-20, brak lub błędna wartość = 10. */
const attrOf = (attr, k) => clampNum(attr?.[k], MV.attrMin, MV.attrMax, MV.attrDef);
const finite = (v, dflt) => (Number.isFinite(v) ? v : dflt);

/** Kąt sprowadzony do przedziału (-PI, PI]; nie-liczba daje 0. */
export function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  let r = a % TAU;
  if (r > Math.PI) r -= TAU;
  else if (r <= -Math.PI) r += TAU;
  return r;
}

/** Szybkie sprowadzenie kąta z (-3 PI, 3 PI] do (-PI, PI] (różnica lub suma dwóch kątów z tego przedziału). */
const wrapOnce = (a) => (a > Math.PI ? a - TAU : a <= -Math.PI ? a + TAU : a);

/** Mnożniki pogody [prędkość, przyspieszenie] albo null (sucho). Przyjmuje typ ('deszcz', 'snieg', 'rain', 'snow') lub { type }. */
function weatherMul(weather) {
  const t = typeof weather === 'string' ? weather : weather?.type;
  if (typeof t !== 'string') return null;
  const key = Object.hasOwn(MV.weatherAlias, t) ? MV.weatherAlias[t] : t;
  return Object.hasOwn(MV.weather, key) ? MV.weather[key] : null;
}

/**
 * Parametry ruchu zawodnika z atrybutów (SZY szybkość, ZWI zwinność, SIL siła, WYT wytrzymałość, DEC i PRA do reakcji)
 * i bieżącej kondycji (condSpeed z teams.js, tylko odczyt). Gra nie ma atrybutu przyspieszenia: przyspieszenie z SZY,
 * ZWI i SIL. Deszcz i śnieg obniżają prędkość i przyspieszenie; bramkarz obraca się szybciej, sprintuje wolniej.
 * Zawsze zwraca skończone liczby, vSprint > vJog > vWalk > 0, aMax > 0 (granice w ACT.move).
 * @param {object} attr słownik atrybutów zawodnika (np. p.attr); brakujące = 10
 * @param {{cond?: number, weather?: string|object|null, gk?: boolean}} [o]
 */
export function moveParams(attr, { cond = MV.condMax, weather = null, gk = false } = {}) {
  const ref = MV.attrDef;
  const szy = attrOf(attr, 'SZY');
  const zwi = attrOf(attr, 'ZWI');
  const sil = attrOf(attr, 'SIL');
  const wyt = attrOf(attr, 'WYT');
  const dec = attrOf(attr, 'DEC');
  const pra = attrOf(attr, 'PRA');
  const cs = condSpeed(clampNum(cond, 0, MV.condMax, MV.condMax));
  const w = weatherMul(weather);
  const wv = w ? w[0] : 1;
  const wa = w ? w[1] : 1;
  const vSprint = clampNum(MV.sprint0 + MV.sprintSzy * (szy - ref), MV.sprintMin, MV.sprintMax, MV.sprint0)
    * (gk ? MV.gkSprint : 1) * cs * wv;
  const vJog = clampNum(MV.jog0 + MV.jogSzy * (szy - ref), MV.jogMin, MV.jogMax, MV.jog0) * cs * wv;
  const vWalk = MV.walk * cs * wv;
  const aMax = clampNum(MV.acc0 + MV.accSzy * (szy - ref) + MV.accZwi * (zwi - ref) + MV.accSil * (sil - ref),
    MV.accMin, MV.accMax, MV.acc0) * cs * wa;
  const omega0 = MV.omega0Deg * DEG * clampNum(1 + MV.omegaZwi * (zwi - ref), MV.omegaMin, MV.omegaMax, 1)
    * (gk ? MV.gkOmega : 1);
  const penK = clampNum(1 - MV.penZwi * (zwi - ref), MV.penMin, MV.penMax, 1);
  const effK = clampNum(1 - MV.effWyt * (wyt - ref), MV.effWytMin, MV.effWytMax, 1);
  const recK = clampNum(1 + MV.effRecWyt * (wyt - ref), MV.effRecWytMin, MV.effRecWytMax, 1);
  const reaction = clampNum(MV.react0 - MV.reactK * (dec + pra - 2 * ref) / MV.reactSpan, MV.reactMin, MV.reactMax, MV.react0);
  return {
    vSprint, vJog, vWalk, aMax, decel: aMax * MV.brakeK, omega0, vRef: MV.vRef, reaction,
    sideK: MV.sideK * penK, backK: MV.backK * penK, penFree: MV.penFreeDeg * DEG,
    effGain: MV.effGain * effK, effRec: MV.effRec * recK, fatSprint: MV.fatSprint, fatJog: MV.fatJog, gk: !!gk,
  };
}

/** Nowy stan zawodnika (stoi w miejscu, ciało w kierunku face). */
export function createState(x = 0, y = 0, face = 0) {
  return { x: finite(x, 0), y: finite(y, 0), vx: 0, vy: 0, face: wrapAngle(face), fatigue: 0, head: NaN, hvx: NaN, hvy: NaN };
}

/**
 * Prędkość poziomu biegu ('walk' marsz, 'jog' trucht, 'run' bieg pośredni, 'sprint'; liczba = jawna prędkość m/s,
 * przycięta do [0, sprint]) przy zmęczeniu chwilowym fatigue 0-1 (zmęczenie obniża najpierw sprint, trucht mniej,
 * marsz wcale). Inny napis = sprint.
 */
export function levelSpeed(params, level = 'sprint', fatigue = 0) {
  const f = clampNum(fatigue, 0, 1, 0);
  const vs = params.vSprint * (1 - params.fatSprint * f);
  if (typeof level === 'number') return clampNum(level, 0, vs, 0);
  const vj = Math.min(params.vJog * (1 - params.fatJog * f), vs);
  if (level === 'walk') return Math.min(params.vWalk, vj);
  if (level === 'jog') return vj;
  if (level === 'run') return vj + MV.runK * (vs - vj);
  return vs;
}

/**
 * Zmęczenie chwilowe po kroku dt przy prędkości speed (koszt wysiłku): przyrost rośnie z kwadratem intensywności
 * ponad trucht (0 w truchcie, 1 w pełnym sprincie), mniejszy przy wysokiej WYT (params.effGain); powrót w marszu
 * i staniu pełny, w truchcie częściowy, zanika przy szybszym biegu. Wynik w [0, 1].
 */
export function effortStep(fatigue, speed, dt, params) {
  return effortCore(clampNum(fatigue, 0, 1, 0), speed > 0 ? speed : 0, clampNum(dt, 0, MV.dtMax, 0), params);
}

/** effortStep bez sprawdzania wejść (f w [0, 1], s >= 0, h w [0, dtMax]; wywołuje stepMotion po własnej kontroli). */
function effortCore(f, s, h, params) {
  const span = params.vSprint - params.vJog;
  let u = span > 0 ? (s - params.vJog) / span : 0;
  if (!(u > 0)) u = 0; else if (u > 1) u = 1;
  let rec;
  if (s <= params.vWalk) rec = 1;
  else if (s <= params.vJog) {
    const wj = params.vJog - params.vWalk;
    rec = wj > 0 ? 1 - (1 - MV.effRecJog) * (s - params.vWalk) / wj : MV.effRecJog;
  } else rec = MV.effRecJog * Math.max(0, 1 - MV.effRecFade * u);
  const nf = f + (params.effGain * u * u * (1 - f) - params.effRec * rec * f) * h;
  // Bardzo małe zmęczenie lub brak do pełnego zmęczenia zaokrąglone do 0 albo 1 (bez liczb podnormalnych, które
  // wielokrotnie spowalniają rachunek po długim marszu lub sprincie).
  return nf < MV.fatEps ? 0 : nf > 1 - MV.fatEps ? 1 : nf;
}

/** Opcje domyślne kroku ruchu (sprint, ciało w kierunku biegu, zatrzymanie na celu). */
const NO_OPTS = Object.freeze({});

/** Punkt { x, y } albo [x, y]; zwraca true i wpisuje do pt, gdy obie współrzędne są skończone. */
const pt = { x: 0, y: 0 };
function readPoint(p) {
  if (p == null || typeof p !== 'object') return false;
  const x = Array.isArray(p) ? p[0] : p.x;
  const y = Array.isArray(p) ? p[1] : p.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  pt.x = x;
  pt.y = y;
  return true;
}

/**
 * Jeden krok ruchu (domyślnie dt = ACT.step = 0,2 s). Nie zmienia state, chyba że out === state (dozwolone:
 * wszystkie wejścia są czytane przed zapisem). Wynik zapisuje do out (gdy podany, bez nowego obiektu: tak liczy
 * narzędzie wydajności) albo do nowego obiektu; zwraca obiekt wyniku.
 * @param {{x:number,y:number,vx:number,vy:number,face:number,fatigue:number}} state
 * @param {{x:number,y:number}|number[]|null} target cel; null = hamuj do zatrzymania w miejscu
 * @param {number} dt krok w sekundach, przycięty do [0, ACT.move.dtMax]; 0 = stan bez zmian
 * @param {object} params z moveParams
 * @param {{speed?: string|number, face?: 'run'|number|{x:number,y:number}|number[], stop?: boolean}} [opts]
 *   speed: poziom biegu (levelSpeed), domyślnie 'sprint';
 *   face: 'run' (domyślnie, ciało w kierunku biegu), kąt w radianach albo punkt, na który zawodnik patrzy
 *     (piłka, rywal: bieg bokiem i tyłem, krok odstawny obrońcy);
 *   stop: true (domyślnie) zatrzymaj się na celu; false = biegnij przez punkt bez hamowania.
 * @param {object} [out]
 */
export function stepMotion(state, target, dt, params, opts = NO_OPTS, out = null) {
  const op = opts ?? NO_OPTS;
  let x = state.x;
  let y = state.y;
  let vx = state.vx;
  let vy = state.vy;
  let fat = state.fatigue;
  // Jedno sprawdzenie sumy na typową ścieżkę; przy nie-liczbie lub nieskończoności każde pole osobno.
  if (!Number.isFinite(x + y + vx + vy + fat)) {
    x = finite(x, 0); y = finite(y, 0); vx = finite(vx, 0); vy = finite(vy, 0); fat = finite(fat, 0);
  }
  if (fat < 0) fat = 0; else if (fat > 1) fat = 1;
  const f0 = state.face;
  const face = f0 > -Math.PI && f0 <= Math.PI ? f0 : wrapAngle(f0);
  const h = dt > 0 ? (dt < MV.dtMax ? dt : MV.dtMax) : 0;
  if (h === 0) return writeState(out, x, y, vx, vy, face, fat, state.head, state.hvx, state.hvy);
  let s0 = vx === 0 && vy === 0 ? 0 : Math.sqrt(vx * vx + vy * vy);
  // Prędkość wejściowa przycięta do vInMaxK x sprint (ogromne wartości z zewnątrz nie dają NaN; kierunek zostaje,
  // Math.hypot liczy długość bez przepełnienia).
  const vLim = MV.vInMaxK * params.vSprint;
  if (!(s0 <= vLim)) {
    const k = vLim / Math.hypot(vx, vy);
    vx *= k;
    vy *= k;
    s0 = vLim;
  }
  // Zapamiętany kąt kierunku biegu, gdy pasuje do obecnej prędkości (inaczej NaN: liczony od nowa, gdy potrzebny;
  // Number.isFinite odrzuca też null po zapisie stanu do JSON).
  const fast = MOTION_FAST.on;
  const h0 = state.head;
  const headOld = fast && state.hvx === vx && state.hvy === vy && Number.isFinite(h0) ? h0 : NaN;
  const moving = s0 > MV.vStill;
  // Kierunek obecnej prędkości (przy zerowej prędkości dowolny, bo nowa prędkość i tak jest wtedy zerowa albo
  // kierunek bierze się z celu).
  const hx = s0 > 0 ? vx / s0 : 1;
  const hy = s0 > 0 ? vy / s0 : 0;

  // 1. Cel i kierunek biegu.
  const stop = op.stop !== false;
  const hasTarget = readPoint(target);
  const tx = pt.x;
  const ty = pt.y;
  let dist = 0;
  let ux = hx;
  let uy = hy;
  if (hasTarget) {
    const dx = tx - x;
    const dy = ty - y;
    dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > MV.distEps) { ux = dx / dist; uy = dy / dist; }
  }
  const seek = hasTarget && dist > (stop ? MV.stopR : MV.distEps);
  const fo = op.face;
  // Szybka ścieżka: stoi (prędkość dokładnie 0), nie ma dokąd biec, ciało nie ma się obracać (bieg przodem albo
  // zadany kąt już osiągnięty). Pełny krok dałby to samo: pozycja i prędkość bez zmian, ciało bez zmian, tylko
  // regeneracja zmęczenia; bez trygonometrii.
  if (fast && s0 === 0 && !seek && (fo == null || fo === 'run' || (typeof fo === 'number' && wrapAngle(fo) === face))) {
    return writeState(out, x, y, 0, 0, face, effortCore(fat, 0, h, params), state.head, state.hvx, state.hvy);
  }
  let nhx = hx;
  let nhy = hy;
  // Kąt, który zostaje do obrócenia po tym kroku (cosinus i sinus; sam kąt liczony tylko przy skręcie).
  let turning = false;
  let cosRem = 1;
  let sinRem = 0;
  // Kąt nowego kierunku biegu, gdy znany bez atan2 (z zapamiętanego kąta); NaN = policz atan2, jeśli potrzebny.
  let headNew = headOld;
  if (seek) {
    if (!moving) { nhx = ux; nhy = uy; headNew = NaN; } else {
      const dot = hx * ux + hy * uy;
      const maxTurn = params.omega0 / (1 + s0 / params.vRef) * h;
      const m2 = maxTurn * maxTurn;
      // Szybka ścieżka bez trygonometrii: 1 - m2 / 2 + m2^2 / 24 >= cos(maxTurn), więc dot ponad tym progiem oznacza
      // kąt do celu nie większy niż maxTurn (prosty bieg, większość kroków).
      const cr = hx * uy - hy * ux;
      // Mała poprawka kierunku (prosty bieg): kąt = asin(cr) z szeregu cr + cr^3 / 6 (błąd poniżej 1e-16 rad przy
      // |cr| < headEps); większa poprawka: kąt liczony atan2, gdy potrzebny.
      const snapHead = dot > 0 && cr < MV.headEps && cr > -MV.headEps ? wrapOnce(headOld + cr * (1 + cr * cr / 6)) : NaN;
      if (maxTurn >= Math.PI || dot >= 1 - m2 / 2 + m2 * m2 / 24) { nhx = ux; nhy = uy; headNew = snapHead; } else {
        const c = Math.cos(maxTurn);
        if (dot >= c) { nhx = ux; nhy = uy; headNew = snapHead; } else {
          // Obrót o maxTurn w stronę celu (przy celu dokładnie z tyłu w lewo, deterministycznie).
          const sn = (cr >= 0 ? 1 : -1) * Math.sin(maxTurn);
          nhx = hx * c - hy * sn;
          nhy = hx * sn + hy * c;
          headNew = wrapOnce(headOld + (cr >= 0 ? maxTurn : -maxTurn));
          turning = true;
          cosRem = nhx * ux + nhy * uy;
          sinRem = Math.abs(nhx * uy - nhy * ux);
        }
      }
    }
  }

  // 2. Ustawienie ciała (kąty w (-PI, PI], różnica dwóch takich kątów wymaga najwyżej jednej korekty o 2 PI).
  let headA = NaN;
  let faceT = NaN;
  if (seek) {
    headA = headNew - headNew === 0 ? headNew : Math.atan2(nhy, nhx);
    headNew = headA;
  }
  if (fo == null || fo === 'run') {
    if (seek) faceT = headA;
  } else if (typeof fo === 'number') faceT = wrapAngle(fo);
  else if (readPoint(fo)) {
    const fx = pt.x - x;
    const fy = pt.y - y;
    if (fx * fx + fy * fy > MV.distEps * MV.distEps) faceT = Math.atan2(fy, fx);
  }
  let nface = face;
  if (Number.isFinite(faceT)) {
    const df = wrapOnce(faceT - face);
    const mf = params.omega0 * h;
    nface = df <= mf && df >= -mf ? faceT : wrapOnce(face + (df > 0 ? mf : -mf));
  }

  // 3. Prędkość docelowa.
  let vDes = 0;
  if (seek) {
    const alpha = Math.abs(wrapOnce(nface - headA));
    let pen = 0;
    if (alpha > params.penFree) {
      pen = alpha <= HALF_PI
        ? params.sideK * (alpha - params.penFree) / (HALF_PI - params.penFree)
        : params.sideK + (params.backK - params.sideK) * (alpha - HALF_PI) / HALF_PI;
    }
    vDes = levelSpeed(params, op.speed ?? 'sprint', fat) * (1 - pen);
    if (turning) {
      vDes *= Math.max(0, 1 - MV.turnSlow * Math.atan2(sinRem, cosRem) / Math.PI);
      // Limit promienia skrętu: promień v / omega_max(v) nie większy niż promień okręgu przez cel
      // (dist / (2 sin kąta), przy celu z boku lub z tyłu dist / 2).
      const sr = cosRem <= 0 ? 1 : sinRem;
      if (sr > 0) {
        const r = dist / (2 * sr);
        const vOrb = (Math.sqrt(1 + 4 * params.omega0 * r / params.vRef) - 1) * params.vRef / 2;
        if (vOrb < vDes) vDes = vOrb;
      }
    }
    if (stop) {
      // Największa prędkość, z której po tym kroku (średnia prędkość x dt) da się stanąć przed celem hamując z zapasem.
      const ab = params.decel * MV.arriveK;
      const q = h * h / 4 + 2 * (dist - s0 * h / 2) / ab;
      const vArr = q > 0 ? Math.max(0, ab * (Math.sqrt(q) - h / 2)) : 0;
      if (vArr < vDes) vDes = vArr;
    }
  }

  // 4. Prędkość podłużna z ograniczeniem przyspieszenia i hamowania.
  let s1 = vDes > s0 ? Math.min(vDes, s0 + params.aMax * h) : Math.max(vDes, s0 - params.decel * h);
  let nvx = nhx * s1;
  let nvy = nhy * s1;

  // 5. Pozycja ze średniej prędkości.
  let nx = x + (vx + nvx) * 0.5 * h;
  let ny = y + (vy + nvy) * 0.5 * h;
  if (hasTarget && stop && dist > MV.distEps && s0 <= params.decel * h && (nx - x) * ux + (ny - y) * uy > dist) {
    // Ostatni krok minąłby cel o kilka centymetrów: zawodnik staje na celu (krótszy ruch, nie teleport; zatrzymanie
    // z prędkości s0 mieści się w limicie hamowania).
    nx = tx; ny = ty; nvx = 0; nvy = 0; s1 = 0;
  }

  // 6. Zmęczenie chwilowe.
  return writeState(out, nx, ny, nvx, nvy, nface, effortCore(fat, s1, h, params), headNew, nvx, nvy);
}

/** Zapis stanu do out albo do nowego obiektu o tym samym kształcie co createState (stała kolejność pól). */
function writeState(out, x, y, vx, vy, face, fatigue, head, hvx, hvy) {
  if (out == null) return { x, y, vx, vy, face, fatigue, head, hvx, hvy };
  out.x = x; out.y = y; out.vx = vx; out.vy = vy; out.face = face; out.fatigue = fatigue;
  out.head = head; out.hvx = hvx; out.hvy = hvy;
  return out;
}

/**
 * Czas dotarcia do punktu w odległości d (rozdz. 2.8): ruch po prostej z rozpędzaniem aMax do prędkości poziomu
 * level (levelSpeed, przy zmęczeniu fatigue). v0 = rzut obecnej prędkości na kierunek do celu, przycięty do
 * [0, v_max] (ruch w bok lub do tyłu = start od zera: czas raczej zawyżony niż zaniżony). d <= 0 albo nie-liczba
 * daje 0; d przycięte do ACT.move.distMax; v_max nie mniej niż marsz (szacunek zakłada ruch). Bez hamowania na celu.
 */
export function timeToReach(d, v0, params, level = 'sprint', fatigue = 0) {
  if (!(d > 0)) return 0;
  const dd = Math.min(d, MV.distMax);
  const vmax = Math.max(levelSpeed(params, level, fatigue), params.vWalk);
  const a = params.aMax;
  const v = clampNum(v0, 0, vmax, 0);
  const dA = (vmax * vmax - v * v) / (2 * a);
  if (dd <= dA) return (Math.sqrt(v * v + 2 * a * dd) - v) / a;
  return (vmax - v) / a + (dd - dA) / vmax;
}

/** Opcje biegu „na sucho” w timeToReachFrom (jeden obiekt, poziom wpisywany przy każdym wywołaniu). */
const dryOpts = { speed: 'sprint', face: 'run', stop: false };
/** Stan biegu „na sucho” (bez nowego obiektu na każdy krok). */
const dryState = { x: 0, y: 0, vx: 0, vy: 0, face: 0, fatigue: 0, head: NaN, hvx: NaN, hvy: NaN };

/**
 * Czas, po którym zawodnik ze stanu state wbiegnie w koło o promieniu reach (domyślnie arriveR 0,3 m) wokół punktu
 * target, biegnąc poziomem level przodem (face 'run') bez zatrzymania. Nigdy nie zaniża czasu względem ruchu
 * krok po kroku (test na siatce kątów, odległości i prędkości w tests/motion.m1.test.mjs):
 *   - gdy zawodnik już biegnie w stronę celu (kąt do celu nie większy niż obrót w jednym kroku, omega_max(v) x dt)
 *     albo stoi zwrócony do celu (do penFree), wzór timeToReach (rozdz. 2.8) z v0 = rzut prędkości na kierunek do celu
 *     i z zapasem na zmęczenie narastające w trakcie biegu (prędkość poziomu przy zmęczeniu po tym czasie);
 *   - przy zwrocie (cel z boku lub z tyłu, ciało odwrócone) bieg „na sucho” tą samą funkcją stepMotion co ruch, do
 *     wejścia w koło (przecięcie odcinka między krokami z kołem), najwyżej ttrMaxT s; dokładny z definicji.
 *     Pomysł inspirowany FM2005: plan biegu w trybie „na sucho” liczy czas dotarcia tym samym ruchem co bieg
 *     (docs/fm2005-analiza.md S2.1, 00b42ed0 i 00b47380); kod i liczby własne.
 * Koszt biegu „na sucho”: jeden krok ruchu na każde 0,2 s czasu dotarcia (pomiar w tools/ruch-m1.mjs).
 */
export function timeToReachFrom(state, target, params, level = 'sprint', reach = MV.arriveR) {
  if (!readPoint(target)) return 0;
  const tx = pt.x;
  const ty = pt.y;
  const x = finite(state.x, 0);
  const y = finite(state.y, 0);
  let vx = finite(state.vx, 0);
  let vy = finite(state.vy, 0);
  const fat = clampNum(state.fatigue, 0, 1, 0);
  const r = clampNum(reach, 0, MV.distMax, MV.arriveR);
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= r) return 0;
  const ux = dx / d;
  const uy = dy / d;
  let s = Math.hypot(vx, vy);
  const vLim = MV.vInMaxK * params.vSprint;
  if (s > vLim) { vx *= vLim / s; vy *= vLim / s; s = vLim; }
  const face = wrapAngle(state.face);
  const aligned = s > MV.vStill
    ? (vx * ux + vy * uy) / s >= Math.cos(params.omega0 / (1 + s / params.vRef) * ACT.step)
    : Math.cos(face) * ux + Math.sin(face) * uy >= Math.cos(params.penFree);
  if (aligned) {
    const v0 = (vx * ux + vy * uy) > 0 ? vx * ux + vy * uy : 0;
    const t1 = timeToReach(d, v0, params, level, fat);
    return timeToReach(d, v0, params, level, Math.min(1, fat + params.effGain * t1));
  }
  // Bieg „na sucho”.
  dryOpts.speed = level;
  const st = dryState;
  st.x = x; st.y = y; st.vx = vx; st.vy = vy; st.face = face; st.fatigue = fat;
  st.head = state.head; st.hvx = state.hvx; st.hvy = state.hvy;
  const dt = ACT.step;
  const n = Math.ceil(MV.ttrMaxT / dt);
  const target2 = { x: tx, y: ty };
  for (let i = 0; i < n; i++) {
    const px = st.x;
    const py = st.y;
    stepMotion(st, target2, dt, params, dryOpts, st);
    // Przecięcie odcinka (px, py) -> (st.x, st.y) z kołem o promieniu r wokół celu.
    const ax = px - tx;
    const ay = py - ty;
    const bx = st.x - px;
    const by = st.y - py;
    const qa = bx * bx + by * by;
    const qb = 2 * (ax * bx + ay * by);
    const qc = ax * ax + ay * ay - r * r;
    if (qa > 0) {
      const disc = qb * qb - 4 * qa * qc;
      if (disc >= 0) {
        const u = (-qb - Math.sqrt(disc)) / (2 * qa);
        if (u >= 0 && u <= 1) return (i + u) * dt;
      }
    }
  }
  // Nie dobiegł w ttrMaxT s (np. krąży wokół celu): ttrMaxT plus wzór z miejsca, w którym jest.
  return MV.ttrMaxT + timeToReach(Math.hypot(tx - st.x, ty - st.y), 0, params, level, st.fatigue);
}

/**
 * Bieg do celu krok po kroku do dotarcia albo do maxT sekund (dla narzędzi i testów). Dotarcie: przy opts.stop
 * (domyślnie) w promieniu arriveR 0,3 m i prędkość do vStill; przy stop false w promieniu passR 1 m.
 * Krok opts.dt (domyślnie ACT.step); maxT przycięte do ACT.move.simMax (nie-liczba = 0). Nie zmienia state.
 * @returns {{frames: {t:number,x:number,y:number,v:number,face:number}[], state: object, arrived: boolean, t: number}}
 */
export function simulateRun(state, target, params, opts = NO_OPTS, maxT = 30) {
  opts = opts ?? NO_OPTS;
  const dt = clampNum(opts.dt, MV.distEps, MV.dtMax, ACT.step);
  const tMax = maxT > MV.simMax ? MV.simMax : clampNum(maxT, 0, MV.simMax, 0);
  const st = stepMotion(state, null, 0, params);
  const stop = opts.stop !== false;
  const frame = (t) => ({ t, x: st.x, y: st.y, v: Math.sqrt(st.vx * st.vx + st.vy * st.vy), face: st.face });
  const done = () => {
    if (!readPoint(target)) return Math.sqrt(st.vx * st.vx + st.vy * st.vy) <= MV.vStill;
    const dx = pt.x - st.x;
    const dy = pt.y - st.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    return stop ? d <= MV.arriveR && Math.sqrt(st.vx * st.vx + st.vy * st.vy) <= MV.vStill : d <= MV.passR;
  };
  const frames = [frame(0)];
  let arrived = done();
  const n = Math.ceil(tMax / dt - MV.distEps);
  let t = 0;
  for (let i = 1; i <= n && !arrived; i++) {
    stepMotion(st, target, dt, params, opts, st);
    t = i * dt;
    frames.push(frame(t));
    arrived = done();
  }
  return { frames, state: st, arrived, t };
}
