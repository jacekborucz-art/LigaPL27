// Walka taktyk, krok 3a (docs/walka-taktyk.md rozdz. 9): wektor cech taktyki, reguły kontr jako dane (RULES),
// zerowanie efektów głównych. Wszystkie liczby kroku 3a są w tym pliku, każda z opisem; [SZAC] = szacunek do strojenia
// (krok 3b). Wyłączniki TACTIX (wszystkie false = wyniki bit w bit jak przed krokiem 3a, tests/tactix.test.mjs):
//   rules: pełny silnik liczy starcie planów z reguł RULES (etap matchup, wpis tactixRules) zamiast dawnych par
//          w counterBonus (pressing na krótkie podania, szerokość, kontra na wysoką linię i atak, konVsAttack)
//   zero:  zerowanie efektów głównych: koszt stylu (ZERO, wpis tactixZero) i dopasowanie stylu do kadry liczone
//          względem własnego poziomu kadry (technika przy krótkich, gra w powietrzu przy długich podaniach)
//   quick: mecze w tle (quickSim) liczą te same reguły, gdy obie drużyny mają taktykę (dziś kluby AI w tle jej nie mają)
//
// Zasada reguł: przewaga wynika ze starcia cech obu planów i z atrybutów zawodników, którzy plan realizują.
// Reguła r daje drużynie X wobec Y efekt e = s x (fX - f̄) x (gY - ḡ) x A x q, gdzie f i g to kombinacje osi,
// f̄ i ḡ cechy planu domyślnego AI (defaultTraits; decyzja właściciela B1, Nov 30, 2026), A to wykonanie (atrybuty
// wykonawców X wobec atrybutów Y), q skala techniki kadry (SCALE). Wyśrodkowanie na planie domyślnym (nie na średniej
// puli wszystkich planów, poolMean) daje zerowy efekt główny reguły właśnie wobec rywala, jakiego gracz realnie
// spotyka (AI gra planem domyślnym, dopóki krok 4 nie da jej własnego planu): żaden styl nie wygrywa „ze wszystkimi”,
// w tym nie wygrywa systematycznie z samym planem domyślnym. poolMean() dalej liczy tylko poprawkę fNeg/gNeg (słabsza
// strona poniżej planu domyślnego waży mniej) i strażniki balansu w testach.

import { clamp } from '../core/rng.js';
import { formationById, FORMATIONS } from '../data/formations.js';

export const TACTIX = { rules: true, zero: true, quick: true };
export const TACTIX_OFF = Object.freeze({ rules: false, zero: false, quick: false });
export const TACTIX_ON = Object.freeze({ rules: true, zero: true, quick: true });

let onChange = null;
/** Rejestr modyfikatorów podpina tu unieważnienie list i pamięci (bez cyklu importów). */
export const onTactixChange = (fn) => { onChange = fn; };
/** Zmiana wyłączników (testy, porównania A/B). */
export function setTactix(flags) {
  Object.assign(TACTIX, flags);
  onChange?.();
}

// ------------------------------------------------------------ Osie cech (0-1)
export const AXES = ['LIN', 'ZAP', 'PRS', 'KON', 'TEK', 'SZR', 'TMP', 'BEZ', 'FIZ'];
const AX = Object.fromEntries(AXES.map((a, i) => [a, i]));
export const AXIS_LABEL = {
  LIN: 'Wysokość linii obrony', ZAP: 'Zaangażowanie w atak', PRS: 'Pressing', KON: 'Gra z kontry',
  TEK: 'Technika i krótkie podania', SZR: 'Szerokość', TMP: 'Tempo', BEZ: 'Bezpośredniość (długie piłki)', FIZ: 'Fizyczność',
};

/** Punkt wyjścia każdej osi (ustawienia „bez specjalnych efektów”). */
export const TRAIT_BASE = 0.5;

/**
 * Wkład opcji instrukcji drużyny do osi [SZAC] (krok 3a, raport trenera eksperta Nov 27, 2026). Opcja domyślna
 * kontratak „Tak” daje KON 0,7, więc plan domyślny nie stoi w środku osi KON.
 */
export const TRAIT_INSTR = {
  mentality: {
    '-2': { ZAP: -0.4, LIN: -0.1, KON: 0.1 }, '-1': { ZAP: -0.2, LIN: -0.05, KON: 0.05 }, 0: {},
    1: { ZAP: 0.2, LIN: 0.05 }, 2: { ZAP: 0.4, LIN: 0.1, TMP: 0.05 },
  },
  passing: { short: { TEK: 0.35, BEZ: -0.3, TMP: -0.05 }, mixed: {}, long: { TEK: -0.3, BEZ: 0.35, FIZ: 0.05 } },
  pressing: { low: { PRS: -0.3, LIN: -0.05 }, mid: {}, high: { PRS: 0.35, TMP: 0.05, LIN: 0.05 } },
  line: { low: { LIN: -0.3 }, mid: {}, high: { LIN: 0.35 } },
  marking: { zone: {}, man: { FIZ: 0.1, PRS: 0.05 } },
  tempo: { slow: { TMP: -0.3, TEK: 0.05 }, normal: {}, fast: { TMP: 0.35, BEZ: 0.05 } },
  counter: { yes: { KON: 0.2 }, no: { KON: -0.2 } },
  tackling: { soft: { FIZ: -0.25 }, normal: {}, hard: { FIZ: 0.3 } },
  timewasting: { off: {}, on: {} },
};
const INSTR_DEFAULT = { mentality: '0', passing: 'mixed', pressing: 'mid', line: 'mid', marking: 'zone', tempo: 'normal', counter: 'yes', tackling: 'normal', timewasting: 'off' };

/**
 * Wkład ustawienia (sloty zawodników z pola: x 0-100 szerokość, y 0-100 długość, jak src/data/formations.js) [SZAC].
 * Liczony z geometrii slotów, nie z nazwy formacji: formacja z listy to tylko gotowy zestaw slotów, więc przyszłe
 * własne ustawienia gracza (dowolne miejsca na boisku) dają cechy tym samym wzorem. Cechy kształtu (shapeOf):
 *   width:  średnia odległość od środka szerokości |x - 50| ważona wysokością (y / 50): szerokość ataku
 *   meanY:  środek ciężkości drużyny (średnie y): zaangażowanie w atak i gra z kontry (głęboki blok)
 *   lineY:  wysokość linii obrony (średnie y najniżej stojących zawodników, do 10 pkt nad najniższym)
 *   front:  wysokość trzech najwyżej stojących (pierwsza linia pressingu)
 *   center: liczba zawodników w środku pola (|x - 50| < 22, y 35-70): gra krótka, kombinacyjna
 * Wkład osi = (cecha - cecha ustawienia odniesienia) x k; odniesienie to 4-2-3-1 (ustawienie domyślne), więc plan
 * domyślny ma wszystkie osie kształtu w punkcie wyjścia 0,5. Przykłady: romb SZR 0,23, 3-4-3 0,84, niski blok 4-4-2
 * ZAP 0,30, LIN 0,42, PRS 0,40.
 */
export const TRAIT_SHAPE = {
  ref: '4231',
  k: { width: { SZR: 0.07 }, meanY: { ZAP: 0.02, KON: -0.01 }, lineY: { LIN: 0.015 }, front: { PRS: 0.007 }, center: { TEK: 0.025 } },
  center: { dx: 22, y0: 35, y1: 70 }, line: 10,
};
/** Cechy kształtu ustawienia z listy slotów (bramkarz i puste sloty pominięte). */
export function shapeOf(slots) {
  const s = (slots ?? []).filter((x) => x && x.pos !== 'BR' && Number.isFinite(x.x) && Number.isFinite(x.y));
  if (!s.length) return null;
  let sw = 0; let ww = 0; let my = 0; let center = 0;
  const C = TRAIT_SHAPE.center;
  for (const x of s) {
    const w = Math.max(0.05, x.y / 50); sw += w; ww += w * Math.abs(x.x - 50); my += x.y;
    if (Math.abs(x.x - 50) < C.dx && x.y >= C.y0 && x.y <= C.y1) center++;
  }
  const ys = s.map((x) => x.y).sort((p, q) => p - q);
  const back = ys.filter((y) => y <= ys[0] + TRAIT_SHAPE.line);
  const top = ys.slice(-3);
  return {
    width: ww / sw, meanY: my / s.length, lineY: back.reduce((a, y) => a + y, 0) / back.length,
    front: top.reduce((a, y) => a + y, 0) / top.length, center: center * 10 / s.length,
  };
}
let SHAPE_REF = null;
const shapeRef = () => (SHAPE_REF ??= shapeOf(formationById(TRAIT_SHAPE.ref).slots));
/** Dodaje do wektora v wkład kształtu ustawienia (slots), względem ustawienia odniesienia, z wagą k. */
function addShape(v, slots, k = 1) {
  const g = shapeOf(slots); const r = shapeRef();
  if (!g) return;
  for (const [f, d] of Object.entries(TRAIT_SHAPE.k)) for (const a in d) v[AX[a]] += k * d[a] * (g[f] - r[f]);
}

/**
 * Instrukcje indywidualne: przesunięcie osi na zawodnika i poziom (różnica od poziomu drużyny przy instrukcjach
 * powiązanych z instrukcją drużyny), ok. 1/10 zmiany instrukcji całej drużyny [SZAC].
 */
export const TRAIT_PI = {
  pass: { team: 'passing', levels: { short: -1, mixed: 0, long: 1 }, d: { TEK: -0.035, BEZ: 0.03 } },
  press: { team: 'pressing', levels: { low: -1, mid: 0, high: 1 }, d: { PRS: 0.035 } },
  tackle: { team: 'tackling', levels: { soft: -1, normal: 0, hard: 1 }, d: { FIZ: 0.03 } },
  run: { d: { ZAP: 0.02 } }, lat: { d: { SZR: 0.02 } }, cross: { d: { SZR: 0.01, BEZ: 0.01 } }, dribble: { d: { TEK: 0.01 } },
};

const addTo = (v, d, k = 1) => { for (const a in d) v[AX[a]] += k * d[a]; };
const traitCache = new WeakMap();
/**
 * Wektor cech planu (Float64Array w kolejności AXES, wartości 0-1) z ustawień taktyki: sloty ustawienia (tactics.slots
 * albo sloty formacji), instrukcje drużyny, instrukcje indywidualne i strzałki ruchu. Dane, bez zależności od silnika
 * i bez nazw taktyk; pamięć na obiekt taktyki.
 */
export function tacticTraits(tactics) {
  if (tactics && typeof tactics === 'object' && traitCache.has(tactics)) return traitCache.get(tactics);
  const v = new Float64Array(AXES.length).fill(TRAIT_BASE);
  // Ustawienie: własne sloty taktyki (przyszłe własne taktyki: tactics.slots) albo gotowy zestaw slotów formacji
  addShape(v, tactics?.slots ?? formationById(tactics?.formation ?? '4231')?.slots);
  const ins = tactics?.instructions ?? {};
  for (const [id, opts] of Object.entries(TRAIT_INSTR)) addTo(v, opts[ins[id] ?? INSTR_DEFAULT[id]] ?? {});
  for (const o of Object.values(tactics?.playerInstr ?? {})) {
    for (const [k, lv] of Object.entries(o ?? {})) {
      const t = TRAIT_PI[k];
      if (!t || typeof lv !== 'number') continue;
      const tl = t.team ? t.levels[ins[t.team] ?? INSTR_DEFAULT[t.team]] ?? 0 : 0;
      if (lv !== tl) addTo(v, t.d, lv - tl);
    }
  }
  for (let i = 0; i < v.length; i++) v[i] = clamp(v[i], 0, 1);
  if (tactics && typeof tactics === 'object') traitCache.set(tactics, v);
  return v;
}
/** Wektor cech jako obiekt { LIN: 0.5, ... } (raporty, testy). */
export const traitsObject = (v) => Object.fromEntries(AXES.map((a, i) => [a, Math.round(v[i] * 1000) / 1000]));

// ------------------------------------------------------------ Style (pula odniesienia i pomiar macierzy)
/** Style do pomiaru macierzy (tools/tactix-matrix.mjs); krok 4 (plan AI) może z nich brać kandydatów. */
export const STYLES = {
  BAZ: { label: 'Bez przechyłu (ustawienia domyślne)', formation: '4231', instr: {} },
  POS: { label: 'Posiadanie (krótkie podania, wolne tempo)', formation: '433', instr: { passing: 'short', tempo: 'slow', counter: 'no' } },
  PRS: { label: 'Wysoki pressing i wysoka linia', formation: '433', instr: { pressing: 'high', line: 'high', tempo: 'fast' } },
  NIS: { label: 'Niski blok i kontra', formation: '442def', instr: { line: 'low', pressing: 'low', mentality: '-1' } },
  DLU: { label: 'Długa piłka', formation: '442', instr: { passing: 'long', tempo: 'fast' } },
  SKR: { label: 'Skrzydła i dośrodkowania', formation: '442off', instr: {} },
  OFE: { label: 'Wszystko do ataku', formation: '4231', instr: { mentality: '2', line: 'high' } },
  TWA: { label: 'Twarda gra i krycie indywidualne', formation: '4141', instr: { tackling: 'hard', marking: 'man' } },
};
/**
 * Pula wszystkich planów: każda kombinacja opcji instrukcji drużyny i każde gotowe ustawienie jednakowo prawdopodobne
 * (bez instrukcji indywidualnych; 58 320 planów). Punkt odniesienia reguł: względem średnich tej puli reguły są
 * wyśrodkowane, więc żaden plan nie ma przewagi „nad wszystkimi”. Zwraca wywołanie fn(wektor) dla każdego planu.
 */
export function forEachPoolPlan(fn) {
  const shapes = FORMATIONS.map((f) => { const v = new Float64Array(AXES.length); addShape(v, f.slots); return v; });
  const lists = Object.values(TRAIT_INSTR).map((opts) => Object.values(opts).map((d) => { const v = new Float64Array(AXES.length); addTo(v, d); return v; }));
  const acc = new Float64Array(AXES.length); const out = new Float64Array(AXES.length);
  const rec = (i) => {
    if (i === lists.length) {
      for (const sh of shapes) { for (let a = 0; a < out.length; a++) out[a] = clamp(TRAIT_BASE + acc[a] + sh[a], 0, 1); fn(out); }
      return;
    }
    for (const v of lists[i]) { for (let a = 0; a < acc.length; a++) acc[a] += v[a]; rec(i + 1); for (let a = 0; a < acc.length; a++) acc[a] -= v[a]; }
  };
  rec(0);
}
/** Średni wektor cech w puli wszystkich planów (poprawka fNeg/gNeg i strażniki balansu, nie punkt odniesienia reguł: rozdz. 9.11). */
export function poolMean() {
  const v = new Float64Array(AXES.length); let n = 0;
  forEachPoolPlan((t) => { for (let a = 0; a < v.length; a++) v[a] += t[a]; n++; });
  for (let a = 0; a < v.length; a++) v[a] /= n;
  return v;
}
let DEFAULT_TRAITS = null;
/**
 * Wektor cech planu domyślnego AI (4-2-3-1, instrukcje domyślne: wszystkie osie 0,5 poza KON 0,7). Punkt odniesienia
 * reguł (decyzja właściciela B1, Nov 30, 2026, docs/walka-taktyk.md rozdz. 9.11): AI gra tym planem, dopóki krok 4
 * nie da jej własnego, więc reguły mają zerowy efekt główny właśnie wobec niego, nie wobec średniej całej puli planów.
 */
export function defaultTraits() { return DEFAULT_TRAITS ??= tacticTraits(); }

// ------------------------------------------------------------ Reguły kontr (RULES)
// Grupy wykonawców (sloty w pełnym silniku; w meczach w tle grupy z wyboru jedenastki): att napastnicy i skrzydłowi,
// mid środek pola, def obrona z defensywnym pomocnikiem, team wszyscy z pola.
export const GROUPS = {
  att: { pos: ['NAP', 'SN', 'BP', 'OP'], quick: ['ATT'] },
  mid: { pos: ['DP', 'ŚP', 'OP', 'BP'], quick: ['MID'] },
  def: { pos: ['ŚO', 'BO', 'WB', 'DP'], quick: ['DEF'] },
  team: { pos: ['ŚO', 'BO', 'WB', 'DP', 'ŚP', 'OP', 'BP', 'SN', 'NAP'], quick: ['DEF', 'MID', 'ATT'] },
};

/**
 * Reguły [SZAC]. Pola: x i y: osie (waga) planu drużyny korzystającej (X) i rywala (Y); s: siła; brk: gdzie efekt
 * zmienia przełamanie akcji (logit): X: akcje drużyny X (rodzaj: waga), Y: akcje rywala (ujemna waga: rywal przełamuje
 * rzadziej); mix: zmiana udziału rodzajów akcji (mnożnik e^(waga x efekt), np. więcej kontr); ex i ey: wykonawcy
 * [grupa, atrybuty] po stronie X i Y; c0: typowa różnica atrybutów wykonawców w lidze (pomiar na kadrach świata gry,
 * Nov 29, 2026), względem której liczy się wykonanie. Ujemny efekt (np. pressing na drużynę grającą długą piłką)
 * działa na korzyść Y: wtedy liczy się wykonanie i skala techniki Y. fNeg, gNeg: waga czynnika poniżej średniej puli
 * (1 = jak powyżej; mniej: np. niski pressing tylko trochę ułatwia rozegranie, bo zwykle idzie z niskim blokiem).
 */
export const RULES = [
  {
    id: 'pressBuild', label: 'Wysoki pressing na rozegranie krótkimi podaniami',
    why: 'Pressing odbiera piłkę przy rozegraniu od tyłu, gdy rywal gra krótko; długą piłkę pressing przepuszcza.',
    x: { PRS: 1 }, y: { TEK: 1, BEZ: -0.5 }, fNeg: 0, gNeg: 1, s: 4.0,
    brk: { X: { KON: 0.5 }, Y: { POZ: -1, SKR: -0.4 } }, mix: { X: { KON: 0.5 } },
    ex: ['mid', ['PRA', 'WYT', 'SZY']], ey: ['def', ['TEC', 'POD', 'OPA']], c0: -0.25,
  },
  {
    id: 'lineRun', label: 'Wysoka linia a szybcy napastnicy i długie podania za plecy',
    why: 'Wysoko ustawiona obrona zostawia miejsce za plecami; długie podanie i szybki napastnik je wykorzystują.',
    x: { BEZ: 0.5, KON: 0.5 }, y: { LIN: 1 }, fNeg: 0.2, gNeg: 0.5, s: 4.0,
    brk: { X: { KON: 1, POZ: 0.3 } }, mix: { X: { KON: 0.5 } },
    ex: ['att', ['SZY', 'RUC']], ey: ['def', ['SZY', 'UST']], c0: 0.4,
  },
  {
    id: 'crossBlock', label: 'Niska linia a dośrodkowania i stałe fragmenty',
    why: 'Niski blok oddaje boki i stałe fragmenty; szeroka gra z dośrodkowaniami szuka głów w polu karnym.',
    x: { SZR: 1 }, y: { LIN: -1 }, fNeg: 0.3, gNeg: 0.3, s: 4.0,
    brk: { X: { SKR: 1, POZ: 1 } }, mix: { X: { SKR: 0.3 } },
    ex: ['att', ['GLO', 'SKO', 'DOS']], ey: ['def', ['GLO', 'SKO']], c0: -0.45,
  },
  {
    id: 'counterCommit', label: 'Kontra na drużynę, która atakuje wieloma zawodnikami',
    why: 'Rywal z wieloma ludźmi przed piłką odsłania się po stracie; szybka kontra trafia w puste miejsca.',
    x: { KON: 1 }, y: { ZAP: 1 }, fNeg: 0.2, gNeg: 0.3, s: 4.0,
    brk: { X: { KON: 1 } }, mix: { X: { KON: 0.7 } },
    ex: ['att', ['SZY', 'DEC']], ey: ['def', ['SZY', 'UST']], c0: -0.27,
  },
  {
    id: 'blockPossession', label: 'Niski, zwarty blok na posiadanie bez przyspieszenia',
    why: 'Zwarty blok zamyka środek; wolne posiadanie bez kreatywnych zawodników nie znajduje miejsca.',
    x: { LIN: -0.5, ZAP: -0.5 }, y: { TEK: 1, TMP: -0.5 }, fNeg: 0.3, gNeg: 0.3, s: 4.0,
    brk: { Y: { POZ: -1 } }, mix: { Y: { DYS: 0.5 } },
    ex: ['def', ['UST', 'ODB', 'DEC']], ey: ['mid', ['WIZ', 'TEC', 'DRY']], c0: 1.3,
  },
  {
    id: 'physTech', label: 'Fizyczna, twarda gra na drużynę techniczną',
    why: 'Twardy odbiór i walka wybijają z rytmu drużynę, która chce rozgrywać; przy słabym sędziowaniu i silnych rywalach działa odwrotnie.',
    x: { FIZ: 1 }, y: { TEK: 1 }, fNeg: 0.3, gNeg: 0.5, s: 4.0,
    brk: { Y: { POZ: -1, SKR: -0.3 } },
    ex: ['team', ['SIL', 'AGR', 'ODB']], ey: ['team', ['TEC', 'DRY', 'OPA']], c0: -0.16,
  },
  {
    id: 'tempoPress', label: 'Szybkie tempo na pressing bez kondycji',
    why: 'Szybka gra przeciw drużynie, która pressuje wysoko, zmusza ją do ciągłego biegania i otwiera przestrzeń.',
    x: { TMP: 1 }, y: { PRS: 1 }, fNeg: 0, gNeg: 0.3, s: 4.0,
    brk: { X: { POZ: 0.7, KON: 0.5 } },
    ex: ['team', ['WYT', 'SZY']], ey: ['team', ['WYT', 'PRA']], c0: 0.1,
  },
];

/** Wykonanie A (atrybuty wykonawców): 1 + k x (różnica - c0), w granicach [min, max] [SZAC]. */
export const EXEC = { k: 0.12, min: 0.5, max: 1.5 };
/**
 * Skala techniki kadry (decyzja właściciela Nov 27, 2026): siła planu rośnie z techniką i myśleniem taktycznym kadry
 * (średnia TEC, POD, DEC zawodników z pola). Punkty [średnia, skala] ułożone na średnich lig świata gry (Nov 29, 2026):
 * IV liga ok. 7,7 -> 0,8; III liga 8,7 -> 0,85; 2 Liga 9,7 -> 0,9; 1 Liga 11,2 -> 1,0; Ekstraklasa 13,0 -> 1,0.
 */
export const SCALE = [[7.7, 0.8], [8.7, 0.85], [9.7, 0.9], [11.2, 1.0]];
/** Granice sumy reguł na jeden rodzaj akcji: przełamanie (logit) i udział rodzaju (logarytm mnożnika) [SZAC]. */
export const RULE_CAP = 1.2;
export const MIX_CAP = 0.7;
/** Rodzaje akcji (jak K.typeW) i ich udział w meczu w tle (średnie wagi pełnego silnika). */
export const TYPES = ['POZ', 'SKR', 'KON', 'DYS'];
export const QUICK = {
  // Wartość jednostki przełamania (brk) i udziału (mix) rodzaju akcji w pkt/mecz różnicy, pomiar pełnego silnika
  // (Nov 29, 2026, BAZ z BAZ, Widzew, 4000 meczów na pomiar): przełamanie POZ 0,27, SKR 0,05, KON 0,13, DYS 0,02
  brk: { POZ: 0.27, SKR: 0.05, KON: 0.13, DYS: 0.02 },
  // Udział rodzaju (logarytm mnożnika wagi): KON +0,5 -> +0,09, SKR -0,04, DYS -0,05 (POZ szacunek z reszty)
  mix: { POZ: 0.05, SKR: -0.07, KON: 0.18, DYS: -0.1 },
  // Przeliczenie pkt/mecz różnicy na logarytm mnożnika średniej goli meczu w tle [SZAC, krok 3b]
  k: 1.2,
};

export function scaleOf(tq) {
  if (!(tq > 0)) return 1;
  const S = SCALE;
  if (tq <= S[0][0]) return S[0][1];
  for (let i = 1; i < S.length; i++) if (tq <= S[i][0]) return S[i - 1][1] + (S[i][1] - S[i - 1][1]) * (tq - S[i - 1][0]) / (S[i][0] - S[i - 1][0]);
  return S[S.length - 1][1];
}

// Kompilacja reguł: wektory wag osi, średnie w puli wszystkich planów (poolMean), wykonawcy (indeksy w tablicy średnich atrybutów strony)
const SPECS = []; // [grupa, atrybuty]
const specIdx = (sp) => {
  const key = `${sp[0]}:${sp[1].join(',')}`;
  let i = SPECS.findIndex((s) => s.key === key);
  if (i < 0) { i = SPECS.length; SPECS.push({ key, group: sp[0], attrs: sp[1] }); }
  return i;
};
const vecOf = (w) => { const v = new Float64Array(AXES.length); for (const a in w) v[AX[a]] = w[a]; return v; };
const dot = (w, t) => { let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * t[i]; return s; };
/** Czynnik reguły względem planu domyślnego (B1): poniżej planu domyślnego z wagą neg (np. 0,3: niski pressing prawie nie pomaga rywalowi). */
const side = (d, neg) => (d < 0 ? d * neg : d);
let RC = null;
/** Reguły skompilowane (po zmianie RULES albo danych cech: recompileRules()). */
export function recompileRules() {
  const dt = defaultTraits();
  RC = RULES.map((r) => {
    const wx = vecOf(r.x); const wy = vecOf(r.y);
    const fm = dot(wx, dt); const gm = dot(wy, dt);
    const lane = (o) => Float64Array.from(TYPES, (t) => o?.[t] ?? 0);
    return {
      id: r.id, s: r.s, wx, wy, fm, gm, fNeg: r.fNeg ?? 1, gNeg: r.gNeg ?? 1, fOff: 0, gOff: 0,
      lx: lane(r.brk?.X), ly: lane(r.brk?.Y), mx: lane(r.mix?.X), my: lane(r.mix?.Y),
      ex: specIdx(r.ex), ey: specIdx(r.ey), c0: r.c0 ?? 0,
    };
  });
  // Słabsza strona poniżej planu domyślnego (fNeg, gNeg) przesuwa średnią czynnika: poprawka liczona jako średnia
  // w puli wszystkich planów (poolMean), żeby pozostać trafna dla przeciętnego przeciwnika, nie tylko dla planu domyślnego
  if (RC.some((r) => r.fNeg !== 1 || r.gNeg !== 1)) {
    const sf = new Float64Array(RC.length); const sg = new Float64Array(RC.length); let n = 0;
    forEachPoolPlan((t) => { RC.forEach((r, i) => { sf[i] += side(dot(r.wx, t) - r.fm, r.fNeg); sg[i] += side(dot(r.wy, t) - r.gm, r.gNeg); }); n++; });
    RC.forEach((r, i) => { r.fOff = sf[i] / n; r.gOff = sg[i] / n; });
  }
  return RC;
}
recompileRules();
export const compiledRules = () => RC;
export const ruleSpecs = () => SPECS;

/**
 * Efekt reguły r dla X wobec Y (strony: { tx: cechy, q: skala techniki, am: średnie atrybutów wykonawców }).
 * Dodatni: korzysta X, ujemny: korzysta Y (wtedy liczy się wykonanie i skala techniki Y).
 */
export function ruleEffect(r, X, Y) {
  const raw = r.s * (side(dot(r.wx, X.tx) - r.fm, r.fNeg) - r.fOff) * (side(dot(r.wy, Y.tx) - r.gm, r.gNeg) - r.gOff);
  if (raw === 0) return 0;
  const sg = raw > 0 ? 1 : -1;
  const A = clamp(1 + EXEC.k * sg * (X.am[r.ex] - Y.am[r.ey] - r.c0), EXEC.min, EXEC.max);
  return raw * A * (sg > 0 ? X.q : Y.q);
}

/**
 * Efekty reguł dla akcji drużyny A atakującej D: przełamanie (logit) i udział rodzaju (logarytm mnożnika) dla każdego
 * rodzaju akcji (TYPES), suma reguł z obu kierunków (A jako X: tory X; D jako X: tory Y), w granicach RULE_CAP i MIX_CAP.
 * Wynik w obiekcie out { brk: Float64Array, mix: Float64Array, parts?: { id: efekt } }.
 */
export function rulesFor(A, D, out) {
  out.brk.fill(0); out.mix.fill(0);
  for (let k = 0; k < RC.length; k++) {
    const r = RC[k];
    const ad = ruleEffect(r, A, D); const da = ruleEffect(r, D, A);
    if (out.parts) out.parts[r.id] = [ad, da];
    for (let i = 0; i < TYPES.length; i++) {
      out.brk[i] += r.lx[i] * ad + r.ly[i] * da;
      out.mix[i] += r.mx[i] * ad + r.my[i] * da;
    }
  }
  for (let i = 0; i < TYPES.length; i++) { out.brk[i] = clamp(out.brk[i], -RULE_CAP, RULE_CAP); out.mix[i] = clamp(out.mix[i], -MIX_CAP, MIX_CAP); }
  return out;
}
export const newRuleOut = (parts = false) => ({ brk: new Float64Array(TYPES.length), mix: new Float64Array(TYPES.length), parts: parts ? {} : null });

// Wartości zawodnika dla wykonawców (średnia atrybutów każdej specyfikacji SPECS), technika (TEC, POD, DEC) i ovr.
// W pełnym silniku stałe w meczu: pamięć na zawodniku meczowym (x.txv, nowy obiekt w każdym meczu, więc trening
// i rozwój między meczami nie zostają w pamięci); w meczu w tle liczone na bieżąco.
function playerVals(p, holder = null) {
  let v = holder?.txv;
  if (!v) {
    v = new Float64Array(SPECS.length + 2);
    const a = (k) => p.attr?.[k] ?? p.ovr ?? 10;
    SPECS.forEach((sp, i) => { let t = 0; for (const k of sp.attrs) t += a(k); v[i] = t / sp.attrs.length; });
    v[SPECS.length] = (a('TEC') + a('POD') + a('DEC')) / 3;
    v[SPECS.length + 1] = p.ovr ?? 10;
    if (holder) holder.txv = v;
  }
  return v;
}
/**
 * Średnie wykonawców (am), skala techniki (q) i średnia ovr z pola dla listy zawodników ps z grupami gs
 * (inGroup(grupa specyfikacji, grupa zawodnika)); brak wykonawców w grupie: cała drużyna.
 */
function fillSide(c, ps, gs, n, inGroup, hs = null) {
  const S = SPECS.length;
  let tech = 0; let ovr = 0;
  const vals = c.vals ?? (c.vals = []);
  for (let j = 0; j < n; j++) { const v = vals[j] = playerVals(ps[j], hs ? hs[j] : null); tech += v[S]; ovr += v[S + 1]; }
  for (let i = 0; i < S; i++) {
    const g = SPECS[i].group;
    let s = 0; let k = 0; let s0 = 0;
    for (let j = 0; j < n; j++) { const v = vals[j][i]; s0 += v; if (inGroup(g, gs[j])) { s += v; k++; } }
    c.am[i] = k ? s / k : n ? s0 / n : 10;
  }
  c.q = n ? scaleOf(tech / n) : 1;
  c.ovr = n ? ovr / n : 10;
}
const POS_SETS = Object.fromEntries(Object.entries(GROUPS).map(([g, d]) => [g, new Set(d.pos)]));
const QUICK_SETS = Object.fromEntries(Object.entries(GROUPS).map(([g, d]) => [g, new Set(d.quick)]));
const inPos = (g, pos) => POS_SETS[g].has(pos);
const inQuick = (g, grp) => QUICK_SETS[g].has(grp);

// ------------------------------------------------------------ Zerowanie efektów głównych (ZERO)
/**
 * Koszt stylu [pomiar macierzy]: logarytm mnożnika liczby akcji za opcję instrukcji albo formację, po połowie: własne akcje
 * x e^(z/2), akcje rywala x e^(-z/2) (match/core.js phaseAction), więc suma goli w meczu prawie się nie zmienia. Wyrównuje efekty główne mechaniki instrukcji i formacji (posiadanie, liczba ludzi w środku,
 * rodzaje akcji), żeby plan sam w sobie nie dawał przewagi nad każdym rywalem: np. krótkie podania dają więcej posiadania,
 * ale wolniej tworzą sytuacje. Liczby z regresji na losowych planach (docs/walka-taktyk.md rozdz. 9).
 */
export const ZERO = {
  // Opcje instrukcji drużyny (opcja domyślna 0). Pomiar Nov 29, 2026: 68 losowych planów, 1126 par po 300 meczów
  // (Widzew, Lech, Arka), efekt opcji b (pkt/mecz różnicy) -> z = -b / 1,71 (czułość: z 0,15 daje +0,256 pkt/mecz)
  instr: {
    'mentality.-2': 0.121, 'mentality.-1': 0.068, 'mentality.1': -0.074, 'mentality.2': -0.041,
    'passing.short': -0.185, 'passing.long': 0.125,
    'pressing.low': 0.045, 'pressing.high': -0.108,
    'line.low': -0.029, 'line.high': -0.009,
    'marking.man': 0.037,
    'tempo.slow': 0.012, 'tempo.fast': 0.054,
    'counter.no': 0.001,
    'tackling.soft': 0.014, 'tackling.hard': 0.018,
  },
  // Gotowe ustawienia z listy (4-2-3-1 domyślne = 0). Koszt wyrównuje ręcznie ustawione parametry silnika formacji
  // (rodzaje akcji, efekty fx, podatność na kontry, liczba ludzi w środku). Własne ustawienie gracza (tactics.slots,
  // przyszłość) dostaje koszt z parametrów silnika, które trzeba będzie wyliczyć ze slotów: do tego czasu 0 (rozdz. 9).
  formation: {
    442: 0.062, '442def': -0.07, '442off': 0.157, 433: -0.133, 4141: -0.065, '442d': -0.332,
    352: -0.038, 343: 0.136, 532: -0.129, 541: 0.045, 4321: -0.386,
  },
};
const zeroCache = new WeakMap();
/** Koszt stylu taktyki (suma wpisów ZERO dla opcji i formacji). */
export function zeroOf(tactics) {
  if (tactics && typeof tactics === 'object' && zeroCache.has(tactics)) return zeroCache.get(tactics);
  let z = tactics?.slots ? 0 : ZERO.formation[tactics?.formation] ?? 0;
  const ins = tactics?.instructions ?? {};
  for (const id of Object.keys(TRAIT_INSTR)) z += ZERO.instr[`${id}.${ins[id] ?? INSTR_DEFAULT[id]}`] ?? 0;
  if (tactics && typeof tactics === 'object') zeroCache.set(tactics, z);
  return z;
}
/**
 * Dopasowanie stylu do kadry liczone względem własnego poziomu (TACTIX.zero): technika przy krótkich podaniach
 * i gra w powietrzu przy długich porównane ze średnią ovr kadry, minus typowa różnica w lidze (FIT.tec, FIT.aer:
 * średnia TEC - ovr i (GLO + SIL) / 2 - ovr zawodników z pola, kadry świata gry). Dawniej: TEC - 11 i (GLO + SIL) / 2 - 11,
 * więc lepsza kadra zyskiwała na krótkich podaniach wobec każdego rywala.
 */
export const FIT = { tec: 0.8, aer: 0.15 };

// ------------------------------------------------------------ Strona starcia w pełnym silniku i w meczach w tle
/**
 * Strona pełnego silnika (drużyna T): cechy planu w tej minucie (przejście między taktykami jak parametry, T.tac),
 * skala techniki, średnie atrybutów wykonawców, koszt stylu, średnia ovr z pola. Pamięć na stan drużyny (T.zv).
 */
export function teamSide(T) {
  let c = T.txs;
  if (!c) {
    c = T.txs = { zv: -1, tac: null, from: null, to: null, zFrom: 0, zTo: 0, tx: new Float64Array(AXES.length), z: 0, q: 1, am: new Float64Array(SPECS.length), ovr: 10, xs: [], ps: [], gs: [], n: -1 };
  }
  if (c.zv === T.zv) return c;
  c.zv = T.zv;
  if (c.tac !== T.tactics) {
    const to = tacticTraits(T.tactics); const zTo = zeroOf(T.tactics);
    if (c.tac) { c.from = Float64Array.from(c.tx); c.zFrom = c.z; } else { c.from = to; c.zFrom = zTo; }
    c.to = to; c.zTo = zTo; c.tac = T.tactics;
  }
  const M = T.mctx?.M;
  const w = T.tac?.adapt && M ? Math.min(1, (M.minute - T.tac.t0) / T.tac.adapt) : 1;
  for (let i = 0; i < c.tx.length; i++) c.tx[i] = c.from[i] + (c.to[i] - c.from[i]) * w;
  c.z = c.zFrom + (c.zTo - c.zFrom) * w;
  // Wykonawcy liczeni od nowa tylko po zmianie składu albo miejsc (zmiana, czerwona kartka, przestawienie)
  const xs = T.mctx?.xs ?? [];
  let n = 0; let same = true;
  for (const x of xs) {
    if (!x.slot || x.slot.pos === 'BR') continue;
    if (c.xs[n] !== x || c.gs[n] !== x.slot.pos) { same = false; c.xs[n] = x; c.ps[n] = x.p; c.gs[n] = x.slot.pos; }
    n++;
  }
  if (!same || n !== c.n) { c.n = n; c.xs.length = n; c.ps.length = n; c.gs.length = n; fillSide(c, c.ps, c.gs, n, inPos, c.xs); }
  return c;
}

/** Strona meczu w tle: jedenastka z teamRating (xi: [{ player, group }]) i taktyka drużyny. */
export function quickSide(R, tactics) {
  const xi = R.xi.filter((x) => x.group !== 'GK');
  const c = { tx: tacticTraits(tactics), q: 1, am: new Float64Array(SPECS.length), ovr: 10 };
  fillSide(c, xi.map((x) => x.player), xi.map((x) => x.group), xi.length, inQuick);
  return c;
}

const QO = newRuleOut();
/** Wartość efektów reguł dla akcji jednej drużyny w pkt/mecz różnicy (QUICK.brk, QUICK.mix). */
function edgeValue(o) {
  let e = 0;
  TYPES.forEach((t, i) => { e += QUICK.brk[t] * o.brk[i] + QUICK.mix[t] * o.mix[i]; });
  return e;
}
/**
 * Przewaga planów w meczu w tle: dla każdej drużyny wartość reguł na jej akcjach (te same reguły i granice co pełny
 * silnik, wartość z pomiaru pełnego silnika QUICK), przeliczona na mnożnik średniej goli e^(QUICK.k x wartość / 2).
 * Zwraca [mnożnik gospodarza, mnożnik gościa].
 */
export function quickEdge(H, A) {
  const eH = edgeValue(rulesFor(H, A, QO));
  const eA = edgeValue(rulesFor(A, H, QO));
  return [Math.exp(QUICK.k * eH / 2), Math.exp(QUICK.k * eA / 2)];
}
