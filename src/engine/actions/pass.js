// Podanie, przechwyt i pierwszy kontakt (krok M3, docs/plan-krok-m3.md; docs/silnik-akcje.md rozdz. 2.9, 3.2, 3.3;
// docs/fm2005-analiza.md sesja 2, S2.2 i S2.7). Czyste funkcje bez stanu meczu: ocena kandydatów podania, plan
// kopnięcia (siła dobrana do odległości i wygodnej prędkości przyjęcia), wykonanie z rozrzutem, najwcześniejszy
// osiągalny punkt toru dla zawodnika, szansa czystego przyjęcia i przechwytu. Losowanie tylko tam, gdzie podano
// generator (ocena z błędem w decyzji, rozrzut wykonania, błąd oceny toru w rozstrzygnięciu); tor piłki i ruch bez
// losowania (ball.js, motion.js).
//
// Inspiracje z FM2005 (opisane własnymi słowami, bez kodu i liczb FM2005):
//   - 00ba8810 (plan kopnięcia) i 00b2aa40 (próbny lot): plan podania z rozrzutem i sprawdzeniem toru przed
//     wykonaniem. U nas: próbny tor tą samą funkcją co prawdziwy (ballPath), ryzyko z czasów dotarcia wszystkich
//     rywali w punktach wzdłuż drogi (ACT.pass.query, co 12,5 %) i użyteczność z softmaxem zamiast progu odrzucenia;
//   - 00bb3740 (punkt przechwytu) i 00b60e70 (rejestr „kto pierwszy”): najwcześniejszy punkt toru, do którego zawodnik
//     zdąży. U nas dla wszystkich zawodników z timeToReachFrom (M1), a błąd oceny toru ciągły (opóźnienie odczytu
//     zależne od UST i DEC), a nie losowe włączanie dokładnego liczenia (słabość S2.8 p. 2).
// Liczby [SZAC] w ACT.pass (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { W } from './resolve.js';
import { duelAttr, duelScore } from './duel.js';
import { timeToReachFrom, timeToReach } from './motion.js';
import { ballPath, pathAt, loftForRange, groundSpeedFor, pathTimeAtDist } from './ball.js';

const PS = ACT.pass;
const DU = ACT.duel;
const MV = ACT.move;
const DEG = Math.PI / 180;

const sig = (v) => 1 / (1 + Math.exp(-v));
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const clamp01 = (v) => clampNum(v, 0, 1, 0);
const hyp = (x, y) => Math.sqrt(x * x + y * y);

/** Wagi z tabeli rozdz. 3.3 [SZAC] (liczby w ACT.pass). */
export const PW = {
  short: PS.wShort, shortD: PS.wShortD, long: PS.wLong, longD: PS.wLongD, recv: PS.wRecv, recvD: PS.wRecvD,
  vision: PS.wVision, press: W.pressQ,
};

/** Rodzaje podań: do nogi po ziemi, na wolne pole przed biegnącym (po ziemi), górą. */
export const PASS_KINDS = ['feet', 'space', 'loft'];

/** Wartość miejsca dla drużyny atakującej (bramka x 105, y 34): exp(-odległość / valueLen), 0-1. [SZAC] */
export function placeValue(x, y) {
  return Math.exp(-hyp(PITCH.length - x, PITCH.width / 2 - y) / PS.valueLen);
}

/** Losowanie z rozkładu normalnego przyciętego do +-errCap odchyleń; bez generatora 0 (wartość oczekiwana). */
function gaussCut(rng, sd) {
  if (!(sd > 0) || !rng) return 0;
  const g = rng.gauss(0, 1);
  return clampNum(g, -PS.errCap, PS.errCap, 0) * sd;
}

/**
 * Presja na zawodniku pl (rozdz. 3.2): suma po rywalach w ACT.pressR m z (1 - odległość / pressR) x jakość
 * (PRA 0,4 SZY 0,3 ODB 0,3 / pressQ), w granicach 0-pressMax. rivals: zawodnicy { st, attr, ... }.
 */
export function pressureOn(pl, rivals) {
  let p = 0;
  for (const r of rivals) {
    const d = hyp(r.st.x - pl.st.x, r.st.y - pl.st.y);
    if (d < ACT.pressR) p += (1 - d / ACT.pressR) * duelScore(r, PW.press) / ACT.pressQ;
  }
  return clampNum(p, 0, ACT.pressMax, 0);
}

/** Umiejętność podania: krótkie po ziemi do nogi (POD, TEC, DEC, OPA), długie, prostopadłe i górą (POD, WIZ, TEC). */
export function passSkill(pl, kind, len) {
  return kind === 'feet' && len <= PS.longLen ? duelScore(pl, PW.short) : duelScore(pl, PW.long);
}

/**
 * Wzrok i decyzja (WIZ, DEC): mnożnik błędu oceny podania 1 - visK x (S - 10), 1 przy 10, mniejszy u lepszych,
 * w granicach visMin-visMax (wcześniej 1,4 - 0,04 x S jak tau decyzji: za mała różnica dobrego i słabego podającego,
 * docs/kalibracja-m3.md, zmiana logiki 3).
 */
export function visionErrMul(pl) {
  return clampNum(1 - PS.visK * (duelScore(pl, PW.vision) - MV.attrDef), PS.visMin, PS.visMax, 1);
}

/**
 * Plan kopnięcia bez losowania: od piłki (bx, by) do celu (tx, ty) rodzajem kind. Po ziemi: prędkość startowa,
 * przy której piłka dochodzi do celu z wygodną prędkością przyjęcia (arrive0 + arriveLen x odległość, do arriveMax),
 * w granicach vMin-vMax. Górą: kąt rośnie z odległością (loftDeg0 + loftDegLen x d), pierwsze odbicie w celu.
 * Zwraca { kind, dir, vh, vz, len, tx, ty } (górą także reach: false, gdy cel poza zasięgiem, patrz loftForRange).
 */
export function planKick(bx, by, tx, ty, kind, bp) {
  const dx = tx - bx; const dy = ty - by;
  const len = hyp(dx, dy);
  const dir = len > MV.distEps ? Math.atan2(dy, dx) : 0;
  if (kind === 'loft') {
    const ang = clampNum(PS.loftDeg0 + PS.loftDegLen * len, PS.loftDeg0, PS.loftDegMax, PS.loftDeg0) * DEG;
    const f = loftForRange(len, ang, bp);
    return { kind, dir, vh: f.vh, vz: f.vz, len, tx, ty, reach: f.reach };
  }
  // Na wolne pole piłka „gaśnie” przed biegnącym (wolniejsza prędkość w celu), do nogi dochodzi mocniej.
  const vArr = kind === 'space' ? Math.min(PS.arriveMax, PS.arriveSpace0 + PS.arriveLen * len)
    : Math.min(PS.arriveMax, PS.arrive0 + PS.arriveLen * len);
  const v0 = clampNum(groundSpeedFor(len, vArr, bp), PS.vMin, PS.vMax, PS.vMin);
  return { kind, dir, vh: v0, vz: 0, len, tx, ty };
}

/**
 * Rozrzut wykonania (losowanie w rozstrzygnięciu): kierunek i siła z rozkładu normalnego przyciętego. Odchylenie
 * kierunku = dir0 x (1 + dirLen x długość + dirLong x nadwyżka ponad longLen) x mnożnik umiejętności (1 - dirSkill x (S - 10), granice skillMin-skillMax)
 * x (1 + dirPress x presja) x (1 + dirFat x zmęczenie chwilowe) (górą x loftErr); siła względnie speedErr x te same
 * mnożniki. Zwraca nowy plan { ...plan, dir, vh, vz, errDeg, errV }.
 */
export function scatterKick(rng, plan, passer, pressure) {
  const S = passSkill(passer, plan.kind, plan.len);
  const skillMul = clampNum(1 - PS.dirSkill * (S - MV.attrDef), PS.skillMin, PS.skillMax, 1);
  const fat = clamp01(passer.st ? passer.st.fatigue : passer.fatigue);
  const mul = skillMul * (1 + PS.dirPress * clampNum(pressure, 0, ACT.pressMax, 0)) * (1 + PS.dirFat * fat)
    * (plan.kind === 'loft' ? PS.loftErr : 1);
  const sdDir = PS.dir0 * (1 + PS.dirLen * plan.len + PS.dirLong * Math.max(0, plan.len - PS.longLen)) * mul;
  const eDir = gaussCut(rng, sdDir);
  const eV = gaussCut(rng, PS.speedErr * mul);
  // Błąd siły jako względny błąd zasięgu: po ziemi wprost w prędkości; górą zasięg rośnie z kwadratem prędkości, więc
  // prędkość x pierwiastek (bez tego 20 % błędu siły dawało ok. 44 % błędu odległości i piłki górą za linią boczną).
  const k = plan.kind === 'loft' ? Math.sqrt(Math.max(0, 1 + eV)) : 1 + eV;
  return { ...plan, dir: plan.dir + eDir * DEG, vh: plan.vh * k, vz: plan.vz * k, errDeg: eDir, errV: eV };
}

/** Tor piłki z planu kopnięcia od punktu (bx, by). */
export function kickPath(bx, by, plan, bp) {
  return ballPath(bx, by, plan.dir, plan.vh, plan.vz, bp);
}

const tmpA = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };

/**
 * Szacunek czasu dotarcia do oceny podania (wzór timeToReach z M1 do odległości pomniejszonej o zasięg reach,
 * v0 = rzut prędkości na kierunek do punktu); dokładny bieg „na sucho” (timeToReachFrom) tylko w ruchu i przechwycie.
 */
function quickTime(st, par, x, y, reach) {
  const dx = x - st.x; const dy = y - st.y;
  const d = hyp(dx, dy);
  if (d <= reach) return 0;
  const v0 = (st.vx * dx + st.vy * dy) / d;
  return timeToReach(d - reach, v0 > 0 ? v0 : 0, par, 'sprint', st.fatigue);
}
/** Stany rywali po odczycie toru w evalPass (bez nowych obiektów przy każdej ocenie). */
const coast = [];
/** Położenie (0-1) najbliższego punktu odcinka z ostatniego wywołania segDistU. */
let segUo = 0;
/** Odległość punktu (px, py) od odcinka (ax, ay)-(bx, by); zapisuje segUo. */
function segDistU(ax, ay, bx, by, px, py) {
  const dx = bx - ax; const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let u = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  if (u < 0) u = 0; else if (u > 1) u = 1;
  segUo = u;
  return hyp(ax + u * dx - px, ay + u * dy - py);
}
const tmpQ = { x: 0, y: 0 };

/**
 * Najwcześniejsza chwila toru path (czas od kopnięcia, od tFrom), w której zawodnik pl zdąży do piłki: czas dotarcia
 * (timeToReachFrom z M1, zasięg reach) plus delay nie dłuższy niż czas piłki do tego punktu, a piłka nie wyżej niż
 * zMax. Przegląd toru co ACT.pass.scanDt do końca toru albo do wyjścia piłki z boiska (najwyżej scanMax s).
 * Punkt toru w odległości do stay m od zawodnika jest osiągalny od razu (krok w bok bez biegu: bieg „na sucho” z M1
 * zakłada obrót ciała i zawyża czas na bardzo krótkim dystansie).
 * Wynik do out { t, x, y, z } (t = Infinity, gdy nie zdąży nigdzie; wtedy x, y = miejsce zatrzymania piłki).
 * Pomysł z FM2005 (00bb3740, docs/fm2005-analiza.md S2.2) własnymi słowami: liczy każdy zawodnik, bez losowania.
 */
export function earliestReach(pl, path, tFrom, delay, reach, zMax, out, stay = 0) {
  const t1 = Math.min(path.tEnd, tFrom + PS.scanMax);
  const n = Math.max(1, Math.ceil((t1 - tFrom) / PS.scanDt));
  for (let k = 0; k <= n; k++) {
    const ts = Math.min(t1, tFrom + k * PS.scanDt);
    const p = pathAt(path, ts, tmpA);
    if (p.x < 0 || p.x > PITCH.length || p.y < 0 || p.y > PITCH.width) break;
    if (p.z > zMax) continue;
    tmpQ.x = p.x; tmpQ.y = p.y;
    if (hyp(p.x - pl.st.x, p.y - pl.st.y) <= stay
      || timeToReachFrom(pl.st, tmpQ, pl.par, 'sprint', reach) + delay <= ts - tFrom) {
      out.t = ts; out.x = p.x; out.y = p.y; out.z = p.z;
      return out;
    }
  }
  out.t = Infinity; out.x = path.xEnd; out.y = path.yEnd; out.z = 0;
  return out;
}

/**
 * Opóźnienie odczytu toru podania przez rywala (rozstrzygnięcie; błąd oceny toru bez „rzutu monetą”): czas reakcji
 * z M1 x (read0 - readS x (S_przechwyt - 10)) w granicach readMin-readMax, plus maskowanie podającego
 * (disguise x (S_podający - 10)) i ciągły błąd oceny: jednostajnie +-readErr x (tauA - tauB x S_przechwyt).
 * S_przechwyt: wagi rywala z tabeli 3.3 (krótkie UST 0,6 SZY 0,2 DEC 0,2; długie UST 0,5 SZY 0,3 SKO 0,2).
 * Bez generatora: wartość oczekiwana (bez błędu). Wynik nie mniejszy niż 0.
 */
export function readDelay(rng, def, passer, kind, len) {
  const long = !(kind === 'feet' && len <= PS.longLen);
  const S = duelScore(def, long ? PW.longD : PW.shortD);
  const base = def.par.reaction * clampNum(PS.read0 - PS.readS * (S - MV.attrDef), PS.readMin, PS.readMax, PS.read0);
  const disguise = passer ? PS.disguise * (passSkill(passer, kind, len) - MV.attrDef) : 0;
  const errW = PS.readErr * Math.max(DU.tauMin, DU.tauA - DU.tauB * S);
  const e = rng ? (rng.next() * 2 - 1) * errW : 0;
  return Math.max(0, base + disguise + e);
}

/**
 * Szansa czystego przyjęcia (pierwszy kontakt, rozdz. 3.3: TEC 0,6 ZWI 0,2 OPA 0,2):
 * p = sig(bRecv + cRecv x (S - 10) - trudność). g: { v (prędkość piłki m/s), z (wysokość m), air (piłka w locie),
 * press (presja 0-2), back (0 piłka z przodu ciała, 1 zza pleców), stretch (0 przy ciele, 1 na granicy zasięgu),
 * off (niecelność podania: |błąd kierunku| / offDeg + |błąd siły| / offV, do 1; odbiorca musi się dopasować) }.
 * Trudność: szybka piłka ponad vComf, wysokość ponad zFoot, piłka w locie, presja, piłka zza pleców, wyciągnięcie nogi,
 * niecelne podanie.
 */
export function controlChance(pl, g) {
  const S = duelScore(pl, PW.recv);
  const diff = PS.kSpeed * Math.max(0, clampNum(g.v, 0, PS.vCap, 0) - PS.vComf)
    + PS.kHeight * Math.max(0, clampNum(g.z, 0, PS.zCap, 0) - PS.zFoot) + (g.air ? PS.kAir : 0)
    + PS.kPress * clampNum(g.press, 0, ACT.pressMax, 0) + PS.kBack * clamp01(g.back) + PS.kStretch * clamp01(g.stretch)
    + PS.kOff * clamp01(g.off);
  return sig(PS.bRecv + PS.cRecv * (S - MV.attrDef) - diff);
}

/**
 * Szansa czystego przechwytu przez obrońcę, który pierwszy sięgnął podania (piłka zostaje u niego); inaczej piłka
 * odbita (luźna). Ta sama trudność co przy przyjęciu, inna stała bInt (obrońca wyciąga nogę w biegu) i wagi przechwytu
 * (UST 0,5 DEC 0,2 SZY 0,2 PRA 0,1 z tabeli 3.3, bez SZY: szybkość działa już w czasie dotarcia).
 */
export function interceptChance(def, g) {
  const S = duelScore(def, PS.wInt);
  const diff = PS.kSpeed * Math.max(0, clampNum(g.v, 0, PS.vCap, 0) - PS.vComf)
    + PS.kHeight * Math.max(0, clampNum(g.z, 0, PS.zCap, 0) - PS.zFoot) + (g.air ? PS.kAir : 0) + PS.kStretch * clamp01(g.stretch);
  return sig(PS.bInt + PS.cRecv * (S - MV.attrDef) - diff);
}

/** Ile piłka nadlatuje zza pleców zawodnika: 0 z przodu ciała, 1 dokładnie z tyłu (kąt między ciałem a piłką). */
export function backOf(st, bvx, bvy) {
  const v = hyp(bvx, bvy);
  if (v < MV.vStill) return 0;
  // Kierunek, z którego nadlatuje piłka (przeciwny do jej prędkości), względem ustawienia ciała.
  const c = (-bvx * Math.cos(st.face) - bvy * Math.sin(st.face)) / v;
  return clamp01((1 - c) / 2);
}

/**
 * Punkt podania „na wolne pole” przed biegnącym odbiorcą (bez losowania): wzdłuż kierunku jego biegu (runDir) szuka
 * punktu w odległości leadMin-leadMax m, do którego odbiorca dobiegnie nie później niż piłka (zapas leadSlack s);
 * pierwszy taki punkt. Zwraca { x, y } albo null, gdy odbiorca nie biegnie albo nie ma takiego punktu na boisku.
 */
export function spacePoint(bx, by, recv, runDir, bp) {
  if (!runDir) return null;
  const n = hyp(runDir[0], runDir[1]);
  if (!(n > MV.distEps)) return null;
  const ux = runDir[0] / n; const uy = runDir[1] / n;
  for (let L = PS.leadMin; L <= PS.leadMax + MV.distEps; L += PS.leadStep) {
    const px = recv.st.x + ux * L; const py = recv.st.y + uy * L;
    // Bez prostopadłych w pas przy linii (piłka biegnąca do linii z prędkością przyjęcia wychodzi na aut).
    if (px < PS.spaceEdge || px > PITCH.length - PS.spaceEdge || py < PS.spaceEdge || py > PITCH.width - PS.spaceEdge) break;
    const plan = planKick(bx, by, px, py, 'space', bp);
    const tB = pathTimeAtDist(kickPath(bx, by, plan, bp), plan.len);
    tmpQ.x = px; tmpQ.y = py;
    const tR = timeToReachFrom(recv.st, tmpQ, recv.par, 'sprint', PS.recvR);
    if (tR <= tB + PS.leadSlack) return { x: px, y: py };
  }
  return null;
}

/**
 * Ocena kandydata podania przez podającego (decyzja, rozdz. 2.9 i 3.2): próbny tor (ten sam ballPath, bez rozrzutu),
 * punkty tuż przy podającym (nearQuery m: blokada) i co 12,5 % drogi do celu (ACT.pass.query); w każdym dla każdego rywala zapas = jego
 * czas dotarcia minus czas piłki, z błędem oceny zależnym od WIZ i DEC podającego (losowanie w decyzji). Czas dotarcia
 * rywala: zanim odczyta tor (oczekiwany readDelay, zawiera czas reakcji), biegnie dalej obecną prędkością (gdy ta
 * droga mija punkt w zasięgu intR, liczy się ta chwila), potem czas dotarcia z M1 z miejsca po odczycie. Ryzyko
 * przechwytu w punkcie = sig(-zapas / riskScale); liczy się najgorszy punkt. Na końcu kontrola odbiorcy kontra najbliższy rywal
 * (sig((t_rywal - t_odbiorca) / ctrlScale), rozdz. 2.9) i szacowana szansa przyjęcia (prędkość, wysokość, presja).
 * (bx, by): miejsce piłki; rng null = ocena bez błędu. Zwraca { plan, path, pInt, pCtl, pOk, tArr, ctl }.
 */
export function evalPass(rng, passer, bx, by, recv, rivals, kind, tx, ty, bp) {
  const plan = planKick(bx, by, tx, ty, kind, bp);
  const path = kickPath(bx, by, plan, bp);
  // Błąd oceny rośnie z długością podania ponad estLen0 m (dalej trudniej ocenić tor i rywali; docs/kalibracja-m3.md,
  // zmiana logiki 2): x (1 + estLong x nadwyżka / longLen).
  const errSd = PS.estErr * visionErrMul(passer) * (1 + PS.estLong * Math.max(0, plan.len - PS.estLen0) / PS.longLen);
  let worst = 0;
  let tArr = Infinity;
  // Rywale po odczycie toru: miejsce po biegu obecną prędkością przez czas odczytu (stan do szacunku czasu dotarcia).
  const nr = rivals.length;
  for (let j = 0; j < nr; j++) {
    const d = rivals[j];
    const c = coast[j] ?? (coast[j] = { x: 0, y: 0, vx: 0, vy: 0, face: 0, fatigue: 0, head: NaN, hvx: NaN, hvy: NaN, delay: 0, err: 0 });
    c.delay = readDelay(null, d, passer, kind, hyp(tx - bx, ty - by));
    c.x = d.st.x + d.st.vx * c.delay; c.y = d.st.y + d.st.vy * c.delay;
    c.vx = d.st.vx; c.vy = d.st.vy; c.face = d.st.face; c.fatigue = d.st.fatigue;
    // Jeden błąd oceny na rywala dla całego toru (spójne „źle odczytany rywal”) w udziale errShared, reszta niezależna
    // w punktach. Przy errShared 0 (obecna wartość, docs/kalibracja-m3.md) bez losowania: generator nie jest zużywany
    // na losowanie bez skutku (przegląd QA M3).
    c.err = PS.errShared > 0 ? gaussCut(rng, errSd) : 0;
  }
  // Punkty przy samym podającym (blokada nogą rywala stojącego przy linii) i co 12,5 % drogi do celu (ACT.pass.query).
  const nq = PS.nearQuery.length + PS.query.length;
  for (let qi = 0; qi < nq; qi++) {
    const near = qi < PS.nearQuery.length;
    const f = near ? Math.min(1, PS.nearQuery[qi] / Math.max(plan.len, MV.distEps)) : PS.query[qi - PS.nearQuery.length];
    const tB = pathTimeAtDist(path, plan.len * f);
    if (!Number.isFinite(tB)) { worst = Math.max(worst, PS.stopRisk); break; }
    const p = pathAt(path, tB, tmpA);
    if (!near && f === 1) tArr = tB;
    if (p.z > PS.headZ) continue;
    tmpQ.x = p.x; tmpQ.y = p.y;
    for (let j = 0; j < nr; j++) {
      const d = rivals[j]; const c = coast[j];
      // Rywal, który sięga piłki bez ruchu (odruch, reflexR), nie potrzebuje odczytu toru; w biegu przed odczytem
      // sięga punktu, gdy jego droga mija go w zasięgu intR.
      let tD;
      if (hyp(d.st.x - p.x, d.st.y - p.y) <= PS.reflexR) tD = 0;
      else {
        const sd = segDistU(d.st.x, d.st.y, c.x, c.y, p.x, p.y);
        tD = sd <= PS.intR ? segUo * c.delay : c.delay + quickTime(c, d.par, p.x, p.y, PS.intR);
      }
      // Rywala tuż przy sobie podający widzi dokładniej: błąd rośnie z odległością punktu (do errDist m).
      const nk = clampNum(plan.len * f / PS.errDist, PS.errNear, 1, 1);
      const m = tD - tB + nk * (PS.errShared * c.err + (1 - PS.errShared) * gaussCut(rng, errSd));
      const r = sig(-m / PS.riskScale);
      if (r > worst) worst = r;
    }
  }
  // Kontrola punktu odbioru (rozdz. 2.9) i szacunek przyjęcia.
  const tR = quickTime(recv.st, recv.par, tx, ty, PS.recvR);
  let tDmin = Infinity;
  for (const d of rivals) {
    const td = d.par.reaction + quickTime(d.st, d.par, tx, ty, PS.intR);
    if (td < tDmin) tDmin = td;
  }
  const ctl = sig((tDmin - tR + gaussCut(rng, errSd)) / PS.ctrlScale);
  const late = Number.isFinite(tArr) ? sig((tArr + PS.leadSlack - tR) / PS.riskScale) : 0;
  const pa = Number.isFinite(tArr) ? pathAt(path, tArr, tmpA) : tmpA;
  const pCtl = controlChance(recv, { v: hyp(pa.vx, pa.vy), z: pa.z, air: pa.air, press: PS.pressEst * (1 - ctl),
    back: 0, stretch: 0 });
  const pOk = (1 - worst) * ctl * late * pCtl;
  return { plan, path, pInt: worst, pCtl, pOk, tArr, ctl };
}
