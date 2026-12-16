// Bramkarz (krok M4, docs/plan-krok-m4.md; docs/silnik-akcje.md rozdz. 2.3, 2.8, 3.3; docs/fm2005-analiza.md sesja 2,
// S2.5 i S2.6). Czyste funkcje bez stanu meczu:
//   - ustawienie (keeperSpot): punkt na dwusiecznej kąta między słupkami widzianymi z piłki (UST: jak dokładnie), głębokość
//     od linii z kompromisu „zakryty kąt kontra ryzyko lobu”: kąt zakryty zasięgiem rzutu z miejsca, ryzyko lobu rośnie
//     z kwadratem głębokości i z odległością piłki (WYJ, UST: śmielej wychodzi);
//     przy dalekiej piłce wyjście na przedpole (asekuracja za obroną, WYJ); przy sam na sam skracanie kąta (WYJ, JNJ);
//   - ruch do punktu: ruch M1 (stepMotion) z parametrami bramkarza (moveParams gk: szybszy obrót, wolniejszy sprint);
//   - wyjście do luźnej piłki w polu karnym (rushCall) i do dośrodkowania (crossCall): czas dotarcia z M1 kontra rywale;
//   - obrona strzału (resolveShot): jawny czas reakcji z REF, opóźnienie przy zasłonie (zawodnik na linii wzroku),
//     zasięg rzutu w linii prostej (odległość euklidesowa, nie suma osi jak w FM2005), ZWI (zasięg i szybkość rzutu),
//     SKO (wysokie piłki), kara za ruch w przeciwną stronę; wynik: złapanie, odbicie do boku, przed siebie, nad poprzeczkę
//     lub obok słupka (rzut rożny), muśnięcie (piłka leci dalej zmienionym torem), brak sięgnięcia. Gol tylko z toru piłki
//     przez światło bramki (goal.js), bez osobnej „szansy na gola” (zasada 9). Losowanie tylko w rozstrzygnięciu
//     i decyzjach (wyjście), z podanego generatora; ruch i tor piłki bez losowania.
//   - scena do serii i podglądu (runKeeperScene): strzał z miejsca, sam na sam, luźna piłka, dośrodkowanie.
//
// Inspiracje z FM2005 (opisane własnymi słowami, bez kodu i liczb FM2005):
//   - 00bc0670 (LP_MATCH_PLAYER_gk_decide): cel bramkarza na prostej bramka-piłka, głębokość jako część odległości
//     piłki, dalej przy sam na sam, bieg do bliskiej wolnej piłki. U nas: dwusieczna kąta zamiast środka bramki
//     (słabość S2.8 p. 3), głębokość z jawnego kompromisu zamiast stałego ułamka;
//   - 00b598a0 (LP_MATCH_PLAYER_gk_resolve_save): zasięg rzutu z atrybutów, mniejszy przy ruchu w inną stronę, kara
//     za szybkość piłki i krótki czas od kopnięcia, jakościowe wyniki obrony z zapasu zasięgu i chwytania, kara za pogodę.
//     U nas: odległość w linii prostej (słabość S2.8 p. 4), czas reakcji jako jawny parametr, kierunek odbicia jako wynik;
//   - 00b77750 (LP_MATCH_PLAYER_gk_reach_height): piłka ponad zasięgiem rąk poza zasięgiem (u nas zTop z SKO);
//   - 00bb3740, 00b53ac0: wyjście do dośrodkowania z zasięgu rąk, piąstkowanie częstsze w tłoku.
// Liczby [SZAC] w ACT.keeper (src/engine/actions/config.js).

import { ACT } from './config.js';
import { PITCH } from './pitch.js';
import { Rng } from '../../core/rng.js';
import { moveParams, createState, stepMotion, timeToReachFrom } from './motion.js';
import { ballParams, ballPath, pathAt, pathTimeAtDist, loftForRange } from './ball.js';
import { duelAttr } from './duel.js';
import { earliestReach } from './pass.js';
import { goalOf, goalView, flightAt, flightEnd, flightResult, flightFrom, reboundFlight, inBox } from './goal.js';
import { planShot, shotFlight, scatterShot, zoneTarget } from './shots.js';

const KP = ACT.keeper;
const SC = ACT.keeper.scene;
const GL = ACT.goal;
const MV = ACT.move;
/**
 * Piłka po przekroczeniu linii końcowej bez gola (Dec 8, 2026, uwaga właściciela): leci dalej po prostej z prędkością
 * z ostatniego ruchu, z grawitacją na wysokości, aż zniknie z boiska. Nie zatrzymuje się na krawędzi.
 */
export function flyOff(st, rel) {
  const tau = Math.max(0, rel - st.t0);
  return { x: st.x0 + st.vx * tau, y: st.y0 + st.vy * tau, z: Math.max(0, st.z0 + st.vz * tau - 4.9 * tau * tau) };
}
const DT = ACT.step;
const DEG = Math.PI / 180;

const sig = (v) => 1 / (1 + Math.exp(-v));
const clampNum = (v, lo, hi, dflt) => (Number.isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt);
const clamp01 = (v) => clampNum(v, 0, 1, 0);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const r2 = (v) => Math.round(v * 100) / 100;

/** Klucz pogody do kar przy chwytaniu ('deszcz', 'snieg', 'rain', 'snow' albo { type }); null = sucho. */
function weatherKey(weather) {
  const t = typeof weather === 'string' ? weather : weather?.type;
  if (typeof t !== 'string') return null;
  const k = Object.hasOwn(MV.weatherAlias, t) ? MV.weatherAlias[t] : t;
  return Object.hasOwn(KP.wet, k) ? k : null;
}

/**
 * Parametry bramkarza z atrybutów (efektywnych: zmęczenie i kondycja jak w duel.js duelAttr) i pogody. desc: { attr,
 * cond, fatigue }. Zwraca { mv (moveParams z gk), A (atrybuty efektywne), react, diveMax, diveTau, hiK, zTop, q, lobMul,
 * depMax, sweepMul, setDist, ooMax, ooFrac, ooErr, ooMarg, ooRead, lag, posErr, wet, fat }. Wszystkie liczby skończone.
 */
export function keeperParams(desc = {}, weather = null) {
  const pl = { attr: desc.attr ?? {}, cond: desc.cond, fatigue: desc.fatigue ?? 0 };
  const A = {};
  for (const k of ['REF', 'CHW', 'WYJ', 'JNJ', 'UST', 'ZWI', 'SKO', 'DEC', 'OPA']) A[k] = duelAttr(pl, k) - MV.attrDef;
  const wk = weatherKey(weather);
  return {
    mv: moveParams(desc.attr ?? {}, { cond: desc.cond ?? MV.condMax, weather, gk: true }),
    A,
    react: clampNum(KP.react0 - KP.reactRef * A.REF, KP.reactMin, KP.reactMax, KP.react0),
    diveMax: clampNum(KP.dive0 + KP.diveZwi * A.ZWI + KP.diveSko * A.SKO, KP.diveMin, KP.diveMaxM, KP.dive0),
    diveTau: clampNum(KP.tau0 - KP.tauZwi * A.ZWI - KP.tauRef * A.REF, KP.tauMin, KP.tauMax, KP.tau0),
    hiK: clampNum(KP.hiK0 - KP.hiSko * A.SKO, KP.hiMin, KP.hiMax, KP.hiK0),
    zTop: clampNum(KP.zTop0 + KP.zTopSko * A.SKO, KP.zTopMin, KP.zTopMax, KP.zTop0),
    q: clampNum(KP.q0 + KP.qUst * A.UST, KP.qMin, 1, KP.q0),
    lobMul: clampNum(1 - KP.lobWyj * A.WYJ - KP.lobUst * A.UST, KP.lobMin, KP.lobMax, 1),
    depMax: clampNum(KP.depMax0 + KP.depMaxWyj * A.WYJ, KP.depMaxMin, KP.depMaxMax, KP.depMax0),
    sweepMul: clampNum(1 + KP.sweepWyj * A.WYJ, KP.sweepMin, KP.sweepMax, 1),
    setDist: clampNum(KP.set0 - KP.setJnj * A.JNJ - KP.setWyj * A.WYJ, KP.setMin, KP.setMax, KP.set0),
    ooMax: clampNum(KP.ooMax0 + KP.ooWyj * A.WYJ + KP.ooJnj * A.JNJ, KP.ooMin, KP.ooMaxM, KP.ooMax0),
    ooErr: KP.ooErr0 * clampNum(1 - KP.ooErrWyj * A.WYJ, KP.ooErrMin, KP.ooErrMax, 1),
    ooFrac: clampNum(KP.ooFrac0 + KP.ooFracWyj * A.WYJ + KP.ooFracJnj * A.JNJ, KP.ooFracMin, KP.ooFracMax, KP.ooFrac0),
    ooMarg: clampNum(KP.ooMarg0 - KP.ooMargWyj * A.WYJ, KP.ooMargMin, KP.ooMargMax, KP.ooMarg0),
    ooRead: KP.ooRead0 * clampNum(1 - KP.ooReadUst * A.UST, KP.ooReadMin, KP.ooReadMax, 1),
    lag: clampNum(KP.lag0 - KP.lagUst * A.UST, KP.lagMin, KP.lagMax, KP.lag0),
    posErr: KP.posErr0 * clampNum(1 - KP.posErrUst * A.UST, KP.posErrMin, KP.posErrMax, 1),
    wet: wk ? KP.wet[wk] : null,
    fat: clamp01(desc.fatigue ?? 0),
  };
}

/**
 * Zasięg bramkarza (m, w linii prostej od środka zasięgu) po czasie tau od początku reakcji: zasięg ciała i rąk bez
 * rzutu (rBody, plus rozłożenie spread przy bliskim strzale), rzut nasycający się do diveMax ze stałą czasową diveTau
 * (ZWI, REF), przy długim czasie także przestawienie się krokiem (shuffleV m/s po shuffleFrom s, przejście płynne,
 * najwyżej do tauCap s). Czas tau wygładzony na początku (onsetW); tau poniżej -onsetCut albo nie-liczba: sam zasięg ciała.
 */
export function reachR(kp, tau, spread = 0) {
  const base = KP.rBody + spread;
  // Początek reakcji płynny (softplus o szerokości onsetW zamiast progu): bramkarz zaczyna ruch stopniowo, więc zasięg
  // rośnie z czasem lotu piłki bez skoku przy końcu czasu reakcji (próg dawał spadek obron przy strzałach z 6-10 m).
  if (!(tau > -KP.onsetCut)) return base;
  const w = KP.onsetW;
  const y = tau / w;
  const t = w * (y > 30 ? y : Math.log1p(Math.exp(y)));
  // Przestawienie krokiem płynnie (softplus o szerokości shuffleW zamiast progu), bez załamania funkcji zasięgu.
  const x = (Math.min(t, KP.tauCap) - KP.shuffleFrom) / KP.shuffleW;
  const sp = x > 30 ? x : Math.log1p(Math.exp(x));
  return base + kp.diveMax * (1 - Math.exp(-t / kp.diveTau)) + KP.shuffleV * KP.shuffleW * sp;
}

/** Kąty (lokalne: 0 = prosto do bramki) do słupków widzianych z piłki o głębokości bu przed linią. */
function postAngles(by, bu, goal) {
  return [Math.atan2(goal.y0 - by, bu), Math.atan2(goal.y1 - by, bu)];
}

/** Kąt dwusiecznej kąta między słupkami widzianymi z piłki (bx, by) (lokalny: 0 = prosto do bramki). */
export function bisectorAngle(bx, by, goal = goalOf()) {
  const bu = (goal.x - bx) * goal.dir;
  const [a0, a1] = postAngles(by, Math.max(bu, GL.eps), goal);
  return (a0 + a1) / 2;
}

/** Maksimum funkcji f na [lo, hi] metodą złotego podziału (stała liczba kroków, wynik deterministyczny). */
function goldenMax(f, lo, hi, n) {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = lo; let b = hi;
  let c = b - g * (b - a); let d = a + g * (b - a);
  let fc = f(c); let fd = f(d);
  for (let i = 0; i < n; i++) {
    if (fc >= fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); }
  }
  return (a + b) / 2;
}

/**
 * Punkt ustawienia bramkarza wobec piłki w (bx, by) dla bramki goal. Kierunek: między prostą do środka bramki
 * a dwusieczną kąta słupków, z wagą q z UST (q 1 = dokładnie na dwusiecznej). Głębokość dep od linii:
 *   - kompromis: max po dep z [lineMin, min(depMax, depFrac x odległość piłki)] funkcji
 *     J(dep) = zakryty ułamek kąta - ryzyko lobu, zakryty kąt = 2 atan(covR / L) / kąt bramki, L odległość od piłki,
 *     covR stały zasięg ustawienia (rzut z miejsca); ryzyko lobu i minięcia lobK x lobMul x dep^2 / L (WYJ i UST
 *     zmniejszają lobMul: śmielej wychodzi). Przy kącie bramki około 2 x 3,66 / odległość piłki maksimum jest jedno:
 *     ułamek głębokości f = dep / odległość spełnia w przybliżeniu 2 f - f^2 = A / (lobK x odległość), A stałe, więc
 *     z odległością piłki bramkarz staje względnie bliżej linii (pomysł FM2005 00bc0670: głębokość jako część odległości);
 *   - asekuracja za obroną przy dalekiej piłce: sweepK x (odległość piłki - sweepFrom) x sweepMul (WYJ), do sweepCap;
 *   - sam na sam (ctx.oneOnOne): skracanie kąta stopniowo, ooFrac m na każdy metr zbliżenia piłki ponad ooDist (WYJ,
 *     JNJ), ale nie bliżej piłki niż setDist m (JNJ, WYJ: ustawiony przed strzałem) i najwyżej ooMax m od linii;
 *     ctx.ooErr: błąd oceny tego ułamka (scena losuje go raz, mniejszy przy wysokim WYJ). Z ctx.ooRun (scena sam na sam,
 *     plan docs/plan-bramkarz-wyjscie.md) głównym celem jest głębokość z decyzji wyjścia zależnej od czasu (ooExitDepth,
 *     stepKeeper zapisuje ją w ooRun.dep), a ooFrac bez błędu zostaje tylko ograniczeniem dolnym. Cel
 *     rośnie, gdy piłka się zbliża, więc bramkarz nie musi się cofać (cel liczony od odległości piłki uciekał do tyłu
 *     i bramkarz wybiegał za daleko).
 * Głębokość to największa z tych trzech. Przy ostrym kącie, gdy punkt wypada poza światło bramki, bramkarz cofa się
 * po tej samej prostej do słupka (bliższy słupek zakryty). ctx.errLat: błąd oceny ustawienia w m (przesunięcie w poprzek
 * prostej od piłki; scena losuje go raz z UST, keeperParams posErr). Zwraca { x, y, depth, ang (kierunek od piłki), bis (dwusieczna), oo }.
 */
export function keeperSpot(bx, by, kp, ctx = {}) {
  const goal = ctx.goal ?? goalOf();
  const dir = goal.dir;
  const bu = (goal.x - bx) * dir;
  const yLo = goal.y0 + KP.postIn; const yHi = goal.y1 - KP.postIn;
  if (!(bu > KP.nearLine)) {
    return { x: goal.x - dir * KP.lineMin, y: clampNum(by, yLo, yHi, goal.yc), depth: KP.lineMin, ang: 0, bis: 0, oo: false };
  }
  const [a0, a1] = postAngles(by, bu, goal);
  const ab = (a0 + a1) / 2;
  const ac = Math.atan2(goal.yc - by, bu);
  const a = ac + kp.q * (ab - ac);
  const ca = Math.cos(a);
  const alpha = a1 - a0;
  const lobK = KP.lobK * kp.lobMul;
  const J = (dep) => {
    const L = (bu - dep) / ca;
    return (2 * Math.atan(KP.covR / L)) / alpha - lobK * dep * dep / L;
  };
  const lo = KP.lineMin;
  const hi = Math.max(lo, Math.min(kp.depMax, KP.depFrac * bu));
  // Siatka gridN punktów (J może mieć kilka maksimów), potem złoty podział wokół najlepszego punktu siatki.
  let dep = lo;
  if (hi > lo) {
    const h = (hi - lo) / KP.gridN;
    let bi = 0; let bv = -Infinity;
    for (let i = 0; i <= KP.gridN; i++) { const v = J(lo + i * h); if (v > bv) { bv = v; bi = i; } }
    dep = goldenMax(J, Math.max(lo, lo + (bi - 1) * h), Math.min(hi, lo + (bi + 1) * h), KP.goldenN);
  }
  const sweep = Math.min(KP.sweepCap * kp.sweepMul, KP.sweepK * Math.max(0, bu - KP.sweepFrom) * kp.sweepMul);
  if (sweep > dep) dep = sweep;
  const oo = !!ctx.oneOnOne;
  if (oo) {
    const run = ctx.ooRun;
    const fr = run ? kp.ooFrac : Math.max(0, kp.ooFrac + clampNum(ctx.ooErr, -KP.ooErrCap, KP.ooErrCap, 0));
    const dT = run && run.dep > 0 ? run.dep : 0;
    const d1 = Math.min(kp.ooMax, Math.max(fr * (KP.ooDist - bu), dT), bu - kp.setDist);
    if (d1 > dep) dep = d1;
  }
  if (dep > bu - KP.ballGap) dep = Math.max(lo, bu - KP.ballGap);
  // Przy ostrym kącie punkt na prostej wypada za słupkiem: bramkarz cofa się po tej samej prostej do linii, aż stanie
  // przy słupku (bliższy słupek zakryty), a dopiero przy samej linii przesuwa się w poprzek.
  const ta = Math.tan(a);
  let y = by + (bu - dep) * ta;
  if ((y < yLo || y > yHi) && Math.abs(ta) > GL.eps) {
    const yc = y < yLo ? yLo : yHi;
    dep = Math.max(lo, bu - (yc - by) / ta);
    y = by + (bu - dep) * ta;
  }
  // Błąd oceny ustawienia (ctx.errLat m, losowany raz na scenę z UST): przesunięcie w poprzek prostej od piłki.
  let x = goal.x - dir * dep;
  const e = clampNum(ctx.errLat, -KP.posErrCap, KP.posErrCap, 0);
  if (e !== 0) { x += -dir * Math.sin(a) * e; y += Math.cos(a) * e; }
  y = clampNum(y, yLo, yHi, goal.yc);
  return { x, y, depth: (goal.x - x) * dir, ang: a, bis: ab, oo };
}

/**
 * Czy piłka w (bx, by) to sytuacja sam na sam: najwyżej maxD m (domyślnie ooDist) od środka bramki i żaden obrońca
 * (lista { x, y }) nie stoi między piłką a bramką w pasie ooLane m od prostej piłka-środek bramki. Scena sam na sam
 * podaje maxD = ooSee: bramkarz rozpoznaje napastnika samego z piłką z większej odległości (decyzja wyjścia).
 */
export function isOneOnOne(bx, by, defenders = [], goal = goalOf(), maxD = KP.ooDist) {
  const dx = goal.x - bx; const dy = goal.yc - by;
  const L = hyp(dx, dy);
  if (!(L <= maxD) || L <= 0) return false;
  for (const d of defenders) {
    const px = d.x - bx; const py = d.y - by;
    const u = (px * dx + py * dy) / L;
    if (u > 0 && u < L && Math.abs(px * dy - py * dx) / L < KP.ooLane) return false;
  }
  return true;
}

/**
 * Wyjście w sam na sam zależne od czasu (plan docs/plan-bramkarz-wyjscie.md, zamiast stałego ułamka ooFrac): największa
 * głębokość d (od linii) na prostej od piłki w kierunku ustawienia (między środkiem bramki a dwusieczną, waga q z UST),
 * do której bramkarz ze stanu kst dobiegnie sprintem (timeToReachFrom z M1) przed napastnikiem z zapasem:
 * czas bramkarza + zapas <= czas napastnika do miejsca setDist m przed tym punktem przy prędkości vA (m/s, tak jak ją
 * odczytał bramkarz; nie mniej niż ooVMin). Zapas kp.ooMarg s (WYJ: odwaga; zapas obejmuje zatrzymanie się
 * i ustawienie przed strzałem) plus błąd oceny ctx.ooErr s (WYJ, losowany raz na scenę), nie mniej niż 0. Zakres d:
 * od lineMin do min(ooMax (WYJ, JNJ: zasięg wyjścia), odległość piłki - setDist); punkty płycej niż ctx.floor pomijane
 * (bramkarz nie cofa się z już podjętego wyjścia). Siatka ooGridN punktów od najdalszego, potem ooBisN kroków
 * bisekcji między pierwszym osiągalnym punktem a nieosiągalnym. Zwraca głębokość albo -Infinity (żaden punkt nie jest
 * osiągalny na czas, bramkarz zostaje przy zwykłym ustawieniu). Bez losowania.
 */
export function ooExitDepth(kst, kp, bx, by, vA, ctx = {}) {
  const goal = ctx.goal ?? goalOf();
  const dir = goal.dir;
  const bu = (goal.x - bx) * dir;
  if (!(bu > KP.nearLine)) return -Infinity;
  const [a0, a1] = postAngles(by, bu, goal);
  const ac = Math.atan2(goal.yc - by, bu);
  const a = ac + kp.q * ((a0 + a1) / 2 - ac);
  const ca = Math.cos(a); const ta = Math.tan(a);
  const marg = Math.max(0, kp.ooMarg + clampNum(ctx.ooErr, -KP.ooErrCap, KP.ooErrCap, 0));
  // Nieskończenie szybki napastnik (przegląd QA Q5): żaden punkt nie jest osiągalny na czas, bez wyjścia (jak bardzo
  // duża skończona prędkość). Nie-liczba i prędkość ujemna: najwolniejszy napastnik ooVMin, jak dotąd.
  if (vA === Infinity) return -Infinity;
  const v = Math.max(KP.ooVMin, Number.isFinite(vA) ? vA : 0);
  const lo = Math.max(KP.lineMin, Number.isFinite(ctx.floor) ? ctx.floor : -Infinity);
  const hi = Math.min(kp.ooMax, bu - kp.setDist);
  if (!(hi > lo)) return -Infinity;
  const P = { x: 0, y: 0 };
  // Hamowanie na miejscu (przegląd QA Q1, Dec 8, 2026): timeToReachFrom liczy dobiegnięcie w pełnym biegu, a bramkarz ma
  // na miejscu stać. Dodatkowy czas zatrzymania z prędkości dobiegu vArr hamowaniem decel x arriveK (jak stepMotion
  // ze stop): vArr / (2 x hamowanie) (droga hamowania przebyta ze średnią prędkością vArr / 2 zamiast vArr); vArr
  // = min(sprint, sqrt(v0^2 + 2 x aMax x odległość)), v0 = rzut prędkości bramkarza na kierunek do punktu (nie mniej
  // niż 0). Bez tego wyjście przedłużane w każdym kroku z biegu kończyło się przy strzale w biegu (WYJ 18: 10 % strzałów
  // przy ustawionym bramkarzu), więc odwaga z WYJ obniżała obrony.
  const kx = Number.isFinite(kst.x) ? kst.x : 0; const ky = Number.isFinite(kst.y) ? kst.y : 0;
  const kvx = Number.isFinite(kst.vx) ? kst.vx : 0; const kvy = Number.isFinite(kst.vy) ? kst.vy : 0;
  const brake = 2 * kp.mv.decel * MV.arriveK;
  const ok = (d) => {
    P.x = goal.x - dir * d; P.y = by + (bu - d) * ta;
    const tA = ((bu - d) / ca - kp.setDist) / v;
    const ds = hyp(P.x - kx, P.y - ky);
    const v0 = ds > GL.eps ? Math.max(0, (kvx * (P.x - kx) + kvy * (P.y - ky)) / ds) : 0;
    const vArr = Math.min(kp.mv.vSprint, Math.sqrt(v0 * v0 + 2 * kp.mv.aMax * ds));
    return timeToReachFrom(kst, P, kp.mv, 'sprint') + vArr / brake + marg <= tA;
  };
  const h = (hi - lo) / KP.ooGridN;
  for (let i = 0; i <= KP.ooGridN; i++) {
    const d = hi - i * h;
    if (!ok(d)) continue;
    if (i === 0) return d;
    // Bisekcja między osiągalnym d a nieosiągalnym d + h.
    let g = d; let b = d + h;
    for (let k = 0; k < KP.ooBisN; k++) { const m = (g + b) / 2; if (ok(m)) g = m; else b = m; }
    return g;
  }
  return -Infinity;
}

/** Poziom biegu bramkarza do punktu w odległości d: dalej niż runFrom bieg (sam na sam sprint), bliżej trucht (sam na sam bieg). */
const levelFor = (d, urgent) => (d > KP.runFrom ? (urgent ? 'sprint' : 'run') : (urgent ? 'run' : 'jog'));

/**
 * Jeden krok ustawienia bramkarza (ruch M1 do keeperSpot, ciało do piłki). Zmienia kst. Zwraca punkt ustawienia.
 * Przy sam na sam z ctx.ooRun ({ dep, vA }: stan wyjścia w scenie) najpierw decyzja wyjścia zależna od czasu
 * (ooExitDepth z prędkością napastnika vA): podjęta głębokość tylko rośnie (bramkarz nie cofa się z wyjścia).
 */
export function stepKeeper(kst, kp, bx, by, ctx = {}) {
  const run = ctx.ooRun;
  if (run && ctx.oneOnOne) {
    const d = ooExitDepth(kst, kp, bx, by, run.vA, { goal: ctx.goal, ooErr: ctx.ooErr, floor: run.dep });
    if (d > run.dep) run.dep = d;
  }
  const sp = keeperSpot(bx, by, kp, ctx);
  const d = hyp(sp.x - kst.x, sp.y - kst.y);
  stepMotion(kst, sp, DT, kp.mv, { speed: levelFor(d, sp.oo), face: { x: bx, y: by } }, kst);
  return sp;
}

/**
 * Opóźnienie zobaczenia strzału przez zasłonę (s od kopnięcia). Dla każdego zawodnika z listy blockers ({ x, y })
 * stojącego między strzelcem a bramkarzem (wygaszanie w pasie screenEdge m przy strzelcu i przy bramkarzu): w screenN
 * chwilach lotu, aż piłka minie zasłonę (rzut na kierunek lotu), stopień zasłony linii wzroku bramkarz-piłka
 * = 1 - odległość zasłaniającego od tej linii / screenR. Opóźnienie = seeK x całka stopnia po czasie: bramkarz widzi
 * piłkę częściowo (strzał w bok wychodzi zza zasłony wcześniej niż ją mija), reakcja opóźniona, nie zerowa. Wynik to
 * największe opóźnienie (0 bez zasłony). Pierwsza wersja (stopień x seeK x cały czas lotu do zasłony) była za mocna
 * (przegląd znawcy M4: 25 % obron przy zasłonie 9 m przed bramką, realnie 50-60 %).
 */
export function screenDelay(F, ox, oy, kx, ky, blockers = []) {
  const dx = kx - ox; const dy = ky - oy;
  const L = hyp(dx, dy);
  if (!(L > 0) || !blockers?.length) return 0;
  const s0 = F.path.segs[0];
  let best = 0;
  for (const b of blockers) {
    const px = b.x - ox; const py = b.y - oy;
    const u = (px * dx + py * dy) / L;
    const edge = clamp01(u / KP.screenEdge) * clamp01((L - u) / KP.screenEdge);
    if (!(edge > 0)) continue;
    // Chwila, w której piłka mija zasłonę (rzut zasłaniającego na kierunek lotu).
    const ub = (b.x - s0.x) * s0.ux + (b.y - s0.y) * s0.uy;
    const tb = pathTimeAtDist(F.path, ub) - F.off;
    if (!(Number.isFinite(tb) && tb > 0)) continue;
    let sum = 0;
    for (let i = 0; i <= KP.screenN; i++) {
      const t = (tb * i) / KP.screenN;
      const p = flightAt(F, t, tmpS);
      // Odległość zasłaniającego od odcinka bramkarz-piłka.
      const ex = p.x - kx; const ey = p.y - ky;
      const e2 = ex * ex + ey * ey;
      let w = e2 > 0 ? ((b.x - kx) * ex + (b.y - ky) * ey) / e2 : 0;
      if (w < 0) w = 0; else if (w > 1) w = 1;
      const perp = hyp(kx + w * ex - b.x, ky + w * ey - b.y);
      const deg = clamp01(1 - perp / KP.screenR);
      sum += (i === 0 || i === KP.screenN ? 0.5 : 1) * deg;
    }
    const v = KP.seeK * edge * sum * (tb / KP.screenN);
    if (v > best) best = v;
  }
  return best;
}
const tmpS = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };

const tmpB = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false };

/**
 * Najlepszy punkt kontaktu bramkarza z piłką w locie F (czas od kopnięcia) do chwili tL: dla tL x i / scanN
 * (i = 1..scanN) zapas zasięgu m = R(tau) - d, d = odległość w linii prostej od środka zasięgu bramkarza (wysokość
 * zc; ponad nią x hiK z SKO, poniżej x loK) do piłki, tau = t - początek reakcji - strata na zatrzymanie ruchu
 * w przeciwną stronę (prędkość w złą stronę / hamowanie M1) i na ustawienie się z biegu (unsetK x prędkość). Przed początkiem reakcji bramkarz sunie dotychczasową
 * prędkością. Piłka wyżej niż zTop poza zasięgiem. Zwraca { t, m, d, R, x, y, z, v, kx, ky } (m = -Infinity bez punktu).
 */
export function bestContact(F, tL, kst, kp, tStart, spread = 0) {
  const best = { t: tL, m: -Infinity, d: Infinity, R: 0, x: 0, y: 0, z: 0, v: 0, kx: kst.x, ky: kst.y };
  const n = KP.scanN;
  const vx = kst.vx; const vy = kst.vy;
  // Bramkarz w biegu w chwili strzału musi się najpierw ustawić (zatrzymać i ugiąć nogi): unsetK s na każdy m/s prędkości.
  const unset = KP.unsetK * hyp(vx, vy);
  for (let i = 1; i <= n; i++) {
    const t = (tL * i) / n;
    const p = flightAt(F, t, tmpB);
    if (p.z > kp.zTop) continue;
    const tk = t < tStart ? t : tStart;
    const kx = kst.x + vx * tk; const ky = kst.y + vy * tk;
    const dx = p.x - kx; const dy = p.y - ky;
    const dz = p.z - KP.zc;
    const dzs = dz > 0 ? dz * kp.hiK : -dz * KP.loK;
    const dh = hyp(dx, dy);
    const d = Math.sqrt(dh * dh + dzs * dzs);
    const vAl = dh > GL.eps ? (vx * dx + vy * dy) / dh : 0;
    const lost = (vAl < 0 ? -vAl / kp.mv.decel : 0) + unset;
    const R = reachR(kp, t - tStart - lost, spread);
    const m = R - d;
    if (m > best.m) {
      best.t = t; best.m = m; best.d = d; best.R = R; best.x = p.x; best.y = p.y; best.z = p.z;
      best.v = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz); best.kx = kx; best.ky = ky;
    }
  }
  return best;
}

/**
 * Kozioł tuż przed bramkarzem (0-1): 1 zaraz po odbiciu piłki od murawy, maleje liniowo do 0 po errBounceT s;
 * 0 w pierwszym locie (przed pierwszym odbiciem).
 */
export function bounceNear(F, t) {
  const segs = F.path.segs;
  const tp = t + F.off;
  let i = 0;
  for (let k = 1; k < segs.length; k++) { if (tp >= segs[k].t0) i = k; else break; }
  if (i === 0) return 0;
  return clamp01(1 - (tp - segs[i].t0) / KP.errBounceT);
}

/**
 * Szansa błędu bramkarza przy pewnym kontakcie (decyzja właściciela Dec 2, 2026): sig(errB - errChw x n(CHW - 10)
 * - errOpa x n(OPA - 10) + errFat x zmęczenie chwilowe + errV x (v - vRef) / 10 + pogoda + errBounce x kozioł
 * + errSpin x rotacja + errStake x stawka), n(a) = a dla a >= 0, inaczej -errSat x (1 - exp(a / errSat)). ctx.spin i ctx.stake 0-1 (domyślnie 0: bez podkręcenia, mecz zwykły).
 * Pomysł z FM2005 (00b598a0, S2.5: muśnięcie i „rozrzucenie” piłki jako wyniki obrony, kara za pogodę) własnymi słowami.
 */
export function errorChance(kp, v, bounce = 0, ctx = {}) {
  const wk = weatherKey(ctx.weather);
  // Niedobór CHW i OPA poniżej 10 nasycony (errSat x (1 - exp(-niedobór / errSat))), powyżej 10 liniowo: krzywa gładka
  // przy 10, bez progu; słaby bramkarz myli się częściej, ale bez wykładniczego wybuchu przy CHW/OPA 4.
  const sat = (a) => (a >= 0 ? a : -KP.errSat * (1 - Math.exp(a / KP.errSat)));
  return sig(KP.errB - KP.errChw * sat(kp.A.CHW) - KP.errOpa * sat(kp.A.OPA) + KP.errFat * kp.fat
    + KP.errV * (clampNum(v, 0, ACT.ball.maxSpeed, 0) - KP.vRef) / 10 + (wk ? KP.errWet[wk] : 0)
    + KP.errBounce * clamp01(bounce) + KP.errSpin * clamp01(ctx.spin) + KP.errStake * clamp01(ctx.stake));
}

/** Odległość punktu (qx, qy) od odcinka (ax, ay)-(bx, by). */
function segDist(ax, ay, bx, by, qx, qy) {
  const dx = bx - ax; const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let u = L2 > 0 ? ((qx - ax) * dx + (qy - ay) * dy) / L2 : 0;
  if (u < 0) u = 0; else if (u > 1) u = 1;
  return hyp(ax + u * dx - qx, ay + u * dy - qy);
}

/** Kierunek poziomy z wektora (bez normalizacji przy zerowym: [1, 0]). */
const unit = (x, y) => { const n = hyp(x, y); return n > GL.eps ? [x / n, y / n] : [1, 0]; };

/**
 * Obrona strzału. kst: stan bramkarza w chwili kopnięcia (motion.js), kp: keeperParams, F: lot strzału (goal.js),
 * ctx: { goal, bp, origin: { x, y } (miejsce strzału), blockers: [{ x, y }] (zasłona), weather, spin (0-1), stake (0-1),
 *   oneOnOne (sam na sam: bramkarz czyta strzelca od początku sytuacji, JNJ), header (główka: późniejszy odczyt), near (strzał nogą z bliska: późniejszy odczyt) }. Losuje stałą liczbę
 * liczb z rng (ACT.keeper.draws), więc zmiana atrybutu nie przesuwa dalszych losowań.
 * Zwraca rekord: { outcome ('gol', 'zlapanie', 'odbicie', 'rozny', 'slupek', 'poprzeczka', 'obok', 'nad', 'krotki'),
 *   onTarget (lot bez bramkarza przeszedłby przez światło bramki), saved, touched, save ('catch', 'front', 'wide',
 *   'over', 'around', 'tip', 'blad' albo null), leave (bramkarz puszcza piłkę lecącą wyraźnie obok), contact { t, x, y, z, v },
 *   best (bestContact), pReach, pSolid, pCatch, pErr, error ('pod-reka', 'wypuszczenie' albo null), tSee, tR, tStart, ks { x, y } (początek rzutu), res0 (wynik lotu bez
 *   bramkarza), F2 (lot po kontakcie albo po obramowaniu), t2 (początek F2 od kopnięcia), res2 }.
 */
export function resolveShot(kst, kp, F, ctx, rng) {
  const goal = ctx.goal ?? goalOf();
  const bp = ctx.bp ?? ballParams({ weather: ctx.weather });
  const u = [];
  for (let i = 0; i < KP.draws; i++) u.push(rng ? rng.next() : 0.5);
  const res0 = flightResult(F, goal);
  const onTarget = res0.kind === 'gol';
  const tL = res0.cross ? res0.t : Math.min(flightEnd(F), KP.scanMax);
  const ox = ctx.origin?.x ?? F.path.segs[0].x; const oy = ctx.origin?.y ?? F.path.segs[0].y;
  // Bramkarz puszcza piłkę lecącą wyraźnie obok lub nad bramką (ocena z toru, bez losowania).
  let miss = 0;
  if (res0.cross && !res0.wood && res0.kind !== 'gol') {
    const c = res0.cross;
    miss = Math.max(goal.y0 - c.y, c.y - goal.y1, c.z - goal.h, 0);
  }
  const leave = miss > KP.leaveM;
  const tSee = screenDelay(F, ox, oy, kst.x, kst.y, ctx.blockers);
  const L0 = hyp(kst.x - ox, kst.y - oy);
  // Czytanie strzelca (JNJ): w sam na sam (ctx.oneOnOne) od początku sytuacji, bez zależności od odległości strzelca
  // (próg closeD sprawiał, że JNJ prawie nie działał przy strzale z 12,5 m); przy zwykłym strzale płynnie z bliskości.
  const close = ctx.oneOnOne ? 1 : clamp01((KP.closeD - L0) / KP.closeSpan);
  const tR = Math.max(KP.reactFloor, kp.react - KP.jnjReact * kp.A.JNJ * close);
  // Blok szerszy przy dobrym JNJ, węższy przy słabym (symetrycznie wokół JNJ 10, nie mniej niż -rBody / 2).
  const spread = close * Math.max(-KP.rBody / 2, KP.spread0 + KP.spreadJnj * kp.A.JNJ);
  // Główka (ctx.header, mecz 2D): kierunek odczytany później o headLate s (bez zamachu nogi, piłka zmienia kierunek na
  // głowie tuż przed bramkarzem), a blok rozłożeniem przy bliskim strzale nie działa (głowa kieruje piłkę obok ciała).
  // Strzał nogą z bliska w meczu 2D (ctx.near: do nearD m od środka bramki): odczyt później o nearLate s (tłok w polu
  // karnym, krótki zamach przy strzale z pierwszej piłki).
  const late = ctx.header ? KP.headLate : ctx.near && hyp(goal.x - ox, goal.yc - oy) < KP.nearD ? KP.nearLate : 0;
  const tStart = tSee + tR + late;
  const best = bestContact(F, tL, kst, kp, tStart, ctx.header ? Math.min(0, spread) : spread);
  const ks = { x: kst.x + kst.vx * Math.min(tStart, best.t), y: kst.y + kst.vy * Math.min(tStart, best.t) };
  const rec = {
    outcome: res0.kind, onTarget, saved: false, touched: false, save: null, leave, contact: null, best,
    pReach: 0, pSolid: 0, pCatch: 0, pErr: 0, error: null, ctl: null, tSee, tR, tStart, ks, res0, F2: null, t2: null, res2: null, spread,
  };
  if (res0.wood) { rec.F2 = reboundFlight(res0.rebound, bp); rec.t2 = res0.t; }
  if (leave || !(best.m > -Infinity)) return rec;
  const m = best.m;
  rec.pReach = sig(m / KP.mSoft);
  if (!(u[0] < rec.pReach)) return rec;
  // Kontakt.
  const wet = kp.wet;
  const v = best.v;
  const stretch = clamp01(best.d / Math.max(best.R, GL.eps));
  const mc = clampNum(m, -KP.mCap, KP.mCap, 0);
  rec.touched = true;
  rec.contact = { t: best.t, x: best.x, y: best.y, z: best.z, v };
  rec.F2 = null; rec.t2 = best.t;
  rec.pSolid = sig(KP.s0 + KP.sM * mc - KP.sV * (v - KP.vRef) + KP.sRef * kp.A.REF - (wet ? wet[0] : 0));
  const p = flightAt(F, best.t, {});
  const fwd = [goal.dir, 0];
  const out = Math.sign(best.y - goal.yc) || (u[5] < 0.5 ? -1 : 1);
  let vel = null;
  if (!(u[1] < rec.pSolid)) {
    // Muśnięcie: piłka leci dalej wolniej, odchylona na zewnątrz bramki (i w górę przy wysokiej piłce).
    rec.save = 'tip';
    const ang = (KP.tipDeg[0] + (KP.tipDeg[1] - KP.tipDeg[0]) * u[4]) * DEG * out * goal.dir;
    const k = KP.tipV[0] + (KP.tipV[1] - KP.tipV[0]) * u[6];
    const c = Math.cos(ang); const s = Math.sin(ang);
    const nvx = (p.vx * c - p.vy * s) * k; const nvy = (p.vx * s + p.vy * c) * k;
    // Wysoka piłka: palce podbijają ją w górę (nie niżej niż poziomo), więc muśnięcie nie ściąga jej pod poprzeczkę.
    const nvz = best.z > KP.highZ0 ? Math.max(0, p.vz * k) + KP.tipUp * (KP.tipUpLo + (1 - KP.tipUpLo) * u[7]) : p.vz * k;
    vel = [nvx, nvy, nvz];
  } else if (onTarget && u[8] < (rec.pErr = errorChance(kp, v, bounceNear(F, best.t), ctx) * clamp01(m / KP.errMFull))) {
    // Błąd bramkarza przy pewnym kontakcie ze strzałem celnym (piłkę lecącą obok lub nad bramkarz tylko asekuruje),
    // tylko gdy piłka jest w zasięgu z zapasem (szansa x zapas / errMFull, do 1): na granicy zasięgu nie ma „łatwej” piłki.
    // niska piłka przechodzi pod ręką, inna wyślizguje się z rąk.
    rec.save = 'blad';
    const under = best.z <= KP.underZ;
    rec.error = under ? 'pod-reka' : 'wypuszczenie';
    const lim = under ? KP.underV : KP.spillV;
    const ang = (u[9] * 2 - 1) * (under ? KP.underDeg : KP.spillDeg) * DEG;
    const k = lim[0] + (lim[1] - lim[0]) * u[6];
    const c = Math.cos(ang); const s = Math.sin(ang);
    vel = [(p.vx * c - p.vy * s) * k, (p.vx * s + p.vy * c) * k, under ? Math.max(0, p.vz) * k : Math.abs(p.vz) * k * 0.5];
  } else {
    rec.pCatch = sig(KP.c0 + KP.cChw * kp.A.CHW + KP.cOpa * kp.A.OPA + KP.cM * mc - KP.cV * (v - KP.vRef)
      - KP.cStr * stretch - KP.cH * Math.abs(best.z - KP.zc) - (wet ? wet[1] : 0));
    if (u[2] < rec.pCatch) {
      rec.save = 'catch';
      rec.outcome = 'zlapanie';
      rec.saved = onTarget;
      return rec;
    }
    // Odbicie: przed siebie, do boku albo na zewnątrz (nad poprzeczkę lub obok słupka); wagi z chwytania, wyciągnięcia
    // i miejsca kontaktu (wysoko albo przy słupku).
    const high = clamp01((best.z - KP.highZ0) / KP.highSpan);
    const postD = Math.min(Math.abs(best.y - goal.y0), Math.abs(best.y - goal.y1));
    const nearPost = clamp01(1 - postD / KP.postNear);
    const edge = Math.max(high, nearPost);
    const wF = Math.exp(KP.f0 - KP.fChw * kp.A.CHW - KP.fStr * stretch + KP.fV * (v - KP.vRef) / 10);
    const wW = Math.exp(KP.w0 + KP.wStr * stretch);
    const wO = Math.exp(KP.o0 + KP.oStr * stretch) * edge;
    const r = u[3] * (wF + wW + wO);
    const sp = (lim) => v * (lim[0] + (lim[1] - lim[0]) * u[6]);
    const back = [-goal.dir, 0];
    if (r < wF) {
      rec.save = 'front';
      const a = (u[4] * 2 - 1) * KP.frontDeg * DEG;
      const s = sp(KP.frontV);
      vel = [(back[0] * Math.cos(a)) * s, Math.sin(a) * s, KP.frontVz[0] + (KP.frontVz[1] - KP.frontVz[0]) * u[7]];
    } else if (r < wF + wW) {
      rec.save = 'wide';
      const side = Math.sign(best.y - best.ky) || out;
      const a = (KP.wideDeg[0] + (KP.wideDeg[1] - KP.wideDeg[0]) * u[4]) * DEG;
      const s = sp(KP.wideV);
      vel = [back[0] * Math.cos(a) * s, side * Math.sin(a) * s, KP.wideVz[0] + (KP.wideVz[1] - KP.wideVz[0]) * u[7]];
    } else if (high >= nearPost) {
      rec.save = 'over';
      const a = KP.overDeg * u[4] * DEG;
      const s = sp(KP.overV);
      vel = [fwd[0] * Math.cos(a) * s, out * Math.sin(a) * s, KP.overVz[0] + (KP.overVz[1] - KP.overVz[0]) * u[7]];
    } else {
      rec.save = 'around';
      const a = (KP.aroundDeg[0] + (KP.aroundDeg[1] - KP.aroundDeg[0]) * u[4]) * DEG;
      const s = sp(KP.aroundV);
      vel = [fwd[0] * Math.cos(a) * s, out * Math.sin(a) * s, KP.aroundVz * u[7]];
    }
    // Kontrola odbicia (CHW): ręce tylko częściowo zmieniają lot piłki. Prędkość po odbiciu = ctl x zamierzona
    // + (1 - ctl) x pcKeep x prędkość piłki przed kontaktem; ctl = sig(pc0 + pcChw x (CHW - 10) + pcM x zapas
    // - pcV x (v - vRef) / 10 - mokro) + rozrzut +-pcJit / 2. Słabo kontrolowane odbicie leci dalej w stronę bramki
    // i może do niej wpaść (mechanizm wpływu CHW na odsetek obron, bez osobnej premii).
    // Piłkę lecącą obok lub nad bramkarz tylko asekuruje (wybija na zewnątrz), więc tam kontrola pełna.
    rec.ctl = !onTarget ? 1 : clamp01(sig(KP.pc0 + KP.pcChw * kp.A.CHW + KP.pcM * mc - KP.pcV * (v - KP.vRef) / 10 - (wet ? wet[1] : 0))
      + (u[9] - 0.5) * KP.pcJit);
    const k = (1 - rec.ctl) * KP.pcKeep;
    vel = [vel[0] * rec.ctl + p.vx * k, vel[1] * rec.ctl + p.vy * k, vel[2] * rec.ctl + p.vz * k];
  }
  const F2 = flightFrom(best.x, best.y, best.z, [vel[0], vel[1]], hyp(vel[0], vel[1]), vel[2], bp);
  const res2 = flightResult(F2, goal);
  rec.F2 = F2; rec.res2 = res2;
  if (res2.kind === 'gol') rec.outcome = 'gol';
  else if (res2.kind === 'slupek' || res2.kind === 'poprzeczka') rec.outcome = res2.kind;
  else if (res2.kind === 'obok' || res2.kind === 'nad') rec.outcome = 'rozny';
  else rec.outcome = 'odbicie';
  rec.saved = onTarget && rec.outcome !== 'gol';
  return rec;
}

/**
 * Decyzja o wyjściu do luźnej piłki na torze path (od chwili tFrom): najwcześniejszy punkt toru w polu karnym, do
 * którego bramkarz (stan kst, zasięg rąk claimR, piłka do claimZ m) dotrze, kontra najwcześniejszy punkt dowolnego
 * rywala (attackers: { st, par }, zasięg nogi footR, piłka do footZ m). Szansa wyjścia
 * sig(rushB + rushK x (czas rywala - czas bramkarza) + rushWyj x (WYJ - 10)); losuje jedną liczbę z rng (bez generatora:
 * wyjście, gdy szansa ponad 0,5). Zwraca { come, p, tGk, tAtt, x, y }.
 */
export function rushCall(kst, kp, path, tFrom, attackers, goal = goalOf(), rng = null) {
  const gk = { st: kst, par: kp.mv };
  const o = { t: Infinity, x: 0, y: 0, z: 0 };
  earliestReach(gk, path, tFrom, kp.mv.reaction, KP.claimR, KP.claimZ, o);
  const inside = Number.isFinite(o.t) && inBox(o.x, o.y, goal);
  let tAtt = Infinity;
  const oa = { t: Infinity, x: 0, y: 0, z: 0 };
  for (const a of attackers) {
    earliestReach(a, path, tFrom, a.par.reaction, KP.footR, KP.footZ, oa);
    if (oa.t < tAtt) tAtt = oa.t;
  }
  const u = rng ? rng.next() : 0.5;
  if (!inside) return { come: false, p: 0, tGk: o.t, tAtt, x: o.x, y: o.y };
  const diff = clampNum(tAtt - o.t, -KP.diffCap, KP.diffCap, KP.diffCap);
  const p = sig(KP.rushB + KP.rushK * diff + KP.rushWyj * kp.A.WYJ);
  return { come: u < p, p, tGk: o.t, tAtt, x: o.x, y: o.y };
}

/**
 * Dośrodkowanie (podstawowo, przygotowanie pod M5 i krok D): najwcześniejszy punkt toru path, do którego bramkarz
 * sięgnie rękami (piłka do zTop m, w pasie crossDepth m od linii), kontra najwcześniejszy punkt rywala (głowa: piłka
 * do headZ m). Wyjście z szansą sig(crB + crK x (czas rywala - czas bramkarza) + crWyj x (WYJ - 10) + crDec x (DEC - 10)).
 * Tłok: liczba zawodników (others: { x, y }) w promieniu crowdR od punktu. Przy wyjściu: chybienie
 * sig(cmB - cmWyj x (WYJ - 10) + cmCrowd x tłok), inaczej złapanie sig(ccB + ccChw x (CHW - 10) - ccCrowd x tłok - mokro),
 * inaczej piąstkowanie. Losuje 3 liczby z rng. Zwraca { come, p, result ('zlapanie', 'piastkowanie', 'chybienie' albo
 * null), t, x, y, z, crowd, tAtt, pCatch, pMiss }.
 */
export function crossCall(kst, kp, path, tFrom, attackers, others = [], goal = goalOf(), rng = null) {
  const u = [rng ? rng.next() : 0.5, rng ? rng.next() : 0.5, rng ? rng.next() : 0.5];
  const gk = { st: kst, par: kp.mv };
  const o = { t: Infinity, x: 0, y: 0, z: 0 };
  earliestReach(gk, path, tFrom, kp.mv.reaction, KP.claimR, kp.zTop, o);
  const depth = (goal.x - o.x) * goal.dir;
  const ok = Number.isFinite(o.t) && depth >= 0 && depth <= KP.crossDepth && inBox(o.x, o.y, goal);
  let tAtt = Infinity;
  const oa = { t: Infinity, x: 0, y: 0, z: 0 };
  for (const a of attackers) {
    earliestReach(a, path, tFrom, a.par.reaction, KP.headR, KP.headZ, oa);
    if (oa.t < tAtt) tAtt = oa.t;
  }
  let crowd = 0;
  for (const q of others) if (hyp(q.x - o.x, q.y - o.y) <= KP.crowdR) crowd++;
  const rec = { come: false, p: 0, result: null, t: o.t, x: o.x, y: o.y, z: o.z, crowd, tAtt, pCatch: 0, pMiss: 0 };
  if (!ok) return rec;
  const diff = clampNum(tAtt - o.t, -KP.diffCap, KP.diffCap, KP.diffCap);
  rec.p = sig(KP.crB + KP.crK * diff + KP.crWyj * kp.A.WYJ + KP.crDec * kp.A.DEC);
  rec.come = u[0] < rec.p;
  if (!rec.come) return rec;
  rec.pMiss = sig(KP.cmB - KP.cmWyj * kp.A.WYJ + KP.cmCrowd * crowd);
  rec.pCatch = sig(KP.ccB + KP.ccChw * kp.A.CHW - KP.ccCrowd * crowd - (kp.wet ? kp.wet[1] : 0));
  rec.result = u[1] < rec.pMiss ? 'chybienie' : u[2] < rec.pCatch ? 'zlapanie' : 'piastkowanie';
  return rec;
}

// ---- Scena bramkarza do serii, testów i podglądu ----

/** Opisy wyników obrony do zdarzeń podglądu. */
const SAVE_TEXT = {
  catch: 'łapie piłkę', front: 'odbija piłkę przed siebie', wide: 'odbija piłkę do boku',
  over: 'przenosi piłkę nad poprzeczkę', around: 'wybija piłkę obok słupka', tip: 'muska piłkę palcami',
  blad: 'popełnia błąd',
};

/** Zawodnik z pola sceny (strzelec, napastnik, zasłona): { attr, cond, x, y, label } -> stan M1 i parametry. */
function fieldPlayer(desc, weather, x, y, face) {
  return {
    attr: desc.attr ?? {}, cond: desc.cond ?? MV.condMax, label: desc.label ?? 'Napastnik',
    st: createState(x, y, face), par: moveParams(desc.attr ?? {}, { cond: desc.cond ?? MV.condMax, weather }),
  };
}

/**
 * Scena bramkarza (bramka goal, domyślnie x = 105). cfg:
 *   mode: 'strzal' (domyślnie: strzał z punktu shot.x, shot.y po preT s ustawiania się), 'sam-na-sam' (napastnik
 *     attacker biegnie z piłką na bramkę i strzela z shootAt m albo gdy bramkarz jest bliżej niż shootGap m),
 *     'wolna-pilka' (piłka toczy się w pole karne: loose { x, y, vx, vy }, napastnik attacker goni; bramkarz decyduje
 *     o wyjściu), 'dosrodkowanie' (cross { x, y, tx, ty, angle } z attackers i defenders w polu karnym);
 *   keeper: { attr, cond, label }, shooter: { attr } (rozrzut strzału scatterShot; bez strzelca strzał dokładny),
 *   shot: { x, y, ty, tz albo zone, speed }, blockers: [{ x, y, label }] (zasłona), weather, preT, record (klatki),
 *   startJitter (domyślnie true: rozrzut startu bramkarza i miejsca strzału, bez wspólnego startu wszystkich prób),
 *   ooSee (sam na sam: od jakiej odległości od środka bramki bramkarz widzi napastnika samego z piłką, m; domyślnie
 *     ACT.keeper.ooSee; mniejsza wartość to późne rozpoznanie, np. napastnik wychodzi zza obrońcy).
 * Zwraca { outcome, onTarget, saved, touched, save, shot (plan), rec (resolveShot), events, frames, ball, dives,
 *   goal (format podglądu), stats }.
 */
export function runKeeperScene(cfg = {}, seed = 1) {
  const rng = new Rng(seed);
  const goal = cfg.goal ?? goalOf();
  const weather = cfg.weather ?? null;
  const bp = ballParams({ weather, pitch: cfg.pitch ?? null });
  const kp = keeperParams(cfg.keeper ?? {}, weather);
  const record = cfg.record !== false;
  const mode = cfg.mode ?? 'strzal';
  const jit = cfg.startJitter !== false;
  const J = (k) => (jit ? (rng.next() * 2 - 1) * k : 0);
  const kLabel = cfg.keeper?.label ?? 'Bramkarz';
  const events = [];
  const dives = [];
  const frames = { gk: [] };
  const ball = [];
  const blockers = (cfg.blockers ?? []).map((b) => ({ x: b.x, y: b.y, label: b.label ?? 'Obrońca' }));
  const others = [];
  for (const b of blockers) frames[`z${others.length}`] = [];
  let t = 0;
  const kst = createState(0, 0, 0);
  const pushK = () => {
    if (!record) return;
    frames.gk.push([r2(t), r2(kst.x), r2(kst.y), r2(hyp(kst.vx, kst.vy)), r2(kst.face)]);
  };
  const pushStatic = () => {
    if (!record) return;
    blockers.forEach((b, i) => frames[`z${i}`].push([r2(t), r2(b.x), r2(b.y), 0, Math.PI * (goal.dir > 0 ? 0 : 1)]));
  };
  const pushBall = (x, y, z) => { if (record) ball.push([r2(t), r2(x), r2(y), r2(Math.max(0, z))]); };
  const stats = { mode, oneOnOne: false, rush: null, cross: null, depthAtShot: null };

  // Napastnik (sam na sam, wolna piłka, dośrodkowanie) albo strzelec stojący w miejscu strzału.
  let shooterSt = null;
  let attackers = [];
  let defenders = [];
  let sx; let sy;
  if (mode === 'strzal') {
    sx = (cfg.shot?.x ?? SC.shotX) + J(KP.jitShot); sy = (cfg.shot?.y ?? goal.yc) + J(KP.jitShot);
  } else if (mode === 'sam-na-sam' || mode === 'wolna-pilka') {
    const a = cfg.attacker ?? {};
    const ax = (a.x ?? SC.attX) + J(KP.jitShot); const ay = (a.y ?? goal.yc) + J(KP.jitShot);
    attackers = [fieldPlayer(a, weather, ax, ay, goal.dir > 0 ? 0 : Math.PI)];
    sx = ax; sy = ay;
  } else {
    attackers = (cfg.attackers ?? SC.attackers).map((a) => fieldPlayer(a, weather, a.x + J(KP.jitShot), a.y + J(KP.jitShot), 0));
    defenders = (cfg.defenders ?? []).map((d) => fieldPlayer({ ...d, label: d.label ?? 'Obrońca' }, weather, d.x + J(KP.jitShot), d.y + J(KP.jitShot), 0));
    sx = cfg.cross?.x ?? SC.crossX; sy = cfg.cross?.y ?? SC.crossY;
  }
  const runners = [...attackers, ...defenders];
  runners.forEach((p, i) => { frames[`a${i}`] = []; });
  const pushRunners = () => {
    if (!record) return;
    runners.forEach((p, i) => frames[`a${i}`].push([r2(t), r2(p.st.x), r2(p.st.y), r2(hyp(p.st.vx, p.st.vy)), r2(p.st.face)]));
  };
  if (mode === 'strzal') {
    shooterSt = fieldPlayer(cfg.shooter ?? {}, weather, sx, sy, Math.atan2(goal.yc - sy, goal.x - sx));
    frames.s = [];
  }
  const pushShooter = () => { if (record && shooterSt) frames.s.push([r2(t), r2(shooterSt.st.x), r2(shooterSt.st.y), 0, r2(shooterSt.st.face)]); };

  // Błąd oceny ustawienia bramkarza (decyzja: losowany raz, rozkład trójkątny o odchyleniu posErr z UST).
  const errLat = (rng.next() + rng.next() - 1) * kp.posErr * Math.sqrt(6);
  stats.errLat = errLat;
  // Błąd oceny głębokości wyjścia w sam na sam (decyzja, losowany raz, rozkład trójkątny o odchyleniu ooErr z WYJ):
  // lepszy WYJ to trafniejszy wybór głębokości, a nie po prostu dalsze wyjście.
  const ooErr = (rng.next() + rng.next() - 1) * kp.ooErr * Math.sqrt(6);
  stats.ooErr = ooErr;
  // Odczyt położenia piłki z opóźnieniem kp.lag (UST): bramkarz ustawia się wobec piłki sprzed lag s (pamięć klatek
  // z interpolacją liniową), więc przy ruchu piłki słabiej ustawiający się bramkarz dochodzi na dwusieczną później.
  const hist = [];
  const seenPush = (tt, x, y) => { hist.push([tt, x, y]); };
  const seenAt = (tt) => {
    const q = tt - kp.lag;
    if (!hist.length) return [sx, sy];
    if (q <= hist[0][0]) return [hist[0][1], hist[0][2]];
    for (let i = hist.length - 1; i > 0; i--) {
      const a = hist[i - 1]; const b = hist[i];
      if (q >= a[0]) { const f = b[0] > a[0] ? Math.min(1, (q - a[0]) / (b[0] - a[0])) : 1; return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
    }
    return [hist[0][1], hist[0][2]];
  };
  // Start bramkarza: ustawienie wobec piłki z rozrzutem.
  const sp0 = keeperSpot(sx, sy, kp, { goal, errLat });
  kst.x = sp0.x + J(KP.jitK); kst.y = sp0.y + J(KP.jitK);
  kst.face = Math.atan2(sy - kst.y, sx - kst.x);
  const pushAll = (bx, by, bz) => { pushK(); pushShooter(); pushStatic(); pushRunners(); pushBall(bx, by, bz); };

  let shot = null; // plan strzału
  let tShot = 0;
  let rec = null;
  let shotFrom = null;
  let pre = null; // rozstrzygnięcie przed strzałem (wyjście, dośrodkowanie)

  if (mode === 'strzal') {
    const nPre = Math.max(1, Math.round((cfg.preT ?? KP.preT) / DT));
    pushAll(sx, sy, 0);
    for (let i = 1; i <= nPre; i++) {
      t = i * DT;
      stepKeeper(kst, kp, sx, sy, { goal, errLat });
      pushAll(sx, sy, 0);
    }
    tShot = t; shotFrom = { x: sx, y: sy };
  } else if (mode === 'sam-na-sam') {
    const A0 = attackers[0];
    // Strzał, gdy bramkarz jest bliżej piłki niż shootGap m (napastnik strzela, zanim bramkarz go dopadnie), najpóźniej
    // z odległości shootAt od linii (obie granice +- ooShootJit m, losowane na starcie; zastępczo do decyzji strzału
    // w kroku M5). Głęboko stojący bramkarz dopuszcza napastnika bliżej, wysunięty skraca kąt, ale strzał pada wcześniej:
    // to daje optimum głębokości, które lepszy WYJ trafia dokładniej.
    const shootAt = (cfg.shootAt ?? KP.ooShootAt) + J(KP.ooShootJit);
    const gap = (cfg.shootGap ?? KP.ooShootGap) + J(KP.ooShootJit);
    const lead = KP.dribbleLead;
    const ballOf = () => [A0.st.x + Math.cos(A0.st.face) * lead, A0.st.y + Math.sin(A0.st.face) * lead];
    // Wyjście zależne od czasu (ooExitDepth): bramkarz odczytuje prędkość napastnika z opóźnionego obrazu piłki (lag z UST)
    // z błędem względnym losowanym raz na scenę (rozkład trójkątny o odchyleniu ooRead z UST, najwyżej +-ooReadCap):
    // lepszy UST to trafniejszy odczyt toru. Losowanie tylko w tej scenie (inne sceny bez zmian ciągu losowego).
    const ooRead = clampNum((rng.next() + rng.next() - 1) * kp.ooRead * Math.sqrt(6), -KP.ooReadCap, KP.ooReadCap, 0);
    stats.ooRead = ooRead;
    const ooRun = { dep: -Infinity, vA: 0 };
    const seeD = Number.isFinite(cfg.ooSee) ? cfg.ooSee : KP.ooSee;
    pushAll(...ballOf(), 0);
    for (let i = 1; i <= KP.sceneMaxSteps; i++) {
      const [bx, by] = ballOf();
      const bu = (goal.x - bx) * goal.dir;
      const kd = hyp(kst.x - bx, kst.y - by);
      if (i > 1 && (bu <= shootAt || kd <= gap)) break;
      t = i * DT;
      seenPush(t - DT, bx, by);
      const [vx, vy] = seenAt(t - DT);
      const [ux, uy] = seenAt(t - 2 * DT);
      ooRun.vA = hyp(vx - ux, vy - uy) / DT * (1 + ooRead);
      // Rozpoznanie sam na sam do ooSee m (Dec 8, 2026, uwaga właściciela: bramkarz przy strzale tylko ok. 7 m od linii):
      // bramkarz wychodzi, gdy tylko widzi napastnika samego z piłką (z opóźnieniem odczytu lag z UST), a nie dopiero od
      // ooDist m. Przy rozpoznaniu od ooDist bramkarz ruszał spod bramki (ok. 2,5 m) przy piłce ok. 23 m i nawet bez
      // stania przed strzałem nie mógł być dalej niż ok. 9 m, zanim napastnik podbiegł na odstęp strzału. cfg.ooSee:
      // późniejsze rozpoznanie (np. napastnik wychodzi zza obrońcy dopiero na tej odległości).
      const oo = isOneOnOne(vx, vy, [], goal, seeD);
      if (oo && !stats.oneOnOne) {
        stats.oneOnOne = true;
        events.push([r2(t), 'wyjscie', `${kLabel} wychodzi z bramki i skraca kąt (sam na sam)`]);
      }
      const dep0 = ooRun.dep;
      stepKeeper(kst, kp, vx, vy, { goal, oneOnOne: oo, errLat, ooErr, ooRun });
      // Chwila decyzji wyjścia (pierwszy osiągalny punkt): odległość piłki od linii i wybrana głębokość.
      if (!(dep0 > -Infinity) && ooRun.dep > -Infinity) stats.ooGo = { t: r2(t), bu: (goal.x - bx) * goal.dir, dep: ooRun.dep };
      stepMotion(A0.st, { x: goal.x, y: goal.yc + (cfg.attacker?.aimY ?? 0) }, DT, A0.par, { speed: 'run', stop: false }, A0.st);
      pushAll(...ballOf(), 0);
    }
    const [bx, by] = ballOf();
    tShot = t; shotFrom = { x: bx, y: by };
  } else if (mode === 'wolna-pilka') {
    const lb = cfg.loose ?? KP.looseDef;
    const A0 = attackers[0];
    const path = ballPath(lb.x, lb.y, [lb.vx, lb.vy], hyp(lb.vx, lb.vy), 0, bp);
    // Przejście piłki przez linię bramkową bez dotknięcia (zasada 9: gol tylko z toru przez światło bramki).
    const res0 = flightResult({ path, off: 0 }, goal);
    const tLine = res0.cross ? res0.t : Infinity;
    const call = rushCall(kst, kp, path, 0, attackers, goal, rng);
    stats.rush = call;
    if (call.come) events.push([0, 'wyjscie', `${kLabel} wychodzi do piłki (czas ${call.tGk.toFixed(2)} s, napastnik ${Number.isFinite(call.tAtt) ? call.tAtt.toFixed(2) : '-'} s)`]);
    // Napastnik biegnie do swojego najwcześniejszego osiągalnego punktu toru (jak w M3), bramkarz przy wyjściu do punktu
    // przechwytu z rushCall; kto pierwszy dosięgnie piłki (odcinek toru w kroku w zasięgu: ręce claimR, noga footR),
    // ten ją ma, przy obu w tym samym kroku ten z większym zapasem zasięgu. Tylko przed linią bramkową.
    const oa = { t: Infinity, x: 0, y: 0, z: 0 };
    earliestReach(A0, path, 0, A0.par.reaction, KP.footR, KP.footZ, oa);
    let p = pathAt(path, 0, {});
    pushAll(p.x, p.y, p.z);
    let who = null;
    let px = p.x; let py = p.y;
    for (let i = 1; i <= KP.sceneMaxSteps && !who; i++) {
      t = i * DT;
      if (t >= tLine) {
        // Piłka przechodzi linię w tym kroku: klatka w chwili przejścia, wynik z toru.
        t = r2(tLine);
        p = pathAt(path, tLine, {});
        if (t > r2((i - 1) * DT)) pushAll(p.x, p.y, p.z);
        who = 'linia';
        break;
      }
      p = pathAt(path, t, {});
      seenPush(t, p.x, p.y);
      if (call.come) {
        if (t >= kp.mv.reaction) stepMotion(kst, { x: call.x, y: call.y }, DT, kp.mv, { speed: 'sprint', face: { x: p.x, y: p.y } }, kst);
      } else { const [vx, vy] = seenAt(t); stepKeeper(kst, kp, vx, vy, { goal, oneOnOne: isOneOnOne(vx, vy, [], goal), errLat, ooErr }); }
      if (t >= A0.par.reaction) {
        const tg = Number.isFinite(oa.t) ? { x: oa.x, y: oa.y } : { x: p.x, y: p.y };
        stepMotion(A0.st, tg, DT, A0.par, { speed: 'sprint', stop: Number.isFinite(oa.t), face: { x: p.x, y: p.y } }, A0.st);
      }
      const dk = segDist(px, py, p.x, p.y, kst.x, kst.y);
      const da = segDist(px, py, p.x, p.y, A0.st.x, A0.st.y);
      // Bramkarz zbiera piłkę, która przejdzie w zasięgu jego rąk, także bez wyjścia (stoi na jej drodze).
      const gkOk = dk <= KP.claimR && p.z <= KP.claimZ;
      const atOk = da <= KP.footR && p.z <= KP.footZ;
      if (gkOk && atOk) who = KP.claimR - dk >= KP.footR - da ? 'gk' : 'att';
      else if (gkOk) who = 'gk';
      else if (atOk) who = 'att';
      px = p.x; py = p.y;
      pushAll(p.x, p.y, p.z);
    }
    stats.loose = { who, kind: res0.kind, tLine, x: p.x, y: p.y };
    if (who === 'linia') {
      const k = res0.kind;
      const txt = { gol: 'Piłka wtacza się do bramki, nikt jej nie dotknął', obok: 'Piłka wychodzi za linię końcową obok bramki', slupek: 'Piłka trafia w słupek' };
      events.push([r2(t), k === 'krotki' ? 'obok' : k, txt[k] ?? 'Piłka dochodzi do linii bramkowej']);
      pre = { outcome: k };
      const F2 = res0.wood ? reboundFlight(res0.rebound, bp) : { path, off: tLine };
      const t0 = t;
      let frozen = null, leave = null, prevBall = null;
      for (let i = 0; i < KP.postSteps; i++) {
        t = r2(t + DT);
        stepMotion(kst, null, DT, kp.mv, { face: { x: p.x, y: p.y } }, kst);
        stepMotion(A0.st, null, DT, A0.par, {}, A0.st);
        let b = frozen ?? flightAt(F2, t - t0, {});
        if (!frozen && !leave && (b.x - goal.x) * goal.dir > (k === 'gol' ? GL.netDepth : GL.outShow)) {
          if (k === 'gol') { frozen = { x: goal.x + goal.dir * GL.netDepth, y: Math.min(goal.y1, Math.max(goal.y0, b.y)), z: Math.min(Math.max(0, b.z), GL.height) }; b = frozen; }
          else { const v = prevBall ? { vx: (b.x - prevBall.x) / DT, vy: (b.y - prevBall.y) / DT, vz: (b.z - prevBall.z) / DT } : { vx: 0, vy: 0, vz: 0 }; leave = { t0: t - t0, x0: b.x, y0: b.y, z0: b.z, ...v }; }
        }
        if (leave) b = flyOff(leave, t - t0);
        prevBall = b;
        pushAll(b.x, b.y, b.z);
      }
    } else if (who === 'gk') {
      const press = hyp(A0.st.x - p.x, A0.st.y - p.y) < KP.pressR ? 1 : 0;
      const v = hyp(p.vx, p.vy);
      const pc = sig(KP.clB + KP.clChw * kp.A.CHW - KP.clV * (v - KP.clVref) - KP.clPress * press - (kp.wet ? kp.wet[1] : 0));
      const ok = rng.next() < pc;
      pre = { outcome: ok ? 'zlapanie' : 'odbicie', p: pc };
      events.push([r2(t), ok ? 'zlapanie' : 'odbicie', ok ? `${kLabel} zbiera piłkę przed napastnikiem` : `${kLabel} dochodzi do piłki, ale wypuszcza ją z rąk`]);
      for (let i = 0; i < KP.postSteps; i++) {
        t = r2(t + DT);
        stepMotion(kst, null, DT, kp.mv, { face: { x: p.x - goal.dir * SC.lookAhead, y: p.y } }, kst);
        stepMotion(A0.st, null, DT, A0.par, {}, A0.st);
        pushAll(ok ? kst.x : p.x - goal.dir * SC.spillBack, ok ? kst.y : p.y, ok ? KP.holdZ : 0);
      }
    } else {
      tShot = t; shotFrom = { x: p.x, y: p.y };
    }
  } else {
    const c = cfg.cross ?? {};
    const tx = c.tx ?? (goal.x - goal.dir * SC.crossDepth); const ty = c.ty ?? goal.yc;
    const d = hyp(tx - sx, ty - sy);
    const lf = loftForRange(d, (c.angle ?? SC.crossAngle) * DEG, bp);
    const path = ballPath(sx, sy, [tx - sx, ty - sy], lf.vh, lf.vz, bp);
    const all = [...attackers, ...defenders].map((q) => q.st);
    const call = crossCall(kst, kp, path, 0, attackers, all, goal, rng);
    stats.cross = call;
    let p = pathAt(path, 0, {});
    pushAll(p.x, p.y, p.z);
    const tEnd = call.come ? call.t : Math.min(Number.isFinite(call.tAtt) ? call.tAtt : lf.T, lf.T + 1);
    if (call.come) events.push([r2(kp.mv.reaction), 'wyjscie', `${kLabel} wychodzi do dośrodkowania (tłok: ${call.crowd})`]);
    for (let i = 1; t < tEnd - 1e-9 && i <= KP.sceneMaxSteps; i++) {
      t = i * DT;
      p = pathAt(path, Math.min(t, tEnd), {});
      seenPush(t, p.x, p.y);
      if (call.come && t >= kp.mv.reaction) stepMotion(kst, { x: call.x, y: call.y }, DT, kp.mv, { speed: 'sprint', face: { x: p.x, y: p.y } }, kst);
      else if (!call.come) { const [vx, vy] = seenAt(t); stepKeeper(kst, kp, vx, vy, { goal, errLat }); }
      for (const q of attackers) if (t >= q.par.reaction) stepMotion(q.st, { x: tx, y: ty }, DT, q.par, { speed: 'sprint', face: { x: p.x, y: p.y } }, q.st);
      for (const q of defenders) if (t >= q.par.reaction) stepMotion(q.st, { x: tx + goal.dir * SC.markOff, y: ty }, DT, q.par, { speed: 'sprint', face: { x: p.x, y: p.y } }, q.st);
      pushAll(p.x, p.y, p.z);
    }
    if (call.come) {
      const txt = { zlapanie: `${kLabel} łapie dośrodkowanie`, piastkowanie: `${kLabel} piąstkuje piłkę z pola karnego`, chybienie: `${kLabel} mija się z piłką` };
      const typ = { zlapanie: 'zlapanie', piastkowanie: 'odbicie', chybienie: 'wyjscie' };
      events.push([r2(t), typ[call.result], txt[call.result]]);
      pre = { outcome: call.result };
      let F2 = null;
      if (call.result === 'piastkowanie') {
        const [ux, uy] = unit(-goal.dir, (call.y - goal.yc) >= 0 ? SC.punchSide : -SC.punchSide);
        const sp = KP.punchV[0] + (KP.punchV[1] - KP.punchV[0]) * rng.next();
        F2 = flightFrom(call.x, call.y, call.z, [ux, uy], sp * Math.cos(KP.punchUp * DEG), sp * Math.sin(KP.punchUp * DEG), bp);
      } else if (call.result === 'chybienie') {
        F2 = { path, off: tEnd };
      }
      const t0 = t;
      for (let i = 0; i < KP.postSteps; i++) {
        t = r2(t + DT);
        stepMotion(kst, null, DT, kp.mv, {}, kst);
        for (const q of runners) stepMotion(q.st, null, DT, q.par, {}, q.st);
        if (F2) { const b = flightAt(F2, t - t0, {}); pushAll(b.x, b.y, b.z); } else pushAll(kst.x, kst.y, SC.crossHoldZ);
      }
    } else {
      events.push([r2(t), 'przyjecie', `${kLabel} zostaje na linii; napastnik dochodzi do piłki (strzał głową w kroku M5)`]);
      pre = { outcome: 'zostaje' };
    }
  }

  // Strzał i obrona.
  if (shotFrom) {
    let chip = false;
    const tgt = cfg.shot?.zone ? zoneTarget(cfg.shot.zone, goal) : { ty: cfg.shot?.ty ?? goal.yc, tz: cfg.shot?.tz ?? SC.shotZ };
    if (mode !== 'strzal' && !cfg.shot?.zone && cfg.shot?.ty == null) {
      // Napastnik celuje nisko w róg z większą luką obok bramkarza (rzut bramkarza na linię bramkową widziany z piłki):
      // wybór losowy z szansą sig(różnica luk / aimSoft), więc źle ustawiony bramkarz jest karany, a wynik nie skacze
      // przy bramkarzu na środku (twardy wybór strony dawał skoki). Zastępczy wybór do czasu decyzji strzału w kroku M5.
      const ex = kst.x - shotFrom.x;
      const yk = Math.abs(ex) > GL.eps ? shotFrom.y + (kst.y - shotFrom.y) * (goal.x - shotFrom.x) / ex : kst.y;
      const gapDiff = (goal.y1 - yk) - (yk - goal.y0);
      const side = rng.next() < sig(gapDiff / KP.aimSoft) ? 1 : -1;
      tgt.ty = goal.yc + side * KP.ooAim * (goal.y1 - goal.y0) / 2; tgt.tz = KP.ooAimZ;
      // Lob nad wysuniętym bramkarzem: szansa sig((głębokość bramkarza x lobMul - chipDep) / chipSoft)
      // x sig((setDist - odstęp bramkarza od piłki) / chipSoft); lob wolniejszy, w ten sam róg pod poprzeczkę. To jest
      // ryzyko zbyt dalekiego wyjścia z kompromisu głębokości (rozdz. plan M4). Przegląd QA Q1 (Dec 8, 2026): sama
      // głębokość (próg 4 m) dawała lob prawie zawsze przy wyjściu zależnym od czasu, więc każdy metr dalej (WYJ) obniżał
      // obrony. Teraz lob także wtedy, gdy bramkarz podszedł do piłki bliżej niż na swój odstęp setDist (przebiegł punkt
      // ustawienia), a głębokość liczona z narażeniem na lob lobMul (WYJ, UST) jak w keeperSpot: lepszy bramkarz
      // wychodzi dalej, bo trudniej go przelobować. Bez nowych liczb; jedna liczba losowa jak poprzednio.
      const depK = (goal.x - kst.x) * goal.dir;
      const gapK = hyp(kst.x - shotFrom.x, kst.y - shotFrom.y);
      chip = rng.next() < sig((depK * kp.lobMul - KP.chipDep) / KP.chipSoft) * sig((kp.setDist - gapK) / KP.chipSoft);
      if (chip) { tgt.ty = goal.yc + side * KP.chipAim * (goal.y1 - goal.y0) / 2; tgt.tz = KP.chipZ; }
    }
    let speed = cfg.shot?.speed ?? (chip ? KP.chipV : mode === 'strzal' ? KP.shotV : KP.ooShotV);
    // Lob z dalszej odległości (bramkarz wychodzi wcześniej, plan docs/plan-bramkarz-wyjscie.md): przy chipV piłka nie
    // doleciałaby górą pod poprzeczkę i planShot dawał wolny strzał po ziemi. Napastnik kopie lob najmniejszą siłą, przy
    // której tor dochodzi na wysokość chipZ (połowienie przedziału chipV-vMax strzału, chipBisN kroków); bez losowania.
    if (chip && cfg.shot?.speed == null && !planShot(shotFrom.x, shotFrom.y, tgt.ty, tgt.tz, speed, goal).reach) {
      let lo = speed; let hi = GL.shot.vMax;
      for (let k = 0; k < KP.chipBisN; k++) { const m = (lo + hi) / 2; if (planShot(shotFrom.x, shotFrom.y, tgt.ty, tgt.tz, m, goal).reach) hi = m; else lo = m; }
      speed = hi;
    }
    // Zamierzony lob przed rozrzutem wykonania (tylko do kontroli w testach, bez wpływu na scenę).
    if (chip) stats.lob = { x: shotFrom.x, y: shotFrom.y, ty: tgt.ty, tz: tgt.tz, speed };
    // Strzał z rozrzutem wykonania, gdy podano strzelca, a w scenach z napastnikiem zawsze (atrybuty domyślnie 10).
    shot = cfg.shooter || mode !== 'strzal'
      ? scatterShot(rng, cfg.shooter ?? { attr: cfg.attacker?.attr ?? {} }, shotFrom.x, shotFrom.y, tgt.ty, tgt.tz, speed, goal, 0)
      : planShot(shotFrom.x, shotFrom.y, tgt.ty, tgt.tz, speed, goal);
    const F = shotFlight(shot, bp);
    stats.depthAtShot = (goal.x - kst.x) * goal.dir;
    stats.gapAtShot = hyp(kst.x - shotFrom.x, kst.y - shotFrom.y);
    stats.chip = chip;
    stats.keeperAtShot = { x: kst.x, y: kst.y, vx: kst.vx, vy: kst.vy };
    const oneOnOne = mode === 'sam-na-sam' ? stats.oneOnOne : mode === 'wolna-pilka' && isOneOnOne(shotFrom.x, shotFrom.y, [], goal);
    rec = resolveShot(kst, kp, F, {
      goal, bp, origin: shotFrom, blockers, weather, spin: cfg.spin ?? 0, stake: cfg.stake ?? 0, oneOnOne,
    }, rng);
    const sLabel = mode === 'strzal' ? (cfg.shooter?.label ?? 'Strzelec') : (cfg.attacker?.label ?? 'Napastnik');
    events.push([r2(tShot), 'strzal', `${sLabel} strzela z ${shot.dist.toFixed(1)} m (${shot.speed.toFixed(1)} m/s)`]);
    // Klatki po strzale.
    const tC = rec.touched ? rec.contact.t : rec.best.t;
    const tDive = rec.tStart;
    const d0 = rec.ks;
    let dEnd = null;
    if (rec.best.m > -Infinity && !rec.leave) {
      const dx = rec.best.x - d0.x; const dy = rec.best.y - d0.y;
      const dd = hyp(dx, dy);
      const lim = Math.min(1, Math.max(0, rec.best.R) / Math.max(dd, GL.eps));
      if (dd > KP.diveMinShow && tC > tDive) {
        dEnd = { x: d0.x + dx * lim, y: d0.y + dy * lim };
        dives.push([r2(tShot + tDive), r2(d0.x), r2(d0.y), r2(dEnd.x), r2(dEnd.y)]);
      }
    }
    const res0 = rec.res0;
    let tEvt;
    if (rec.touched) {
      tEvt = rec.contact.t;
      const extra = rec.outcome === 'rozny' ? ', rzut rożny' : rec.outcome === 'gol' ? ', ale piłka wpada do bramki' : '';
      const typ = rec.save === 'catch' ? 'zlapanie' : rec.save === 'front' || rec.save === 'wide' ? 'odbicie' : rec.save === 'blad' ? 'blad' : 'obrona';
      const what = rec.save === 'blad'
        // Bez przedrostka „Błąd bramkarza”: podgląd dodaje nazwę typu zdarzenia (przegląd QA M4).
        ? (rec.error === 'pod-reka' ? 'Piłka przechodzi pod ręką' : 'Piłka wyślizguje się z rąk')
        : `${kLabel} ${SAVE_TEXT[rec.save]}`;
      events.push([r2(tShot + tEvt), typ, `${what}${extra}`]);
      if (rec.res2 && rec.res2.cross && rec.outcome !== 'odbicie' && rec.outcome !== 'rozny') {
        const typ2 = rec.outcome;
        const txt2 = { gol: 'Gol', slupek: 'Piłka odbija się od słupka', poprzeczka: 'Piłka odbija się od poprzeczki' }[typ2] ?? typ2;
        events.push([r2(tShot + tEvt + rec.res2.t), typ2, txt2]);
      }
    } else {
      tEvt = res0.cross ? res0.t : rec.best.t;
      const txt = {
        gol: res0.wood ? `Gol po ${res0.wood === 'slupek' ? 'słupku' : 'poprzeczce'}` : 'Gol', slupek: 'Strzał w słupek',
        poprzeczka: 'Strzał w poprzeczkę', obok: res0.wood ? 'Piłka odbija się od słupka i wychodzi obok' : 'Strzał obok bramki',
        nad: res0.wood ? 'Piłka odbija się od poprzeczki i wychodzi nad bramką' : 'Strzał nad bramką', krotki: 'Piłka nie dolatuje do bramki',
      };
      if (res0.wood && rec.outcome !== 'slupek' && rec.outcome !== 'poprzeczka') events.push([r2(tShot + tEvt), res0.wood, res0.wood === 'slupek' ? 'Piłka trąca słupek' : 'Piłka trąca poprzeczkę']);
      events.push([r2(tShot + tEvt), rec.outcome === 'krotki' ? 'obrona' : rec.outcome, rec.outcome === 'krotki' ? `${kLabel} zbiera piłkę, która nie doleciała do bramki` : txt[rec.outcome]]);
    }
    if (record) {
      const tEnd = tEvt + (rec.F2 ? KP.postT2 : KP.postT);
      const n = Math.ceil(tEnd / DT - 1e-9);
      let frozen = null, leave = null, prevBall = null;
      for (let i = 1; i <= n; i++) {
        t = r2(tShot + i * DT);
        const rel = i * DT;
        // Bramkarz: przed reakcją sunie dotychczasową prędkością, potem rzut (linia do dEnd), potem leży.
        if (rel <= tDive || !dEnd) {
          if (rel <= tDive) {
            const tk = Math.min(rel, tDive);
            const nx = stats.keeperAtShot.x + stats.keeperAtShot.vx * tk; const ny = stats.keeperAtShot.y + stats.keeperAtShot.vy * tk;
            const v = hyp(stats.keeperAtShot.vx, stats.keeperAtShot.vy);
            kst.x = nx; kst.y = ny; kst.vx = stats.keeperAtShot.vx; kst.vy = stats.keeperAtShot.vy;
            frames.gk.push([t, r2(nx), r2(ny), r2(v), r2(kst.face)]);
          } else {
            stepMotion(kst, null, DT, kp.mv, { face: { x: shotFrom.x, y: shotFrom.y } }, kst);
            pushK();
          }
        } else {
          const f = clamp01((rel - tDive) / Math.max(tC - tDive, GL.eps));
          const e = f * f * (3 - 2 * f);
          const nx = d0.x + (dEnd.x - d0.x) * e; const ny = d0.y + (dEnd.y - d0.y) * e;
          const v = f < 1 ? hyp(nx - kst.x, ny - kst.y) / DT : 0;
          kst.x = nx; kst.y = ny; kst.vx = 0; kst.vy = 0;
          frames.gk.push([t, r2(nx), r2(ny), r2(v), r2(kst.face)]);
        }
        pushShooter(); pushStatic();
        for (const q of runners) stepMotion(q.st, null, DT, q.par, {}, q.st);
        pushRunners();
        // Piłka.
        let b;
        if (frozen) b = frozen;
        else if (rec.touched && rel >= rec.contact.t) {
          if (rec.save === 'catch') b = { x: kst.x, y: kst.y, z: Math.min(rec.contact.z, KP.holdZ) };
          else b = flightAt(rec.F2, rel - rec.contact.t, {});
        } else if (!rec.touched && res0.wood && rel >= res0.t) b = flightAt(rec.F2, rel - res0.t, {});
        else if (!rec.touched && rec.outcome === 'krotki' && rel >= rec.best.t) b = { x: kst.x, y: kst.y, z: KP.holdZ };
        else b = flightAt(F, rel, {});
        if (!frozen && !leave) {
          const beyond = (b.x - goal.x) * goal.dir;
          if (beyond > 0) {
            if (rec.outcome === 'gol') {
              // Gol: piłka zostaje w siatce w punkcie przekroczenia linii (y w świetle bramki, z pod poprzeczką)
              frozen = { x: goal.x + goal.dir * GL.netDepth, y: Math.min(goal.y1, Math.max(goal.y0, b.y)), z: Math.min(Math.max(0, b.z), GL.height) }; b = frozen;
            } else if (beyond > GL.outShow) {
              const v = prevBall ? { vx: (b.x - prevBall.x) / DT, vy: (b.y - prevBall.y) / DT, vz: (b.z - prevBall.z) / DT } : { vx: 0, vy: 0, vz: 0 };
              leave = { t0: rel, x0: b.x, y0: b.y, z0: b.z, ...v };
            }
          }
        }
        if (leave) b = flyOff(leave, rel);
        prevBall = b;
        pushBall(b.x, b.y, b.z);
      }
    }
  }

  const outcome = rec ? rec.outcome : pre?.outcome ?? 'brak';
  const players = [];
  if (record) {
    players.push({ id: 'gk', label: kLabel, frames: frames.gk });
    if (frames.s) players.push({ id: 's', label: cfg.shooter?.label ?? 'Strzelec', frames: frames.s });
    runners.forEach((p, i) => players.push({ id: `a${i}`, label: i < attackers.length ? (p.label ?? 'Napastnik') : (p.label ?? 'Obrońca'), frames: frames[`a${i}`], team: i < attackers.length ? 'att' : 'def' }));
    blockers.forEach((b, i) => players.push({ id: `z${i}`, label: b.label, frames: frames[`z${i}`], team: 'def' }));
  }
  return {
    outcome, onTarget: rec ? rec.onTarget : false, saved: rec ? rec.saved : false, touched: rec ? rec.touched : false,
    save: rec ? rec.save : null, shot, rec, pre, events, players, ball, dives, goal: goalView(goal), stats,
  };
}
