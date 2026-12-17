// Sezon krajowy: terminarz 3 lig, Superpuchar, Puchar Polski, baraże; rozgrywanie meczów w tle
// dzień po dniu i zapis skutków meczu (gole, kartki i pauzy, kontuzje, forma, morale, zmęczenie).
// Mecze klubu gracza czekają na gracza (pętla dni zatrzymuje się na „Zagraj mecz”).

import { liveSalt } from '../config/randomness.js';
import { Rng, clamp } from '../core/rng.js';
import { registerDailySystem, addDays } from '../core/gameLoop.js';
import { createMessage } from '../core/inbox.js';
import { CLUBS_PL, clubById, LEAGUE_NAMES, playVoiv } from '../data/clubs_pl.js';
import { L5 } from '../config/fourthLeaguePlay.js';
import { CLUBS_L3 } from '../data/clubs_l3.js';
import { CLUBS_L4 } from '../data/clubs_l4.js';
import { COMPETITIONS } from '../config/competitions.js';
import { DOMESTIC, FIFA_WINDOWS, UEFA, POLISH_EUROPE_2026, SEASON, SEASON_YEAR, GAME_START } from '../config/calendar2026.js';
import { createSuperCupEU, superCupEUFixture, HOLDERS_2026 } from './superCupEU.js';
import { roundDates, buildLeague } from './schedule.js';
import { standings } from './standings.js';
import { createCup, drawRound, winnerOf, tieWinner, superCupFixture, PP_ROUNDS, PP_NAMES, moodResult, compRank, tieMood } from './cup.js';
import { LEAGUE_COMPS, TIER_COMP, L3_COMPS, isL3Comp, compOfClub, compClubIds, classKeyOfComp, LEAGUE_CLASS_KEYS, rulesCompOfClass } from './leagueComps.js';
import { familySquad, matchGuests, noteFamilyMatch, serveFamilySuspensions, closeFixture } from '../career/reserves.js';
import { reserveMayPlayIn, knownClub } from './leagues.js';
import { buildFourthLeague, playGroupFixtures, syncL4Result } from './fourthLeague.js'; // IV liga (docs/iv-liga.md), grywalna grupa: etap 2
import { squadOf } from '../world/worldGen.js';
import { ephemeralSquad } from '../world/ephemeral.js';
import { quickMatch, quickKnockout, QS } from '../engine/quickSim.js';
import { ENGINE2, STATE } from '../engine/engine2.js';
import { fixtureConditions } from './conditions.js'; // warunki meczu (krok 2 Walki taktyk)
import { CAPTAIN } from '../engine/captain.js';
import { tableConfidence } from '../engine/teamStrength.js';
import { afterMatchDelta, applyMorale, weeklyDrift, recordMoraleWeek, talkFollowUp } from '../career/morale.js';
import { captainWeek, clubCaptainE, fixtureStakes, rivalMatch } from '../career/captaincy.js'; // kapitan (docs/kapitan.md)
import { INJURY_TYPES } from '../engine/match/constants.js';
import { fmtDate } from '../ui/dom.js';
import { UEFA_CLUBS, createUefa } from './uefa.js';
import { aiChooseSpeech, postMatchBriefing, closeMatchMemory, POST_TONES } from '../match/briefings.js';
import { coachOf, coachStyle, matchCoach, quickCoachTerm, formRng, assistantProfile, motivationSkill, COACH } from '../career/coaches.js';
import { staffOf, healDays } from '../training/staff.js';
import { syncAge } from '../training/state.js';
import { statGroup, addPlayerMatch, syncSpell, recordTeamMatch, CLUB_GROUPS } from './history.js';
import { bonusContext, accrueBonus } from '../career/contractBonus.js'; // premie z kontraktów (docs/finanse.md)
import { matchRepEvents } from '../career/reputation.js';
import { refStrictFor, refereeAfterMatch } from '../career/referees.js';
import { noteSuspWhy, clearSuspWhy } from './suspension.js'; // powód pauzy: żółte albo czerwona (znaczniki w Kadrze)
import { quickEvents, engineEvents, packReport, LEAVE } from './matchReport.js'; // raport meczu (docs/raport-meczu.md)

export { LEAGUE_COMPS, L3_COMPS, isL3Comp, compOfClub, compClubIds };
const ALL_CLUBS = [...CLUBS_PL, ...CLUBS_L3, ...CLUBS_L4, ...UEFA_CLUBS];
const CLUB_INDEX = new Map(ALL_CLUBS.map((c) => [c.id, c]));
export const anyClub = (id) => CLUB_INDEX.get(id) ?? knownClub(id); // knownClub: kluby z poziomu 6 z zapisu gry
// Rejestr kartek i pauz: liga per klasa (ekstraklasa, liga1, liga2, liga3), baraże w klasie klubu (clubId), PP 'cup', UEFA 'uefa'
export const suspKey = (comp, clubId = null) => classKeyOfComp(comp, clubId ? tierOf(clubId) : null);

// ------------------------------------------------------------ Tworzenie sezonu
/** Daty pucharowe klubów (Superpuchar, eliminacje UEFA), żeby liga nie wypadła dzień obok. */
function busyFactory(superCup) {
  const busy = new Map();
  const add = (club, date) => { if (!busy.has(club)) busy.set(club, []); busy.get(club).push(date); };
  for (const id of superCup) add(id, DOMESTIC.superpuchar.date);
  for (const e of POLISH_EUROPE_2026) {
    const order = ['Q1', 'Q2', 'Q3', 'PO'];
    if (!order.includes(e.entry)) continue;
    for (const r of order.slice(order.indexOf(e.entry))) for (const d of [].concat(UEFA[e.comp][r] ?? [])) add(e.club, d);
  }
  const near = (a, b) => Math.abs(new Date(`${a}T12:00:00Z`) - new Date(`${b}T12:00:00Z`)) < 2 * 86400000 + 1;
  return (club, date) => (busy.get(club) ?? []).some((d) => near(d, date));
}

/** l4Seed: ziarno gry w karierze z IV ligą (docs/iv-liga.md): terminarz 16 grup w season.l4; bez niego (stare zapisy) brak IV ligi. */
export function createSeason(seed, { playerClub = null, superCup = ['lech', 'gornik-zabrze'], holder, uefaHolders = HOLDERS_2026, l4Seed = null } = {}) {
  const rng = new Rng(`sezon:${seed}`);
  const busy = busyFactory(superCup);
  const fixtures = [];
  for (const tier of [1, 2, 3]) {
    const comp = TIER_COMP[tier];
    const cfg = DOMESTIC[comp];
    const dates = roundDates({
      start: cfg.start,
      autumnEnd: tier === 1 ? DOMESTIC.ekstraklasa.autumnEnd : DOMESTIC.lowerAutumnEnd,
      springStart: cfg.springStart, end: cfg.end, rounds: 34,
      skip: tier === 1 ? FIFA_WINDOWS : [],
    });
    const clubs = CLUBS_PL.filter((c) => c.tier === tier).map((c) => c.id);
    fixtures.push(...buildLeague({ comp, tier, clubs, dates, rng: rng.fork(comp), busy, skip: tier === 1 ? FIFA_WINDOWS : [] }));
  }
  fixtures.push(...thirdLeagueFixtures(rng, busy));
  fixtures.push(superCupFixture(...superCup));
  // IV liga (kariery z IV ligą): 16 grup; grywalna grupa (etap 2) z meczami z kadrami w terminarzu
  const l4 = l4Seed != null ? buildFourthLeague(l4Seed, SEASON_YEAR) : null;
  if (l4) fixtures.push(...playGroupFixtures(l4));
  const cup = createCup(CLUBS_PL.filter((c) => c.tier <= 3), lowerTierClubs(), CLUBS_L4.filter((c) => c.tier === 5), rng.fork('pp:uczestnicy'), { playerClub, playerClub5: playerClub && clubById(playerClub)?.tier === 5 ? { ...clubById(playerClub), voiv: playVoiv() } : null });
  fixtures.push(...drawRound(cup, 'PRE', tierOf, rng.fork('pp:PRE')));
  // Superpuchar Europy (src/season/superCupEU.js): polski klub z kadrą w grze dostaje mecz w terminarzu
  const superCupEU = createSuperCupEU(SEASON_YEAR, uefaHolders);
  if (superCupEU && (clubById(superCupEU.home) || clubById(superCupEU.away))) fixtures.push(superCupEUFixture(superCupEU));
  fixtures.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  // Puchary UEFA: losowania i mecze dzień po dniu (src/season/europe.js)
  return { fixtures, cup, playoffs: {}, seasonId: SEASON, superCup, superCupEU, uefa: createUefa(seed, holder ? { holder } : {}), ...(l4 ? { l4 } : {}) };
}

/** Terminy kolejek III ligi: weekendy, środa tylko poza oknami rund Pucharu Polski (docs/iii-liga.md). */
export function thirdLeagueDates() {
  const cfg = DOMESTIC.liga3;
  const cupWeeks = DOMESTIC.pucharPolski.rounds.map((r) => ({ from: r.window?.[0] ?? r.date, to: r.window?.[1] ?? r.date }));
  return roundDates({ start: cfg.start, autumnEnd: cfg.autumnEnd, springStart: cfg.springStart, end: cfg.end, rounds: 34, skip: cupWeeks });
}

/** Terminarz 4 grup III ligi (każda 34 kolejki w tych samych terminach). from: tylko kolejki od tej daty (stary zapis). */
export function thirdLeagueFixtures(rng, busy = () => false) {
  const dates = thirdLeagueDates();
  const out = [];
  for (const comp of L3_COMPS) {
    const clubs = compClubIds(comp);
    if (clubs.length !== 18) continue;
    out.push(...buildLeague({ comp, tier: 4, clubs, dates, rng: rng.fork(comp), busy }));
  }
  return out;
}

/** Czy klub ma co najmniej 2 dni przerwy od innych meczów w danym dniu. */
export function restOk(fixtures, clubId, date) {
  const t = new Date(`${date}T12:00:00Z`).getTime();
  return !fixtures.some((f) => (f.home === clubId || f.away === clubId) && Math.abs(new Date(`${f.date}T12:00:00Z`).getTime() - t) < 2 * 86400000);
}

const dayMs = 86400000;
const gapDays = (a, b) => Math.abs(new Date(`${a}T12:00:00Z`) - new Date(`${b}T12:00:00Z`)) / dayMs;
const dowOf = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 niedziela, 1 poniedziałek, 4 czwartek

/**
 * Przełożenie meczów ligowych kolidujących z meczem o wyższym priorytecie (puchar, finał, baraże, UEFA).
 * Nowy termin: najbliższy dzień (najpierw w tym samym tygodniu, potem później, potem wcześniej) z 2 dniami
 * przerwy dla obu klubów, poza oknami FIFA, przed dwiema ostatnimi kolejkami (PLAN 5.2).
 */
export function rescheduleAround(fixtures, fixed) {
  const moved = [];
  for (const club of [fixed.home, fixed.away]) {
    for (const f of fixtures) {
      if (f === fixed || f.played || !LEAGUE_COMPS.includes(f.comp) || (f.home !== club && f.away !== club)) continue;
      if (gapDays(f.date, fixed.date) >= 2) continue;
      // Przed dwiema ostatnimi kolejkami (IV liga: grupy 14 i 16 drużyn mają mniej kolejek)
      const lastR = f.comp === 'liga4' ? fixtures.reduce((m, x) => (x.comp === f.comp && x.round > m ? x.round : m), 0) : 34;
      const deadline = addDays(fixtures.filter((x) => x.comp === f.comp && x.round === lastR - 1).map((x) => x.date).sort()[0] ?? '2099-01-01', -1);
      const skip = f.comp === 'ekstraklasa' ? FIFA_WINDOWS : [];
      const others = fixtures.filter((x) => x !== f);
      const ok = (d) => d <= deadline && !skip.some((w) => d >= w.from && d <= w.to)
        && [f.home, f.away].every((c) => restOk(others, c, d));
      const offsets = [1, 2, -1, -2, 3, 4, 5, 6, 7, -3, 8, 9, 10, 11, 12, 13, 14];
      const cands = offsets.map((o) => addDays(f.date, o)).filter(ok);
      // Mecz europejski we wtorek, środę albo czwartek: ligowy przenosimy na niedzielę albo poniedziałek (do 6 dni od meczu UEFA),
      // a dopiero potem na inny dzień. Sobota po czwartku dawała tylko 2 dni przerwy.
      const sunMon = (d) => (fixed.comp === 'uefa' && [2, 3, 4].includes(dowOf(fixed.date)) && [0, 1].includes(dowOf(d)) && gapDays(d, fixed.date) <= 6 ? 0 : 1);
      const cand = [...cands].sort((a, b) => sunMon(a) - sunMon(b))[0];
      if (cand) { f.date = cand; f.postponed = true; moved.push(f); }
    }
  }
  if (moved.length) fixtures.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return moved;
}

export function tierOf(id) { return anyClub(id)?.tier ?? 5; }

/** Kluby III ligi w bieżącym sezonie (4 grupy, kadry stałe). */
export function lowerTierClubs() {
  return CLUBS_PL.filter((c) => c.tier === 4);
}

export function compLabel(f) {
  if (f.label) return f.label;
  if (LEAGUE_COMPS.includes(f.comp)) return `${COMPETITIONS[f.comp].name}, ${f.round}. kolejka`;
  if (f.comp === 'pp') return `Puchar Polski, ${PP_NAMES[f.round]}`;
  if (f.comp === 'super') return 'Superpuchar Polski';
  if (f.comp === 'playoff-liga3') return `Baraże o 2 Ligę, ${f.round === 'F' ? `finał, ${f.leg === 1 ? '1. mecz' : 'rewanż'}` : 'półfinał'}`;
  if (f.comp.startsWith('playoff')) return `Baraże o awans, ${f.round === 'F' ? 'finał' : 'półfinał'}`;
  return f.comp;
}

// ------------------------------------------------------------ Kadry na mecz
/**
 * Kadra klubu na mecz w danych rozgrywkach (pauzy liczą się osobno dla klasy ligowej, pucharu i UEFA).
 * Klub z rezerwami (src/career/reserves.js): dochodzą przydzieleni z drugiej drużyny na mecz f (bez f: najbliższy mecz
 * w comp), własni niedostępni z zasad klubu dostają teamBlock. ycLeague: żółte w klasie meczu dla studia (cards; domyślnie
 * bez podanego meczu, czyli w widokach; mecze w tle bez kopii zawodników, szybciej).
 */
// Ławka po wywiadzie (docs/wywiady-zawodnikow.md): zawodnik z p.punish nie gra w najbliższym oficjalnym meczu klubu,
// także w pucharach. Kontuzjowany i zawieszony nie zużywa kary, bo go i tak nie ma w składzie.
// Opis dla gracza: zawieszony przez klub (ławka po wywiadzie), widoczny w składzie, taktyce, klubie i meczu
export const BENCH_LABEL = 'Zawieszony przez klub: ławka po wywiadzie';
export const benchPending = (p, comp) => !!p.punish && comp !== 'friendly' && !(p.injuryDays > 0) && !(p.susp?.[suspKey(comp)] > 0);

export function squadFor(game, clubId, comp, f = null, { cards = !f } = {}) {
  const key = suspKey(comp, clubId);
  const own = game.world.clubs[clubId] ? squadOf(game.world, clubId) : ephemeralSquad(anyClub(clubId), SEASON);
  const base = game.world.clubs[clubId] ? familySquad(game, clubId, comp, own, f) : own;
  const cls = cards && LEAGUE_CLASS_KEYS.includes(key);
  return base.map((p) => {
    const yl = cls ? (p.yc?.[key] ?? 0) : 0;
    if (p.susp?.[key]) return { ...p, suspended: p.susp[key], ...(yl ? { ycLeague: yl } : {}) };
    if (p.suspended) return { ...p, suspended: 0, ...(yl ? { ycLeague: yl } : {}) };
    if (benchPending(p, comp)) return { ...p, suspended: 1, benchPunish: true, ...(yl ? { ycLeague: yl } : {}) };
    return yl ? { ...p, ycLeague: yl } : p;
  });
}

function tableTermFor(game, clubId, comp, cache) {
  if (!LEAGUE_COMPS.includes(comp)) return 0;
  if (!cache.has(comp)) cache.set(comp, standings(game.fixtures.filter((f) => f.comp === comp), compClubIds(comp)));
  const row = cache.get(comp).find((r) => r.id === clubId);
  const club = clubById(clubId);
  const leagueL = { 1: 11.5, 2: 10, 3: 8.5, 4: 7.7, 5: L5.leagueL }[club?.tier] ?? 10;
  return row ? tableConfidence({ played: row.played, points: row.points }, club?.L ?? leagueL, leagueL) : 0;
}

/** Model ocen meczów w tle (playQuick); fromEngineResult sprowadza oceny pełnego silnika do tej skali. */
export const QUICK_RATING = { base: 6.4, goal: 0.9, assist: 0.5, assistShare: 0.72, yellow: -0.3, red: -1.2 };
/** Waga pozycji przy asyście w meczu w tle (realne udziały: skrzydłowi i ofensywni pomocnicy najwięcej, bramkarz około 0,5%). */
const ASSIST_W = { BR: 0.04, ŚO: 0.3, BO: 1.1, WB: 1.3, DP: 0.7, ŚP: 1.2, OP: 1.9, BP: 1.6, SN: 1.8, NAP: 1.2 };

/**
 * Waga meczu w tle 0-3 jak ranga w studiu (match/studio.js matchRank), tanio: finał i Superpuchar 3, puchary UEFA,
 * derby oraz mecze o tytuł i o utrzymanie w drugiej połowie sezonu 2, Puchar Polski 1.
 */
export function quickRank(game, f, cache = new Map()) {
  if (f.comp === 'friendly') return 0;
  const H = anyClub(f.home); const A = anyClub(f.away);
  const derby = !!(H?.region && H.region === A?.region && H.parent !== A.id && A.parent !== H.id);
  const cr = compRank(f); // puchary wg rundy i stanu dwumeczu, ta sama skala co studio (matchRank) i odprawy
  if (cr != null) return Math.max(cr, derby ? 2 : 0);
  if (derby) return 2;
  if (LEAGUE_COMPS.includes(f.comp) && cache.has(f.comp)) {
    const t = cache.get(f.comp);
    const ih = t.findIndex((r) => r.id === f.home); const ia = t.findIndex((r) => r.id === f.away);
    if (ih >= 0 && ia >= 0 && t[ih].played >= 17) {
      const rh = t[ih]; const ra = t[ia];
      if (ih <= 1 && ia <= 1 && Math.abs(rh.points - ra.points) <= 4) return 2;
      if (ih >= t.length - 5 && ia >= t.length - 5) return 2;
    }
  }
  return f.comp === 'pp' ? 1 : 0;
}

/**
 * Decyzje trenera w meczu w tle (docs/trener-ai-atrybuty.md): profil trenera klubu AI albo asystent gracza (jakość
 * ze sztabu), dyspozycja dnia z ziarna meczu, waga meczu. Wynik w punktach atrybutu dla stref drużyny.
 */
function quickCoach(game, f, clubId, rank) {
  const prof = clubId === game.clubId ? assistantProfile(staffOf(game, clubId).asystent, clubById(clubId)?.tier) : coachOf(game, clubId, anyClub(clubId));
  return quickCoachTerm(matchCoach(prof, { rank, rng: formRng(game, f.id, clubId) }));
}

/** Mecz w tle (AI vs AI) szybką symulacją. */
export function playQuick(game, f, rng, cache = new Map()) {
  // Pewność siebie z tabeli: przy ENGINE2.unify wyłączona (wpis tableConfidence), więc bez liczenia (wydajność);
  // tabela ligi i tak trafia do pamięci (czyta ją quickRank i fixtureConditions)
  if (ENGINE2.unify && LEAGUE_COMPS.includes(f.comp) && !cache.has(f.comp)) cache.set(f.comp, standings(game.fixtures.filter((x) => x.comp === f.comp), compClubIds(f.comp)));
  const tt = (id) => (ENGINE2.unify ? 0 : tableTermFor(game, id, f.comp, cache));
  const home = { squad: squadFor(game, f.home, f.comp, f), tableTerm: tt(f.home) };
  const away = { squad: squadFor(game, f.away, f.comp, f), tableTerm: tt(f.away) };
  const rank = quickRank(game, f, cache);
  home.coachTerm = quickCoach(game, f, f.home, rank);
  away.coachTerm = quickCoach(game, f, f.away, rank);
  // Kapitan w meczu o stawkę (S >= 0,5: derby, rywal, ranga 2+, puchar): lekki przechył wyniku wg różnicy E kapitanów (QS.CAP)
  const capS = fixtureStakes(f, rank);
  if (capS >= CAPTAIN.sFrom) {
    const tilt = Math.exp(QS.CAP * capS * (clubCaptainE(game, f.home, f.date, { playing: true }) - clubCaptainE(game, f.away, f.date, { playing: true })));
    home.qsMul = tilt; away.qsMul = 1 / tilt;
  }
  const ctx = { neutral: !!f.neutral, refStrict: refStrictFor(game, f) }; // sędzia z puli (src/career/referees.js), średnia listy 1,0
  if (ENGINE2.conditions || ENGINE2.unify) {
    // Krok 2: te same warunki co pełny silnik (src/season/conditions.js): frekwencja, podróż, derby, presja tabeli, ranga
    const c = fixtureConditions(game, f, rank, cache);
    Object.assign(ctx, { rank, derby: c.derby, travelKm: c.travelKm, attendance: c.attendance, tier: c.tier });
    home.pressure = c.pressure[0]; away.pressure = c.pressure[1];
    home.tier = anyClub(f.home)?.tier ?? null; away.tier = anyClub(f.away)?.tier ?? null;
  }
  const r = f.knockout ? quickKnockout(home, away, ctx, rng, f.knockout) : quickMatch(home, away, ctx, rng);
  // Zawodnicy w meczu: jedenastka z symulacji; kartki rozdzielone wg agresji, asysty do partnerów
  const lineups = r.xi;
  const goals = [[], []]; // raport meczu: [strzelec, asystent] w kolejności z symulacji (src/season/matchReport.js)
  const players = [0, 1].map((s) => {
    const squad = s === 0 ? home.squad : away.squad;
    const byId = new Map(squad.map((p) => [p.id, p]));
    const xi = lineups[s].map((id) => byId.get(id)).filter(Boolean);
    const out = xi.map((p) => ({ id: p.id, minutes: 90, g: 0, a: 0, yc: 0, rc: 0, rating: 0 }));
    const find = (id) => out.find((x) => x.id === id);
    for (const id of r.scorers[s]) {
      const x = find(id); if (x) x.g++;
      let aid = null;
      if (rng.chance(QUICK_RATING.assistShare) && out.length > 1) {
        // Asystujący według pozycji i umiejętności podań (jak w pełnym silniku: bramkarz praktycznie nigdy)
        const as = rng.weighted(out.filter((y) => y.id !== id), (y) => { const q = byId.get(y.id); return (ASSIST_W[q?.pos] ?? 1) * ((q?.attr?.POD ?? 10) + (q?.attr?.DOS ?? 10) + (q?.attr?.WIZ ?? 10)) / 30; });
        as.a++;
        aid = as.id;
      }
      goals[s].push([id, aid]);
    }
    // Druga żółta tego samego zawodnika = czerwona kartka (Law 12), kara 1 mecz (RED_BAN.second); wykluczony nie dostaje kolejnych kartek
    for (let i = 0; i < r.yellow[s]; i++) {
      const left = out.filter((x) => !x.rc);
      if (!left.length) break;
      const x = rng.weighted(left, (y) => (byId.get(y.id).attr?.AGR ?? 10) * (y.yc ? 0.15 : 1)); // ukarany gra ostrożniej (jak bookedFoulMul x bookedYellowMul w pełnym silniku)
      if (x.yc) { x.rc = 1; x.redReason = 'second'; } else x.yc = 1;
    }
    for (let i = 0; i < r.red[s]; i++) {
      const left = out.filter((x) => !x.rc);
      if (left.length) rng.weighted(left, (x) => byId.get(x.id).attr?.AGR ?? 10).rc = 1;
    }
    const win = r.score[s] > r.score[1 - s] ? 0.2 : r.score[s] < r.score[1 - s] ? -0.2 : 0;
    const Q = QUICK_RATING;
    for (const x of out) x.rating = Math.round(clamp(Q.base + Q.goal * x.g + Q.assist * x.a + Q.yellow * x.yc + Q.red * x.rc + win + rng.gauss(0, 0.45), 4, 9.5) * 10) / 10;
    // Kontuzje z modelu (liczba z quickSim), z wagą niskiej odporności
    for (let i = 0; i < r.injuries[s] && out.length; i++) {
      const x = rng.weighted(out, (y) => 1.5 - 0.05 * (byId.get(y.id).hidden?.ODP ?? 10));
      x.injury = rollInjury(rng);
    }
    return out;
  });
  // Raport meczu: minuty goli, kartek i kontuzji z osobnego ziarna (wynik meczu bez zmian)
  const ev = quickEvents({ goals, players, extraTime: !!r.extraTime, regScore: r.regScore ?? null }, `${game.seed}:${f.id}`);
  // Minuty gry kończą się w chwili zejścia z boiska (czerwona kartka, kontuzja bez gry dalej)
  for (const e of ev) {
    if (!LEAVE.has(e[1])) continue;
    const x = players[e[2]].find((y) => y.id === e[3]);
    if (x) x.minutes = Math.max(1, Math.min(90, Math.floor(e[0])));
  }
  return {
    score: r.score, scorers: r.scorers, shootout: r.shootout ?? null, extraTime: !!r.extraTime,
    stats: { shots: r.shots, onTarget: r.onTarget, possession: r.possession, xg: r.xg },
    players, strengthDiff: r.model.dH - r.model.dA, quick: true, ev,
  };
}

export function rollInjury(rng) {
  const r = rng.next();
  const cat = r < 0.62 ? 'light' : r < 0.9 ? 'medium' : 'severe';
  const [name, lo, hi] = rng.pick(INJURY_TYPES[cat]);
  return { name, days: rng.int(lo, hi), cat };
}

/**
 * Przesunięcie ocen z pełnego silnika na skalę ocen meczów w tle (balans, docs/balans.md).
 * Oceny trafiają do formy (modyfikator siły), morale i wartości zawodników, a mecze gracza idą pełnym silnikiem,
 * mecze AI szybką symulacją. Średnia ocen silnika była o ok. 0,3 niższa, więc drużyna gracza miała stale gorszą
 * formę i morale niż te same kluby pod AI. Liczymy, jaką średnią dałby model ocen z playQuick przy tych samych
 * golach i kartkach, i przesuwamy oceny meczu o różnicę (różnice między zawodnikami zostają).
 * Gdy skala silnika zgadza się z modelem, przesunięcie wynosi ok. 0.
 */
export function engineRatingShift(r) {
  const xs = r.ratings.filter((x) => x.minutes > 0);
  const w = xs.reduce((s, x) => s + Math.min(90, x.minutes), 0);
  if (!w) return 0;
  const eMean = xs.reduce((s, x) => s + x.rating * Math.min(90, x.minutes), 0) / w;
  const goals = r.score[0] + r.score[1];
  const yc = xs.reduce((s, x) => s + (x.yc && !x.rc ? 1 : 0), 0);
  const rc = xs.reduce((s, x) => s + (x.rc ? 1 : 0), 0);
  const qMean = QUICK_RATING.base + (QUICK_RATING.goal * goals + QUICK_RATING.assist * QUICK_RATING.assistShare * goals + QUICK_RATING.yellow * yc + QUICK_RATING.red * rc) / 22;
  return clamp(qMean - eMean, -1, 1);
}

/** Mecz przerwany (drużyna ma za mało zawodników, result.abandoned): walkower 0:3, chyba że rywal wygrywał wyżej. */
export function walkoverScore(r) {
  const ab = r.abandoned;
  if (!ab) return r.score;
  const s = ab.side; const o = 1 - s;
  if (r.score[o] - r.score[s] >= 3) return r.score;
  return s === 0 ? [0, 3] : [3, 0];
}

/** Długość kary za czerwoną kartkę z powodu z silnika (reasonCode); bez powodu losujemy jak w meczach w tle. */
export const RED_BAN = { second: 1, dogso: 1, handball: 1, sfp: 2, violent: 3 };
// Gwałtowne zachowanie: 3 do 5 meczów, losowo (ekspert_sedzia.md, A2, [ZAŁOŻENIE])
export const VIOLENT_BAN = [3, 4, 5];

/** Wynik z pełnego silnika zamieniony na ten sam format co z szybkiej symulacji. */
export function fromEngineResult(r) {
  const shift = engineRatingShift(r);
  const redWhy = new Map(r.events.filter((e) => e.type === 'red' && e.pid).map((e) => [e.pid, e.reasonCode ?? (e.second ? 'second' : null)]));
  const players = [0, 1].map((s) => r.ratings.filter((x) => x.side === s && x.minutes > 0).map((x) => ({
    id: x.id, minutes: x.minutes, g: x.g, a: x.a, yc: x.yc, rc: x.rc, rating: Math.round(clamp(x.rating + shift, 3, 10) * 10) / 10,
    injury: x.injury ? { name: x.injury.name, days: x.injury.days, cat: x.injury.cat } : null, motm: x.id === r.motm,
    ...(x.rc && redWhy.get(x.id) ? { redReason: redWhy.get(x.id) } : {}),
  })));
  const scorers = [0, 1].map((s) => r.events.filter((e) => e.type === 'goal' && !e.provisional && e.side === s && e.pid).map((e) => e.pid));
  return {
    score: walkoverScore(r), scorers, shootout: r.shootout?.goals ?? null, extraTime: r.extraTime,
    stats: { shots: [r.stats[0].shots, r.stats[1].shots], onTarget: [r.stats[0].onTarget, r.stats[1].onTarget], possession: [r.stats[0].possession, r.stats[1].possession], xg: [r.stats[0].xg, r.stats[1].xg] },
    players, strengthDiff: 0, quick: false,
    // Raport meczu: zdarzenia z dziennika silnika (gole, kartki, kontuzje, zmiany, VAR) i seria rzutów karnych
    ev: engineEvents(r.events), pk: (r.shootout?.kicks ?? []).map((k) => [k.side, k.pid, k.scored ? 1 : 0]), abandoned: !!r.abandoned,
    cn: (r.capNotes ?? []).map((e) => [e.min, e.side, e.capId, e.tone === 'calm' ? 1 : 0]), // kapitan po straconym golu
  };
}

// ------------------------------------------------------------ Skutki meczu
/**
 * Odprawa pomeczowa trenera klubu AI (docs/balans.md): ten sam model co odprawa gracza (postMatchBriefing),
 * ton według osobowości trenera (aiChooseSpeech) i pamięć powtórzeń klubu. Wcześniej tylko drużyna gracza
 * dostawała morale z odprawy po meczu, co przy częstych zwycięstwach dawało jej stałą premię morale.
 */
function aiPostMatchTalk(game, f, clubId, s, res, squad, played) {
  const players = squad.filter((p) => played.has(p.id));
  if (!players.length) return;
  const mem = (game.aiSpeech ??= {});
  const gf = res.score[s]; const ga = res.score[1 - s];
  const xg = res.stats?.xg ?? [0, 0];
  const dec = moodResult(f, s);
  const dd = dec === 'W' ? Math.max(1, gf - ga) : dec === 'L' ? Math.min(-1, gf - ga) : gf - ga; // awans po karnych to nie remis
  let tone = aiChooseSpeech(coachStyle(game, clubId), { phase: 'post', diff: dd, xgDiff: (xg[s] ?? 0) - (xg[1 - s] ?? 0), memory: mem[clubId] });
  // ranga i rozstrzygnięcie jak u gracza (wcześniej Superpuchar, puchary UEFA i finały miały rangę 0 lub 1, a seria karnych była remisem);
  // kontekst liczony raz (wcześniej przy każdym sprawdzanym tonie)
  const ctx = { score: { for: gf, against: ga }, decided: moodResult(f, s), firstLeg: f.comp === 'uefa' && f.leg === 1 && f.round !== 'league', xgFor: xg[s] ?? 0, xgAgainst: xg[1 - s] ?? 0, ratings: Object.fromEntries(res.players[s].map((x) => [x.id, x.rating])), rank: Math.max(f.derby ? 2 : 0, quickRank(game, f)), clubId };
  const talk = (t) => postMatchBriefing({ players, tone: t, memory: mem[clubId], seed: `${game.seed}:${f.id}:po-meczu-ai:${clubId}`, ctx });
  // Motywacja trenera (docs/trener-ai-atrybuty.md): dobry trener częściej trafia z tonem (ocenia wszystkie, jak
  // podpowiedź asystenta gracza), słaby czasem źle czyta szatnię i mówi coś gorszego niż zwykle; siła odprawy
  // x(1 + 0,25 s)
  // III i IV liga: bez szukania najlepszego tonu (lżejszy dzień meczowy dla 72 klubów, docs/iii-liga.md)
  const mot = clubById(clubId)?.tier >= 4 ? 0 : motivationSkill(game, clubId);
  if (mot) {
    const pick = new Rng(`${game.seed}:${f.id}:po-meczu-ai-ton:${clubId}`);
    const mean = (r) => players.reduce((a, p) => a + (r.morale[p.id]?.delta ?? 0), 0);
    if (mot > 0 && pick.chance(COACH.talkBest * mot)) {
      let best = -Infinity;
      for (const t of Object.keys(POST_TONES)) { const v = mean(talk(t)); if (v > best) { best = v; tone = t; } }
    } else if (mot < 0 && pick.chance(COACH.talkMiss * -mot)) {
      const v0 = mean(talk(tone));
      const worse = Object.keys(POST_TONES).filter((t) => mean(talk(t)) < v0);
      if (worse.length) tone = pick.pick(worse);
    }
  }
  const r = talk(tone);
  const fx = (d) => (!mot ? d : d > 0 ? d * (1 + COACH.postFx * mot) : d * (1 - COACH.postFx * mot));
  for (const p of players) { const m = r.morale[p.id]; if (m) p.morale = applyMorale(p.morale ?? 12, fx(m.delta)); }
  mem[clubId] = closeMatchMemory(r.memory);
}

/** Porażki z rzędu klubu włącznie z bieżącym meczem (bez sparingów; rozstrzygnięcie jak moodResult). */
function lossStreakOf(game, clubId, f) {
  // Jedno przejście bez sortowania (wcześniej filtr i sortowanie wszystkich meczów przy każdej porażce), ten sam wynik:
  // porażki nowsze od ostatniego meczu bez porażki; przy tej samej dacie liczy się kolejność w terminarzu (sort stabilny)
  let stopDate = ''; let stopIdx = -1; const losses = [];
  const all = game.fixtures || [];
  for (let i = 0; i < all.length; i++) {
    const x = all[i];
    if (x === f || !x.played || !x.result || x.comp === 'friendly' || (x.home !== clubId && x.away !== clubId) || x.date > f.date) continue;
    if (moodResult(x, x.home === clubId ? 0 : 1) === 'L') losses.push(x.date, i);
    else if (x.date > stopDate) { stopDate = x.date; stopIdx = i; }
  }
  let n = 1;
  for (let k = 0; k < losses.length; k += 2) if (stopIdx < 0 || losses[k] > stopDate || (losses[k] === stopDate && losses[k + 1] < stopIdx)) n++;
  return n;
}

// Eliminacje UEFA (w tym baraże PO): osobne progi kartek niż faza ligowa i dalsze rundy (ekspert_sedzia.md, A2).
export const UEFA_QUALIFYING = ['Q1', 'Q2', 'Q3', 'PO'];
export const uefaStage = (f) => (UEFA_QUALIFYING.includes(f.round) ? 'qualifying' : 'main');
// Żółte kartki wygasają po zakończeniu baraży (PO) i po ćwierćfinale; wykonane i niewykonane pauzy zostają.
// Zakończenie rundy to ostatni mecz pary (rewanż albo pojedynczy mecz).
export const uefaWipeMatch = (f) => f.comp === 'uefa' && (f.round === 'PO' || f.round === 'QF') && (!f.leg || f.leg === 2);

export function yellowSuspension(comp, count, stage = 'main') {
  const rules = COMPETITIONS[comp]?.yellowSuspension ?? (comp === 'pp' ? COMPETITIONS.pucharPolski.yellowSuspension : []);
  if (!Array.isArray(rules)) {
    // UEFA: eliminacje 3. żółta, potem co 2; faza ligowa i dalej 4. żółta, potem co 2 (6., 8., 10.)
    const { first, thenEvery } = (stage === 'qualifying' ? rules.qualifying : rules.main) ?? { first: 3, thenEvery: 2 };
    return count === first || (count > first && (count - first) % thenEvery === 0) ? 1 : 0;
  }
  for (const r of rules) {
    if (r.at === count) return r.games;
    if (r.every && count > r.after && (count - r.after) % r.every === 0) return r.games;
  }
  return 0;
}

/**
 * Zapis wyniku: mecz, statystyki zawodników, kartki i pauzy, kontuzje, forma, morale, zmęczenie.
 * Zwraca listę wiadomości dla gracza (kontuzje i pauzy jego zawodników).
 */
export function applyResult(game, f, res, rng) {
  f.played = true;
  f.result = { score: res.score, scorers: res.scorers, shootout: res.shootout, extraTime: res.extraTime, stats: res.stats, ...packReport(res, f) };
  const msgs = [];
  const inSquad = new Set(); // kadra meczowa obu drużyn (przydziały z rezerw: wykorzystane albo przepadłe)
  const rival = rivalMatch(f); // wygrana z rywalem: dobry kapitan wzmacnia radość (docs/kapitan.md)
  [f.home, f.away].forEach((clubId, s) => {
    if (!game.world.clubs[clubId]) return; // kluby bez stałej kadry: bez zapisu
    // Klucz kartek: klasa ligi (baraże w klasie klubu), PP, UEFA; reguły żółtych klasy (baraże jak liga)
    const key = suspKey(f.comp, clubId);
    const compRules = LEAGUE_COMPS.includes(f.comp) ? f.comp : f.comp.startsWith('playoff') ? rulesCompOfClass(key) : f.comp === 'pp' ? 'pucharPolski' : f.comp === 'uefa' ? 'uefa' : null;
    const played = new Map(res.players[s].map((x) => [x.id, x]));
    // Zawodnicy drugiej drużyny klubu przydzieleni na ten mecz (src/career/reserves.js): zapis tylko, gdy zagrali
    const guests = matchGuests(game, f, clubId);
    const squad = guests.length ? [...squadOf(game.world, clubId), ...guests.filter((p) => played.has(p.id))] : squadOf(game.world, clubId);
    const benchBefore = new Set(squad.filter((p) => benchPending(p, f.comp)).map((p) => p.id));
    for (const id of played.keys()) inSquad.add(id);
    for (const p of guests) inSquad.add(p.id);
    const mine = clubId === game.clubId;
    const result = moodResult(f, s); // mecz rozstrzygający: awans albo trofeum także po karnych i w dwumeczu
    const tie = tieMood(f, s);
    const lossStreak = result === 'L' ? lossStreakOf(game, clubId, f) : 0; // wcześniej nie liczony: kara za serię porażek nie działała
    const diff = s === 0 ? res.strengthDiff : -res.strengthDiff;
    const bonusCtx = bonusContext(game, f, res, s, clubId, clubById(clubId)); // premie z kontraktów: null w sparingu i w drugiej drużynie
    const capE = f.comp === 'friendly' ? 0 : clubCaptainE(game, clubId, f.date); // kapitan klubu: porażka boli mniej, wygrana z rywalem cieszy bardziej
    for (const p of squad) {
      const guest = p.clubId !== clubId; // gra w drugiej drużynie klubu (statystyki osobno, kontrakt bez zmian)
      const tell = mine || p.clubId === game.clubId; // wiadomości o zawodnikach gracza także z meczów rezerw
      // Obietnica roli (moveWish.js promiseMonth): mecz opuszczony przez kontuzję albo pauzę nie liczy się zawodnikowi
      const missed = !played.has(p.id) && f.comp !== 'friendly' && !guest && ((p.injuryDays ?? 0) > 0 || p.susp?.[key] > 0);
      // Odbycie pauzy: klub zagrał mecz w tych rozgrywkach
      if (p.susp?.[key] > 0 && !played.has(p.id)) {
        p.susp[key]--;
        if (p.susp[key] === 0) clearSuspWhy(p, key);
        if (mine && p.susp[key] === 0) msgs.push(['info', `${p.name} odbył pauzę`, `${p.name} może już zagrać w kolejnym meczu.`]);
      }
      const x = played.get(p.id);
      const friendly = f.comp === 'friendly'; // sparing: bez statystyk sezonu, formy, kartek i pauz
      // Powrót po kontuzji: kolejny mecz za nim (licznik czasu bez meczu od nowa, STATE.rust.decayDays)
      if (x && p.rust) { if (p.rust.left > 1) { p.rust.left--; p.rust.at = f.date; } else delete p.rust; }
      if (missed) { const s0 = (p.season ??= { apps: 0, subs: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0, rating: 0, motm: 0, cs: 0 }); s0.miss = (s0.miss ?? 0) + 1; }
      if (!friendly) p.morale = applyMorale(p.morale ?? 12, afterMatchDelta({ result, tie, strengthDiff: diff, derby: f.derby, rival, lossStreak, played: !!x, rating: x?.rating, isRegular: (p.season?.apps ?? 0) >= 5, capE }));
      if (!x) continue;
      // Statystyki w podziale na rozgrywki (także sparingi) i historia klubowa (mecze o punkty), src/season/history.js;
      // mecz w drugiej drużynie klubu w grupie 'D' (bez historii klubowej i reputacji)
      const grp = guest ? 'D' : statGroup(f.comp);
      // Czyste konto: bramkarz co najmniej 60 minut, drużyna bez straconego gola (z dogrywką, bez rzutów karnych)
      x.cs = !friendly && p.pos === 'BR' && (x.minutes ?? 0) >= 60 && (res.score?.[1 - s] ?? 1) === 0 ? 1 : 0;
      addPlayerMatch(p, grp, x);
      if (!friendly && !guest) matchRepEvents(p, f, x); // zdarzenia reputacji (docs/reputacja.md)
      if (CLUB_GROUPS.includes(grp)) { const sp = syncSpell(p, f.date); if (sp) { sp.m++; sp.g += x.g; } }
      if (friendly) {
        p.fresh = clamp(Math.round((p.fresh ?? 95) - 24 * (x.minutes / 90)), 35, 100);
        p.matchDebt = Math.max(p.matchDebt ?? 0, Math.round(24 * (x.minutes / 90)));
        p.sharp = clamp(Math.round((p.sharp ?? 70) + 12 * (x.minutes / 90)), 0, 100);
        p.lastMatch = f.date;
        const fd = x.injury ? healDays(game, p.clubId, x.injury.days) : 0; // fizjoterapeuta klubu skraca przerwę
        if (x.injury && !(p.injuryDays >= fd)) { // dłuższa przerwa (np. pogłębiony uraz grany z bólem) zastępuje krótszą
          p.injuryDays = fd; p.injury = { ...x.injury, days: fd, since: f.date };
          if (mine) msgs.push(['important', `Kontuzja w sparingu: ${p.name}`, `${p.name}: ${x.injury.name}. Przerwa potrwa ok. ${fd} dni.`]);
        }
        continue;
      }
      // Sezon w drużynie klubu kontraktu w p.season; mecze w drugiej drużynie klubu w p.season.oth (bez wpływu na
      // udział minut, strzelców ligi i rozmowy o grze)
      const ss0 = p.season ?? (p.season = { apps: 0, subs: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0, rating: 0, motm: 0, cs: 0 });
      const ss = guest ? (ss0.oth ??= { apps: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0, rating: 0, motm: 0 }) : ss0;
      if (bonusCtx && !guest) accrueBonus(bonusCtx, p, x, ss);
      ss.apps++; ss.min += x.minutes; ss.g += x.g; ss.a += x.a; ss.yc += x.yc ? 1 : 0; ss.rc += x.rc;
      if (x.cs) ss.cs = (ss.cs ?? 0) + 1; // czyste konto bramkarza (przy addPlayerMatch)
      ss.ratingSum = (ss.ratingSum ?? 0) + x.rating; ss.rating = Math.round((ss.ratingSum / ss.apps) * 100) / 100;
      if (x.motm) ss.motm++;
      p.form = [...(p.form ?? []), x.rating].slice(-5);
      p.fh = [...(p.fh ?? []), [x.rating, f.date, s === 0 ? f.away : f.home, f.comp, x.g, x.a, s === 0 ? 1 : 0]].slice(-10); // wykres formy, src/ui/formChart.js
      p.fresh = clamp(Math.round((p.fresh ?? 95) - 28 * (x.minutes / 90)), 35, 100);
      p.matchDebt = Math.max(p.matchDebt ?? 0, Math.round(30 * (x.minutes / 90)));
      p.sharp = clamp(Math.round((p.sharp ?? 70) + 15 * (x.minutes / 90)), 0, 100);
      p.lastMatch = f.date;
      // Kartki i pauzy
      if (compRules) {
        p.yc = p.yc && typeof p.yc === 'object' ? p.yc : {};
        p.susp = p.susp ?? {};
        if (x.yc && !x.rc) {
          p.yc[key] = (p.yc[key] ?? 0) + 1;
          const games = yellowSuspension(compRules, p.yc[key], uefaStage(f));
          if (games) {
            p.susp[key] = (p.susp[key] ?? 0) + games;
            noteSuspWhy(p, key, 'y');
            if (tell) msgs.push(['important', `Pauza: ${p.name}`, `${p.name} otrzymał ${p.yc[key]}. żółtą kartkę i nie zagra w ${games === 1 ? 'kolejnym meczu' : `${games} kolejnych meczach`} (${LEAGUE_CLASS_KEYS.includes(key) ? (guest ? `liga, ${COMPETITIONS[f.comp]?.name ?? 'druga drużyna klubu'}` : 'liga') : key === 'uefa' ? 'puchary europejskie' : 'Puchar Polski'}).`]);
          }
        }
        if (x.rc) {
          const games = x.redReason === 'violent' ? new Rng(`przemoc:${game.seed}:${f.id}:${p.id}`).pick(VIOLENT_BAN) : RED_BAN[x.redReason] ?? rng.weighted([1, 2, 3], (g) => ({ 1: 0.6, 2: 0.3, 3: 0.1 })[g]);
          p.susp[key] = (p.susp[key] ?? 0) + games;
          noteSuspWhy(p, key, 'r');
          if (tell) msgs.push(['important', `Czerwona kartka: ${p.name}`, `${p.name} został ukarany ${games === 1 ? '1 meczem' : `${games} meczami`} zawieszenia${guest ? ' (tylko w rozgrywkach tego meczu, PZPN)' : ''}.`]);
        }
      }
      const md = x.injury ? healDays(game, p.clubId, x.injury.days) : 0; // fizjoterapeuta klubu skraca przerwę
      if (x.injury && !(p.injuryDays >= md)) { // dłuższa przerwa (np. pogłębiony uraz grany z bólem) zastępuje krótszą
        p.injuryDays = md;
        p.injury = { ...x.injury, days: md, since: f.date };
        if (tell) msgs.push(['important', `Kontuzja: ${p.name}`, `${p.name}: ${x.injury.name}. Przerwa potrwa ok. ${md} dni (powrót ok. ${fmtDate(addDays(f.date, md))}).`]);
      }
    }
    // Ławka odbyta: zawodnik z karą pominięty w meczu urzędowym traci znacznik (kto zagrał, nie odbywa kary)
    for (const p of squad) if (benchBefore.has(p.id) && !played.has(p.id)) delete p.punish;
    // Wygaśnięcie żółtych kartek UEFA po barażach i ćwierćfinale: cała kadra klubu zaczyna od zera (pauzy zostają)
    if (uefaWipeMatch(f) && compRules === 'uefa') for (const p of squadOf(game.world, clubId)) if (p.yc?.[key]) p.yc[key] = 0;
    if (!mine && f.comp !== 'friendly') aiPostMatchTalk(game, f, clubId, s, res, squad, played);
    // Klub z rezerwami: pauzy drugiej drużyny w tej klasie, weekend i 48 h, liczniki PZPN (src/career/reserves.js)
    serveFamilySuspensions(game, f, clubId, key, played);
    noteFamilyMatch(game, f, clubId, played, guests);
  });
  closeFixture(game, f, inSquad);
  if (f.l4k != null) syncL4Result(game, f); // grywalna grupa IV ligi: wynik także w zapisie grupy (tabele i baraże etapu 1)
  if (f.comp === 'pp' || f.comp === 'super' || f.comp.startsWith('playoff')) {
    const w = winnerOf(f);
    if (f.comp === 'pp') {
      game.season.cup.winners[f.round] = [...(game.season.cup.winners[f.round] ?? []), w];
      if (f.round === 'F') game.season.cup.champion = w;
    }
    if (f.comp.startsWith('playoff')) {
      if (f.leg === 1) {
        // Baraż III ligi: wynik 1. meczu do rewanżu (gospodarz rewanżu był gościem)
        const back = game.fixtures.find((x) => x.tieId === f.tieId && x.leg === 2);
        if (back) back.knockout = { firstLeg: [f.result.score[1], f.result.score[0]] };
      } else (game.season.playoffs.winners ??= {})[f.id] = f.leg === 2 ? tieWinner(f) : w;
    }
  }
  refereeAfterMatch(game, f, res); // statystyki sezonu sędziego i ukryta nota obserwatora (src/career/referees.js)
  recordTeamMatch(game, f); // historia meczów drużyny gracza (tylko jej mecze)
  return msgs;
}

// ------------------------------------------------------------ Systemy dnia
const msg = (date, [priority, subject, body], key, category = 'staff') => createMessage({ date, key, category, from: category === 'staff' ? 'Sztab medyczny' : 'Rozgrywki', subject, body, priority });

/** Mecze dnia bez udziału gracza idą w tle. */
registerDailySystem({
  id: 'matchday', order: 5,
  run(game, date) {
    if (!game.season) return {};
    const rng = new Rng(`dzien:${game.seed}:${date}${liveSalt()}`); // niepowtarzalne mecze w tle (config/randomness.js)
    const cache = new Map();
    const messages = [];
    const today = game.fixtures.filter((f) => f.date === date && !f.played && f.home && f.away && f.home !== game.clubId && f.away !== game.clubId);
    for (const f of today) {
      const res = playQuick(game, f, rng, cache);
      applyResult(game, f, res, rng);
    }
    // Wyniki kolejki ligi gracza: jedna wiadomość, gdy cała kolejka jest rozegrana
    const myComp = compOfClub(clubById(game.clubId));
    const roundsToday = new Set(game.fixtures.filter((f) => f.comp === myComp && f.date === date).map((f) => f.round));
    for (const round of roundsToday) {
      const rf = game.fixtures.filter((f) => f.comp === myComp && f.round === round);
      if (rf.every((f) => f.played)) {
        const lines = rf.map((f) => `${anyClub(f.home).name} ${f.result.score[0]}:${f.result.score[1]} ${anyClub(f.away).name}`).join('\n');
        const table = standings(game.fixtures.filter((f) => f.comp === myComp), compClubIds(myComp));
        const pos = table.find((r) => r.id === game.clubId)?.pos;
        messages.push(createMessage({ date, key: `round:${myComp}:${round}`, category: 'competitions', from: COMPETITIONS[myComp].name, priority: 'info', subject: `Wyniki ${round}. kolejki`, body: `${lines}\n\nTwoja drużyna jest na ${pos}. miejscu.` }));
      }
    }
    return { messages };
  },
});

/** Losowania Pucharu Polski (dzień po ostatnim meczu rundy) i baraże po sezonie zasadniczym. */
registerDailySystem({
  id: 'cupDraws', order: 6,
  run(game, date) {
    if (!game.season) return {};
    const messages = [];
    const cup = game.season.cup;
    for (let i = 0; i < PP_ROUNDS.length - 1; i++) {
      const r = PP_ROUNDS[i]; const next = PP_ROUNDS[i + 1];
      if (cup.drawn.includes(next) || !cup.drawn.includes(r)) continue;
      const rf = game.fixtures.filter((f) => f.comp === 'pp' && f.round === r);
      if (!rf.length || !rf.every((f) => f.played)) continue;
      const lastDate = rf.map((f) => f.date).sort().pop();
      if (date <= lastDate) continue;
      const fx = drawRound(cup, next, tierOf, new Rng(`pp:${game.seed}:${next}`), (ids, d) => ids.every((id) => restOk(game.fixtures, id, d)));
      game.fixtures.push(...fx);
      game.fixtures.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      for (const pf of fx) {
        for (const mv of rescheduleAround(game.fixtures, pf)) {
          if (mv.home === game.clubId || mv.away === game.clubId) {
            messages.push(createMessage({ date, key: `moved:${mv.id}`, category: 'competitions', from: COMPETITIONS[mv.comp].name, priority: 'important', subject: 'Mecz ligowy przełożony', body: `Z powodu meczu w Pucharze Polski mecz ${anyClub(mv.home).name} - ${anyClub(mv.away).name} (${mv.round}. kolejka) został przełożony na ${fmtDate(mv.date)}.` }));
          }
        }
      }
      const mineF = fx.find((f) => f.home === game.clubId || f.away === game.clubId);
      messages.push(createMessage({
        date, key: `pp-draw:${next}`, category: 'competitions', from: 'Puchar Polski', priority: mineF ? 'important' : 'info',
        subject: `Losowanie: ${PP_NAMES[next]} Pucharu Polski`,
        body: mineF ? `Rywal: ${anyClub(mineF.home === game.clubId ? mineF.away : mineF.home).name}, ${mineF.home === game.clubId ? 'u siebie' : 'na wyjeździe'}${mineF.neutral ? ' (stadion neutralny)' : ''}, ${fmtDate(mineF.date)}.`
          : `Pary ${PP_NAMES[next]}: ${fx.map((f) => `${anyClub(f.home).name} - ${anyClub(f.away).name}`).join(', ')}.`,
      }));
    }
    // Baraże o awans po ostatniej kolejce 1 i 2 Ligi (półfinały 3-6, 4-5 u wyżej sklasyfikowanego)
    for (const comp of ['liga1', 'liga2']) {
      if (game.season.playoffs[comp]) continue;
      const lf = game.fixtures.filter((f) => f.comp === comp);
      if (!lf.every((f) => f.played) || date <= lf.map((f) => f.date).sort().pop()) continue;
      const tier = COMPETITIONS[comp].tier;
      const table = standings(lf, CLUBS_PL.filter((c) => c.tier === tier).map((c) => c.id));
      const eligible = table.filter((r) => !clubById(r.id)?.parent); // rezerwy nie awansują i nie grają baraży (PLAN 6)
      const [s3, s4, s5, s6] = eligible.slice(2, 6).map((r) => r.id);
      const cfg = DOMESTIC[comp];
      game.season.playoffs[comp] = { direct: eligible.slice(0, 2).map((r) => r.id), semis: [[s3, s6], [s4, s5]] };
      game.fixtures.push(
        { id: `PO-${comp}-SF1`, comp: `playoff-${comp}`, round: 'SF', date: cfg.playoffSemis, time: '18:00', home: s3, away: s6, played: false, knockout: 'single' },
        { id: `PO-${comp}-SF2`, comp: `playoff-${comp}`, round: 'SF', date: cfg.playoffSemis, time: '20:30', home: s4, away: s5, played: false, knockout: 'single' },
      );
      messages.push(createMessage({ date, key: `po:${comp}`, category: 'competitions', from: LEAGUE_NAMES[tier], priority: 'info', subject: `${LEAGUE_NAMES[tier]}: koniec sezonu zasadniczego`, body: `Awans bezpośredni: ${eligible.slice(0, 2).map((r) => anyClub(r.id).name).join(', ')}. Baraże: ${anyClub(s3).name} - ${anyClub(s6).name}, ${anyClub(s4).name} - ${anyClub(s5).name}.` }));
    }
    messages.push(...thirdLeaguePlayoffs(game, date));
    for (const comp of ['liga1', 'liga2']) {
      const po = game.season.playoffs[comp];
      if (!po || po.final) continue;
      const sf = game.fixtures.filter((f) => f.comp === `playoff-${comp}` && f.round === 'SF');
      if (sf.length !== 2 || !sf.every((f) => f.played) || date <= sf[0].date) continue;
      const [w1, w2] = sf.map(winnerOf);
      const pos = (id) => po.semis.flat().indexOf(id);
      const [h, a] = pos(w1) <= pos(w2) ? [w1, w2] : [w2, w1];
      po.final = true;
      game.fixtures.push({ id: `PO-${comp}-F`, comp: `playoff-${comp}`, round: 'F', date: DOMESTIC[comp].playoffFinal, time: '18:00', home: h, away: a, played: false, knockout: 'single' });
    }
    return { messages };
  },
});

/**
 * Baraże III ligi (docs/iii-liga.md): po ostatniej kolejce wszystkich grup i 2 Ligi wicemistrzowie grup (pierwsze
 * uprawnione drużyny za zwycięzcą; rezerwy tylko, gdy mogą grać w 2 Lidze) losują pary półfinałów (jeden mecz u
 * pierwszej wylosowanej). Zwycięzcy grają dwumecz z 13. i 14. drużyną 2 Ligi, 1. mecz u drużyny z III ligi.
 */
function thirdLeaguePlayoffs(game, date) {
  const P = game.season.playoffs;
  const out = [];
  const cfg = DOMESTIC.liga3;
  if (!P.liga3) {
    const lf = game.fixtures.filter((f) => isL3Comp(f.comp));
    const l2 = game.fixtures.filter((f) => f.comp === 'liga2');
    if (!lf.length || !lf.every((f) => f.played) || !l2.every((f) => f.played)) return out;
    const last = [...lf, ...l2].map((f) => f.date).sort().pop();
    if (date <= last) return out;
    const ok = (id) => { const c = clubById(id); return !c?.parent || reserveMayPlayIn(3, clubById(c.parent)?.tier ?? anyClub(c.parent)?.tier ?? 1); };
    const winners = []; const runners = [];
    for (const comp of L3_COMPS) {
      const t = standings(game.fixtures.filter((f) => f.comp === comp), compClubIds(comp)).map((r) => r.id).filter(ok);
      if (t[0]) winners.push(t[0]);
      if (t[1]) runners.push(t[1]);
    }
    const t2 = standings(l2, compClubIds('liga2')).map((r) => r.id);
    const keepers = [t2[12], t2[13]].filter(Boolean);
    const draw = new Rng(`baraz-iii:${game.seed}:${SEASON}`).shuffle([...runners]);
    const semis = [[draw[0], draw[1]], [draw[2], draw[3]]].filter((p) => p[0] && p[1]);
    P.liga3 = { winners, runners, keepers, semis, ties: [] };
    const d = cfg.playoffSemis > addDays(last, 2) ? cfg.playoffSemis : addDays(last, 3);
    semis.forEach(([h, a], i) => game.fixtures.push({ id: `PO-liga3-SF${i + 1}`, comp: 'playoff-liga3', round: 'SF', date: d, time: '18:00', home: h, away: a, played: false, knockout: 'single' }));
    game.fixtures.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const nm = (id) => anyClub(id)?.name ?? id;
    out.push(createMessage({ date, key: `po:liga3:${SEASON}`, category: 'competitions', from: 'III liga', priority: [...winners, ...runners, ...keepers].includes(game.clubId) ? 'important' : 'info', subject: 'III liga: koniec sezonu, baraże o 2 Ligę', body: `Awans do 2 Ligi: ${winners.map(nm).join(', ')}.\n\nPółfinały baraży (${fmtDate(d)}): ${semis.map(([h, a]) => `${nm(h)} - ${nm(a)}`).join(', ')}. Zwycięzcy zagrają dwumecz z ${keepers.map(nm).join(' i ')} (13. i 14. miejsce w 2 Lidze).` }));
    return out;
  }
  const po = P.liga3;
  if (po.final) return out;
  const sf = game.fixtures.filter((f) => f.comp === 'playoff-liga3' && f.round === 'SF');
  if (!sf.length || !sf.every((f) => f.played) || date <= sf[0].date) return out;
  po.final = true;
  const ws = sf.map(winnerOf);
  const d1 = cfg.playoffLeg1 > addDays(sf[0].date, 2) ? cfg.playoffLeg1 : addDays(sf[0].date, 3);
  const d2 = cfg.playoffLeg2 > addDays(d1, 2) ? cfg.playoffLeg2 : addDays(d1, 3);
  po.keepers.forEach((keeper, i) => {
    const ch = ws[i];
    if (!ch) return;
    const tieId = `PO-liga3-F${i + 1}`;
    po.ties.push({ id: tieId, keeper, challenger: ch });
    game.fixtures.push(
      { id: `${tieId}-1`, tieId, comp: 'playoff-liga3', round: 'F', leg: 1, date: d1, time: '17:00', home: ch, away: keeper, played: false },
      { id: `${tieId}-2`, tieId, comp: 'playoff-liga3', round: 'F', leg: 2, date: d2, time: '18:00', home: keeper, away: ch, played: false, knockout: { firstLeg: [0, 0] } },
    );
  });
  game.fixtures.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return out;
}

/** Wyniki baraży III ligi do ruchów między ligami: [{ keeper, challenger, winner }] albo null (brak dwumeczów). */
export function thirdLeaguePlayoffResult(game) {
  const po = game.season?.playoffs?.liga3;
  if (!po?.ties?.length) return null;
  const res = po.ties.map((t) => ({ keeper: t.keeper, challenger: t.challenger, winner: game.season.playoffs.winners?.[`${t.id}-2`] ?? null }));
  return res.every((x) => x.winner) ? res : null;
}

/**
 * Powrót po kontuzji (dzienna regeneracja, dzień wyleczenia). Po przerwie ponad 28 dni ostrość 30 (krok 1). Krok 2
 * (ENGINE2.state): zamiast tego „rdza” (engine/modifiers.js rustOf) na 1-4 mecze zależnie od długości przerwy; bez state
 * rdza nie powstaje (STATE.sharpReset true: obie kary, jak w kroku 2 przed poprawką po QA).
 */
export function injuryReturn(p, date) {
  const L = p.injury?.days ?? 0;
  if (L > 28 && (!ENGINE2.state || STATE.sharpReset)) p.sharp = 30;
  if (ENGINE2.state && L >= STATE.rust.fromDays) { const n = L >= 60 ? 4 : L >= 28 ? 3 : L >= 14 ? 2 : 1; p.rust = { days: L, n, left: n, at: date }; }
}

/** Rdza po kontuzji (p.rust.at: powrót albo ostatni mecz): po STATE.rust.decayDays dniach bez meczu jeden mecz mniej. */
export function rustDecay(p, date) {
  const r = p.rust;
  if (!r.at) { r.at = date; return; } // zapis sprzed poprawki: liczymy od dziś
  if ((Date.parse(date) - Date.parse(r.at)) / 864e5 < STATE.rust.decayDays) return;
  if (r.left > 1) { r.left--; r.at = date; } else delete p.rust;
}

/** Codzienna regeneracja: kontuzje, świeżość, ostrość; w poniedziałki dryf morale. */
registerDailySystem({
  id: 'recovery', order: 90,
  run(game, date) {
    if (!game.world) return {};
    const messages = [];
    const monday = new Date(`${date}T12:00:00Z`).getUTCDay() === 1;
    // Kapitan klubu (docs/kapitan.md): opaska w klubach AI i skutki złych wyborów, potem dryf morale zależny od kapitana
    const capE = new Map();
    if (monday) { captainWeek(game, date); for (const cid of Object.keys(game.world.clubs)) capE.set(cid, clubCaptainE(game, cid, date)); }
    const sharpCut = addDays(date, -4); // ostrość spada po 4 dniach bez meczu
    const W = game.world.players;
    // for-in zamiast Object.values: ta sama kolejność, bez kopii 4000 zawodników (słownik) co dzień
    for (const id in W) {
      const p = W[id];
      syncAge(p, date); // wiek i program dla młodych co dzień (src/training/state.js)
      if (p.injuryDays > 0) {
        p.injuryDays--;
        if (p.injuryDays === 0) {
          injuryReturn(p, date);
          if (p.clubId === game.clubId && p.squad !== 'Y') messages.push(msg(date, ['info', `${p.name} wraca do gry`, `${p.name} jest już zdrowy i gotowy do gry.`], `back:${p.id}:${date}`));
          p.injury = null;
        }
      }
      const wyt = p.attr?.WYT ?? 10;
      // Regeneracja dzienna; po meczu „dług meczowy” (mikrourazy mięśni, glikogen) maleje o połowę na dobę,
      // więc pełna świeżość wraca po ok. 48-72 godzinach, a nie następnego dnia [SZAC]
      const debt = Math.round((p.matchDebt ?? 0) * ((p.age ?? 25) >= 31 ? 0.55 : 0.5));
      if (debt > 0) p.matchDebt = debt; else delete p.matchDebt;
      p.fresh = Math.min(100 - debt, Math.round((p.fresh ?? 95) + 18 * (0.8 + 0.02 * wyt) * ((p.age ?? 25) >= 31 ? 0.85 : 1)));
      if (!p.lastMatch || p.lastMatch < sharpCut) p.sharp = Math.max(40, (p.sharp ?? 70) - 1);
      if (monday) {
        // Rdza wygasa też z czasem: co STATE.rust.decayDays dni bez meczu jeden mecz mniej (przerwa letnia, program
        // powrotu); sprawdzane w poniedziałki (wydajność: odczyt p.rust u 4000 zawodników co dzień kosztował ok. 1 % sezonu)
        if (p.rust && ENGINE2.state && STATE.rust.decayDays > 0 && !(p.injuryDays > 0)) rustDecay(p, date);
        if (p.clubId && game.world.clubs[p.clubId]) recordMoraleWeek(p); // historia morale: kluby z kadrą w grze
        else if (p.moraleHist) delete p.moraleHist; // poza klubem w grze (wolny, zagranica): historia bez znaczenia
        p.morale = weeklyDrift(p.morale ?? 12, capE.get(p.clubId) ?? 0);
      }
    }
    talkFollowUp(game, date); // skutek rozmowy tydzień później (Kadra > Rozmowy)
    return { messages };
  },
});

export { standings, GAME_START };

import './europe.js';
import './nationalSystem.js';
import '../career/careerSystem.js';
import '../career/fansSystem.js';
import './rollover.js';
import '../career/acclimatization.js';
import '../career/reputationSystem.js'; // dynamiczna reputacja zawodników i klubów (docs/reputacja.md)
import '../career/retirement.js'; // koniec kariery: ogłoszenie 1 marca (docs/PLAN.md 2.5)
import '../career/leagueNews.js'; // media: duże transfery, ciężkie kontuzje, kłopoty finansowe (liga gracza i wyższe)
