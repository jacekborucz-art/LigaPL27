// Umowy sponsorskie klubów (docs/sponsoring.md, liczby umów: docs/finanse.md, rozdz. Sponsorzy). Pula sponsorów klubu to
// plan.sponsor z finansów (75 % komercji); dzieli się na umowy według miejsc na stroju i stadionie. Umowy wygasają,
// odnawiają się przez rozmowy z kilkoma firmami (sponsorTalks.js), reagują na awans, spadek, puchary i trofea.
// Dwa tryby gracza (game.sponsors.prefs): ręczny (sam rozmawia i podpisuje) i automatyczny (dyrektor sportowy podpisuje
// według priorytetu). Kluby AI mają tryb automatyczny z priorytetem „według celu sezonu”.
// Wpływy co miesiąc i premie sponsorów trafiają do księgi jako 'sponsor'. Wszystkie liczby tutaj to [SZAC]
// (założenia panelu ekspertów, do kalibracji).

import { Rng, clamp } from '../core/rng.js';
import { registerDailySystem, addDays } from '../core/gameLoop.js';
import { createMessage } from '../core/inbox.js';
import { registerDecision } from '../core/decisions.js';
import { CLUBS_PL, clubById } from '../data/clubs_pl.js';
import { SEASON_YEAR } from '../config/calendar2026.js';
import { standings } from '../season/standings.js';
import { winnerOf } from '../season/cup.js';
import { FIN, book, stadiumCapacity } from './finance.js';
import { infraOf, capacityOf, startLevels, stadiumMul } from './infrastructure.js';
import { clubFinanceData } from '../data/finanse_klubow.js';
import { clubNegotiation } from './clubNegotiation.js'; // Negocjacje dyrektora sportowego (wakat: 5)
import { directorWho } from './director.js';
import { SPONSOR, PRIORITIES, PRIO_VARIANT, sizeFit, sizeFactor, makeBids, activeBids, askMore, lengthFactor, directorTalks, boardSpots, sellChance, boardFill, satisfactionOf, renewChance, askRenewal, directorRenewal } from './sponsorTalks.js';
import { seasonGoalFor } from './board.js';
import { fmtZl } from './transfers.js';
import { fmtDate } from '../ui/dom.js';

import { LEAGUE_COMPS, compOfClub, compClubIds } from '../season/leagueComps.js';

// [SZAC] wszystkie
export const SP = {
  // Udział miejsca w puli sponsorów i długość umowy (lata, od-do)
  SLOTS: {
    main: { share: 0.40, years: [2, 5] },
    sleeve: { share: 0.15, years: [1, 3] },
    naming: { share: 0.10, years: [3, 10] },
    kit: { share: 0.10, years: [3, 5] },
    partners: { share: 0.25, years: [1, 1] },
  },
  NAMING_MIN_CAP: 15000, // nazwa stadionu tylko przy pojemności od 15 tys.
  NAMING_CITY: 0.5, // stadion miejski (klub miasta): połowa wartości, reszta do pakietu partnerów
  OFFER_DAYS: 14,
  VARIANTS: {
    fixed: { base: 1, years: 3, growth: 0, bonus: {}, relegation: { cut: 0.5, terminate: true } },
    bonus: { base: 0.75, years: 2, growth: 0, bonus: { title: 0.4, uefaLeague: 0.3, cup: 0.15, top3: 0.1 }, relegation: { cut: 0.4, terminate: false } },
    long: { base: 0.9, years: 5, growth: 0.03, bonus: { top3: 0.05 }, relegation: { cut: 0.3, terminate: false } },
  },
  START_BONUS: 0.25, // umowy z początku gry: kwota stała pełna (suma = plan.sponsor), więc premie tylko 1/4 zwykłych
  PROMO_RAISE: 0.5, // klauzula awansu: sponsor główny i rękaw +50 %
  TERMINATE_P: 0.35, // spadek: szansa zerwania umowy z klauzulą rozwiązania
  PARTNERS_CUT: 0.3, // spadek: pakiet partnerów traci 30 %
  TROUBLE_P: 0.03, // kłopoty sponsora: szansa na sezon dla każdej umowy (zerwanie przed czasem)
  NEW_PARTNER_P: 0.15, // nowy mały partner: szansa w miesiącu (sierpień-maj), średnio 1,5 na sezon
  NEW_PARTNER: [0.01, 0.03], // jego wartość: 1-3 % puli
  EXTRA_SHARE: [0.02, 0.04], // dodatkowy partner po awansie do pucharów albo trofeum: 2-4 % puli
  RAISE: 0.1, // albo podwyżka u sponsora głównego o 10 %
};

export const SLOT_NAMES = { main: 'Sponsor główny', sleeve: 'Rękaw i plecy', naming: 'Nazwa stadionu', kit: 'Dostawca strojów', boards: 'Bandy przy boisku', partners: 'Pakiet partnerów', extra: 'Partner dodatkowy' };
/** Miejsca, które klub sprzedaje sam bez rozmów i ofert (odnowienie co lipiec). */
const AUTO_SLOTS = new Set(['partners', 'boards']);
export const isAutoSlot = (slot) => AUTO_SLOTS.has(slot);
/** Strefy na stroju dla umowy (te same co w tools/stroje/kitdata.js, ZONES). */
export const KIT_ZONES = { main: ['pierś'], sleeve: ['lewy rękaw', 'plecy'], partners: ['kark', 'spodenki', 'getry'] };
export const VARIANT_NAMES = { fixed: 'Stała kwota', bonus: 'Z premiami', long: 'Długoterminowa' };
export const BONUS_NAMES = { title: 'mistrzostwo ligi', uefaLeague: 'faza ligowa pucharów UEFA', cup: 'Puchar Polski', top3: 'miejsce na podium' };

// Fikcyjne firmy (bez prawdziwych marek): [nazwa, branża]
export const FIRMS = {
  bank: ['Bank Regionalny Północ', 'Bank Kupiecki Warta', 'Bank Inwestycyjny Horyzont', 'Bank Rodzinny Dolina', 'Bank Pomorski Kotwica'],
  ubezpieczenia: ['Towarzystwo Ubezpieczeń Tarcza', 'Ubezpieczenia Spokojna Głowa', 'Grupa Ubezpieczeniowa Opoka'],
  energetyka: ['Grupa Energetyczna Iskra', 'Zielona Moc Energia', 'Elektrownie Wschodnie', 'Ciepłownie Miejskie Żar'],
  paliwa: ['Paliwa Bałtyckie', 'Stacje Paliw Szlak', 'Rafineria Nadodrzańska'],
  telekomunikacja: ['Telekom Fala', 'Sieć Komórkowa Zasięg', 'Światłowody Puls'],
  budownictwo: ['Grupa Budowlana Fundament', 'Mosty i Drogi Granit', 'Osiedla Słoneczne Deweloper'],
  'zakłady bukmacherskie': ['Trafny Typ Zakłady', 'Złoty Strzał Bukmacher', 'Kursownik Zakłady'],
  IT: ['Kodex Systemy IT', 'Chmura Danych Nimbus', 'Programiści Północy'],
  logistyka: ['Spedycja Karawana', 'Logistyka Szeroki Tor', 'Transport Szybka Paczka'],
  handel: ['Sieć Sklepów Koszyk', 'Markety Swojskie', 'Hurtownia Spiżarnia'],
  motoryzacja: ['Salony Aut Rondo', 'Opony Przyczepność', 'Warsztaty Tłok'],
  'branża spożywcza': ['Mleczarnia Biała Łąka', 'Piekarnie Złoty Kłos', 'Wody Źródlane Kaskada'],
};
const KIT = ['Velkor Sport', 'Astrava', 'Brennix', 'Morvane Sport', 'Kordex Sport', 'Tarvo'];
const INDUSTRIES = Object.keys(FIRMS);
/** Wielkość firm z FIRMS (SPONSOR.SIZES). Producenci strojów (KIT) nie mają wielkości. */
const SIZE_FIRMS = {
  local: ['Bank Rodzinny Dolina', 'Ciepłownie Miejskie Żar', 'Światłowody Puls', 'Osiedla Słoneczne Deweloper', 'Programiści Północy', 'Hurtownia Spiżarnia', 'Salony Aut Rondo', 'Warsztaty Tłok', 'Mleczarnia Biała Łąka', 'Piekarnie Złoty Kłos'],
  regional: ['Bank Regionalny Północ', 'Bank Pomorski Kotwica', 'Ubezpieczenia Spokojna Głowa', 'Zielona Moc Energia', 'Stacje Paliw Szlak', 'Mosty i Drogi Granit', 'Kursownik Zakłady', 'Kodex Systemy IT', 'Spedycja Karawana', 'Transport Szybka Paczka', 'Markety Swojskie', 'Wody Źródlane Kaskada'],
  national: ['Bank Kupiecki Warta', 'Towarzystwo Ubezpieczeń Tarcza', 'Elektrownie Wschodnie', 'Paliwa Bałtyckie', 'Sieć Komórkowa Zasięg', 'Grupa Budowlana Fundament', 'Trafny Typ Zakłady', 'Chmura Danych Nimbus', 'Logistyka Szeroki Tor', 'Opony Przyczepność'],
  big: ['Bank Inwestycyjny Horyzont', 'Grupa Ubezpieczeniowa Opoka', 'Grupa Energetyczna Iskra', 'Rafineria Nadodrzańska', 'Telekom Fala', 'Złoty Strzał Bukmacher', 'Sieć Sklepów Koszyk'],
};
const FIRM_SIZE = new Map(Object.entries(SIZE_FIRMS).flatMap(([size, list]) => list.map((n) => [n, size])));
const SIZE_COUNTS = Object.fromEntries(Object.entries(SIZE_FIRMS).map(([k, list]) => [k, list.length]));
const FIRM_LIST = INDUSTRIES.flatMap((ind) => FIRMS[ind].map((n) => [n, ind]));
export const firmSize = (name) => FIRM_SIZE.get(name) ?? null;
/** Branża i wielkość do wyświetlenia: „bank, firma krajowa”; bez wielkości sama branża. */
export function firmKind(c) {
  const size = SPONSOR.on ? firmSize(c.name) : null;
  return size ? `${c.industry}, firma ${SPONSOR.SIZES[size].label}` : c.industry;
}
const firmMul = (name, value) => sizeFactor(firmSize(name), value, SIZE_COUNTS);

const r1000 = (x) => Math.round(x / 1000) * 1000;
const seasonEnd = (years) => `${SEASON_YEAR + years}-06-30`;
const rngFor = (game, ...k) => new Rng(`sponsor:${game.seed ?? 0}:${k.join(':')}`);

// ------------------------------------------------------------ Stan
/** Stan sponsorów (leniwie: stary zapis bez game.sponsors dostaje umowy przy pierwszym użyciu). */
export function ensureSponsors(game) {
  const F = game.finance;
  if (!F) return null;
  if (!game.sponsors) {
    // Puchar Polski rozstrzygnięty przed powstaniem umów (stary zapis): bez premii za ten sezon
    const done = game.fixtures?.some((f) => f.comp === 'pp' && f.round === 'F' && f.played);
    game.sponsors = { v: SPONSOR.on ? 3 : 1, seq: 0, clubs: {}, ...(done ? { cup: SEASON_YEAR } : {}) };
  }
  const st = game.sponsors;
  if (SPONSOR.on && (st.v ?? 1) < 2) migrateV2(game, st);
  if (SPONSOR.on && st.v < 3) migrateV3(game, st);
  for (const id of Object.keys(F.clubs)) if (!st.clubs[id] && clubById(id)) st.clubs[id] = initClubSponsors(game, id, game.date ?? `${SEASON_YEAR}-07-01`);
  for (const id of Object.keys(st.clubs)) if (!F.clubs[id]) delete st.clubs[id];
  F.sponsorContracts = true; // financeDay nie księguje już płaskiej kwoty sponsorów
  return st;
}

/**
 * Zapis v1 (przed trybami i bandami): pakiet partnerów dzieli się na pakiet i bandy, suma umów bez zmian; otwarte oferty
 * dostają firmy do rozmów o tej samej wartości. Pozostałe umowy zostają do końca na dawnych warunkach.
 */
function migrateV2(game, st) {
  st.v = 2;
  for (const [id, S] of Object.entries(st.clubs)) {
    const club = clubById(id); const plan = game.finance.clubs[id]?.plan;
    if (!club || !plan) continue;
    const pk = S.contracts.find((c) => c.slot === 'partners');
    if (pk && !S.contracts.some((c) => c.slot === 'boards')) {
      const s = slotShares(club, plan);
      const b = boardsContract(game, id, pk.annual * s.boards / (s.boards + s.partners), pk.start, pk.end);
      if (b) { b.paid = pk.paid; pk.annual -= b.annual; S.contracts.push(b); }
    }
    for (const o of S.offers) if (!o.bids) attachBids(game, id, o, o.value, rngFor(game, id, 'rozmowy', o.id));
  }
}

/** Zapis v2 (pakiet partnerów bez nazw firm): bieżący pakiet dostaje firmy, kwoty i pozostałe umowy bez zmian. */
function migrateV3(game, st) {
  st.v = 3;
  for (const [id, S] of Object.entries(st.clubs)) {
    const pk = S.contracts.find((c) => c.slot === 'partners');
    if (pk && !pk.firms) pk.firms = packFirms(rngFor(game, id, 'pakiet', pk.id), S, pk.annual);
  }
}

/**
 * Udziały miejsc dla klubu: nazwa stadionu tylko przy dużym stadionie, stadion miejski za połowę. Niesprzedawalna część
 * nazwy (stadion z danych klubu poniżej progu) przechodzi do pakietu partnerów. Stadion rozbudowany w grze ponad próg
 * (game) daje nazwę jako nowe miejsce, bez zabierania partnerom.
 */
export function slotShares(club, plan, game = null) {
  const s = Object.fromEntries(Object.entries(SP.SLOTS).map(([k, v]) => [k, v.share]));
  const share = (cap) => (cap >= SP.NAMING_MIN_CAP ? (plan?.ownerType === 'miasto' ? s.naming * SP.NAMING_CITY : s.naming) : 0);
  const base = share(stadiumCapacity(club));
  const now = SPONSOR.on && game?.infra ? share(capacityOf(game, club.id).full) : base;
  s.partners += s.naming - base; s.naming = now;
  if (SPONSOR.on) { s.boards = SPONSOR.BOARDS.share; s.partners -= SPONSOR.BOARDS.share; }
  return s;
}

/** Poziomy stadionu: teraz i na start gry (gra bez infrastruktury: poziom startowy z danych). */
function stadiumLevels(game, id) {
  const I = game.infra ? infraOf(game, id) : null;
  const L0 = I?.start?.stadium ?? startLevels(clubById(id)).stadium;
  return { L: I?.stadium ?? L0, L0, I };
}

/**
 * Stawka miejsc na stadionie (nazwa, bandy) względem startu gry: mnożnik przychodu z widza (standard stadionu) x
 * średnia frekwencja z ukrytym popytem na nowych trybunach. Bez inwestycji 1.
 */
export function stadiumRate(game, id) {
  const { L, L0, I } = stadiumLevels(game, id);
  const att = clubFinanceData(clubById(id)).frekwencja || 1;
  return stadiumMul(L) / stadiumMul(L0) * (att + (I?.fans ?? 0)) / att;
}
const ON_STADIUM = new Set(['naming', 'boards']);

/** Wartość miejsca na rok: udział x pula x atrakcyjność (x stawka stadionu dla nazwy i band). */
function slotValue(game, id, slot, share = null) {
  const plan = game.finance.clubs[id].plan;
  const v = (share ?? slotShares(clubById(id), plan, game)[slot] ?? 0) * (plan?.sponsor ?? 0) * attractiveness(game, id);
  return SPONSOR.on && ON_STADIUM.has(slot) ? v * stadiumRate(game, id) : v;
}

// ------------------------------------------------------------ Bandy przy boisku (docs/sponsoring.md)
/** Miejsca na bandach: { spots: teraz, spots0: na start gry }. */
export function boardsOf(game, id) {
  const { L, L0 } = stadiumLevels(game, id);
  return { spots: boardSpots(L), spots0: boardSpots(L0) };
}
const boardsAnnual = (c) => Math.round(c.spots * c.rate);

/**
 * Umowa zbiorcza na bandy na start gry i przy przejściu ze starego zapisu: średnie zapełnienie, suma równa value. Do 1 lipca
 * bez nowych reklamodawców (fixed), inaczej pierwszy sezon dawałby więcej, niż wynosi pula z danych klubu.
 */
function boardsContract(game, id, value, start, end) {
  if (!(value > 0)) return null;
  const { spots0, spots } = boardsOf(game, id);
  const n = Math.min(spots, Math.max(1, Math.round(boardFill() * spots0)));
  const c = contractOf(game.sponsors, 'boards', 'Reklamy na bandach', 'firmy z regionu', { variant: 'fixed', annual: 0, years: 1, bonuses: {}, relegation: null }, start, end);
  c.spots = n; c.rate = Math.round(value / n); c.annual = r1000(value); c.fixed = true;
  return c;
}

/** 1 lipca: część reklamodawców zostaje, nowy cennik z puli, atrakcyjności i stadionu. */
function boardsSeason(game, id, S, date, rng) {
  const prev = S.contracts.find((c) => c.slot === 'boards');
  const { spots, spots0 } = boardsOf(game, id);
  let n = 0;
  for (let i = 0; i < Math.min(spots, prev?.spots ?? 0); i++) if (rng.chance(SPONSOR.BOARDS.renew)) n += 1;
  const rate = Math.round(slotValue(game, id, 'boards') / (boardFill() * spots0));
  S.contracts = S.contracts.filter((c) => c !== prev);
  if (!rate) return;
  const c = contractOf(game.sponsors, 'boards', 'Reklamy na bandach', 'firmy z regionu', { variant: 'fixed', annual: 0, years: 1, bonuses: {}, relegation: null }, date, seasonEnd(1));
  c.spots = n; c.rate = rate; c.annual = boardsAnnual(c);
  S.contracts.push(c);
  logEvent(S, date, `Bandy przy boisku: ${n} z ${spots} miejsc zajętych na start sezonu, ${fmtZl(rate)} za miejsce.`);
}

/** Pierwszy dzień miesiąca (sierpień-maj): sprzedaż wolnych miejsc na bandach. */
function boardsMonth(game, id, S, date) {
  const c = S.contracts.find((x) => x.slot === 'boards');
  if (!c || c.fixed || c.end < date || date.slice(5, 7) === '06' || date.slice(5, 7) === '07') return;
  const { spots, spots0 } = boardsOf(game, id);
  if (c.spots >= spots) return;
  const p = sellChance(spots, spots0); const rng = rngFor(game, id, 'bandy', date);
  let n = c.spots;
  for (let i = c.spots; i < spots; i++) if (rng.chance(p)) n += 1;
  if (n > c.spots) { c.spots = n; c.annual = boardsAnnual(c); }
}

/** Firmy, które po dwóch sezonach słabej frekwencji robią sezon przerwy (S.pause: { nazwa: rok sezonu przerwy }). */
const pausedFirms = (S) => Object.entries(S.pause ?? {}).filter(([, year]) => year === SEASON_YEAR).map(([n]) => n);
function usedNames(S) {
  return new Set([...[...S.contracts, ...S.offers, ...S.offers.flatMap((o) => o.bids ?? [])].map((c) => c.name), ...S.contracts.flatMap((c) => c.firms ?? []), ...pausedFirms(S)]);
}
/** Firma spoza used, losowana według tego, jak jej wielkość pasuje do wartości umowy. */
function pickBySize(rng, used, value) {
  const free = FIRM_LIST.filter(([n]) => !used.has(n));
  const list = (free.length ? free : FIRM_LIST).map((f) => [f, sizeFit(firmSize(f[0]), value)]);
  let r = rng.next() * list.reduce((s, [, w]) => s + w, 0);
  for (const [f, w] of list) { r -= w; if (r < 0) return f; }
  return list.at(-1)[0];
}
/** Firmy w pakiecie partnerów: każda płaci równą część kwoty. keep: firmy, które zostają z zeszłego sezonu. */
function packFirms(rng, S, value, keep = []) {
  const used = new Set([...usedNames(S), ...keep]); const firms = keep.slice(0, SPONSOR.PACK.firms);
  while (firms.length < SPONSOR.PACK.firms) { const [n] = pickBySize(rng, used, value / SPONSOR.PACK.firms); used.add(n); firms.push(n); }
  return firms;
}
/** Firma na miejsce. value: roczna wartość umowy (bez niej i bez SPONSOR.on losowanie równe). skip: firma, z którą klub właśnie skończył. */
function pickFirm(rng, S, slot, value = null, skip = null) {
  const used = usedNames(S);
  if (skip) used.add(skip);
  if (slot === 'partners') return ['Pakiet partnerów lokalnych', 'różne branże'];
  if (slot === 'kit') { const n = KIT.filter((x) => !used.has(x)); return [rng.pick(n.length ? n : KIT), 'odzież sportowa']; }
  if (SPONSOR.on && value != null) return pickBySize(rng, used, value);
  for (let i = 0; i < 6; i++) {
    const ind = rng.pick(INDUSTRIES); const n = FIRMS[ind].filter((x) => !used.has(x));
    if (n.length) return [rng.pick(n), ind];
  }
  const ind = rng.pick(INDUSTRIES); return [rng.pick(FIRMS[ind]), ind];
}

/** Wariant umowy wybierany przez klub AI (i przez zarząd, gdy trener nie wybierze): cel sezonu. */
export function aiVariant(club) {
  const t = seasonGoalFor(club).target;
  return t <= 3 ? 'bonus' : t >= 15 ? 'long' : 'fixed';
}

function draftOf(variant, value, slot, startBonus = 1) {
  const V = SP.VARIANTS[variant];
  const [y0, y1] = SP.SLOTS[slot]?.years ?? [1, 2];
  return {
    variant, annual: r1000(value * V.base), years: clamp(V.years, y0, y1), growth: V.growth,
    bonuses: Object.fromEntries(Object.entries(V.bonus).map(([k, p]) => [k, r1000(value * p * startBonus)])),
    relegation: slot === 'partners' ? { cut: SP.PARTNERS_CUT, terminate: false } : { ...V.relegation },
  };
}

function contractOf(st, slot, name, industry, d, start, end) {
  return { id: `sp${++st.seq}`, slot, name, industry, annual: d.annual, years: d.years, start, end, variant: d.variant, growth: d.growth ?? 0, bonuses: d.bonuses, relegation: d.relegation, paid: null, bonusPaid: {} };
}

function initClubSponsors(game, id, date) {
  const st = game.sponsors; const F = game.finance; const club = clubById(id);
  const plan = F.clubs[id].plan; const pool = plan?.sponsor ?? 0;
  const S = { tier: club.tier, season: SEASON_YEAR, contracts: [], offers: [], queue: [], log: [], bonus: {}, lastEvent: null, flags: {} };
  const rng = rngFor(game, id, 'start', date);
  const variant = aiVariant(club);
  const shares = slotShares(club, plan, game);
  const month = date.slice(0, 7);
  const paidAlready = (F.clubs[id].ledger?.[month]?.in?.sponsor ?? 0) > 0; // stary zapis: płaska kwota już w tym miesiącu
  for (const [slot, share] of Object.entries(shares)) {
    if (!share) continue;
    if (slot === 'boards') {
      const b = boardsContract(game, id, pool * share, `${SEASON_YEAR}-07-01`, seasonEnd(1));
      if (b) { if (paidAlready) b.paid = month; S.contracts.push(b); }
      continue;
    }
    const [name, industry] = pickFirm(rng, S, slot, pool * share);
    const v = slot === 'partners' ? 'fixed' : variant;
    // Umowa z początku gry: kwota stała równa udziałowi w puli (suma umów = plan.sponsor), premie o połowę mniejsze
    const d = { ...draftOf(v, pool * share, slot, SP.START_BONUS), annual: r1000(pool * share) };
    const left = slot === 'partners' ? 1 : rng.int(1, 3); // wygasanie rozłożone na 1-3 sezony
    d.years = Math.max(left, rng.int(...SP.SLOTS[slot].years));
    const c = contractOf(st, slot, name, industry, d, `${SEASON_YEAR + left - d.years}-07-01`, seasonEnd(left));
    if (paidAlready) c.paid = month;
    S.contracts.push(c);
  }
  // Zaokrąglenia: suma umów dokładnie jak plan.sponsor
  const diff = r1000(pool) - S.contracts.reduce((s, c) => s + c.annual, 0);
  const pk = S.contracts.find((c) => c.slot === 'partners'); if (pk) pk.annual += diff;
  if (pk && SPONSOR.on) pk.firms = packFirms(rngFor(game, id, 'pakiet', pk.id), S, pk.annual);
  return S;
}

// ------------------------------------------------------------ Atrakcyjność klubu i oferty
let tableCache = { key: null, map: new Map() };
function positionOf(game, id, club) {
  const comp = compOfClub(club);
  if (comp && game.fixtures) {
    const key = `${game.date}:${game.fixtures.length}`;
    if (tableCache.key !== key) tableCache = { key, map: new Map() };
    if (!tableCache.map.has(comp)) {
      const lf = game.fixtures.filter((f) => f.comp === comp);
      tableCache.map.set(comp, standings(lf, compClubIds(comp)));
    }
    const row = tableCache.map.get(comp).find((r) => r.id === id);
    if (row && row.played >= 5) return row.pos ?? tableCache.map.get(comp).indexOf(row) + 1;
  }
  // Początek sezonu: miejsce z poprzedniego sezonu, jeśli klub gra w tej samej lidze
  const last = game.archive?.at(-1);
  const t = club.tier === 4 ? last?.l3?.[club.group] : last?.tables?.[club.tier]; // IV liga: archiwum bez tabel (null)
  const i = t ? t.findIndex((r) => r.id === id) : -1;
  return i >= 0 ? i + 1 : null;
}

function inUefa(game, id) {
  let any = false;
  for (const f of game.fixtures ?? []) {
    if (f.comp !== 'uefa' || (f.home !== id && f.away !== id)) continue;
    if (f.round === 'league') return 1;
    any = true;
  }
  return any || game.season?.polishEurope?.some((e) => e.club === id) ? 0.5 : 0;
}

const goalTarget = (game, id, club) => (id === game.clubId ? game.board?.goal?.target : null) ?? seasonGoalFor(club).target;

/** Atrakcyjność klubu dla sponsorów (0,75-1,40): wynik wobec celu, puchary UEFA, trofeum, nastroje kibiców. */
export function attractiveness(game, id) {
  const club = clubById(id);
  if (!club) return 1;
  const target = goalTarget(game, id, club);
  const pos = positionOf(game, id, club);
  const last = game.archive?.at(-1);
  const trophy = last?.champion === id || last?.cup === id || game.season?.cup?.champion === id ? 1 : 0;
  const mood = id === game.clubId ? game.board?.fansMood ?? 55 : game.fans?.clubs?.[id]?.mood ?? 55;
  return clamp(1 + 0.03 * (pos ? target - pos : 0) + 0.15 * inUefa(game, id) + 0.1 * trophy + 0.003 * (mood - 55), 0.75, 1.4);
}

const slotYears = (slot) => SP.SLOTS[slot]?.years ?? [1, 2];

/** Firmy do rozmów o miejsce z oferty o: pierwsza to firma z oferty, pozostałe losowe (bez skip). */
function attachBids(game, id, o, value, rng, skip = null) {
  const S = game.sponsors.clubs[id];
  const firms = [[o.name, o.industry]];
  for (let i = 0; o.slot !== 'extra' && firms.length < SPONSOR.BIDS && i < 20; i++) {
    const f = pickFirm(rng, S, o.slot, value, skip);
    if (!firms.some(([n]) => n === f[0])) firms.push(f);
  }
  o.bids = makeBids(rng, value, firms.map(([n, ind]) => [n, ind, firmSize(n), firmMul(n, value)]), slotYears(o.slot));
  o.terms = { v: 'fixed', years: defaultYears(o.slot, 'fixed'), expo: false };
  delete o.variants;
  return o;
}

// ------------------------------------------------------------ Przedłużenie umowy
/**
 * Zadowolenie firmy z klubu (0-100). done: rozliczony zeszły sezon (S.last zapisany na koniec ligi), inaczej bieżący sezon.
 * Zapis bez S.last (sprzed tej zmiany): firma neutralna, liczą się tylko trofeum i wielkość firmy.
 */
export function satisfaction(game, id, c, done = false) {
  const S = game.sponsors.clubs[id]; const year = done ? SEASON_YEAR - 1 : SEASON_YEAR;
  let L = S.last?.year === year ? S.last : null;
  if (!L && !done) L = seasonFacts(game, id);
  const arch = done ? game.archive?.at(-1) : null;
  const trophy = done ? arch?.champion === id || arch?.cup === id : game.season?.cup?.champion === id;
  return satisfactionOf({ places: L?.places ?? 0, att: L?.att ?? 1, trophy: !!trophy, met: !!c.expo?.met, miss: c.expo?.miss ?? 0, size: firmSize(c.name) });
}
/** Wynik klubu wobec celu sezonu i frekwencja wobec planu (bez 3 meczów u siebie: frekwencja jak w planie). */
function seasonFacts(game, id) {
  const club = clubById(id); const pos = positionOf(game, id, club); const { avg, games } = leagueAttendance(game, id);
  const plan = game.finance?.clubs?.[id]?.plan?.att;
  return { year: SEASON_YEAR, places: pos ? goalTarget(game, id, club) - pos : 0, att: plan && games >= 3 ? Math.round(avg / plan * 1000) / 1000 : 1 };
}

/** Firma, której umowa wygasła, losuje według zadowolenia, czy chce ją przedłużyć. Zwraca ofertę z turami albo null. */
export function makeRenewal(game, id, c, date) {
  const st = game.sponsors; const rng = rngFor(game, id, 'przedluzenie', c.id, date);
  const sat = satisfaction(game, id, c, true); const value = slotValue(game, id, c.slot);
  if (!r1000(value) || !rng.chance(renewChance(sat))) return null;
  const o = { id: `spo${++st.seq}`, slot: c.slot, name: c.name, industry: c.industry, renew: true, sat, created: date, expires: addDays(date, SP.OFFER_DAYS), value: r1000(value),
    reason: `${c.name} chce przedłużyć umowę, która wygasła ${fmtDate(c.end)}.` };
  const miss = c.expo?.miss ?? 0;
  o.bids = makeBids(rng, value, [[c.name, c.industry, firmSize(c.name), firmMul(c.name, value) * (miss ? 1 - SPONSOR.EXPO.cut : 1)]], slotYears(c.slot), true);
  if (miss) o.bids[0].miss = miss;
  o.terms = { v: 'fixed', years: defaultYears(c.slot, 'fixed'), expo: false };
  return o;
}
const turnRng = (game, id, o) => (b) => rngFor(game, id, 'tura', o.id, b.talks); // ten sam zapis i ta sama tura: ta sama decyzja

/** Przedłużenie bez umowy (firma się wycofała albo klub odmówił): po kilku dniach rozmowy z innymi firmami. */
function renewalLost(game, id, o, date) {
  const S = game.sponsors.clubs[id]; const talks = addDays(date, rngFor(game, id, 'inne-firmy', o.id).int(3, 14)); const left = o.bids[0].out;
  S.offers = S.offers.filter((x) => x !== o);
  S.queue.push({ date: talks, slot: o.slot, skip: o.name, reason: left ? `${o.name} wycofuje się z rozmów o przedłużeniu.` : `Klub odrzucił propozycję przedłużenia (${o.name}).` });
  logEvent(S, date, `${SLOT_NAMES[o.slot]}: ${left ? `${o.name} wycofuje się z rozmów o przedłużeniu.` : `klub nie przedłuża umowy (${o.name}).`}`);
  closeMail(game, o.id, null);
  return talks;
}
/** Gracz odrzuca propozycję przedłużenia. Zwraca datę rozmów z innymi firmami. */
export function declineRenewal(game, offerId, date = game.date) {
  const id = game.clubId; const o = game.sponsors?.clubs[id]?.offers.find((x) => x.id === offerId && x.renew);
  return o ? renewalLost(game, id, o, date) : null;
}

/** Nowe rozmowy o miejsce (docs/sponsoring.md): kilka firm, warunki do ustalenia. skip: firma, która nie bierze w nich udziału. */
function makeTalks(game, id, slot, date, reason, rng, prev, skip) {
  const st = game.sponsors; const S = st.clubs[id];
  const share = slot === 'extra' ? SP.EXTRA_SHARE[0] + rng.next() * (SP.EXTRA_SHARE[1] - SP.EXTRA_SHARE[0]) : null;
  const value = slotValue(game, id, slot, share);
  const old = prev ?? S.contracts.find((c) => c.slot === slot); // rozmowy przed końcem umowy (po awansie): obecna firma też może przyjść
  const [name, industry] = old && slot !== 'extra' && rng.chance(0.5) ? [old.name, old.industry] : pickFirm(rng, S, slot, value, skip);
  const o = { id: `spo${++st.seq}`, slot, name, industry, reason, created: date, expires: addDays(date, SP.OFFER_DAYS), value: r1000(value) };
  return o.value ? attachBids(game, id, o, value, rng, skip) : o;
}

/** Oferta na miejsce. Bez rozmów (SPONSOR.on = false): jedna firma i trzy warianty (stała kwota, z premiami, długoterminowa). */
export function makeOffer(game, id, slot, date, reason, rng, prev = null, skip = null) {
  if (SPONSOR.on) return makeTalks(game, id, slot, date, reason, rng, prev, skip);
  const st = game.sponsors; const S = st.clubs[id]; const club = clubById(id);
  const plan = game.finance.clubs[id].plan;
  const share = slot === 'extra' ? SP.EXTRA_SHARE[0] + rng.next() * (SP.EXTRA_SHARE[1] - SP.EXTRA_SHARE[0]) : slotShares(club, plan)[slot] ?? 0;
  const value = share * (plan?.sponsor ?? 0) * attractiveness(game, id) * (0.92 + rng.next() * 0.16);
  const old = S.contracts.find((c) => c.slot === slot);
  const [name, industry] = old && slot !== 'extra' && rng.chance(0.5) ? [old.name, old.industry] : pickFirm(rng, S, slot);
  return {
    id: `spo${++st.seq}`, slot, name, industry, reason, created: date, expires: addDays(date, SP.OFFER_DAYS), value: r1000(value),
    variants: Object.fromEntries(Object.keys(SP.VARIANTS).map((v) => [v, draftOf(v, value, slot)])),
  };
}

// ------------------------------------------------------------ Warunki i podpis
export const defaultYears = (slot, variant) => clamp(SP.VARIANTS[variant].years, ...slotYears(slot));
export const yearsRange = slotYears;

/** Dopłata za sezon z progiem frekwencji (umowa zawarta w trakcie sezonu: za miesiące, w których trwała). */
export function guaranteeBonus(c) {
  const m = c.start >= `${SEASON_YEAR}-07-01` ? (Number(c.start.slice(5, 7)) + 5) % 12 : 0;
  return r1000(c.annual * (c.expo?.up ?? 0) * (12 - m) / 12);
}

/** Gwarancja frekwencji: próg widzów z planu klubu (bez utrudnień budowy, bo to klub decyduje o budowie). */
export function attendanceGoal(game, id) {
  const plan = game.finance?.clubs?.[id]?.plan;
  if (!plan?.att) return 0;
  const cap = game.infra ? capacityOf(game, id) : null;
  const full = cap?.now ? plan.att * cap.full / cap.now : plan.att;
  return Math.floor(full * SPONSOR.EXPO.min / 10) * 10;
}
/** Gwarancję można dać przy umowach z rozmów (bez partnera dodatkowego). */
export const canGuarantee = (slot) => slot !== 'extra' && !isAutoSlot(slot);

/** Umowa, jaką firma b podpisze dziś na warunkach terms { v, years, expo }. */
export function bidDraft(game, id, o, b, terms) {
  const range = slotYears(o.slot);
  const years = clamp(terms.years ?? b.pref, ...range);
  const expo = terms.expo && canGuarantee(o.slot) ? attendanceGoal(game, id) : 0;
  const d = draftOf(terms.v, b.price, o.slot);
  d.years = years;
  d.annual = r1000(b.price * SP.VARIANTS[terms.v].base * lengthFactor(years, b.pref, range, b.len));
  if (expo) d.expo = { min: expo, up: SPONSOR.EXPO.up, miss: b.miss ?? 0 }; // licznik słabych sezonów przechodzi na nową umowę z tą samą firmą
  return d;
}

const isVariant = (v) => Object.hasOwn(SP.VARIANTS, v);
const isMode = (m) => m === 'manual' || m === 'auto';
const isPrio = (p) => Object.hasOwn(PRIORITIES, p);

/** Tryb i priorytet gracza. Domyślnie ręczny, jak przed dodaniem trybów. Nieznana wartość w zapisie: domyślna. */
export function sponsorPrefs(game) {
  const { mode, prio } = game.sponsors?.prefs ?? {};
  return { mode: isMode(mode) ? mode : 'manual', prio: isPrio(prio) ? prio : 'goal' };
}
export function setSponsorPrefs(game, patch) {
  const st = ensureSponsors(game);
  if (!st) return null;
  const p = { ...sponsorPrefs(game), ...patch };
  if (!isMode(p.mode) || !isPrio(p.prio)) return null;
  st.prefs = { mode: p.mode, prio: p.prio };
  return st.prefs;
}

/**
 * Średnie zapełnienie zakończonego sezonu. 1 lipca system infra (kolejność 55) przepisuje je do I.fill dopiero po
 * sponsorach (51), więc tego dnia czytamy licznik sezonu. W trakcie sezonu licznik dotyczy nowego sezonu, zostaje I.fill.
 */
const lastFill = (I, date) => (date.endsWith('-07-01') && I.fillN >= 3 ? I.fillSum / I.fillN : I.fill ?? null);
/** Budowa albo wniosek, które mogą zamknąć miejsca (zmiana elementu wyglądu ich nie zamyka). */
const closesSeats = (I) => [I.proj?.stadium, I.req?.stadium].some((x) => x && (x.kind ?? x.q?.kind) !== 'look');

/** Czy dyrektor obieca frekwencję: bez budowy i wniosku na stadionie, zeszły sezon pełniejszy od planu. */
function guaranteeWise(game, id, date) {
  const I = game.infra ? infraOf(game, id) : null; const plan = game.finance.clubs[id]?.plan;
  if (!I || !plan?.cap || closesSeats(I)) return false;
  const fill = lastFill(I, date);
  return fill != null && fill >= plan.att / plan.cap;
}
function prioTerms(game, id, prio, date) {
  const v = PRIO_VARIANT[prio] ?? aiVariant(clubById(id));
  return { v, years: v === 'fixed' ? null : undefined, expo: v === 'fixed' && guaranteeWise(game, id, date) };
}

/** Dyrektor prowadzi rozmowy do końca i podpisuje najlepszą ofertę. terms.years: null = długość ulubiona przez firmę. */
function directorSign(game, id, o, terms, date, by) {
  const t = { ...terms, years: terms.years === undefined ? defaultYears(o.slot, terms.v) : terms.years };
  const range = slotYears(o.slot);
  if (o.renew) {
    const r = directorRenewal(o.bids[0], clubNegotiation(game, id), o.sat, rngFor(game, id, 'dyrektor', o.id), turnRng(game, id, o));
    if (r) return signDraft(game, id, o, r, bidDraft(game, id, o, r, t), date, by);
    renewalLost(game, id, o, date);
    return null;
  }
  const b = directorTalks(o.bids, clubNegotiation(game, id), rngFor(game, id, 'dyrektor', o.id), (x) => x.price * lengthFactor(t.years ?? x.pref, x.pref, range, x.len));
  return b ? signDraft(game, id, o, b, bidDraft(game, id, o, b, t), date, by) : null;
}

/** Podpis gracza z firmą bidId na warunkach ustawionych w ofercie. */
export function signBid(game, offerId, bidId, date = game.date) {
  const id = game.clubId; const o = game.sponsors?.clubs[id]?.offers.find((x) => x.id === offerId);
  const b = o?.bids?.find((x) => x.id === bidId && !x.out);
  return b ? signDraft(game, id, o, b, bidDraft(game, id, o, b, o.terms), date, 'trener') : null;
}

/** „Zleć dyrektorowi”: dyrektor wybiera firmę i dogaduje kwotę, a rodzaj, lata i gwarancja zostają z ustawień gracza. */
export function delegateOffer(game, offerId, date = game.date) {
  const id = game.clubId; const o = game.sponsors?.clubs[id]?.offers.find((x) => x.id === offerId);
  return o?.bids && o.terms ? directorSign(game, id, o, o.terms, date, 'dyrektor') : null;
}

/** Warunki rozmów ustawione przez gracza (rodzaj umowy, lata, gwarancja frekwencji). */
export function setTerms(game, offerId, patch) {
  const o = game.sponsors?.clubs[game.clubId]?.offers.find((x) => x.id === offerId);
  if (!o?.terms) return null;
  const t = { ...o.terms, ...patch };
  if (!isVariant(t.v)) return null;
  if (patch.v && patch.v !== o.terms.v) t.years = defaultYears(o.slot, t.v);
  t.years = clamp(Math.round(t.years) || defaultYears(o.slot, t.v), ...slotYears(o.slot));
  t.expo = !!t.expo && canGuarantee(o.slot);
  return (o.terms = t);
}

/** Gracz żąda więcej od firmy. Gdy odejdą wszystkie firmy, miejsce zostaje wolne do kolejnych rozmów. */
export function askBid(game, offerId, bidId, step) {
  const id = game.clubId; const S = game.sponsors?.clubs[id];
  const o = S?.offers.find((x) => x.id === offerId); const b = o?.bids?.find((x) => x.id === bidId);
  const result = o?.renew ? b && askRenewal(b, step, o.sat, turnRng(game, id, o)(b)) : askMore(b, step);
  if (!result) return null;
  if (o.renew && result === 'left') return { result, name: b.name, price: b.price, retry: renewalLost(game, id, o, game.date), renew: true };
  let retry = null;
  if (!activeBids(o).length) {
    const rng = rngFor(game, id, 'ponownie', o.id);
    S.offers = S.offers.filter((x) => x !== o);
    if (o.slot !== 'extra') {
      retry = addDays(game.date, rng.int(...SPONSOR.RETRY));
      S.queue.push({ date: retry, slot: o.slot, reason: 'Poprzednie rozmowy skończyły się bez umowy.' });
    }
    logEvent(S, game.date, `${SLOT_NAMES[o.slot]}: wszystkie firmy odeszły od rozmów.`);
    closeMail(game, o.id, null);
  }
  return { result, name: b.name, price: b.price, retry };
}

/**
 * Podpisanie oferty (nowa umowa zastępuje dotychczasową na tym miejscu, partner dodatkowy dochodzi). Oferta z rozmowami:
 * dyrektor dogaduje najlepszą firmę na umowę danego rodzaju; oferta bez rozmów (SPONSOR.on = false): wariant z oferty.
 */
export function signOffer(game, id, offerId, variant, date, by = 'trener') {
  const o = game.sponsors?.clubs[id]?.offers.find((x) => x.id === offerId);
  if (!o || !isVariant(variant)) return null;
  if (o.bids) return directorSign(game, id, o, { v: variant, years: variant === 'fixed' ? null : undefined, expo: false }, date, by);
  const d = o.variants?.[variant];
  return d ? signDraft(game, id, o, o, d, date, by) : null;
}

function closeMail(game, offerId, chosen) {
  if (game.inbox) game.inbox = game.inbox.map((m) => (m.refs?.kind === 'sponsorOffer' && m.refs.offerId === offerId && !m.resolved ? { ...m, resolved: true, read: true, chosen } : m));
}

function signDraft(game, id, o, firm, d, date, by) {
  const st = game.sponsors; const S = st.clubs[id]; const variant = d.variant;
  const prev = o.slot !== 'extra' ? S.contracts.find((c) => c.slot === o.slot) : null;
  if (prev) S.contracts = S.contracts.filter((c) => c !== prev);
  const c = contractOf(st, o.slot, firm.name, firm.industry, d, date, seasonEnd(d.years));
  if (d.expo) c.expo = d.expo;
  if (prev?.paid === date.slice(0, 7)) c.paid = prev.paid; // nowa umowa w miejsce opłaconej w tym miesiącu
  S.contracts.push(c);
  S.offers = S.offers.filter((x) => x.id !== o.id);
  logEvent(S, date, `${SLOT_NAMES[o.slot]}: ${c.name} (${c.industry}), ${VARIANT_NAMES[variant].toLowerCase()}, ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}.${by === 'zarząd' ? ' Wybór zarządu.' : by === 'dyrektor' ? ' Podpis dyrektora.' : ''}`);
  closeMail(game, o.id, variant);
  return c;
}

function logEvent(S, date, text, amount = null) {
  S.log.unshift({ date, text, ...(amount != null ? { amount: Math.round(amount) } : {}) });
  if (S.log.length > 20) S.log.length = 20;
}

const msg = (date, o) => createMessage({ date, category: 'club', from: 'Dział marketingu', priority: 'info', ...o });

const lostMessage = (o, date) => msg(date, { key: `sponsor-wycofanie:${o.id}`, priority: 'important', subject: `Firma wycofała się z rozmów: ${o.name}`, body: `${o.name} nie przedłuży umowy (${SLOT_NAMES[o.slot].toLowerCase()}), bo rozmowy o wyższej kwocie się nie udały. W ciągu dwóch tygodni przyjdą oferty innych firm.` });
export const MOODS = [[70, 'bardzo zadowolona'], [55, 'zadowolona'], [40, 'umiarkowanie zadowolona'], [0, 'niezadowolona']];
export const moodOf = (sat) => MOODS.find(([min]) => sat >= min)[1];

/** Propozycja przedłużenia od dotychczasowej firmy. */
function renewalMessage(game, o) {
  const b = o.bids[0];
  return createMessage({
    date: o.created, key: `sponsor-przedluzenie:${o.id}`, category: 'club', from: 'Dział marketingu', priority: 'important',
    subject: `${o.name} chce przedłużyć umowę`,
    body: `${o.reason} Firma jest ${moodOf(o.sat)} ze współpracy (${SLOT_NAMES[o.slot].toLowerCase()}) i proponuje ${fmtZl(r1000(b.price))} rocznie przy stałej kwocie, najchętniej na ${b.pref} ${yearsWord(b.pref)}.${b.miss ? ' Kwota jest o 10 % niższa po sezonie z frekwencją poniżej progu.' : ''}\n\nW zakładce Klub, Sponsorzy możesz negocjować do ${fmtDate(o.expires)}: masz najwyżej ${SPONSOR.RENEW.turns} tury, a po każdej firma zgadza się, odmawia albo wycofuje. Możesz też wybrać tutaj rodzaj umowy, wtedy rozmowy poprowadzi ${directorWho(game).replace(/^(Dyrektor|Zarząd)/, (w) => w.toLowerCase())}. Tak samo stanie się po terminie.`,
    actions: Object.keys(VARIANT_NAMES).map((k) => ({ id: k, label: VARIANT_NAMES[k] })), refs: { kind: 'sponsorOffer', offerId: o.id }, optional: true,
  });
}

/** Wiadomość o rozmowach: firmy z pierwszymi kwotami. Przyciski: dyrektor dogaduje umowę wybranego rodzaju. */
function talksMessage(game, o) {
  const single = o.bids.length === 1;
  const firms = o.bids.map((b) => `${b.name} (${firmKind(b)}): ${fmtZl(r1000(b.price))} rocznie, najchętniej na ${b.pref} ${yearsWord(b.pref)}`);
  return createMessage({
    date: o.created, key: `sponsor-oferta:${o.id}`, category: 'club', from: 'Dział marketingu', priority: 'important',
    subject: single ? `Oferta sponsorska: ${o.bids[0].name}` : `Rozmowy ze sponsorami: ${SLOT_NAMES[o.slot].toLowerCase()}`,
    body: `${o.reason} ${single ? 'Zgłosiła się jedna firma' : `O miejsce (${SLOT_NAMES[o.slot].toLowerCase()}) starają się ${o.bids.length} firmy`}. Pierwsze kwoty przy umowie ze stałą kwotą:\n\n${firms.join('\n')}\n\nSam negocjujesz w zakładce Klub, Sponsorzy do ${fmtDate(o.expires)}. Możesz też wybrać tutaj rodzaj umowy, a szczegóły dogada ${directorWho(game).replace(/^Dyrektor/, 'dyrektor').replace(/^Zarząd/, 'zarząd')}. Bez decyzji podpisze najlepszą ofertę ze stałą kwotą.`,
    actions: Object.keys(VARIANT_NAMES).map((k) => ({ id: k, label: VARIANT_NAMES[k] })), refs: { kind: 'sponsorOffer', offerId: o.id }, optional: true,
  });
}

/** Wiadomość o umowie podpisanej przez dyrektora (tryb automatyczny albo minął termin rozmów ręcznych). */
function directorMessage(game, c, date, late) {
  const who = directorWho(game);
  const prio = PRIORITIES[sponsorPrefs(game).prio].toLowerCase();
  return createMessage({
    date, key: `${late ? 'sponsor-zarzad' : 'sponsor-umowa'}:${c.id}`, category: 'club', from: 'Dyrektor sportowy', priority: 'info',
    subject: `Umowa sponsorska podpisana: ${c.name}`,
    body: `${late ? 'Rozmowy czekały dwa tygodnie bez decyzji. ' : ''}${who} podpisuje umowę (${SLOT_NAMES[c.slot].toLowerCase()}): ${c.name}, ${VARIANT_NAMES[c.variant].toLowerCase()}, ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}. Premie: ${bonusText(c.bonuses)}.${c.expo ? ` Klub gwarantuje średnio ${people(c.expo.min)} widzów w meczach ligowych u siebie i za to po sezonie dostanie ${fmtZl(guaranteeBonus(c))} premii.` : ''}${late ? '' : ` Priorytet: ${prio}. Zmienisz go w zakładce Klub, Sponsorzy.`}`,
  });
}

function offerMessage(o) {
  const v = o.variants;
  const lines = [
    `${VARIANT_NAMES.fixed}: ${fmtZl(v.fixed.annual)} rocznie przez ${v.fixed.years} ${yearsWord(v.fixed.years)}, bez premii. Po spadku obniżka o 50 % albo zerwanie umowy.`,
    `${VARIANT_NAMES.bonus}: ${fmtZl(v.bonus.annual)} rocznie przez ${v.bonus.years} ${yearsWord(v.bonus.years)} plus premie: ${bonusText(v.bonus.bonuses)}. Po spadku obniżka o 40 %.`,
    `${VARIANT_NAMES.long}: ${fmtZl(v.long.annual)} rocznie przez ${v.long.years} ${yearsWord(v.long.years)}, co roku +3 %, premia za podium ${fmtZl(v.long.bonuses.top3 ?? 0)}. Po spadku obniżka o 30 %, bez zerwania.`,
  ];
  return createMessage({
    date: o.created, key: `sponsor-oferta:${o.id}`, category: 'club', from: 'Dział marketingu', priority: 'important',
    subject: `Oferta sponsorska: ${SLOT_NAMES[o.slot].toLowerCase()}, ${o.name}`,
    body: `${o.reason} Nowa oferta: ${o.name} (${o.industry}), ${SLOT_NAMES[o.slot].toLowerCase()}, w trzech wariantach:\n\n${lines.join('\n')}\n\nWybierz wariant tutaj albo w zakładce Klub, Sponsorzy do ${fmtDate(o.expires)}. Bez decyzji zarząd podpisze wariant ze stałą kwotą.`,
    actions: Object.keys(VARIANT_NAMES).map((k) => ({ id: k, label: VARIANT_NAMES[k] })), refs: { kind: 'sponsorOffer', offerId: o.id }, optional: true,
  });
}
export const yearsWord = (n) => (n === 1 ? 'rok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'lata' : 'lat');
export const bonusText = (b) => Object.entries(b ?? {}).map(([k, v]) => `${BONUS_NAMES[k]} ${fmtZl(v)}`).join(', ') || 'brak';

registerDecision('sponsorOffer', (game, m, action) => {
  const o = game.sponsors?.clubs[game.clubId]?.offers.find((x) => x.id === m.refs.offerId);
  const c = signOffer(game, game.clubId, m.refs.offerId, action, game.date);
  if (!c && o?.renew && o.bids[0].out) return [lostMessage(o, game.date)];
  return c ? [msg(game.date, { key: `sponsor-umowa:${c.id}`, subject: `Umowa podpisana: ${c.name}`, body: `${SLOT_NAMES[c.slot]}: ${c.name} (${c.industry}), ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}.` })] : [];
});

/** Nowa oferta: gracz dostaje ją w poczcie i zakładce, klub AI podpisuje od razu wariant według celu. */
function offerFor(game, id, slot, date, reason, rng, out, prev = null, skip = null) {
  const S = game.sponsors.clubs[id];
  if (slot !== 'extra' && S.offers.some((o) => o.slot === slot)) return;
  const o = makeOffer(game, id, slot, date, reason, rng, prev, skip);
  if (!o.value) return;
  present(game, id, o, date, out);
}
function present(game, id, o, date, out) {
  const S = game.sponsors.clubs[id];
  S.offers.push(o);
  if (o.bids) {
    const user = id === game.clubId;
    if (user && sponsorPrefs(game).mode === 'manual') { out.push(o.renew ? renewalMessage(game, o) : talksMessage(game, o)); return; }
    const c = directorSign(game, id, o, prioTerms(game, id, user ? sponsorPrefs(game).prio : 'goal', date), date, user ? 'dyrektor' : 'zarząd');
    if (user) out.push(c ? directorMessage(game, c, date, false) : lostMessage(o, date));
    return;
  }
  if (id === game.clubId) out.push(offerMessage(o));
  else signOffer(game, id, o.id, aiVariant(clubById(id)), date, 'zarząd');
}

// ------------------------------------------------------------ Zdarzenia
const canEvent = (S, date) => S.lastEvent !== date.slice(0, 7); // najwyżej jedno zdarzenie losowe w miesiącu

/** Dwa słabe sezony na trybunach: firma robi sezon przerwy, miejsce stoi puste do rozmów z innymi firmami. */
function pauseFirm(game, id, S, c, date, rng, out) {
  (S.pause ??= {})[c.name] = SEASON_YEAR;
  const talks = addDays(date, rng.int(...SPONSOR.RETRY));
  S.queue.push({ date: talks, slot: c.slot, reason: `${c.name} robi sezon przerwy, więc miejsce czeka na inną firmę.` });
  logEvent(S, date, `${c.name} robi sezon przerwy po dwóch sezonach z frekwencją poniżej progu (${SLOT_NAMES[c.slot].toLowerCase()}).`);
  if (id === game.clubId) out.push(msg(date, { key: `sponsor-przerwa:${c.id}`, priority: 'important', subject: `Sponsor robi przerwę: ${c.name}`, body: `Drugi sezon z rzędu na trybunach było mniej widzów, niż klub gwarantował, dlatego ${c.name} nie przedłuża umowy (${SLOT_NAMES[c.slot].toLowerCase()}) i wróci do rozmów najwcześniej za rok. Rozmowy z innymi firmami zaczną się ok. ${fmtDate(talks)}. Do tego czasu miejsce nie zarabia.` }));
}

function seasonStart(game, id, S, date, rng, out) {
  const club = clubById(id); const user = id === game.clubId;
  const plan = game.finance.clubs[id].plan;
  const tierWas = S.tier; S.tier = club.tier;
  // Spadek: działa tylko klauzula spadkowa, słabe sezony na trybunach się nie liczą
  if (tierWas && club.tier > tierWas) for (const c of S.contracts) if (c.expo?.miss) { c.expo.miss = 0; delete c.expo.deep; }
  if (S.pause) for (const n of Object.keys(S.pause)) if (S.pause[n] < SEASON_YEAR) delete S.pause[n];
  // Wygasłe umowy: oferty na te miejsca; pakiet partnerów odnawia się sam; partner dodatkowy odchodzi
  for (const c of S.contracts.filter((x) => x.end < date && !(SPONSOR.on && x.slot === 'boards'))) {
    S.contracts = S.contracts.filter((x) => x !== c);
    if (c.slot === 'extra') { logEvent(S, date, `Wygasła umowa partnera: ${c.name}.`); continue; }
    if (c.slot === 'partners') {
      const value = slotShares(club, plan, game).partners * (plan?.sponsor ?? 0) * attractiveness(game, id) * (0.92 + rng.next() * 0.16);
      const n = contractOf(game.sponsors, 'partners', c.name, c.industry, draftOf('fixed', value, 'partners'), date, seasonEnd(1));
      if (SPONSOR.on) {
        const r = rngFor(game, id, 'pakiet', n.id); const now = usedNames(S);
        n.firms = packFirms(r, S, n.annual, (c.firms ?? []).filter((x) => !now.has(x) && r.chance(SPONSOR.PACK.renew)));
      }
      S.contracts.push(n);
      logEvent(S, date, `Pakiet partnerów odnowiony na sezon: ${fmtZl(n.annual)}.`);
      continue;
    }
    if (c.expo?.miss >= 2 && c.expo.deep) { pauseFirm(game, id, S, c, date, rng, out); continue; }
    if (!SPONSOR.on) { offerFor(game, id, c.slot, date, `Wygasła umowa: ${c.name}.`, rng, out, c); continue; }
    const renewal = S.offers.some((o) => o.slot === c.slot) ? null : makeRenewal(game, id, c, date);
    if (renewal) present(game, id, renewal, date, out);
    else offerFor(game, id, c.slot, date, `Wygasła umowa: ${c.name}. Firma nie zaproponowała przedłużenia.`, rng, out, null, c.name);
  }
  // Wzrost umów długoterminowych (co roku +3 %)
  for (const c of S.contracts) if (c.growth && c.start < date) c.annual = r1000(c.annual * (1 + c.growth));
  // Gwarancja frekwencji po zmianie ligi: próg przeliczony jak frekwencja w planie klubu
  if (tierWas && club.tier !== tierWas) for (const c of S.contracts) if (c.expo) c.expo.min = Math.round(c.expo.min * (FIN.K_ATT[club.tier] ?? FIN.K_ATT[4]) / (FIN.K_ATT[tierWas] ?? FIN.K_ATT[4]) / 10) * 10;
  if (tierWas && club.tier < tierWas) {
    // Awans: klauzula awansu dla sponsora głównego i rękawa, oferty na wolne i kończące się miejsca w ciągu 14 dni
    for (const c of S.contracts) if (c.slot === 'main' || c.slot === 'sleeve') c.annual = r1000(c.annual * (1 + SP.PROMO_RAISE));
    logEvent(S, date, 'Awans: klauzula awansu podnosi umowy sponsora głównego i rękawa o 50 %.');
    if (user) out.push(msg(date, { key: `sponsor-awans:${SEASON_YEAR}`, subject: 'Sponsorzy po awansie', body: 'Klauzula awansu podnosi umowy sponsora głównego i rękawa o 50 %. W ciągu dwóch tygodni dział marketingu przedstawi oferty na wolne i kończące się miejsca.' }));
    const shares = slotShares(club, plan, game);
    for (const slot of Object.keys(SP.SLOTS)) {
      if (isAutoSlot(slot) || !shares[slot]) continue;
      const c = S.contracts.find((x) => x.slot === slot);
      if (!c || c.end <= seasonEnd(1)) S.queue.push({ date: addDays(date, rng.int(3, 14)), slot, reason: 'Po awansie sponsorzy chcą rozmawiać o nowej umowie.' });
    }
  } else if (tierWas && club.tier > tierWas) {
    // Spadek: obniżki z klauzul, zerwania umów z klauzulą rozwiązania, pakiet partnerów -30 %
    const lines = [];
    for (const c of [...S.contracts]) {
      if (c.slot === 'boards') continue; // nowy cennik niżej, już z puli niższej ligi
      if (c.relegation?.terminate && rng.chance(SP.TERMINATE_P)) {
        S.contracts = S.contracts.filter((x) => x !== c);
        lines.push(`Zerwana umowa: ${c.name} (${SLOT_NAMES[c.slot].toLowerCase()}).`);
        if (c.slot !== 'extra') offerFor(game, id, c.slot, date, `Po spadku sponsor zerwał umowę (${c.name}).`, rng, out);
      } else {
        c.annual = r1000(c.annual * (1 - (c.relegation?.cut ?? SP.PARTNERS_CUT)));
        lines.push(`${c.name}: obniżka o ${Math.round((c.relegation?.cut ?? SP.PARTNERS_CUT) * 100)} %.`);
      }
    }
    logEvent(S, date, `Spadek: ${lines.join(' ')}`);
    if (user) out.push(msg(date, { key: `sponsor-spadek:${SEASON_YEAR}`, priority: 'important', subject: 'Sponsorzy po spadku', body: `Klauzule spadkowe w umowach sponsorskich:\n${lines.join('\n')}` }));
  }
  // Wolne miejsca (np. większy stadion pozwala sprzedać nazwę): oferta w ciągu 14 dni
  const shares = slotShares(club, plan, game);
  for (const slot of Object.keys(SP.SLOTS)) {
    if (isAutoSlot(slot) || !shares[slot] || S.contracts.some((c) => c.slot === slot) || S.offers.some((o) => o.slot === slot) || S.queue.some((q) => q.slot === slot)) continue;
    S.queue.push({ date: addDays(date, rng.int(3, 14)), slot, reason: `Wolne miejsce: ${SLOT_NAMES[slot].toLowerCase()}.` });
  }
  if (SPONSOR.on) boardsSeason(game, id, S, date, rngFor(game, id, 'bandy', date));
  // Trofeum w poprzednim sezonie: dodatkowa oferta (nowy partner albo podwyżka)
  const last = game.archive?.at(-1);
  if (last && (last.champion === id || last.cup === id)) S.queue.push({ date: addDays(date, rng.int(5, 20)), slot: 'extra', kind: 'extra', reason: last.champion === id ? 'Mistrzostwo przyciąga sponsorów.' : 'Puchar Polski przyciąga sponsorów.' });
}

/** Dodatkowe zdarzenie po awansie do pucharów albo trofeum: nowy partner (oferta) albo podwyżka u sponsora głównego. */
function extraEvent(game, id, S, q, date, rng, out) {
  const main = S.contracts.find((c) => c.slot === 'main');
  if (main && rng.chance(0.5)) {
    const add = r1000(main.annual * SP.RAISE);
    main.annual += add;
    logEvent(S, date, `Podwyżka od sponsora głównego (${main.name}): ${fmtZl(add)} rocznie. ${q.reason}`);
    if (id === game.clubId) out.push(msg(date, { key: `sponsor-podwyzka:${main.id}:${date}`, subject: `Podwyżka od sponsora: ${main.name}`, body: `${q.reason} Sponsor główny (${main.name}) podnosi umowę o ${fmtZl(add)} rocznie, do ${fmtZl(main.annual)}.` }));
  } else offerFor(game, id, 'extra', date, q.reason, rng, out);
}

function monthly(game, id, S, date, rng, out, uefaLeague) {
  const month = date.slice(0, 7); const user = id === game.clubId;
  // Awans do fazy ligowej UEFA: dodatkowe zdarzenie raz w sezonie
  if (uefaLeague.has(id) && S.flags.uefa !== SEASON_YEAR) { S.flags.uefa = SEASON_YEAR; S.queue.push({ date, slot: 'extra', kind: 'extra', reason: 'Gra w fazie ligowej pucharów UEFA przyciąga sponsorów.' }); }
  if (month.endsWith('-07') || month.endsWith('-06') || !canEvent(S, date)) return;
  // Kłopoty sponsora: zerwanie umowy przed czasem
  for (const c of S.contracts) {
    if (isAutoSlot(c.slot) || !rng.chance(SP.TROUBLE_P / 12)) continue;
    S.contracts = S.contracts.filter((x) => x !== c); S.lastEvent = month;
    logEvent(S, date, `Sponsor w kłopotach finansowych zrywa umowę: ${c.name} (${SLOT_NAMES[c.slot].toLowerCase()}).`);
    if (user) out.push(msg(date, { key: `sponsor-klopoty:${c.id}`, priority: 'important', subject: `Sponsor zrywa umowę: ${c.name}`, body: `Sponsor ${c.name} ma kłopoty finansowe i rozwiązuje umowę przed czasem (${SLOT_NAMES[c.slot].toLowerCase()}). Dział marketingu szuka nowego sponsora; oferta przyjdzie w ciągu dwóch tygodni.` }));
    if (c.slot !== 'extra') S.queue.push({ date: addDays(date, rng.int(5, 14)), slot: c.slot, reason: `Sponsor zerwał umowę przed czasem (${c.name}).` });
    return;
  }
  // Nowy mały partner (1-3 % puli, rok)
  if (rng.chance(SP.NEW_PARTNER_P)) {
    const plan = game.finance.clubs[id].plan;
    const value = (SP.NEW_PARTNER[0] + rng.next() * (SP.NEW_PARTNER[1] - SP.NEW_PARTNER[0])) * (plan?.sponsor ?? 0);
    if (value < 1000) return;
    const [name, industry] = pickFirm(rng, S, 'extra', value);
    const c = contractOf(game.sponsors, 'extra', name, industry, { ...draftOf('fixed', SPONSOR.on ? value * firmMul(name, value) : value, 'extra'), years: 1, relegation: { cut: SP.PARTNERS_CUT, terminate: true } }, date, seasonEnd(1));
    S.contracts.push(c); S.lastEvent = month;
    logEvent(S, date, `Nowy partner: ${name} (${industry}), ${fmtZl(c.annual)} rocznie.`);
    if (user) out.push(msg(date, { key: `sponsor-partner:${c.id}`, subject: `Nowy partner klubu: ${name}`, body: `Nowy partner klubu do ${fmtDate(c.end)}: ${name} (${industry}), ${fmtZl(c.annual)} rocznie.` }));
  }
}

/** Premie sponsorów: mistrzostwo i podium (koniec ligi), Puchar Polski, faza ligowa UEFA. */
function payBonus(game, id, S, key, date, out) {
  let sum = 0;
  for (const c of S.contracts) {
    const amt = c.bonuses?.[key];
    if (!amt || c.bonusPaid?.[key] === SEASON_YEAR) continue;
    (c.bonusPaid ??= {})[key] = SEASON_YEAR;
    book(game.finance, id, date, 'in', 'sponsor', amt, `Premia sponsora: ${c.name} (${BONUS_NAMES[key]})`);
    sum += amt;
  }
  if (!sum) return;
  S.bonus[SEASON_YEAR] = (S.bonus[SEASON_YEAR] ?? 0) + sum;
  logEvent(S, date, `Premie sponsorów za ${BONUS_NAMES[key]}.`, sum);
  if (id === game.clubId) out.push(msg(date, { key: `sponsor-premia:${key}:${SEASON_YEAR}`, subject: `Premie sponsorów: ${fmtZl(sum)}`, body: `Sponsorzy wypłacają premie za ${BONUS_NAMES[key]}: ${fmtZl(sum)}.` }));
}

/** Średnia widownia w meczach ligowych u siebie w tym sezonie: { avg, games }. */
export function leagueAttendance(game, id) {
  const comp = compOfClub(clubById(id));
  let sum = 0; let n = 0;
  for (const f of game.fixtures ?? []) if (f.comp === comp && f.home === id && f.played && f.attendance != null) { sum += f.attendance; n += 1; }
  return { avg: n ? Math.round(sum / n) : 0, games: n };
}

/** Średnia widownia z zeszłego sezonu: { avg, est }. est: pierwszy sezon gry, średnia z danych klubu. Brak danych: null. */
export function lastAttendance(game, id) {
  const avg = game.sponsors?.clubs[id]?.att?.[SEASON_YEAR - 1];
  if (avg) return { avg, est: false };
  const data = game.archive?.length ? 0 : clubFinanceData(clubById(id)).frekwencja;
  return data ? { avg: data, est: true } : null;
}

const people = (x) => Math.round(x).toLocaleString('pl-PL');
/** Umowy z progiem frekwencji, które liczą się w tym sezonie (podpisana od 1 stycznia: od nowego sezonu). */
export const countsThisSeason = (c) => !!c.expo && c.start < `${SEASON_YEAR + 1}-01-01`;

/**
 * Koniec ligi: rozliczenie progu frekwencji. Próg osiągnięty: dopłata i licznik słabych sezonów od zera. Poniżej progu:
 * bez kary, licznik rośnie (skutki przy odnowieniu). Umowa zawarta przed tą zmianą (expo.fine) zostaje na dawnych warunkach.
 */
function settleGuarantee(game, id, S, date, out) {
  const { avg, games } = leagueAttendance(game, id);
  if (!games) return;
  if (SPONSOR.on) S.last = seasonFacts(game, id); // do zadowolenia firm 1 lipca
  if (SPONSOR.on) S.att = { ...(S.att?.[SEASON_YEAR - 1] ? { [SEASON_YEAR - 1]: S.att[SEASON_YEAR - 1] } : {}), [SEASON_YEAR]: avg };
  const user = id === game.clubId; const E = SPONSOR.EXPO; const proc = (x) => `${Math.round(x * 100)} %`;
  for (const c of S.contracts.filter((x) => countsThisSeason(x) && x.end >= date)) {
    const X = c.expo; const facts = `średnio ${people(avg)} widzów, próg ${people(X.min)}`;
    if (X.fine) {
      if (avg >= X.min) { logEvent(S, date, `Gwarancja frekwencji spełniona (${c.name}): ${facts}.`); continue; }
      const fine = r1000(c.annual * X.fine);
      book(game.finance, id, date, 'out', 'sponsorFine', fine, `Kara umowna: ${c.name} (frekwencja)`);
      logEvent(S, date, `Gwarancja frekwencji niespełniona (${c.name}): ${facts}. Kara ${fmtZl(fine)}.`);
      if (user) out.push(msg(date, { key: `sponsor-kara:${c.id}:${SEASON_YEAR}`, priority: 'important', subject: `Kara od sponsora: ${fmtZl(fine)}`, body: `Średnia widownia w meczach ligowych u siebie to ${people(avg)}, a w umowie z firmą ${c.name} klub gwarantował ${people(X.min)}. Klub oddaje ${proc(X.fine)} rocznej kwoty: ${fmtZl(fine)}.` }));
    } else if (avg >= X.min) {
      X.miss = 0; X.met = true; delete X.deep;
      const sum = guaranteeBonus(c);
      book(game.finance, id, date, 'in', 'sponsor', sum, `Premia sponsora: ${c.name} (frekwencja)`);
      S.bonus[SEASON_YEAR] = (S.bonus[SEASON_YEAR] ?? 0) + sum;
      logEvent(S, date, `Premia za frekwencję (${c.name}): ${facts}.`, sum);
      if (user) out.push(msg(date, { key: `sponsor-premia:frekwencja:${c.id}:${SEASON_YEAR}`, subject: `Premia za frekwencję: ${fmtZl(sum)}`, body: `${c.name} dopłaca za pełne trybuny: ${facts}. Premia: ${fmtZl(sum)}.` }));
    } else {
      X.miss = (X.miss ?? 0) + 1; delete X.met;
      if (avg < X.min * (1 - E.deep)) X.deep = true; else delete X.deep;
      logEvent(S, date, `Bez premii za frekwencję (${c.name}): ${facts}.`);
      const next = X.miss >= 2 && X.deep ? 'To drugi taki sezon z rzędu i bardzo daleko od progu. Jeśli umowa teraz się kończy, firma zrobi sezon przerwy.' : `${c.name} jest mniej zadowolona, więc rzadziej zaproponuje przedłużenie, a jeśli to zrobi, da o ${proc(E.cut)} mniej.`;
      if (user) out.push(msg(date, { key: `sponsor-frekwencja:${c.id}:${SEASON_YEAR}`, priority: 'important', subject: `Bez premii za frekwencję: ${c.name}`, body: `W meczach ligowych u siebie było ${facts}. Klub nie dostanie premii ${fmtZl(guaranteeBonus(c))}. Kary nie ma. ${next} Dobry kolejny sezon kasuje ten wynik, a po spadku z ligi liczy się tylko klauzula spadkowa.` }));
    }
  }
}

/** Po rundzie jesiennej: umowy klubu poniżej progu i średnia, jakiej trzeba wiosną ({ c, avg, need }; need null: brak meczów). */
export function autumnShortfall(game, id, date = game.date) {
  if (date < `${SEASON_YEAR + 1}-01-01`) return [];
  const { avg, games } = leagueAttendance(game, id);
  if (!games) return [];
  const comp = compOfClub(clubById(id));
  const left = (game.fixtures ?? []).filter((f) => f.comp === comp && f.home === id && !f.played).length;
  return (game.sponsors?.clubs[id]?.contracts ?? []).filter((c) => countsThisSeason(c) && avg < c.expo.min)
    .map((c) => ({ c, avg, need: left ? Math.ceil((c.expo.min * (games + left) - avg * games) / left) : null }));
}
function autumnWarning(game, id, date, out) {
  const list = autumnShortfall(game, id, date).filter((x) => x.need);
  if (!list.length) return;
  out.push(msg(date, { key: `sponsor-frekwencja:jesien:${SEASON_YEAR}`, priority: 'important', subject: 'Sponsorzy: frekwencja poniżej progu', body: `Jesienią w meczach ligowych u siebie było średnio ${people(list[0].avg)} widzów. To za mało w umowach:\n\n${list.map(({ c, need }) => `${c.name}: próg ${people(c.expo.min)}, wiosną potrzeba średnio ${people(need)}. ${c.expo.fine ? `Kara poniżej progu: ${fmtZl(r1000(c.annual * c.expo.fine))}.` : `Do zdobycia: ${fmtZl(guaranteeBonus(c))}.`}`).join('\n')}` }));
}

// ------------------------------------------------------------ Dzień
export function sponsorsDay(game, date) {
  if (!game.finance || !game.world) return [];
  const st = ensureSponsors(game);
  const out = [];
  const month = date.slice(0, 7);
  const first = date.endsWith('-01');
  const F = game.finance;
  // Rozstrzygnięcia sezonu do premii
  const leagueEnd = {};
  for (const comp of LEAGUE_COMPS) {
    if (F.merit?.[comp] !== date) continue;
    standings(game.fixtures.filter((f) => f.comp === comp), compClubIds(comp)).forEach((r, i) => { leagueEnd[r.id] = i + 1; });
  }
  let cupWinner = null;
  if (st.cup !== SEASON_YEAR) {
    const fin = game.fixtures?.find((f) => f.comp === 'pp' && f.round === 'F' && f.played);
    if (fin) { st.cup = SEASON_YEAR; cupWinner = winnerOf(fin); }
  }
  const uefaLeague = new Set();
  if (first) for (const f of game.fixtures ?? []) if (f.comp === 'uefa' && f.round === 'league') { uefaLeague.add(f.home); uefaLeague.add(f.away); }

  for (const [id, S] of Object.entries(st.clubs)) {
    const club = clubById(id);
    if (!club || !F.clubs[id]) continue;
    const rng = S.season !== SEASON_YEAR || S.queue.length || first ? rngFor(game, id, date) : null; // losowanie tylko w dniu zdarzeń
    if (S.season !== SEASON_YEAR) { S.season = SEASON_YEAR; seasonStart(game, id, S, date, rng, out); }
    // Kolejka ofert i zdarzeń
    if (S.queue.length) {
      const due = S.queue.filter((q) => q.date <= date);
      S.queue = S.queue.filter((q) => q.date > date);
      for (const q of due) {
        if (q.kind === 'extra') {
          if (!canEvent(S, date)) { S.queue.push({ ...q, date: `${addDays(`${month}-28`, 7).slice(0, 7)}-01` }); continue; }
          S.lastEvent = month; extraEvent(game, id, S, q, date, rng, out);
        } else offerFor(game, id, q.slot, date, q.reason, rng, out, null, q.skip);
      }
    }
    // Oferty: gracz ma 14 dni, potem zarząd podpisuje stałą kwotę; kluby AI (np. po zmianie pracy trenera) od razu
    for (const o of [...S.offers]) {
      if (o.bids) {
        const user = id === game.clubId; const P = sponsorPrefs(game);
        const late = user && P.mode === 'manual';
        if (late && o.expires >= date) continue;
        const c = directorSign(game, id, o, prioTerms(game, id, !user ? 'goal' : late ? 'cash' : P.prio, date), date, user ? 'dyrektor' : 'zarząd');
        if (user && (c || o.renew)) out.push(c ? directorMessage(game, c, date, late) : lostMessage(o, date));
        continue;
      }
      if (id !== game.clubId) signOffer(game, id, o.id, aiVariant(club), date, 'zarząd');
      else if (o.expires < date) {
        const c = signOffer(game, id, o.id, 'fixed', date, 'zarząd');
        if (c) out.push(msg(date, { key: `sponsor-zarzad:${c.id}`, subject: `Zarząd podpisał umowę: ${c.name}`, body: `Oferta czekała dwa tygodnie bez decyzji, więc zarząd podpisał wariant ze stałą kwotą: ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}.` }));
      }
    }
    if (id === game.clubId && date === `${SEASON_YEAR + 1}-01-01`) autumnWarning(game, id, date, out);
    if (first) monthly(game, id, S, date, rng, out, uefaLeague);
    if (first && SPONSOR.on) boardsMonth(game, id, S, date);
    // Wpływy: 1/12 rocznej kwoty każdej umowy raz w miesiącu (umowa podpisana w trakcie miesiąca też)
    for (const c of S.contracts) {
      if (c.paid === month || c.start > date || c.end < date) continue;
      c.paid = month;
      book(F, id, date, 'in', 'sponsor', c.annual / 12);
    }
    // Premie
    if (leagueEnd[id] === 1) payBonus(game, id, S, 'title', date, out);
    if (leagueEnd[id] && leagueEnd[id] <= 3) payBonus(game, id, S, 'top3', date, out);
    if (cupWinner === id) payBonus(game, id, S, 'cup', date, out);
    if (uefaLeague.has(id)) payBonus(game, id, S, 'uefaLeague', date, out);
    if (leagueEnd[id]) settleGuarantee(game, id, S, date, out);
  }
  return out;
}

registerDailySystem({ id: 'sponsors', order: 51, run(game, date) { return { messages: sponsorsDay(game, date) }; } });

// ------------------------------------------------------------ Dla widoku
/** Podsumowanie dla zakładki Klub > Sponsorzy. */
export function sponsorSummary(game) {
  const st = ensureSponsors(game);
  const S = st?.clubs[game.clubId];
  if (!S) return null;
  const order = Object.keys(SLOT_NAMES);
  const contracts = [...S.contracts].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot) || b.annual - a.annual);
  const total = contracts.reduce((s, c) => s + c.annual, 0);
  const main = contracts.find((c) => c.slot === 'main') ?? null;
  const next = contracts.filter((c) => !isAutoSlot(c.slot) && c.slot !== 'extra').sort((a, b) => a.end.localeCompare(b.end))[0] ?? null;
  return { contracts, offers: S.offers, log: S.log, total, main, next, bonusSeason: S.bonus[SEASON_YEAR] ?? 0, pool: game.finance.clubs[game.clubId]?.plan?.sponsor ?? 0,
    prefs: sponsorPrefs(game), boards: SPONSOR.on ? boardsOf(game, game.clubId) : null,
    naming: !!slotShares(clubById(game.clubId), game.finance.clubs[game.clubId]?.plan, game).naming };
}
