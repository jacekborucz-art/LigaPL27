// Infrastruktura klubów: stadion, baza treningowa i akademia (poziomy 1-10). Model, źródła i wzory: docs/infrastruktura.md
// (skrót w docs/finanse.md, „Infrastruktura”). Wszystkie liczby oznaczone [SZAC] to założenia balansowe.
//
// Zasada: efekty liczą się względem poziomu startowego klubu, więc pierwszego dnia gry nic się nie zmienia
// (przychód z widza = naKibica x M(L) / M(L_start), rozwój x f(L) / f(L_start) itd.). Utrzymanie obiektów zastępuje
// część dotychczasowych kosztów klubu (ops): w dniu startu ops - kredyt + utrzymanie = ops.
//
// Inwestycja nie rusza od razu: wniosek (submitRequest) przechodzi etapy z rejestru STAGES (zarząd, potem pozwolenie
// miasta dla stadionu i bazy współfinansowanej przez miasto), a po ostatniej zgodzie startProject rusza z budową.
// Te same zasady dla klubu gracza i klubów AI (AI bez poczty).
//
// Stan gry: game.infra = { v, clubs: { [id]: { stadium, training, academy, start: {...}, seats, fans, fund,
//   proj: { stadium, training, academy }, req: { [tor]: wniosek }, reqLast: { [tor]: { result, stage, date, why, until } },
//   fillSum, fillN, fill, licence } }, july }.

import { Rng, clamp } from '../core/rng.js';
import { registerDailySystem, addDays } from '../core/gameLoop.js';
import { createMessage } from '../core/inbox.js';
import { clubById } from '../data/clubs_pl.js';
import { clubFinanceData } from '../data/finanse_klubow.js';
import { FIN, book } from './finance.js';
import { ownerOf } from './owners.js';
import { clubStage } from './reputation.js';
import { fmtDate } from '../ui/dom.js';
import { lookQuote, ELEMENTS } from './stadiumSpec.js';

const M = 1e6;
export const TRACKS = ['stadium', 'training', 'academy'];
export const TRACK_NAMES = { stadium: 'Stadion', training: 'Baza treningowa', academy: 'Akademia' };

// Poziomy (indeks = poziom - 1). cost: koszt kroku z poprzedniego poziomu (mln zł), months: czas budowy,
// upkeep: utrzymanie rocznie (mln zł). Odniesienia: realne obiekty jako skala, nie dane klubów w grze. [SZAC]
const lv = (name, cost, months, upkeep, extra = {}) => ({ name, cost, months, upkeep, ...extra });
export const LEVELS = {
  stadium: [
    lv('Boisko z trybunką', 0, 0, 0.05, { M: 0.5, max: 1000 }),
    lv('Stadion gminny', 1.5, 3, 0.2, { M: 0.6, max: 3000 }),
    lv('Stadion z oświetleniem', 4, 6, 0.5, { M: 0.7, max: 6000 }),
    lv('Stadion licencyjny (podgrzewana murawa, oświetlenie TV)', 12, 10, 1.2, { M: 0.8, max: 12000 }),
    lv('Nowoczesny stadion miejski', 35, 18, 3, { M: 0.9, max: 20000, ref: 'np. stadion w Opolu (11 600 miejsc, 208,7 mln zł)' }),
    lv('Arena z lożami (UEFA kat. 4)', 80, 24, 6, { M: 1.0, max: 35000, ref: 'np. Arena Zabrze (31 871), stadion w Szczecinie (261 mln zł)' }),
    lv('Arena premium', 150, 30, 10, { M: 1.15, max: 45000, ref: 'np. stadion Legii (31 103), stadion w Poznaniu (42 837)' }),
    lv('Stadion europejski', 400, 36, 20, { M: 1.35, max: 60000, ref: 'np. PGE Narodowy (58 580), Stadion Śląski (55 211)' }),
    lv('Stadion światowy', 1200, 42, 40, { M: 1.65, max: 75000, ref: 'np. Signal Iduna Park (81 tys.), Santiago Bernabéu (ok. 83 tys.)' }),
    lv('Ikona (klasa Wembley, Camp Nou)', 3000, 48, 80, { M: 2.0, max: 100000, ref: 'np. Wembley (90 tys.), Camp Nou (ok. 99 tys., docelowo 105 tys.)' }),
  ],
  // Baza treningowa i akademia w skali światowej (decyzja właściciela Nov 18, 2026): w Polsce najwyżej baza 5
  // (Legia Training Center) i akademia 6 (Wronki); wyżej obiekty klubów z Europy. Efekty liczone od poziomu startowego.
  training: [
    lv('Boisko gminne', 0, 0, 0.05),
    lv('Boisko klubowe z szatnią i siłownią', 0.4, 2, 0.2),
    lv('Ośrodek treningowy', 2.5, 6, 1),
    lv('Nowoczesny ośrodek z odnową biologiczną', 15, 12, 4, { ref: 'np. planowany ośrodek Widzewa (ok. 30 mln zł)' }),
    lv('Centrum premium (poziom Legia Training Center)', 70, 18, 10, { ref: 'Legia Training Center: ok. 80 mln zł' }),
    lv('Ośrodek klasy europejskiej', 120, 20, 14, { ref: 'np. czołowe kluby Czech, Austrii, Szwajcarii' }),
    lv('Ośrodek czołowy w Europie', 200, 24, 20, { ref: 'np. Ajax, Benfica (Seixal), Red Bull Salzburg' }),
    lv('Ośrodek elity', 350, 26, 28, { ref: 'np. Borussia Dortmund, Juventus' }),
    lv('Kampus elity', 600, 30, 40, { ref: 'np. Bayern Monachium, FC Barcelona' }),
    lv('Kampus światowy', 1000, 36, 55, { ref: 'np. City Football Academy (Manchester City)' }),
  ],
  academy: [
    lv('Brak akademii', 0, 0, 0.1),
    lv('Szkółka i grupy młodzieżowe', 0.3, 2, 0.5),
    lv('Akademia z certyfikatem brązowym', 1, 6, 1.2, { ref: 'certyfikat PZPN: brązowy' }),
    lv('Akademia z certyfikatem srebrnym', 3, 9, 2, { ref: 'certyfikat PZPN: srebrny' }),
    lv('Akademia z certyfikatem złotym', 6, 12, 4, { ref: 'certyfikat PZPN: złoty (najwyższy)' }),
    lv('Akademia czołowa w Polsce', 12, 15, 7, { ref: 'np. akademia Lecha we Wronkach' }),
    lv('Akademia międzynarodowa', 30, 18, 14, { ref: 'np. czołowe akademie Czech, Austrii, Chorwacji' }),
    lv('Akademia europejska', 70, 24, 25, { ref: 'np. Ajax, Benfica, Dinamo Zagrzeb' }),
    lv('Akademia elity', 150, 30, 40, { ref: 'np. La Masia (Barcelona), Real Madryt' }),
    lv('Akademia światowa', 300, 36, 55, { ref: 'akademie największych klubów świata' }),
  ],
};
export const MAX_LEVEL = 10;
/** Najwyższy poziom spotykany w Polsce (oznaczenie na drabinie poziomów). [SZAC] */
export const PL_CEILING = { stadium: 7, training: 5, academy: 6 };
/** Kluby AI nie budują ponad ten poziom (polskie realia), chyba że klub urośnie w Europie (aiMaxLevel). [SZAC] */
export const AI_MAX = 8;
/**
 * Sufit klubu AI: zwykle polskie realia (stadion 8, baza 5, akademia 6), ale klub, który latami gra w pucharach
 * (np. kilka sezonów Ligi Mistrzów) i ma scenę europejską jak Ajax czy Benfica, buduje dalej: od sceny 60 wyżej,
 * od 68 do poziomu 10 (scena: clubStage, ta sama skala co reputacja zawodników; Ekstraklasa na starcie najwyżej
 * ok. 57). Pieniądze i tak sprawdza zarząd. [SZAC]
 */
export const AI_STAGE_MAX = [[68, 2], [60, 1]];
/** Sufit klubu AI na obiekt: [zwykły, scena od 60, scena od 68]. Baza i akademia w skali światowej. [SZAC] */
export const AI_LIMITS = { stadium: [AI_MAX, 9, 10], training: [5, 7, 10], academy: [6, 8, 10] };
export function aiMaxLevel(game, id, track = 'stadium') {
  const club = clubById(id);
  const row = AI_LIMITS[track] ?? AI_LIMITS.stadium;
  if (!club) return row[0];
  const S = clubStage(club, game);
  return row[AI_STAGE_MAX.find(([s]) => S >= s)?.[1] ?? 0];
}
/** Przeliczenie dawnych poziomów (skala polska, do Nov 18, 2026) na skalę światową: indeks = dawny poziom - 1. */
export const OLD_TO_WORLD = { training: [1, 2, 2, 3, 3, 4, 5, 5, 7, 10], academy: [1, 2, 3, 3, 4, 5, 6, 7, 8, 10] };
const toWorld = (track, L) => (OLD_TO_WORLD[track] ? OLD_TO_WORLD[track][clamp(Math.round(L), 1, MAX_LEVEL) - 1] : L);
/** Najwyższy poziom obiektu, jaki ma teraz polski klub w tej grze (oznaczenie na drabinie poziomów). */
export function polishPeak(game, track) {
  let top = 0;
  for (const I of Object.values(game?.infra?.clubs ?? {})) if ((I?.[track] ?? 0) > top) top = I[track];
  return top || PL_CEILING[track];
}

/** Popyt kibiców (decyzja eksperta piłkarskiego, Dec 16, 2026): ocena sezonu, średnia ważona, cel i krok raz w roku. */
export const DEMAND = { w: [0.5, 0.3, 0.2], k: 1.5, min: 0.75, max: 1.4, up: 0.5, down: 0.3 };

export const INFRA = {
  SEAT_COST: 10000, // zł za miejsce x M(L); realnie ok. 12-18 tys. zł (Opole 208,7 mln / 11 600) [SZAC]
  SEATS_MAX_SHARE: 0.5, // rozbudowa trybun najwyżej +50 % pojemności w jednym projekcie [SZAC]
  SEATS_FILL: 0.85, // rozbudowa trybun tylko przy średnim zapełnieniu sezonu od 85 % [SZAC]
  SEATS_DEMAND: 0.6, // część nowych miejsc, którą zapełnia ukryty popyt [SZAC]
  AI_STADIUM_FILL: 0.92, // klub AI buduje stadion tylko przy zapełnieniu od 92 % [SZAC]
  AI_FUND_SHARE: 0.5, // część corocznych „inwestycji” klubu AI (finance.js, invest) idzie na obiekty [SZAC]
  UPFRONT: 0.2, // 20 % udziału klubu na start, reszta w ratach miesięcznych [SZAC]
  UPKEEP_CREDIT_MAX: 0.5, // utrzymanie na starcie zastępuje najwyżej połowę kosztów klubu [SZAC]
  DISRUPT: { level: 0.1, levelBig: 0.2, seats: 0.25 }, // spadek pojemności w czasie budowy (od poziomu 6: levelBig) [SZAC]
  LICENCE_FINE: 1 * M, // kara za niespełnienie wymogów licencyjnych po sezonie karencji [SZAC]
};

/** Wymogi licencyjne PZPN (uproszczone [SZAC]) według poziomu ligi. */
export const LICENCE = {
  1: { stadium: 4, cap: 4500, training: 3, academy: 3 },
  2: { stadium: 3, academy: 2 },
  3: { stadium: 2 },
  4: { stadium: 1 }, // III liga: licencja PZPN bez wymogów poziomu w grze [SZAC]
  // 5 (grywalna IV liga): bez licencji PZPN w grze (licencję IV ligi wydają związki wojewódzkie) [SZAC]
};

const r1000 = (x) => Math.round(x / 1000) * 1000;
const lvl = (track, L) => LEVELS[track][clamp(L, 1, MAX_LEVEL) - 1];

// ------------------------------------------------------------ Poziomy startowe [SZAC]
const START = {
  stadium: { legia: 7, lech: 7, 'gornik-zabrze': 6, 'pogon-szczecin': 6, 'wisla-krakow': 6, slask: 6, 'lechia-gdansk': 6, jagiellonia: 6, widzew: 6, cracovia: 6, ruch: 6 },
  training: { legia: 8, lech: 7, rakow: 6 },
  academy: { lech: 7, legia: 7, 'zaglebie-lubin': 6, 'pogon-szczecin': 6 },
};

/** Poziomy startowe klubu (z ligi, prestiżu i danych stadionu). */
export function startLevels(club) {
  const id = club?.id;
  const d = clubFinanceData(club);
  const tier = club?.tier ?? d.liga ?? 3;
  const pr = club?.prestige ?? 4;
  const guess = clamp(Math.round(2 + (d.pojemnosc ?? 2000) / 6000 + ((d.naKibica ?? 15) - 40) / 25), 2, 7);
  let stadium = START.stadium[id];
  if (stadium == null) {
    if (tier === 1) stadium = (d.pojemnosc ?? 0) < 9000 ? 4 : 5;
    else if (tier === 2) stadium = clamp(guess, 3, 5);
    else if (tier === 3) stadium = clamp(guess, 2, 3);
    else if (tier === 4) stadium = clamp(guess - 1, 1, 3); // III liga: zwykle stadion miejski bez zadaszenia [SZAC]
    else if (tier === 5) stadium = clamp(guess - 1, 1, 2); // IV liga z kadrami: boisko gminne, najwyżej mała trybuna [SZAC]
    else stadium = guess;
  }
  let training = START.training[id];
  if (training == null) training = tier === 1 ? clamp(Math.round(1 + 0.6 * pr), 4, 6) : tier === 2 ? (pr >= 6 ? 4 : 3) : tier >= 4 ? (pr >= 4 ? 2 : 1) : (pr >= 5 ? 3 : 2);
  let academy = START.academy[id];
  if (academy == null) academy = tier === 1 ? (pr >= 7 ? 5 : 4) : tier === 2 ? (pr >= 6 ? 4 : 3) : tier >= 4 ? (pr >= 4 ? 2 : 1) : (pr >= 5 ? 3 : 2);
  if (club?.parent) { training = Math.min(training, 3); academy = 2; }
  return { stadium, training: toWorld('training', training), academy: toWorld('academy', academy) }; // skala światowa
}

function newEntry(club) {
  const s = startLevels(club);
  return { ...s, start: { ...s }, seats: 0, fans: 0, fund: 0, proj: {}, req: {}, reqLast: {}, fillSum: 0, fillN: 0, fill: null, licence: null };
}

/** Stan infrastruktury klubu (tworzony przy pierwszym użyciu; null, gdy klub nieznany albo brak game.infra). */
export function infraOf(game, id) {
  if (!game?.infra) return null;
  const club = clubById(id);
  if (!club) return null;
  return game.infra.clubs[id] ?? (game.infra.clubs[id] = newEntry(club));
}

// ------------------------------------------------------------ Efekty
const devF = (L) => 0.94 + 0.018 * (L - 1);
const injF = (L) => 1.1 - 0.02 * L;
const youthF = (L) => 0.92 + 0.016 * L;
const juniors = (L) => 2 + Math.round(L / 3);
/** Miejsca w akademii według poziomu (decyzja właściciela Nov 16, 2026: amatorska 3-5, światowa 24). [SZAC] */
export const ACADEMY_CAP = [3, 5, 8, 11, 13, 15, 18, 20, 22, 24]; // skala światowa (Nov 18, 2026): Wronki 6 = 15 miejsc jak dawniej
export const academyCapacity = (L) => ACADEMY_CAP[clamp(Math.round(L ?? 3), 1, MAX_LEVEL) - 1];
/** Miejsca w akademii klubu. Bez danych infrastruktury (np. beniaminek z IV ligi w dniu przełomu sezonu): poziom startowy. */
export const academyCapOf = (game, id) => academyCapacity(game?.infra?.clubs?.[id]?.academy ?? startLevels(clubById(id)).academy);
export const stadiumMul = (L) => lvl('stadium', L).M;

/** Baza treningowa: mnożniki rozwoju i urazów na treningu, dodatek do regeneracji (względem startu). */
export function trainingMods(game, id) {
  const I = game?.infra?.clubs?.[id];
  if (!I) return { dev: 1, inj: 1, rec: 0 };
  const L = I.training; const L0 = I.start.training;
  return { dev: devF(L) / devF(L0), inj: injF(L) / injF(L0), rec: 0.4 * (L - L0) };
}

/** Akademia: liczba juniorów, ich jakość, szansa na talent, rozwój do 21 lat (względem startu). */
export function academyMods(game, id) {
  const I = game?.infra?.clubs?.[id];
  if (!I) return { extra: 0, offset: 0, talent: 0, youth: 1 };
  const L = I.academy; const L0 = I.start.academy;
  return { extra: juniors(L) - juniors(L0), offset: 0.12 * (L - L0), talent: Math.max(0, 0.02 * (L - L0)), youth: youthF(L) / youthF(L0) };
}

/** Mnożniki rozwoju dla monthlyDevelopment: { dev, youth } (baza treningowa i akademia). */
export function developmentMods(game, id) {
  const t = trainingMods(game, id); const a = academyMods(game, id);
  return { dev: t.dev, youth: a.youth };
}

/** Roczne utrzymanie obiektów przy danych poziomach (zł). */
export const upkeepAt = (L) => TRACKS.reduce((s, k) => s + lvl(k, L[k]).upkeep * M, 0);

/** Spadek pojemności w czasie budowy na stadionie (0-1). */
function disruption(I) {
  const p = I.proj?.stadium;
  if (!p) return 0;
  if (p.kind === 'look') return 0; // zmiana elementu nie zamyka miejsc
  if (p.kind === 'seats') return INFRA.DISRUPT.seats;
  return p.to >= 6 ? INFRA.DISRUPT.levelBig : INFRA.DISRUPT.level;
}

/** Pełna pojemność (bez utrudnień budowy) i maksimum dla obecnego poziomu stadionu. */
export function capacityOf(game, id) {
  const I = infraOf(game, id); const club = clubById(id);
  const d = clubFinanceData(club);
  const full = (d.pojemnosc ?? 0) + (I?.seats ?? 0);
  return { full, now: Math.round(full * (1 - (I ? disruption(I) : 0))), max: lvl('stadium', I?.stadium ?? 1).max };
}

/**
 * Nakłada infrastrukturę na plan sezonu klubu (finance.js): pojemność, frekwencja, przychód z widza, utrzymanie.
 * Zmienia tylko te pola (i domestic, ops, net o różnicę), więc zmiany innych modułów w planie zostają.
 */
export function applyPlan(game, id) {
  const c = game.finance?.clubs?.[id]; const club = clubById(id); const I = infraOf(game, id);
  if (!c?.plan || !club || !I) return;
  const p = c.plan;
  const d = clubFinanceData(club);
  const t = p.tier ?? club.tier; const t0 = d.liga ?? t;
  const attR = (FIN.K_ATT[t] ?? FIN.K_ATT[4]) / (FIN.K_ATT[t0] ?? FIN.K_ATT[4]);
  const base = p.infraBase ?? (p.infraBase = { perFan: p.perFan, tickets: p.tickets });
  const capFull = d.pojemnosc + I.seats;
  const attFull = Math.min(capFull, Math.round((d.frekwencja * (I.demand ?? 1) + I.fans) * attR)); // popyt kibiców (seasonDemand)
  const perFan = Math.round(base.perFan * stadiumMul(I.stadium) / stadiumMul(I.start.stadium));
  const dis = disruption(I);
  const cap = Math.round(capFull * (1 - dis)); const att = Math.round(attFull * (1 - dis));
  const tickets = r1000(att * perFan * FIN.HOME_GAMES);
  // Koszty dnia meczowego rosną z pełnym przychodem z biletów (utrudnienia budowy ich nie zmniejszają)
  const opsAdd = r1000((r1000(attFull * perFan * FIN.HOME_GAMES) - base.tickets) * (FIN.OTHER_COSTS[t] ?? 0.25));
  p.domestic += tickets - p.tickets;
  p.ops += opsAdd - (p.infraOps ?? 0);
  p.infraOps = opsAdd;
  Object.assign(p, { cap, att, perFan, tickets });
  const up0 = upkeepAt(I.start);
  p.upkeepBase = r1000(Math.min(up0, p.ops * INFRA.UPKEEP_CREDIT_MAX));
  p.upkeep = r1000(Math.max(0, p.upkeepBase + upkeepAt(I) - up0));
  p.net = p.domestic + p.owner - p.wages - p.ops;
  p.infra = true;
}

/** Leniwe tworzenie stanu (stare zapisy) i nałożenie infrastruktury na nowe plany sezonu. Wywoływane codziennie. */
export function ensureInfra(game) {
  if (!game?.finance) return;
  if (!game.infra) game.infra = { v: 3, clubs: {}, july: null };
  if ((game.infra.v ?? 1) < 2) {
    // Zapisy sprzed wniosków (v1): puste wnioski i historia decyzji
    for (const I of Object.values(game.infra.clubs)) { I.req ??= {}; I.reqLast ??= {}; }
    game.infra.v = 2;
  }
  if (game.infra.v < 3) {
    // Zapisy ze skalą polską (v2): baza treningowa i akademia przeliczone na skalę światową, projekty i wnioski w toku
    // prowadzą do kolejnego poziomu nowej skali
    for (const I of Object.values(game.infra.clubs)) {
      for (const t of ['training', 'academy']) {
        I[t] = toWorld(t, I[t]);
        if (I.start) I.start[t] = toWorld(t, I.start[t]);
        if (I.proj?.[t] && I.proj[t].kind !== 'seats') I.proj[t].to = Math.min(MAX_LEVEL, I[t] + 1);
        if (I.req?.[t]?.q && I.req[t].q.kind !== 'seats') I.req[t].q.to = Math.min(MAX_LEVEL, I[t] + 1);
      }
    }
    game.infra.v = 3;
  }
  for (const [id, c] of Object.entries(game.finance.clubs)) {
    if (!c.plan || c.plan.infra) continue;
    if (infraOf(game, id)) applyPlan(game, id);
  }
}

// ------------------------------------------------------------ Licencja
/** Braki licencyjne klubu dla jego obecnej ligi: [{ track, need, have, text }]. */
export function licenceNeeds(game, id) {
  const club = clubById(id); const I = infraOf(game, id);
  // Rezerwy korzystają z obiektów pierwszej drużyny i nie inwestują same (aiInvest je pomija), więc bez wymogów licencji:
  // wcześniej rezerwy po awansie do 2 Ligi dostawały co rok karę 1 mln zł, której nie mogły uniknąć
  if (club?.parent) return [];
  const req = club && I ? LICENCE[club.tier] : null;
  if (!req) return [];
  const out = [];
  for (const k of TRACKS) if (req[k] && I[k] < req[k]) out.push({ track: k, need: req[k], have: I[k], text: `${TRACK_NAMES[k]}: wymagany poziom ${req[k]}, jest ${I[k]}` });
  if (req.cap) {
    const cap = capacityOf(game, id).full;
    if (cap < req.cap) out.push({ track: 'stadium', seats: true, need: req.cap, have: cap, text: `Pojemność: wymagane ${fmtN(req.cap)} miejsc, jest ${fmtN(cap)}` });
  }
  return out;
}
const fmtN = (n) => Math.round(n).toLocaleString('pl-PL').replace(/\s/g, ' ');
/** Czy brak licencyjny jest w trakcie usuwania: budowa albo wniosek na tym torze. Zmiana wyglądu ('look') się nie liczy. */
export function licenceUnderway(game, id, need) {
  const I = infraOf(game, id);
  const p = I?.proj?.[need.track]; const r = I?.req?.[need.track];
  return (!!p && p.kind !== 'look') || (!!r && r.q?.kind !== 'look');
}

// ------------------------------------------------------------ Finansowanie
/** Udział właściciela albo miasta w projekcie (0-1), deterministycznie z typu właściciela. [SZAC] */
export function ownerShare(game, id, track, kind, to) {
  const d = clubFinanceData(clubById(id) ?? id);
  const w = d.wlasciciel ?? {};
  if (w.typ === 'miasto') {
    if (track === 'stadium') return kind === 'seats' ? 0.7 : to <= 5 ? 1 : to === 6 ? 0.85 : to === 7 ? 0.7 : 0.3;
    if (track === 'training') return to <= 5 ? 0.5 : 0.3;
    return 0;
  }
  if (w.typ === 'miliarder') return 0.5;
  if ((w.skarbiec ?? 0) > 0) return 0.25; // właściciel z pieniędzmi na klub (skarbiec)
  return 0;
}
/** Kto dokłada do inwestycji (opis bez nazwisk). */
export function ownerLabel(id) {
  const t = clubFinanceData(clubById(id) ?? id).wlasciciel?.typ;
  return t === 'miasto' ? 'Miasto' : t === 'klub' ? 'Pierwsza drużyna' : t === 'spolka' ? 'Spółka właściciela' : 'Właściciel';
}

/** Średnie zapełnienie stadionu w meczach ligowych: bieżący sezon (od 3 meczów), poprzedni albo z danych. */
export function seasonFill(game, id) {
  const I = infraOf(game, id); const p = game.finance?.clubs?.[id]?.plan;
  if (I?.fillN >= 3) return I.fillSum / I.fillN;
  if (I?.fill != null) return I.fill;
  return p ? p.att / Math.max(1, p.cap) : 0;
}

/** Ile miejsc można dobudować w jednym projekcie: +50 % pojemności (albo do wymogu licencji), do maksimum poziomu. */
export function seatRoom(game, id) {
  const cap = capacityOf(game, id);
  const need = licenceNeeds(game, id).find((n) => n.seats);
  const share = Math.max(Math.round(cap.full * INFRA.SEATS_MAX_SHARE), need ? need.need - cap.full : 0);
  return Math.max(0, Math.min(share, cap.max - cap.full));
}

/** Blokada po odmowie (do 1 lipca) na torze: tekst dla gracza albo '' (brak blokady). Ta sama dla poziomu, trybun i wyglądu. */
export function refusalBlock(I, track, date) {
  const last = I?.reqLast?.[track];
  if (!last?.until || !date || last.until <= date) return '';
  return `${last.stage === 'city' ? 'Miasto odrzuciło' : 'Zarząd odrzucił'} wniosek, kolejny można złożyć od ${fmtDate(last.until)}.`;
}

/**
 * Wycena projektu. track: 'stadium' | 'training' | 'academy'; opts.seats: rozbudowa trybun (tor stadionu).
 * Wniosek w toku albo odmowa w tym sezonie blokuje wycenę (poza wnioskiem usuwającym brak licencyjny);
 * opts.skipReq: bez tych blokad (etapy wniosku i start po zgodzie), opts.date: dzień (domyślnie game.date).
 * Zwraca { ok, why, blocked?, track, kind, to, seats, cost, share, owner, club, upfront, monthly, months, upkeep, upkeepDelta, disrupt }.
 */
export function quote(game, id, track, opts = {}) {
  const I = infraOf(game, id);
  if (!I || !TRACKS.includes(track)) return { ok: false, why: 'Nieznany obiekt.' };
  if (opts.element) {
    if (track !== 'stadium') return { ok: false, why: 'Elementy wyglądu dotyczą tylko stadionu.' };
    const look = lookQuote(game, id, opts.element, opts.variant, opts);
    // Oświetlenie, tablica, murawa i kolory: tylko buyLook (cała kwota od razu), nigdy wniosek ani budowa
    return look.ok && look.pay !== 'build' ? { ...look, ok: false, why: 'Ten element kupuje się od razu, bez wniosku do zarządu.' } : look;
  }
  const seats = opts.seats ? Math.round(opts.seats) : 0;
  const kind = seats ? 'seats' : 'level';
  if (seats && track !== 'stadium') return { ok: false, why: 'Trybuny dotyczą tylko stadionu.' };
  const L = I[track];
  const q = { ok: true, why: '', track, kind, seats, to: kind === 'level' ? L + 1 : L };
  if (kind === 'level') {
    if (L >= MAX_LEVEL) return { ...q, ok: false, why: 'Najwyższy poziom osiągnięty.' };
    const next = lvl(track, L + 1);
    q.cost = next.cost * M; q.months = next.months;
    q.upkeepDelta = (next.upkeep - lvl(track, L).upkeep) * M;
    q.disrupt = track === 'stadium' ? (L + 1 >= 6 ? INFRA.DISRUPT.levelBig : INFRA.DISRUPT.level) : 0;
  } else {
    const cap = capacityOf(game, id);
    const need = licenceNeeds(game, id).find((n) => n.seats);
    const room = seatRoom(game, id);
    if (seats <= 0 || seats > room) return { ...q, ok: false, why: room < 500 ? 'Na tym poziomie stadionu nie ma miejsca na nowe trybuny. Najpierw podnieś standard.' : `Można dobudować najwyżej ${fmtN(room)} miejsc.` };
    if (!need && seasonFill(game, id) < INFRA.SEATS_FILL) return { ...q, ok: false, why: `Rozbudowa trybun wymaga średniego zapełnienia od ${Math.round(INFRA.SEATS_FILL * 100)} %.` };
    q.cost = r1000(seats * INFRA.SEAT_COST * stadiumMul(L)); q.months = clamp(Math.round(6 + seats / 1500), 6, 24);
    q.upkeepDelta = 0; q.disrupt = INFRA.DISRUPT.seats;
  }
  if (I.proj?.[track]) return { ...q, ok: false, why: 'Na tym obiekcie trwa już inwestycja.' };
  if (!opts.skipReq) {
    if (I.req?.[track]) return { ...q, ok: false, why: 'Wniosek w sprawie tego obiektu czeka na decyzję.' };
    const block = refusalBlock(I, track, opts.date ?? game.date);
    if (block && !fixesLicence(game, id, q)) return { ...q, ok: false, blocked: true, why: block };
  }
  q.share = ownerShare(game, id, track, kind, q.to);
  q.owner = r1000(q.cost * q.share);
  q.club = q.cost - q.owner;
  q.upfront = r1000(q.club * INFRA.UPFRONT);
  q.monthly = q.months ? r1000((q.club - q.upfront) / q.months) : 0;
  return q;
}

const msgOf = (date, key, subject, body, priority = 'info') => createMessage({ date, key, category: 'club', from: 'Dyrektor ds. infrastruktury', priority, subject, body });

/**
 * Start projektu. Klub gracza płaci 20 % udziału od razu (wpis 'infra'), resztę w ratach 1. dnia miesiąca.
 * opts.ai: klub AI płaci cały udział z funduszu inwestycyjnego (pieniądze zeszły już jako 'invest').
 * Start niskopoziomowy: gracz i kluby AI zaczynają przez wniosek (submitRequest), który woła tę funkcję po ostatniej zgodzie.
 * Zwraca { ok, text, quote }.
 */
export function startProject(game, id, track, opts = {}) {
  const q = quote(game, id, track, opts);
  if (!q.ok) return { ok: false, text: q.why, quote: q };
  const I = infraOf(game, id); const F = game.finance; const c = F.clubs[id];
  const date = opts.date ?? game.date;
  let fromFund = 0; let fromBalance = 0;
  if (opts.ai) {
    fromFund = Math.min(I.fund, q.club);
    const rest = q.club - fromFund;
    if (rest > 0 && (!opts.allowBalance || !c)) return { ok: false, text: 'Brak pieniędzy.', quote: q };
    // Wymogi licencji: reszta z salda ponad miesięczne koszty, a czego brakuje, dokłada właściciel albo miasto
    // (jak pokrywanie długów klubów AI w careerSystem.js), więc saldo nie spada pod zero
    if (rest > 0) {
      fromBalance = Math.min(rest, Math.max(0, r1000(c.balance - (c.plan.wages + c.plan.ops) / 12)));
      q.owner += rest - fromBalance; q.club -= rest - fromBalance;
    }
  } else if (!c || c.balance < q.upfront) {
    return { ok: false, text: `Za mało pieniędzy na pierwszą wpłatę (${fmtZl(q.upfront)}).`, quote: q };
  }
  const label = projectLabel(q);
  if (opts.ai) {
    I.fund -= fromFund;
    if (fromBalance > 0) book(F, id, date, 'out', 'infra', fromBalance, `Inwestycja: ${label}`);
  } else if (q.upfront) book(F, id, date, 'out', 'infra', q.upfront, `Inwestycja: ${label}, pierwsza wpłata`);
  I.proj[track] = {
    kind: q.kind, to: q.to, seats: q.seats, cost: q.cost, owner: q.owner, club: q.club,
    paid: opts.ai ? q.club : q.upfront, months: q.months, m: 0, start: date, ai: !!opts.ai, label,
    ...(q.kind === 'look' ? { element: q.element, variant: q.variant } : {}),
  };
  if (track === 'stadium') applyPlan(game, id);
  return { ok: true, text: `Ruszyła inwestycja: ${label}. Koszt ${fmtZl(q.cost)}, klub płaci ${fmtZl(q.club)}.`, quote: q };
}
function fmtZl(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',')} mln zł`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} tys. zł`;
  return `${Math.round(n)} zł`;
}

/** Nazwa projektu z wyceny, np. „akademia, poziom 6” albo „rozbudowa trybun (+2 000 miejsc)”. */
export function projectLabel(q) {
  // Mała tylko pierwsza litera: „za bramką A” zostaje z wielkim A
  if (q.kind === 'look') return [ELEMENTS[q.element].label, ELEMENTS[q.element].variants[q.variant].label].map((t) => t[0].toLowerCase() + t.slice(1)).join(': ');
  return q.kind === 'seats' ? `rozbudowa trybun (+${fmtN(q.seats)} miejsc)` : `${TRACK_NAMES[q.track].toLowerCase()}, poziom ${q.to}`;
}

// ------------------------------------------------------------ Wnioski: zarząd, pozwolenie miasta, start
// Wniosek: game.infra.clubs[id].req[tor] = { id, track, opts: { seats }, created, ai, q (wycena), licence, pipeline,
// at, stage, decideOn, cond: null | { minBalance, by }, steps: [{ stage, from, decideOn, result, S, p, why, date, met? }] }.
// Etapy z rejestru STAGES w kolejności STAGE_ORDER; nowy etap (protesty kibiców, dotacja, przetarg) = nowy wpis.
// Pieniądze nie schodzą przy złożeniu wniosku: pierwsza wpłata dopiero w dniu startu budowy. Odmowa blokuje tor
// do końca sezonu (do 1 lipca), poza wnioskiem usuwającym brak licencyjny. Wszystkie liczby [SZAC].
export const IREQ = {
  BOARD_DAYS: [3, 7], // zarząd odpowiada po 3-7 dniach
  CITY_DAYS: { level: [30, 45], seats: [21, 35], look: [14, 28], training: [14, 28] }, // pozwolenie miasta: stadion, trybuny, baza
  COND_MIN: -12, // warunkowa zgoda od S >= -12, gdy największy minus to saldo
  COND_DAYS: 30, // termin na spełnienie warunku
  COND_STEP: 100000, // próg salda w warunku zaokrąglony w górę do 100 tys. zł
  LICENCE: 40, // wniosek usuwający brak licencyjny
  CITY_P: 0.95, CITY_P_MIN: 0.25, CITY_P_K: 0.03, CITY_P_LICENCE: 0.9, // szansa na zgodę miasta
  PROFIT_K: 40, PROFIT_MAX: 10, // premia za zysk ostatniego sezonu: 40 x zysk / przychody, najwyżej 10 pkt (decyzja eksperta, v1.26.9)
};
const seasonEnd = (iso) => { const [y, m] = iso.split('-').map(Number); return `${m >= 7 ? y + 1 : y}-07-01`; };
const ownerTypeOf = (id) => clubFinanceData(clubById(id) ?? id).wlasciciel?.typ ?? 'miasto';
const cityMoney = (id, q) => q.owner > 0 && ownerTypeOf(id) === 'miasto';

/** Czy projekt usuwa brak licencyjny klubu (tor i rodzaj: poziom albo trybuny). */
export function fixesLicence(game, id, q) {
  if (q.kind === 'look') return false; // zmiana wyglądu nie usuwa braku licencyjnego
  return licenceNeeds(game, id).some((n) => n.track === q.track && (q.track !== 'stadium' || !!n.seats === (q.kind === 'seats')));
}

/** Rejestr etapów wniosku: needed(game, id, q), days(q) -> [od, do], decide(game, id, r, date, rng) -> decyzja. */
export const STAGES = {
  board: { label: 'Zarząd', from: 'Zarząd klubu', needed: () => true, days: () => IREQ.BOARD_DAYS, decide: boardDecide },
  city: {
    label: 'Miasto', from: 'Urząd miasta',
    needed: (game, id, q) => q.track === 'stadium' || (q.track === 'training' && cityMoney(id, q)),
    days: (q) => (q.track === 'training' ? IREQ.CITY_DAYS.training : IREQ.CITY_DAYS[q.kind]),
    decide: cityDecide,
  },
};
export const STAGE_ORDER = ['board', 'city'];
/** Etapy wniosku dla wyceny, np. ['board'] (akademia) albo ['board', 'city'] (stadion). */
export const pipelineFor = (game, id, q) => STAGE_ORDER.filter((s) => STAGES[s].needed(game, id, q));

const stageRng = (game, id, r) => new Rng(`infra-wniosek:${game.seed}:${id}:${r.track}:${r.created}:${r.stage}`);

/**
 * Punktacja zarządu dla projektu [SZAC]. opts: { ai, licence, rng (bez niego los 0), trust }.
 * Zwraca { S, parts: { cash, load, result, owner, trust, licence, luck }, free, reserve, R, loadM, bal, hard }.
 */
export function boardScore(game, id, q, opts = {}) {
  const c = game.finance?.clubs?.[id]; const I = infraOf(game, id); const p = c?.plan;
  if (!c || !p || !I) return { S: -99, parts: {}, hard: 'Brak danych o finansach klubu.' };
  const ai = !!opts.ai;
  const R = Math.max(1, (p.domestic + p.owner) / 12); // miesięczne przychody (z dopłatą właściciela)
  const reserve = Math.max(1, (p.wages + p.ops) / 12); // miesięczne koszty
  const bal = c.balance + (ai ? I.fund : 0);
  const free = bal - q.upfront - reserve;
  // Raty liczone co najmniej na 12 miesięcy: krótka, tania budowa (np. 2 mies.) nie wygląda na duże obciążenie [SZAC]
  const loadM = (q.club - q.upfront) / Math.max(q.months || 1, 12) + (q.upkeepDelta ?? 0) / 12;
  const typ = ownerTypeOf(id);
  const o = ownerOf(game, id);
  const trust = opts.trust ?? (!ai && id === game.clubId ? game.board?.trust ?? 50 : 50);
  // Zysk z ostatniego zakończonego sezonu bez pieniędzy właściciela i bez wpłat na inwestycje (tylko premia, bez kary;
  // strata już obniża wynik przez saldo i plan). Nowy klub bez historii: 0. [SZAC]
  const h = c.history?.at(-1);
  const profit = h ? h.net + (h.out?.infra ?? 0) - (h.in?.owner ?? 0) : 0;
  const revenue = h ? Math.max(1, h.income - (h.in?.owner ?? 0)) : 1;
  const parts = {
    profit: clamp(IREQ.PROFIT_K * profit / revenue, 0, IREQ.PROFIT_MAX),
    cash: clamp(20 * free / reserve, -20, 15),
    load: clamp(10 - 100 * loadM / R, -30, 10),
    result: (p.net < 0 ? -5 : 0) + (c.balance < 0 ? -20 : 0),
    owner: (typ === 'miliarder' ? 10 : typ === 'miasto' ? -5 : typ === 'spolka' || typ === 'klub' ? 0 : p.skarbiec > 0 ? 5 : 0) + (o ? 0.5 * (o.zasobnosc - 10) : 0),
    trust: 0.3 * (trust - 50),
    licence: opts.licence ? IREQ.LICENCE : 0,
    luck: opts.rng ? -5 + 10 * opts.rng.next() : 0,
  };
  const S = Math.round(Object.values(parts).reduce((a, b) => a + b, 0) * 10) / 10;
  let hard = null;
  if (!ai && c.balance < q.upfront) hard = `Saldo klubu (${fmtZl(c.balance)}) nie wystarcza na pierwszą wpłatę (${fmtZl(q.upfront)}).`;
  else if (ai && !opts.licence && I.fund < q.club) hard = 'Fundusz inwestycyjny klubu nie pokrywa kosztu.';
  return { S, parts, free, reserve, R, loadM, bal, hard };
}

/** Powód odmowy zarządu z najbardziej ujemnego składnika (prostymi słowami). */
function boardWhy(game, id, sc, key) {
  const c = game.finance.clubs[id];
  if (key === 'cash') {
    return sc.free < 0 ? `Saldo klubu (${fmtZl(c.balance)}) nie pokrywa pierwszej wpłaty i miesięcznych kosztów klubu (${fmtZl(sc.reserve)}).`
      : `Po pierwszej wpłacie zostałoby tylko ${fmtZl(sc.free)} ponad miesięczne koszty klubu.`;
  }
  if (key === 'load') return `Raty i utrzymanie to ${Math.round(100 * sc.loadM / sc.R)} % miesięcznych przychodów.`;
  if (key === 'result') return c.balance < 0 ? `Klub ma ujemne saldo (${fmtZl(c.balance)}).` : 'Plan sezonu zakłada stratę.';
  if (key === 'owner') return ownerTypeOf(id) === 'miasto' ? 'Miasto jako właściciel nie dokłada do bieżących wydatków klubu.' : 'Właściciel nie chce dokładać pieniędzy.';
  if (key === 'trust') return `Zaufanie zarządu jest niskie (${game.board?.trust ?? 50} na 100).`;
  return 'Zarząd uznał, że to nie jest dobry moment na taki wydatek.';
}

function boardDecide(game, id, r, date, rng) {
  const sc = boardScore(game, id, r.q, { ai: r.ai, licence: r.licence, rng });
  if (sc.hard) return { result: 'no', S: sc.S, why: sc.hard, block: !r.licence };
  if (sc.S >= 0) return { result: 'yes', S: sc.S, why: '' };
  const [worst] = Object.entries(sc.parts).sort((a, b) => a[1] - b[1])[0];
  // Warunek: niewiele brakuje, a głównym minusem jest saldo (nie obciążenie ratami): zgoda po wzroście salda
  const target = sc.parts.cash - sc.S; // składnik salda, przy którym S = 0
  if (sc.S >= IREQ.COND_MIN && worst === 'cash' && target <= 15) {
    const need = target * sc.reserve / 20 + r.q.upfront + sc.reserve - (r.ai ? infraOf(game, id).fund : 0);
    const minBalance = Math.ceil(need / IREQ.COND_STEP) * IREQ.COND_STEP;
    const by = addDays(date, IREQ.COND_DAYS);
    return { result: 'cond', S: sc.S, why: `Zgoda, jeśli saldo klubu wyniesie co najmniej ${fmtZl(minBalance)} do ${fmtDate(by)}.`, cond: { minBalance, by } };
  }
  return { result: 'no', S: sc.S, why: boardWhy(game, id, sc, worst), block: !r.licence };
}

/** Szansa na zgodę miasta: samo pozwolenie 95 %, z pieniędzmi miasta mniej przy dużej kwocie; licencja co najmniej 90 %. */
export function cityChance(game, id, q, licence = false) {
  const plan = game.finance?.clubs?.[id]?.plan;
  let p = cityMoney(id, q) ? clamp(IREQ.CITY_P - IREQ.CITY_P_K * q.owner / Math.max(plan?.owner ?? 0, M), IREQ.CITY_P_MIN, IREQ.CITY_P) : IREQ.CITY_P;
  if (licence) p = Math.max(p, IREQ.CITY_P_LICENCE);
  return p;
}

function cityDecide(game, id, r, date, rng) {
  const p = cityChance(game, id, r.q, r.licence);
  if (rng.next() < p) return { result: 'yes', p, why: '' };
  const why = cityMoney(id, r.q) ? `Miasto nie znalazło w budżecie ${fmtZl(r.q.owner)} na swoją część inwestycji.` : 'Urząd miasta nie wydał pozwolenia na budowę (zastrzeżenia do projektu).';
  return { result: 'no', p, why, block: !r.licence };
}

/**
 * Wniosek o inwestycję (gracz i kluby AI). opts: { seats, ai, date }. Bez pieniędzy na starcie; decyzje etapami
 * w infraRequestsDay. Zwraca { ok, text, req, quote }.
 */
export function submitRequest(game, id, track, opts = {}) {
  const date = opts.date ?? game.date;
  const q = quote(game, id, track, { seats: opts.seats, element: opts.element, variant: opts.variant, date });
  if (!q.ok) return { ok: false, text: q.why, quote: q };
  const I = infraOf(game, id);
  const r = {
    id: `${id}:${track}:${date}`, track, opts: { seats: q.seats, ...(q.kind === 'look' ? { element: q.element, variant: q.variant } : {}) }, created: date, ai: !!opts.ai, q,
    licence: fixesLicence(game, id, q), pipeline: pipelineFor(game, id, q), at: 0, stage: null, decideOn: null, cond: null, steps: [],
  };
  (I.req ??= {})[track] = r;
  enterStage(game, id, r, 0, date);
  const city = r.pipeline.includes('city') ? ', potem pozwolenie miasta' : '';
  return { ok: true, req: r, quote: q, text: `Wniosek złożony: ${projectLabel(q)}. Zarząd odpowie ok. ${fmtDate(r.decideOn)}${city}.` };
}

function enterStage(game, id, r, at, date) {
  r.at = at; r.stage = r.pipeline[at]; r.cond = null;
  const days = stageRng(game, id, r).int(...STAGES[r.stage].days(r.q));
  r.decideOn = addDays(date, days);
  r.steps.push({ stage: r.stage, from: date, decideOn: r.decideOn, result: null, S: null, p: null, why: '', date: null });
}

/** Wycofanie wniosku: bez kosztów i bez blokady. Zwraca { ok, text }. */
export function withdrawRequest(game, id, track) {
  const I = infraOf(game, id);
  const r = I?.req?.[track];
  if (!r) return { ok: false, text: 'Nie ma wniosku do wycofania.' };
  delete I.req[track];
  return { ok: true, text: `Wniosek wycofany: ${projectLabel(r.q)}.` };
}

const boardLetter = (date, key, subject, body, priority = 'important') => createMessage({ date, key, category: 'board', from: 'Zarząd klubu', priority, subject, body: `Panie Trenerze, ${body}\n\nZarząd klubu.` });
const cityLetter = (date, key, subject, body, priority = 'important') => createMessage({ date, key, category: 'club', from: 'Urząd miasta', priority, subject, body });
const blockText = (until) => (until ? `Kolejny wniosek w sprawie tego obiektu można złożyć od ${fmtDate(until)}.` : 'Nowy wniosek można złożyć od razu.');

/** Odmowa (albo wycena nieaktualna): koniec wniosku, blokada do 1 lipca przy odmowie bez licencji. */
function closeRequest(game, id, I, r, date, why, block, out, mine) {
  delete I.req[r.track];
  const until = block ? seasonEnd(date) : null;
  (I.reqLast ??= {})[r.track] = { result: 'no', stage: r.stage, date, why, until };
  if (!mine) return;
  const label = projectLabel(r.q);
  const key = `infra-wniosek:${id}:${r.track}:${r.stage}:${date}`;
  if (r.stage === 'city') out.push(cityLetter(date, key, `Urząd miasta odmawia: ${label}`, `${why} ${blockText(until)}`));
  else out.push(boardLetter(date, key, `Odmowa zarządu: ${label}`, `zarząd nie zgadza się na inwestycję (${label}). Powód: ${why.replace(/\.$/, '')}. ${blockText(until)}`));
}

/** Zgoda na etapie: następny etap albo start budowy (ponowna wycena, pierwsza wpłata w dniu startu). */
function advanceRequest(game, id, I, r, date, out, mine) {
  if (r.at + 1 < r.pipeline.length) { enterStage(game, id, r, r.at + 1, date); return null; }
  delete I.req[r.track];
  const res = startProject(game, id, r.track, { ...r.opts, ai: r.ai, allowBalance: r.ai && r.licence, date, skipReq: true });
  (I.reqLast ??= {})[r.track] = { result: res.ok ? 'yes' : 'no', stage: r.stage, date, why: res.ok ? '' : res.text, until: null };
  if (mine) out.push(msgOf(date, `infra-start:${id}:${r.track}:${date}`, res.ok ? `Ruszyła inwestycja: ${projectLabel(res.quote)}` : `Inwestycja nie ruszyła: ${projectLabel(r.q)}`, res.text, res.ok ? 'info' : 'important'));
  return res;
}

/** Tekst o następnym kroku po zgodzie (do listu). */
function nextStepText(id, I, r, res) {
  if (I.req?.[r.track] === r) return r.stage === 'city' ? `Teraz wniosek trafia do urzędu miasta (pozwolenie na budowę${cityMoney(id, r.q) ? ' i pieniądze miasta' : ''}), decyzja ok. ${fmtDate(r.decideOn)}.` : `Następny etap: ${STAGES[r.stage].label.toLowerCase()}, decyzja ok. ${fmtDate(r.decideOn)}.`;
  return res?.ok ? 'Budowa rusza od razu.' : `Budowa jednak nie ruszyła: ${res?.text ?? ''}`;
}

function stepRequest(game, id, I, r, date, out) {
  const mine = id === game.clubId && !r.ai;
  const step = r.steps[r.steps.length - 1];
  const key = `infra-wniosek:${id}:${r.track}:${r.stage}:${date}`;
  const label = projectLabel(r.q);
  if (r.cond) {
    const c = game.finance.clubs[id];
    const bal = (c?.balance ?? 0) + (r.ai ? I.fund : 0);
    if (bal >= r.cond.minBalance) {
      step.met = date;
      const at = out.length; // list zarządu przed wiadomością o starcie budowy
      const res = advanceRequest(game, id, I, r, date, out, mine);
      if (mine) out.splice(at, 0, boardLetter(date, key, `Warunek spełniony: ${label}`, `saldo klubu wynosi ${fmtZl(c.balance)}, więc zarząd zgadza się na inwestycję (${label}). ${nextStepText(id, I, r, res)}`));
    } else if (date > r.cond.by) {
      closeRequest(game, id, I, r, date, `Saldo klubu nie osiągnęło ${fmtZl(r.cond.minBalance)} do ${fmtDate(r.cond.by)}.`, !r.licence, out, mine);
    }
    return;
  }
  if (date < r.decideOn) return;
  const q = quote(game, id, r.track, { ...r.opts, skipReq: true, date });
  if (!q.ok) {
    Object.assign(step, { result: 'no', why: q.why, date });
    closeRequest(game, id, I, r, date, q.why, false, out, mine);
    return;
  }
  r.q = q; r.licence = fixesLicence(game, id, q);
  const st = STAGES[r.stage];
  const rng = stageRng(game, id, r); rng.int(...st.days(q)); // ten sam strumień co termin decyzji
  const d = st.decide(game, id, r, date, rng);
  Object.assign(step, { result: d.result, S: d.S ?? null, p: d.p ?? null, why: d.why, date });
  if (d.result === 'no') { closeRequest(game, id, I, r, date, d.why, d.block, out, mine); return; }
  if (d.result === 'cond') {
    r.cond = d.cond;
    if (mine) out.push(boardLetter(date, key, `Warunek zarządu: ${label}`, `zarząd zgodzi się na inwestycję (${label}), jeśli saldo klubu wyniesie co najmniej ${fmtZl(d.cond.minBalance)} do ${fmtDate(d.cond.by)}. Teraz saldo to ${fmtZl(game.finance.clubs[id].balance)}.`));
    return;
  }
  const stage = r.stage; const at = out.length; // list przed wiadomością o starcie budowy
  const res = advanceRequest(game, id, I, r, date, out, mine);
  if (!mine) return;
  if (stage === 'city') {
    const money = cityMoney(id, q) ? ` Miasto przekaże ${fmtZl(q.owner)} na swoją część.` : '';
    out.splice(at, 0, cityLetter(date, key, `Pozwolenie na budowę: ${label}`, `Urząd miasta wydał pozwolenie na budowę (${label}).${money} ${nextStepText(id, I, r, res)}`));
  } else out.splice(at, 0, boardLetter(date, key, `Zgoda zarządu: ${label}`, `zarząd zgadza się na inwestycję (${label}${q.club ? `, klub płaci ${fmtZl(q.club)}` : ''}). ${nextStepText(id, I, r, res)}`));
}

/** Klub AI: wniosek usuwający brak licencyjny (trybuny od stadionu poziomu 4, inaczej standard). */
function aiLicenceRequest(game, id, n, date) {
  const I = infraOf(game, id);
  const seats = n.seats && I.stadium >= LICENCE[1].stadium ? Math.min(seatRoom(game, id), Math.max(500, n.need - capacityOf(game, id).full)) : 0;
  return submitRequest(game, id, n.track, { ai: true, seats, date });
}

/**
 * Codziennie (po ratach 1. dnia miesiąca): decyzje etapów, warunki zarządu, start budowy. 1. dnia miesiąca klub AI
 * z brakiem licencyjnym bez projektu i wniosku składa wniosek ponownie. Zwraca wiadomości dla klubu gracza.
 */
export function infraRequestsDay(game, date) {
  const out = [];
  for (const [id, I] of Object.entries(game.infra.clubs)) {
    if (!I.req) continue;
    for (const track of TRACKS) { const r = I.req[track]; if (r) stepRequest(game, id, I, r, date, out); }
  }
  if (date.endsWith('-01')) {
    for (const [id, I] of Object.entries(game.infra.clubs)) {
      const club = clubById(id);
      if (id === game.clubId || !club || club.parent || !game.finance.clubs[id]) continue;
      for (const n of licenceNeeds(game, id)) if (!I.proj?.[n.track] && !I.req?.[n.track]) aiLicenceRequest(game, id, n, date);
    }
  }
  return out;
}

/** Zakup elementu płatnego od razu (oświetlenie, tablica, murawa, kolory): cała kwota i zmiana tego samego dnia. */
export function buyLook(game, id, element, variant) {
  const q = lookQuote(game, id, element, variant);
  if (!q.ok || q.pay !== 'now') return { ok: false, text: q.why || 'Ta zmiana wymaga wniosku do zarządu.', quote: q };
  const I = infraOf(game, id);
  book(game.finance, id, game.date, 'out', 'infra', q.cost, `Stadion: ${projectLabel(q)}`);
  I.look = { ...I.look, [element]: variant };
  return { ok: true, text: `Kupiono: ${projectLabel(q)}. Koszt ${fmtZl(q.cost)}.`, quote: q };
}

/** Zakończenie projektu: poziom +1 albo nowe miejsca, nowe efekty od razu. */
function complete(game, id, track) {
  const I = infraOf(game, id); const p = I.proj[track];
  if (p.kind === 'seats') {
    const club = clubById(id); const d = clubFinanceData(club);
    const t = club.tier; const t0 = d.liga ?? t;
    const attR = (FIN.K_ATT[t] ?? FIN.K_ATT[4]) / (FIN.K_ATT[t0] ?? FIN.K_ATT[4]);
    I.seats += p.seats;
    I.fans += Math.round(p.seats * INFRA.SEATS_DEMAND / Math.max(0.1, attR));
  } else if (p.kind === 'look') I.look = { ...I.look, [p.element]: p.variant };
  else I[track] = Math.min(MAX_LEVEL, I[track] + 1);
  delete I.proj[track];
  applyPlan(game, id);
  return p;
}

/** 1. dnia miesiąca: raty, postęp, zakończenia. Zwraca wiadomości dla klubu gracza. */
export function infraMonth(game, date) {
  const out = [];
  for (const [id, I] of Object.entries(game.infra.clubs)) {
    for (const track of TRACKS) {
      const p = I.proj?.[track];
      if (!p) continue;
      p.m += 1;
      if (!p.ai && p.paid < p.club) {
        const amt = p.m >= p.months ? p.club - p.paid : Math.min(p.club - p.paid, r1000((p.club - INFRA.UPFRONT * p.club) / p.months));
        if (amt > 0 && game.finance.clubs[id]) { book(game.finance, id, date, 'out', 'infra', amt, `Rata inwestycji: ${p.label}`); p.paid += amt; }
      }
      if (p.m >= p.months) {
        complete(game, id, track);
        if (id === game.clubId) {
          const L = I[track];
          out.push(msgOf(date, `infra-gotowe:${id}:${track}:${date}`, p.kind === 'look' ? `Stadion, gotowe: ${p.label}` : p.kind === 'seats' ? `Nowe trybuny gotowe: ${fmtN(capacityOf(game, id).full)} miejsc` : `${TRACK_NAMES[track]}: poziom ${L} gotowy`,
            `Zakończyliśmy inwestycję (${p.label}). ${p.kind === 'look' ? 'Pojemność i przychód z widza bez zmian.' : effectLine(game, id, track)} Roczne utrzymanie obiektów: ${fmtZl(game.finance.clubs[id]?.plan?.upkeep ?? 0)}.`, 'important'));
        }
      }
    }
  }
  return out;
}

/** Jedno zdanie o efekcie toru (do wiadomości). */
function effectLine(game, id, track) {
  const I = infraOf(game, id);
  if (track === 'stadium') return `Przychód z widza x${num(stadiumMul(I.stadium) / stadiumMul(I.start.stadium))} względem startu, pojemność ${fmtN(capacityOf(game, id).full)}.`;
  if (track === 'training') { const t = trainingMods(game, id); return `Rozwój zawodników x${num(t.dev)}, ryzyko urazu na treningu x${num(t.inj)}.`; }
  const a = academyMods(game, id); return `Co roku ${juniors(I.academy)} juniorów na start (średnio), rozwój do 21 lat x${num(a.youth)}.`;
}
const num = (x) => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');

/** Mecze ligowe na własnym stadionie: zapełnienie do średniej sezonu. */
function trackFill(game) {
  for (const f of game.fixtures ?? []) {
    if (!f.played || f.infF || !f.attendance || f.neutral || !(['ekstraklasa', 'liga1', 'liga2'].includes(f.comp) || f.comp.startsWith('liga3-'))) continue;
    f.infF = 1;
    const I = infraOf(game, f.home); const cap = game.finance?.clubs?.[f.home]?.plan?.cap;
    if (!I || !cap) continue;
    I.fillSum += Math.min(1, f.attendance / cap); I.fillN += 1;
  }
}

/** 1 lipca: średnie zapełnienie, fundusz AI, licencje, decyzje klubów AI. */
export function infraSeason(game, date) {
  const out = [];
  const F = game.finance;
  for (const id of Object.keys(F.clubs)) {
    const I = infraOf(game, id); const club = clubById(id);
    if (!I || !club) continue;
    if (I.fillN >= 3) I.fill = I.fillSum / I.fillN;
    I.fillSum = 0; I.fillN = 0;
    const mine = id === game.clubId;
    if (!mine) I.fund += Math.round((F.clubs[id].ledger?.[date.slice(0, 7)]?.out?.invest ?? 0) * INFRA.AI_FUND_SHARE);
    // Licencja: sezon na rozpoczęcie inwestycji, potem kara
    const needs = licenceNeeds(game, id);
    // Klub AI ponawia wniosek licencyjny przed rozliczeniem kary (gracz może go złożyć w każdej chwili po odmowie)
    if (!mine && !club.parent && I.licence) for (const n of needs) if (!I.proj?.[n.track] && !I.req?.[n.track]) aiLicenceRequest(game, id, n, date);
    if (!needs.length) I.licence = null;
    else if (!I.licence || (I.licence.tier != null && I.licence.tier !== club.tier)) {
      // Nowa liga (awans, także dwa awanse z rzędu z III ligi): znowu sezon na rozpoczęcie inwestycji
      I.licence = { since: date, tier: club.tier };
      if (mine) out.push(msgOf(date, `licencja:${id}:${date}`, 'Licencja: obiekty poniżej wymogów ligi', `${needs.map((n) => n.text).join('. ')}.\n\nMamy sezon na rozpoczęcie inwestycji (zakładka Klub, Infrastruktura: wniosek do zarządu). Bez niej PZPN nałoży karę ${fmtZl(INFRA.LICENCE_FINE)}.`, 'important'));
    } else if (needs.some((n) => !licenceUnderway(game, id, n))) { // wniosek w toku chroni przed karą (poza zmianą wyglądu)
      book(F, id, date, 'out', 'fines', INFRA.LICENCE_FINE, 'Kara licencyjna PZPN: obiekty poniżej wymogów');
      I.licence = { since: date, fined: (I.licence.fined ?? 0) + 1, tier: club.tier };
      if (mine) out.push(msgOf(date, `licencja-kara:${id}:${date}`, `Kara licencyjna: ${fmtZl(INFRA.LICENCE_FINE)}`, `Nie rozpoczęliśmy inwestycji wymaganych przez licencję i nie ma wniosku w toku. ${needs.map((n) => n.text).join('. ')}.\n\nKolejna kara za rok, jeśli do tego czasu inwestycja nie ruszy albo nie będzie wniosku w toku.`, 'urgent'));
    }
    if (!mine && !club.parent) aiInvest(game, id, needs, date);
  }
  return out;
}

/**
 * Klub AI: wnioski (te same etapy co gracz), najpierw wymogi licencji, potem baza, akademia, stadion (tylko przy
 * zapełnieniu od 92 %). Fundusz pomniejszony o koszt wniosków w toku.
 */
function aiInvest(game, id, needs, date) {
  const I = infraOf(game, id);
  for (const n of needs) {
    if (I.proj[n.track] || I.req?.[n.track]) continue;
    aiLicenceRequest(game, id, n, date);
  }
  const pending = TRACKS.reduce((s, t) => s + (I.req?.[t]?.q?.club ?? 0), 0);
  for (const track of ['training', 'academy', 'stadium']) {
    if (I.proj[track] || I.req?.[track]) continue;
    let opts = { ai: true };
    if (track === 'stadium') {
      if (I.fill == null || I.fill < INFRA.AI_STADIUM_FILL) continue; // decyzja dopiero po pełnym sezonie
      const room = seatRoom(game, id);
      if (room >= 1000) opts = { ai: true, seats: Math.floor(room / 500) * 500 };
    }
    if (!opts.seats && I[track] >= aiMaxLevel(game, id, track)) continue;
    const q = quote(game, id, track, { ...opts, date });
    if (!q.ok || q.club > I.fund - pending) continue;
    if (submitRequest(game, id, track, { ...opts, date }).ok) break; // jeden nowy wniosek na sezon (poza licencją)
  }
}

registerDailySystem({
  id: 'infra', order: 55,
  run(game, date) {
    if (!game.world || !game.finance) return {};
    ensureInfra(game);
    trackFill(game);
    const messages = [];
    if (date.endsWith('-01')) messages.push(...infraMonth(game, date));
    if (date.endsWith('-07-01') && game.infra.july !== date) { game.infra.july = date; messages.push(...infraSeason(game, date)); }
    // Wnioski po ratach: projekt startujący 1. dnia miesiąca nie płaci raty tego samego dnia
    messages.push(...infraRequestsDay(game, date));
    return { messages };
  },
});

/**
 * Ocena sezonu klubu dla popytu kibiców (1 raz w roku, po zamknięciu tabel): miejsce w lidze, awans, spadek,
 * Puchar Polski, udział w UEFA (uproszczenie: mecz w rozgrywkach UEFA), zwycięstwo w UEFA. [SZAC]
 */
export function seasonGrade(game, id, res, moves) {
  let g = 0;
  for (const t of [1, 2, 3]) {
    const rows = res.tables?.[t] ?? [];
    const pos = rows.indexOf(id) + 1;
    if (!pos) continue;
    if (moves.relegated?.[t + 1]?.includes(id)) g -= 0.08;
    else if (pos === 1) g += 0.15;
    else if (pos <= 3) g += 0.08;
    else if (pos <= 6) g += 0.03;
    else if (rows.length - pos < 3) g -= 0.04;
    if (moves.promoted?.[t - 1]?.includes(id)) g += 0.06;
  }
  if (res.cup?.winner === id) g += 0.04;
  if (game.fixtures?.some((f) => f.comp === 'uefa' && f.played && (f.home === id || f.away === id))) g += 0.05;
  if (Object.values(res.uefa ?? {}).includes(id)) g += 0.03;
  return Math.round(g * 1000) / 1000;
}

/** Popyt kibiców po zakończeniu sezonu: cel z ocen (3 sezony, 0,5 / 0,3 / 0,2), ruch w górę 50 %, w dół 30 % różnicy. */
export function seasonDemand(game, res, moves) {
  if (!game.infra?.clubs) return;
  const ids = [1, 2, 3].flatMap((t) => res.tables?.[t] ?? []);
  for (const id of new Set(ids)) {
    const I = infraOf(game, id);
    if (!I) continue;
    I.demandHist = [seasonGrade(game, id, res, moves), ...(I.demandHist ?? [])].slice(0, DEMAND.w.length);
    const used = I.demandHist.map((x, i) => [x, DEMAND.w[i]]);
    const avg = used.reduce((s, [x, w]) => s + x * w, 0) / used.reduce((s, [, w]) => s + w, 0);
    const target = clamp(1 + DEMAND.k * avg, DEMAND.min, DEMAND.max);
    const cur = I.demand ?? 1;
    I.demand = Math.round(clamp(cur + (target - cur) * (target > cur ? DEMAND.up : DEMAND.down), DEMAND.min, DEMAND.max) * 1000) / 1000;
  }
}
