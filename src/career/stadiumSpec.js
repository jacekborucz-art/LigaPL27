// Wygląd stadionu klubu wyliczany z danych gry (poziom, pojemność, budowa w toku): jedno źródło dla podglądu 3D
// (src/ui/stadiumLink.js, tools/stadion) i panelu Infrastruktura. Projekt, progi i ceny: docs/stadion-integracja.md.
//
// Zasady: poziom stadionu daje standard elementów (dach, światło, tablica, loże), pojemność daje wielkość trybun.
// Moduł tylko czyta stan gry: niczego nie tworzy w game.infra i nie księguje. Bez wpływu na wyniki i przychody
// (standard jest już w mnożniku M poziomu, infrastructure.js). Te same reguły dla klubu gracza i klubów AI.
// Zakupione zmiany: opcjonalne pole game.infra.clubs[id].look = { [element]: wariant }; brak pola = standard poziomu.
// Wszystkie progi, udziały i mnożniki [SZAC].

import { clamp, hashString } from '../core/rng.js';
import { clubById } from '../data/clubs_pl.js';
import { clubFinanceData } from '../data/finanse_klubow.js';
import { LOGO_NAMES } from '../ui/sponsorLogos.js'; // pula firm z logo, ta sama co FIRMS (pilnuje test)
import { LEVELS, MAX_LEVEL, INFRA, startLevels, stadiumMul, refusalBlock } from './infrastructure.js';

const M = 1e6;
/** Od tego poziomu stadion jest profesjonalny: słabe warianty (pole max poniżej) są niedostępne. */
export const PRO_LEVEL = 6;
export const SIDES = ['main', 'opp', 'end1', 'end2'];

// ------------------------------------------------------------ Pojemność -> trybuny
// Miejsca w modelu 3D zmierzone w tools/stadion (Dec 26, 2026): trybuna prosta wg poziomu 0-5 i jeden narożnik.
export const SEATS_3D = {
  side: [0, 1624, 2436, 3451, 4263, 6090],
  end: [0, 1088, 1632, 2312, 2856, 4080],
  corner: [0, 128, 254, 480, 651, 1218],
  vip: 370, // loże zajmują miejsca na trybunie głównej
};
// Drabina układów [główna, naprzeciwko, za bramką A, za bramką B, narożniki 0/1]: każdy krok tylko dodaje miejsca,
// więc rozbudowa trybun nigdy nie zmniejsza żadnej trybuny.
const LADDER = [
  [1, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 1, 0, 0, 0], [2, 1, 1, 0, 0], [2, 1, 1, 1, 0], [2, 2, 1, 1, 0],
  [3, 2, 1, 1, 0], [3, 2, 2, 1, 0], [3, 2, 2, 2, 0], [3, 3, 2, 2, 0], [4, 3, 2, 2, 0], [4, 3, 3, 2, 0],
  [4, 3, 3, 3, 0], [4, 4, 3, 3, 0], [4, 4, 4, 3, 0], [4, 4, 4, 4, 0], [4, 4, 4, 4, 1], [5, 4, 4, 4, 1],
  [5, 5, 4, 4, 1], [5, 5, 5, 4, 1], [5, 5, 5, 5, 1],
];
// Od PRO_LEVEL trybuna główna ma co najmniej poziom 3 (18 rzędów): niżej loże się nie mieszczą
const LADDER_PRO = [[3, 0, 0, 0, 0], [3, 1, 0, 0, 0], [3, 1, 1, 0, 0], [3, 1, 1, 1, 0], ...LADDER.slice(6)];
// Bieżnia: trybuny tylko wzdłuż boiska, narożniki otwarte
const LADDER_TRACK = [[1, 0], [2, 0], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [5, 4], [5, 5]].map(([a, b]) => [a, b, 0, 0, 0]);

/** Miejsca w modelu 3D dla układu z drabiny. */
export function seatsOf([a, b, c, d, corners], vip = false) {
  const S = SEATS_3D;
  const joins = corners ? [[a, d], [a, c], [b, d], [b, c]].reduce((s, [x, y]) => s + S.corner[Math.min(x, y)], 0) : 0;
  return S.side[a] + S.side[b] + S.end[c] + S.end[d] + joins - (vip && a >= 3 ? S.vip : 0);
}
/** Największa pojemność, którą model 3D pokaże dosłownie; większe stadiony mają ten sam, najwyższy układ. */
export const MAX_3D = seatsOf(LADDER[LADDER.length - 1]);
/** Największa pojemność, przy której mieści się bieżnia (tylko dwie trybuny). */
export const TRACK_MAX = seatsOf(LADDER_TRACK[LADDER_TRACK.length - 1]);

const ladderOf = (level, track) => (track ? LADDER_TRACK : level >= PRO_LEVEL ? LADDER_PRO : LADDER);
/** Indeks układu najbliższego pojemności (przy remisie mniejszy). Rośnie razem z pojemnością. */
function rung(ladder, capacity, vip) {
  const gap = (c) => Math.abs(seatsOf(c, vip) - capacity);
  let best = 0;
  ladder.forEach((c, i) => { if (gap(c) < gap(ladder[best])) best = i; });
  return best;
}

// ------------------------------------------------------------ Elementy: warianty, progi, ceny
// share: część kosztu kroku do obecnego poziomu (LEVELS.stadium[L].cost); x: mnożnik wariantu; min/max: poziomy,
// na których wariant jest dostępny (max 5 = słaby wariant, niedostępny od PRO_LEVEL).
// pay: 'build' = budowa (zarząd, miasto, 20 % na start i raty), 'now' = od razu w całości.
// Szczyt skali wpisany liczbą: infrastructure.js będzie importować ten moduł, więc stałe stamtąd nie są gotowe przy wczytaniu.
const v = (label, min, x, max = 10) => ({ label, min, max, x });
const WEAK = PRO_LEVEL - 1;
export const ELEMENTS = {
  roofType: { label: 'Zasięg dachu', pay: 'build', share: 0.1, variants: {
    none: v('Bez dachu', 1, 0.2, WEAK), main: v('Tylko nad główną', 3, 0.4, WEAK), stands: v('Nad średnimi i wyższymi', 4, 1),
    ring: v('Pełny pierścień', 6, 1.5), glass: v('Pierścień z przeszkleniem', 7, 1.8) } },
  roofForm: { label: 'Konstrukcja dachu', pay: 'build', share: 0.12, variants: {
    sheet: v('Blacha na słupach', 3, 0.6, WEAK), plate: v('Płyta na kratownicach', 4, 1), mono: v('Jednospadowy z ażurem', 5, 0.9),
    fold: v('Fałdy trójkątne', 5, 1.2), vault: v('Łuki z poliwęglanu', 6, 1.1), cushion: v('Membrana z poduszek', 6, 1.6),
    opening: v('Kratownica z otworem', 6, 1.8) } },
  facade: { label: 'Tył trybun', pay: 'build', share: 0.08, variants: {
    open: v('Otwarty', 1, 0.3, WEAK), concrete: v('Beton z pilastrami', 4, 0.8), brick: v('Cegła z łukami', 4, 1),
    perforated: v('Blacha perforowana', 6, 1.1), truss: v('Kratownica ażurowa', 6, 1.2), glass: v('Szkło z pawilonem', 6, 1.6) } },
  cornerForm: { label: 'Narożniki', pay: 'build', share: 0.05, variants: {
    arc: v('Łuk z krzesełkami', 1, 1), block: v('Bryła z załamanym dachem', 6, 1.2), pavilion: v('Szklany pawilon', 6, 1.5) } },
  track: { label: 'Bieżnia', pay: 'build', share: 0.04, variants: { no: v('Bez bieżni', 1, 0.5), yes: v('Bieżnia lekkoatletyczna', 3, 1) } },
  lights: { label: 'Oświetlenie', pay: 'now', share: 0.03, variants: {
    none: v('Bez oświetlenia', 1, 0.2, 2), masts: v('Maszty w narożnikach', 3, 1), lattice: v('Maszty kratowe', 4, 1.2),
    roof: v('Na krawędzi dachu', 6, 1.1) } },
  board: { label: 'Tablica wyników', pay: 'now', share: 0.02, variants: {
    none: v('Bez tablicy', 1, 0.2, WEAK), corner: v('Narożnik przy bramce B', 4, 1), end1: v('Za bramką A', 4, 1), end2: v('Za bramką B', 4, 1),
    opp: v('Naprzeciwko głównej', 4, 1), center: v('Nad środkiem boiska', 6, 2) } },
  surface: { label: 'Murawa', pay: 'now', share: 0.02, variants: {
    natural: v('Trawa naturalna', 1, 0.6), artificial: v('Sztuczna trawa', 2, 1, WEAK), hybrid: v('Trawa hybrydowa', 6, 1) } },
  // Kolor krzesełek: cena od miejsca (SEAT_COLOUR), nie od kosztu poziomu
  seats: { label: 'Kolory krzesełek', pay: 'now', share: 0, variants: {
    mix: v('Obie barwy klubu', 1, 1), first: v('Pierwsza barwa', 1, 1), second: v('Druga barwa', 1, 1) } },
};
export const COST = {
  SEAT_COLOUR: 0.01, // wymiana krzesełka: 1 % kosztu miejsca (INFRA.SEAT_COST x M), czyli 100 zł na poziomie 6
  MONTHS_X: 1.5, MONTHS: [2, 12], // czas budowy: miesiące kroku x udział w koszcie x 1,5, od 2 do 12
};

// Standard poziomu (w cenie kroku). Kilka wariantów w liście: styl klubu, stały wybór ze skrótu identyfikatora.
const STD = [
  { roofType: ['none'], roofForm: ['sheet'], facade: ['open'], lights: ['none'], board: ['none'] },
  { roofType: ['none'], roofForm: ['sheet'], facade: ['open'], lights: ['none'], board: ['none'] },
  { roofType: ['main'], roofForm: ['sheet'], facade: ['open'], lights: ['masts'], board: ['none'] },
  { roofType: ['main'], roofForm: ['plate'], facade: ['open'], lights: ['masts'], board: ['corner'] },
  { roofType: ['stands'], roofForm: ['plate', 'mono', 'fold'], facade: ['open', 'concrete', 'brick'], lights: ['masts', 'lattice'], board: ['end2'] },
  { roofType: ['stands'], roofForm: ['plate', 'mono'], facade: ['concrete', 'brick', 'perforated'], lights: ['roof'], board: ['end2'] },
  { roofType: ['ring'], roofForm: ['plate', 'cushion', 'opening'], facade: ['perforated', 'glass', 'truss'], lights: ['roof'], board: ['center'] },
  { roofType: ['ring'], roofForm: ['cushion', 'opening'], facade: ['perforated', 'glass', 'truss'], lights: ['roof'], board: ['center'] },
  { roofType: ['glass'], roofForm: ['cushion', 'opening'], facade: ['glass', 'truss'], lights: ['roof'], board: ['center'] },
  { roofType: ['glass'], roofForm: ['cushion', 'opening'], facade: ['glass', 'truss'], lights: ['roof'], board: ['center'] },
];
const lvOf = (L) => clamp(Math.round(L) || 1, 1, MAX_LEVEL);

/** Standardowy wygląd dla poziomu (bez zakupów). */
export function standardLook(clubId, level) {
  const L = lvOf(level); const s = STD[L - 1];
  const pick = (key) => s[key][hashString(`stadion:${clubId}:${key}`) % s[key].length];
  return {
    roofType: pick('roofType'), roofForm: pick('roofForm'), facade: pick('facade'), cornerForm: 'arc', track: 'no',
    lights: pick('lights'), board: pick('board'), surface: L >= PRO_LEVEL ? 'hybrid' : 'natural', seats: 'mix',
  };
}

const variantOf = (element, variant) => {
  const vs = Object.hasOwn(ELEMENTS, element) ? ELEMENTS[element].variants : null;
  return vs && Object.hasOwn(vs, variant) ? vs[variant] : null;
};
const allowed = (element, variant, L) => { const x = variantOf(element, variant); return !!x && L >= x.min && L <= x.max; };

/** Standard poziomu z zakupami klubu. Zakup niedostępny na tym poziomie (słaby po awansie do 6) zastępuje standard. */
export function lookOf(clubId, level, bought = null) {
  const L = lvOf(level); const out = standardLook(clubId, L);
  for (const [k, x] of Object.entries(bought ?? {})) if (allowed(k, x, L)) out[k] = x;
  return out;
}

// ------------------------------------------------------------ Specyfikacja
/** Dane stadionu klubu bez zmiany stanu gry (infraOf tworzy wpis, tu go nie chcemy). */
function readStadium(game, clubId) {
  const club = clubById(clubId);
  const d = clubFinanceData(club ?? undefined);
  const I = game?.infra?.clubs?.[clubId] ?? null;
  const level = lvOf(I?.stadium ?? (club ? startLevels(club).stadium : 1));
  return { club, I, level, full: Math.max(0, (club ? d?.pojemnosc ?? 0 : 0) + (I?.seats ?? 0)), proj: I?.proj?.stadium ?? null };
}

const HEX = /^#[0-9a-f]{6}$/i;
const PLAIN = ['#8d97a5', '#c3cad3']; // klub bez barw w danych

function layout(clubId, level, full, bought, club) {
  const look = lookOf(clubId, level, bought);
  const track = look.track === 'yes' && full <= TRACK_MAX; // większe trybuny stają na miejscu bieżni
  const ladder = ladderOf(level, track);
  const vip = level >= PRO_LEVEL;
  const i = rung(ladder, full, vip);
  const [main, opp, end1, end2, corners] = ladder[i];
  const stands = { main, opp, end1, end2 };
  // Tablica nad środkiem: potrzebne dwa wysokie dachy (trybuny poziomu 4), inaczej narożnik
  const high = SIDES.filter((s) => stands[s] >= 4).length;
  const board = look.board === 'center' && high < 2 ? 'corner' : look.board;
  const c = [0, 1].map((k) => (HEX.test(club?.colors?.[k] ?? '') ? club.colors[k].toLowerCase() : PLAIN[k]));
  const [a, b] = look.seats === 'first' ? [c[0], c[0]] : look.seats === 'second' ? [c[1], c[1]] : c;
  return {
    stands, corners: corners ? 'low' : 'open', vip, track, look: { ...look, board, track: track ? 'yes' : 'no' },
    seatColors: { main: a, opp: a, end1: b, end2: b },
    // Bandy według poziomu: ten sam podział co miejsca reklam w docs sponsoringu (1-2 wzdłuż, od 5 dookoła, od 7 drugi rząd)
    ads: { layout: level <= 2 ? 'sides' : 'perimeter', rows: level >= 7 ? 2 : 1 },
    shown: seatsOf(ladder[i], vip), rung: i, ladder,
  };
}

/** Najwyżej tyle reklam na bandach w widoku 3D (tyle mieści tekstura band w tools/stadion). */
export const MAX_BOARD_ADS = 8;
const MIN_BOARD_ADS = 4; // [SZAC] tyle różnych reklam najmniej, żeby bandy nie powtarzały jednej firmy
/** Reklama zastępcza, gdy zabraknie firm. */
export const GAME_AD = 'Liga27';
/**
 * Reklamy na bandach w widoku 3D, najwyżej MAX_BOARD_ADS:
 * 1. firmy z ważnych umów klubu, od największej, potem firmy z pakietu partnerów;
 * 2. zbiorcza umowa „boards” nie ma nazw firm, więc jej sprzedane miejsca dostają firmy z puli gry (te z logo), bez już
 *    pokazanych; klub bez firm też bierze je z puli. Kolejność zależy tylko od id klubu: jeden stadion, stałe reklamy;
 * 3. pusta pula: nazwa gry.
 * Tylko odczyt: firmy z puli to wygląd, bez umów i pieniędzy.
 */
export function boardAds(game, clubId, pool = LOGO_NAMES) {
  const live = (game?.sponsors?.clubs?.[clubId]?.contracts ?? [])
    .filter((c) => c?.name && (!game.date || ((c.start ?? '') <= game.date && game.date <= (c.end ?? '9999'))));
  const signed = live.filter((c) => c.slot !== 'boards' && c.slot !== 'partners').sort((a, b) => (b.annual ?? 0) - (a.annual ?? 0)).map((c) => c.name);
  const partners = live.filter((c) => c.slot === 'partners').flatMap((c) => c.firms ?? []);
  const names = [...new Set([...signed, ...partners])].slice(0, MAX_BOARD_ADS);
  const sold = live.find((c) => c.slot === 'boards')?.spots ?? 0;
  const want = clamp(names.length + sold, MIN_BOARD_ADS, MAX_BOARD_ADS);
  const key = new Map(pool.map((n) => [n, hashString(`bandy:${clubId}:${n}`)]));
  names.push(...pool.filter((n) => !names.includes(n)).sort((a, b) => key.get(a) - key.get(b)).slice(0, want - names.length));
  if (names.length < want) names.push(GAME_AD);
  return names;
}

/**
 * Wygląd stadionu klubu. opts.phase: 'now' (domyślnie) albo 'after' (po zakończeniu budowy w toku).
 * Zwraca { known, clubId, level, pro, capacity: { full, now }, stands, corners, vip, track, look, seatColors, ads,
 * shown, capped, build }. build: null albo { kind, progress, seats, closed, sides, to, element }.
 */
export function stadiumSpec(game, clubId, opts = {}) {
  const { club, I, level, full, proj } = readStadium(game, clubId);
  const bought = I?.look ?? null;
  const kind = proj ? (proj.kind ?? 'level') : null;
  const L2 = kind === 'level' ? lvOf(proj.to) : level;
  const full2 = full + (kind === 'seats' ? proj.seats ?? 0 : 0);
  const look2 = kind === 'look' ? { ...bought, [proj.element]: proj.variant } : bought;
  const now = layout(clubId, level, full, bought, club);
  const after = proj ? layout(clubId, L2, full2, look2, club) : now;
  const useAfter = opts.phase === 'after' && proj;
  const s = useAfter ? after : now;
  const cut = kind === 'seats' ? INFRA.DISRUPT.seats : kind === 'level' ? (L2 >= 6 ? INFRA.DISRUPT.levelBig : INFRA.DISRUPT.level) : 0;
  const open = useAfter ? full2 : Math.round(full * (1 - cut));
  let build = null;
  if (proj && !useAfter) {
    let sides = [];
    if (kind === 'seats') {
      sides = SIDES.filter((k) => after.stands[k] > now.stands[k]);
      // Mała rozbudowa nie zmienia układu: rusztowanie na trybunie, która urośnie następna
      const next = now.ladder[now.rung + 1];
      if (!sides.length) sides = next ? SIDES.filter((k, i) => next[i] > now.stands[k]) : [];
      if (!sides.length) sides = after.corners !== now.corners || next ? [...SIDES] : ['opp'];
    }
    build = {
      kind, progress: clamp((proj.m ?? 0) / Math.max(1, proj.months ?? 1), 0, 1), seats: kind === 'seats' ? proj.seats ?? 0 : 0,
      closed: full - open, sides, to: L2, element: kind === 'look' ? proj.element : null,
    };
  }
  const lv = useAfter ? L2 : level; const cap = useAfter ? full2 : full;
  return {
    known: !!club, clubId, level: lv, pro: lv >= PRO_LEVEL, capacity: { full: cap, now: open },
    stands: s.stands, corners: s.corners, vip: s.vip, track: s.track, look: s.look, seatColors: s.seatColors,
    ads: { ...s.ads, names: boardAds(game, clubId) },
    shown: s.shown, capped: cap > MAX_3D, build,
  };
}

// ------------------------------------------------------------ Cena zmiany
const r1000 = (x) => Math.round(x / 1000) * 1000;

/** Cena wariantu na poziomie L przy pojemności capacity (zł). Poziom 1 nie ma kosztu kroku: liczy się jak poziom 2. */
export function elementCost(element, variant, level, capacity = 0) {
  const x = variantOf(element, variant);
  if (!x) return null;
  const L = lvOf(level);
  if (element === 'seats') return r1000(capacity * INFRA.SEAT_COST * COST.SEAT_COLOUR * stadiumMul(L));
  return r1000(LEVELS.stadium[Math.max(L, 2) - 1].cost * M * ELEMENTS[element].share * x.x);
}

/**
 * Wycena zmiany elementu, w kształcie quote() z infrastructure.js (kind 'look'), gotowa dla boardScore i startu projektu.
 * Płaci tylko klub (owner 0). opts.skipReq: bez blokady wniosku w toku i odmowy (etapy wniosku i start po zgodzie),
 * opts.date: dzień (domyślnie game.date). Zwraca { ok, why, reasons, element, variant, cost, club, owner, upfront, monthly, months, ... }.
 */
export function lookQuote(game, clubId, element, variant, opts = {}) {
  const { club, I, level: L, full, proj } = readStadium(game, clubId);
  const x = variantOf(element, variant);
  if (!club || !x) return { ok: false, why: 'Nieznany element stadionu.', reasons: ['Nieznany element stadionu.'] };
  const E = ELEMENTS[element]; const s = stadiumSpec(game, clubId);
  const build = E.pay === 'build';
  const cost = elementCost(element, variant, L, full);
  const step = LEVELS.stadium[Math.max(L, 2) - 1];
  const upfront = build ? r1000(cost * INFRA.UPFRONT) : cost;
  const months = build ? clamp(Math.round(step.months * cost / (step.cost * M) * COST.MONTHS_X), ...COST.MONTHS) : 0;
  const q = {
    track: 'stadium', kind: 'look', element, variant, to: L, seats: 0, cost, share: 0, owner: 0, club: cost, upfront, months,
    monthly: months ? r1000((cost - upfront) / months) : 0, upkeepDelta: 0, disrupt: 0, pay: E.pay,
  };
  const reasons = [];
  if (club.parent) reasons.push('Rezerwy grają na obiektach pierwszej drużyny. Zmiany robi się tam.');
  if (s.look[element] === variant) reasons.push('Stadion ma już ten wariant.');
  if (L < x.min) reasons.push(`Dostępne od poziomu ${x.min}. Stadion ma poziom ${L}.`);
  if (L > x.max) reasons.push(x.max === WEAK ? `Od poziomu ${PRO_LEVEL} stadion musi być profesjonalny: tego wariantu nie można wybrać.` : `Od poziomu ${x.max + 1} ten wariant jest niedostępny.`);
  if (element === 'track' && variant === 'yes' && full > TRACK_MAX) reasons.push(`Bieżnia mieści się na stadionie do ${TRACK_MAX.toLocaleString('pl-PL')} miejsc.`);
  if (element === 'cornerForm' && s.corners === 'open') reasons.push('Narożniki są otwarte. Zabudowa pojawi się po rozbudowie trybun.');
  if (element === 'board' && variant === 'center' && SIDES.filter((k) => s.stands[k] >= 4).length < 2) reasons.push('Tablica nad środkiem wymaga dwóch wysokich trybun.');
  if (element === 'roofForm' && s.look.roofType === 'none') reasons.push('Stadion nie ma dachu. Najpierw wybierz zasięg dachu.');
  if (build && proj) reasons.push('Na stadionie trwa już inwestycja.');
  if (build && !opts.skipReq && I?.req?.stadium) reasons.push('Wniosek w sprawie stadionu czeka na decyzję.');
  // Odmowa zarządu albo miasta blokuje wnioski o stadion do 1 lipca, także o wygląd (zakup od razu nie jest wnioskiem)
  const block = build && !opts.skipReq ? refusalBlock(I, 'stadium', opts.date ?? game?.date) : '';
  if (block) reasons.push(block);
  // Zakup od razu: po zapłacie zostaje co najmniej miesiąc kosztów klubu (ta sama rezerwa co w boardScore)
  const c = game?.finance?.clubs?.[clubId];
  if (!c) reasons.push('Brak danych o finansach klubu.');
  else {
    const reserve = build ? 0 : ((c.plan?.wages ?? 0) + (c.plan?.ops ?? 0)) / 12;
    q.missing = Math.max(0, Math.ceil(upfront + reserve - c.balance));
    // Budowa: o pieniądzach decyduje zarząd (odmowa albo warunek), jak przy poziomie i trybunach; missing tylko do pokazania
    if (q.missing > 0 && !build) reasons.push('Za mało pieniędzy.');
  }
  return { ...q, ok: !reasons.length, blocked: !!block, why: reasons[0] ?? '', reasons };
}
