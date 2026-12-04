// Rynek pracy trenera (docs/kariera-trenera.md rozdz. 6): stan bez pracy, wakaty z rynku trenerów AI (trener
// tymczasowy w klubie), aplikacje (najwyżej 3 aktywne, nowa co 3 dni, 90 dni karencji po odmowie), rozmowa i decyzja
// klubu w dniu wyboru trenera (deterministycznie z ziarna gry, klubu i daty aplikacji), gwarantowane oferty po 60
// i 120 dniach, oferty niezamówione po udanym sezonie i w trakcie sezonu, rezygnacja, kara za masowe aplikowanie.
// Oferty to te same decyzje w poczcie co dawniej (refs.kind 'jobOffer', obsługa w careerSystem.js). Liczby [SZAC].
// Odstępne (decyzja właściciela Dec 4, 2026, docs/kariera-trenera.md rozdz. 13): trener z klubem też aplikuje, oferta
// przychodzi jako decyzja 'poachOffer' (odstępne, rozwiązanie umowy, zostaję); kluby AI podbierają trenerów za odstępne.
// Wszystkie liczby w JOB.poach, wyłącznik JOB.poach.on (false: zachowanie sprzed zmiany).

import { liveSalt } from '../config/randomness.js';
import { Rng, clamp } from '../core/rng.js';
import { registerDailySystem, addDays } from '../core/gameLoop.js';
import { createMessage } from '../core/inbox.js';
import { CLUBS_PL, clubById, leagueLabel, squadTierMax } from '../data/clubs_pl.js';
import { SEASON_YEAR } from '../config/calendar2026.js';
import { clubReputation } from './reputation.js';
import { ownerOf, OWNER_TYPES } from './owners.js';
import { seasonGoalFor, tablePos } from './board.js';
import { fanProfile, fmtZl } from './fans.js';
import { book } from './finance.js';
import { coachAvg } from './coaches.js';
import { ensureCoachMarket, hireLevel, userLeftClub, holdVacancy, coachPay, MARKET } from './coachMarket.js';
import { ensureCareerHistory, careerLeave, careerJoin, careerMassApply, reachOf, CAREER } from './coachCareer.js';
import { playQuick, applyResult } from '../season/season.js';
import { fmtDate } from '../ui/dom.js';

export const JOB = {
  maxApps: 3, gapDays: 3, cooldown: 90, ownClubCooldown: 365, massN: 6, massDays: 30,
  interviewAfter: 1, minDecide: 3, noDateDecide: 14, offerDays: 7,
  fallback1: 60, fallback2: 120, outOfReach: 15, resignDays: 182, summerBids: 2, summerReach: 5,
  // Kalibracja (docs/kariera-trenera.md rozdz. 11): klub ocenia trenera wobec połowy swojej reputacji (projekt: 0,6),
  // bazy 0,6 i 0,55 (projekt: 0,5 i 0,45), inaczej trener z III ligi prawie zawsze czekał na ofertę gwarantowaną
  need: 0.5,
  int: { base: 0.6, w: 0.035, media: 0.004, min: 0.03, max: 0.9 },
  off: { base: 0.55, w: 0.03, min: 0.02, max: 0.85, ambition: 0.015, wealth: 0.01, rivalW: 0.033, rivalMax: 6 },
  summer: { base: 0.35, perAchievement: 0.04, max: 0.8 },
  month: { base: 0.04, w: 0.01, max: 0.2 },
  mediaW: 150, mediaBlock: 25,
  chance: { high: 0.3, mid: 0.12 },
  // Odstępne za trenera z ważną umową (decyzja właściciela Dec 4, 2026; docs/kariera-trenera.md rozdz. 13). Wszystko [SZAC].
  poach: {
    on: true, // wyłącznik: false = aplikacje tylko bez pracy, kluby AI podbierają trenerów bez odstępnego (jak przed zmianą)
    // Zarząd obecnego klubu dowiaduje się o aplikacji (raz na aplikację): klub z wyższej ligi -2 (ambicja zrozumiała),
    // z tej samej -3, z niższej -4 (zarząd czuje się zlekceważony)
    applyTrust: { up: 2, same: 3, down: 4 },
    stayTrust: 3, // droga c): zostajesz po ofercie (albo oferta wygasa), zarząd wie o rozmowach
    // Odstępne = miesiące pensji trenera obecnego klubu (coachMarket.coachPay): 3 przy kończącej się umowie, 6 przy umowie
    // na 24 miesiące i dłużej, liniowo. Umowa trenera (gra jej nie zapisuje): do 30 czerwca sezonu po sezonie zatrudnienia,
    // potem przedłużana co rok (kariera Widzewem od lipca 2026: umowa do 30 czerwca 2028)
    feeMin: 3, feeMax: 6, contractMax: 24,
    afford: 2, // nowy klub płaci, gdy saldo po zapłacie zostaje dodatnie z zapasem: saldo >= 2 x odstępne
    // Kluby AI: podebranie trenera innego klubu AI (dawna ścieżka hireCoach z niższej ligi) tylko za odstępne, gdy klub
    // stać (saldo >= 2 x odstępne), trener pracuje w klubie co najmniej 180 dni i jego klub nie gra dziś ani w 2 najbliższe dni
    ai: { minDays: 180, noMatchDays: 2 },
  },
};

const nameOf = (id) => clubById(id)?.name ?? id;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const seasonYear = (game) => game.seasonYear ?? SEASON_YEAR;
const msg = (date, o) => createMessage({ date, category: 'board', from: 'Agent trenera', priority: 'info', ...o });
const ACTIVE = new Set(['czeka', 'rozmowa', 'oferta']);

/** Stan pracy trenera (stary zapis: zatrudniony). */
export function ensureJob(game) {
  const M = (game.manager ??= {});
  const J = (M.job ??= { status: 'employed', since: null, lastClub: null });
  J.apps ??= []; J.refused ??= {}; J.applyLog ??= []; J.fallback ??= {};
  return J;
}
const isOut = (game) => game?.manager?.job?.status === 'unemployed';
/** Klub, w którym trener pracował ostatnio (bez pracy: game.clubId poza pętlą dnia, w pętli job.lastClub). */
const lastClubOf = (game) => game.manager?.job?.lastClub ?? game.clubId;

// ------------------------------------------------------------ Odstępne (JOB.poach)
/** Pozostałe miesiące umowy trenera zatrudnionego od dnia from (umowa umowna z JOB.poach, gra nie zapisuje umów trenerów). */
export function contractMonthsLeft(from, date) {
  const P = JOB.poach;
  if (!from) return P.contractMax / 2;
  const endYear = Number(from.slice(0, 4)) + (from.slice(5) >= '07-01' ? 1 : 0); // rok końca sezonu zatrudnienia
  let end = `${endYear + 1}-06-30`;
  while (end < date) end = `${Number(end.slice(0, 4)) + 1}-06-30`;
  return Math.min(P.contractMax, Math.max(0, daysBetween(date, end) / 30.44));
}

/** Odstępne za trenera klubu clubId zatrudnionego od from: { fee, months, left, pay }. */
export function poachFee(game, clubId, from, date) {
  const P = JOB.poach;
  const left = contractMonthsLeft(from, date);
  const months = Math.round((P.feeMin + (P.feeMax - P.feeMin) * left / P.contractMax) * 2) / 2;
  const pay = coachPay(game, clubId);
  return { fee: Math.round(months * pay / 1000) * 1000, months, left: Math.round(left), pay };
}

/** Początek pracy gracza w obecnym klubie (otwarty okres pracy w karierze, dawna historia, dziś). */
function userFrom(game) {
  const st = game.manager?.career?.stints?.filter((s) => !s.to && s.clubId === game.clubId).at(-1);
  return st?.from ?? game.manager?.history?.filter((h) => h.club === game.clubId && !h.to).at(-1)?.from ?? game.date;
}

/** Odstępne za trenera gracza (obecny klub) na dzień date. */
export function userPoachFee(game, date = game.date) {
  return poachFee(game, game.clubId, userFrom(game), date);
}

/** Czy nowy klub stać na odstępne (saldo >= afford x odstępne; klub bez finansów: tak). */
export function canAffordFee(game, clubId, fee) {
  const c = game.finance?.clubs?.[clubId];
  return !c || c.balance >= fee * JOB.poach.afford;
}

/** Spadek zaufania zarządu obecnego klubu po aplikacji do clubId (raz na aplikację). */
export function applyTrustCost(game, clubId) {
  const T = JOB.poach.applyTrust;
  const a = clubById(clubId)?.tier ?? 4; const b = clubById(game.clubId)?.tier ?? 4;
  return a < b ? T.up : a === b ? T.same : T.down;
}

function boardHit(game, n) {
  if (!game.board) return 0;
  const before = game.board.trust ?? 60;
  game.board.trust = Math.round(clamp(before - n, 0, 100));
  return before - game.board.trust;
}

/** Wpis odstępnego w finansach obu klubów (nowy płaci, obecny dostaje). */
function bookFee(game, toClub, fromClub, fee, date, who) {
  if (!game.finance || !fee) return;
  book(game.finance, toClub, date, 'out', 'coachFee', fee, `Odstępne za trenera ${who} dla klubu ${nameOf(fromClub)}`);
  book(game.finance, fromClub, date, 'in', 'coachFee', fee, `Odstępne za trenera ${who} od klubu ${nameOf(toClub)}`);
}

/**
 * Kluby AI (coachMarket.hireCoach): czy klub clubId może podebrać trenera p z klubu src. Wyłącznik off: zawsze tak
 * (dawne zasady). Włączony: odstępne w zasięgu finansów, staż trenera, bez meczu klubu src dziś i w 2 najbliższe dni.
 */
export function aiPoachOk(game, clubId, src, p, date) {
  if (!JOB.poach.on) return true;
  const A = JOB.poach.ai;
  if (!p?.from || daysBetween(p.from, date) < A.minDays) return false;
  const last = addDays(date, A.noMatchDays);
  if ((game.fixtures ?? []).some((f) => !f.played && f.date >= date && f.date <= last && (f.home === src || f.away === src))) return false;
  return canAffordFee(game, clubId, poachFee(game, src, p.from, date).fee);
}

/** Kluby AI: zapłata odstępnego po podebraniu trenera (wyłącznik off: nic). Zwraca kwotę. */
export function aiPoachPay(game, clubId, src, p, date) {
  if (!JOB.poach.on) return 0;
  const { fee } = poachFee(game, src, p.from, date);
  bookFee(game, clubId, src, fee, date, p.name);
  return fee;
}

// ------------------------------------------------------------ Szanse
function rivals(game, clubId) {
  const L = hireLevel(game, clubId);
  const n = (ensureCoachMarket(game).pool ?? []).filter((c) => { const a = coachAvg(c); return a > L && a <= L + MARKET.hire.reach; }).length;
  return 1 - JOB.off.rivalW * Math.min(n, JOB.off.rivalMax); // konkurencja: lepsi wolni trenerzy w zasięgu klubu (0,7-1)
}

/** Szanse na rozmowę i ofertę (bez losowania): { pInt, pOff, p, label, reach, out }. */
export function jobChances(game, clubId) {
  const club = clubById(clubId);
  const rep = game.manager?.rep ?? 15;
  const media = game.manager?.career?.pop?.media ?? 50;
  const LC = clubReputation(club);
  const reach = reachOf(rep);
  const gap = rep - JOB.need * LC;
  const out = LC > reach + JOB.outOfReach;
  const I = JOB.int; const O = JOB.off;
  const o = ownerOf(game, clubId);
  const owner = (LC > reach ? -O.ambition * (o.ambicja - 10) : 0) + (gap >= 10 ? O.wealth * (o.zasobnosc - 10) : 0);
  const pInt = out ? 0 : clamp(I.base + I.w * gap + I.media * (media - 50), I.min, I.max);
  const pOff = out ? 0 : clamp(O.base + O.w * gap + owner, O.min, O.max) * rivals(game, clubId);
  const p = pInt * pOff;
  return { pInt, pOff, p, reach, out, label: p >= JOB.chance.high ? 'wysoka' : p >= JOB.chance.mid ? 'średnia' : 'niska' };
}

// ------------------------------------------------------------ Wakaty
/** Kluby z trenerem tymczasowym (po zwolnieniu trenera AI albo po odejściu gracza). */
export function vacancyList(game) {
  const out = [];
  const y = seasonYear(game);
  for (const [id, p] of Object.entries(game.coaches ?? {})) {
    const c = clubById(id);
    if (!p?.caretaker || !c || c.parent || c.tier > squadTierMax() || !game.world?.clubs?.[id]) continue; // E9: grywalna IV liga
    if (!isOut(game) && id === game.clubId) continue;
    out.push({ clubId: id, club: c, closes: p.until ?? `${y + 1}-06-02` });
  }
  return out.sort((a, b) => a.club.tier - b.club.tier || clubReputation(b.club) - clubReputation(a.club));
}

const OWNER_LABEL = (t) => OWNER_TYPES[t]?.label ?? 'właściciel';

/** Stan rynku pracy dla widoku (kontrakt API: docs/kariera-trenera.md rozdz. 8). */
export function jobState(game) {
  const J = ensureJob(game);
  const out = isOut(game);
  const date = game.date;
  const last = J.lastClub ?? (out ? game.clubId : null);
  const appBy = new Map(J.apps.filter((a) => ACTIVE.has(a.state)).map((a) => [a.clubId, a]));
  const poachOn = !out && JOB.poach.on && !!game.clubId; // trener z klubem może aplikować (JOB.poach)
  // Oferta z odstępnym czeka w Poczcie: id wiadomości z decyzją (widok kieruje tam zamiast wycofania aplikacji)
  const poachMail = (a) => (!out && a.state === 'oferta' && a.fromClub === game.clubId
    ? (game.inbox ?? []).find((m) => m.refs?.kind === 'poachOffer' && !m.resolved && m.refs.clubId === a.clubId && m.refs.appDate === a.date)?.id ?? null : null);
  const vacancies = vacancyList(game).map((v) => {
    const ch = jobChances(game, v.clubId);
    const cd = J.refused[v.clubId] && J.refused[v.clubId] > date ? J.refused[v.clubId] : null;
    const row = { clubId: v.clubId, name: v.club.name, league: leagueLabel(v.club), clubRep: Math.round(clubReputation(v.club)), owner: OWNER_LABEL(ownerOf(game, v.clubId).type), goal: seasonGoalFor(v.club).text, chance: ch.label, closes: v.closes, applied: appBy.has(v.clubId), cooldownUntil: cd };
    if (poachOn) row.trustCost = applyTrustCost(game, v.clubId); // z klubem: spadek zaufania zarządu po aplikacji
    const ap = appBy.get(v.clubId);
    if (ap && poachMail(ap)) row.offerMail = poachMail(ap); // oferta z odstępnym: decyzja w Poczcie, nie wycofanie
    return row;
  });
  const lastApply = J.applyLog.at(-1);
  const canApplyFrom = lastApply && addDays(lastApply, JOB.gapDays) > date ? addDays(lastApply, JOB.gapDays) : null;
  return {
    status: out ? 'unemployed' : 'employed', since: out ? J.since : null, days: out && J.since ? Math.max(0, daysBetween(J.since, date)) : 0,
    lastClub: last ? { id: last, name: nameOf(last) } : null,
    vacancies,
    apps: J.apps.slice(-10).map((a) => ({ clubId: a.clubId, name: nameOf(a.clubId), date: a.date, state: a.state, ...(a.fee ? { fee: a.fee, offerUntil: a.offerUntil } : {}), ...(poachMail(a) ? { offerMail: poachMail(a) } : {}), ...(a.noMoney ? { noMoney: true } : {}) })),
    canApplyFrom,
    canResign: canResign(game),
    // Z klubem (JOB.poach): aplikacje dozwolone, szacunek odstępnego na dziś, zaufanie zarządu
    applyEmployed: poachOn,
    ...(poachOn ? { poach: { ...userPoachFee(game, date), trust: game.board?.trust ?? null, stayTrust: JOB.poach.stayTrust, resignRep: CAREER.pen.resign, inSeason: date < `${seasonYear(game) + 1}-06-01` } } : {}),
  };
}

// ------------------------------------------------------------ Aplikacje
/**
 * Wysłanie aplikacji do wakatu. Bez pracy zawsze; z klubem przy JOB.poach.on (zarząd obecnego klubu dowiaduje się
 * o aplikacji: zaufanie -2 do -4, wiadomość). Zwraca { ok, text }.
 */
export function applyJob(game, clubId) {
  const J = ensureJob(game);
  const date = game.date;
  const employed = !isOut(game);
  if (employed && !(JOB.poach.on && game.clubId)) return { ok: false, text: 'Prowadzisz klub. O pracę w innym klubie możesz się starać po odejściu.' };
  const v = vacancyList(game).find((x) => x.clubId === clubId);
  if (!v) return { ok: false, text: 'Ten klub nie szuka teraz trenera.' };
  if (J.apps.some((a) => a.clubId === clubId && ACTIVE.has(a.state))) return { ok: false, text: 'Aplikacja do tego klubu już czeka na odpowiedź.' };
  if (J.refused[clubId] && J.refused[clubId] > date) return { ok: false, text: `Ten klub nie rozpatrzy twojej aplikacji przed ${fmtDate(J.refused[clubId])}.` };
  if (J.apps.filter((a) => ACTIVE.has(a.state)).length >= JOB.maxApps) return { ok: false, text: `Możesz mieć najwyżej ${JOB.maxApps} aktywne aplikacje. Poczekaj na odpowiedź albo wycofaj jedną.` };
  const lastApply = J.applyLog.at(-1);
  if (lastApply && addDays(lastApply, JOB.gapDays) > date) return { ok: false, text: `Kolejną aplikację wyślesz od ${fmtDate(addDays(lastApply, JOB.gapDays))}.` };
  const p = game.coaches[clubId];
  let decideOn = p.until ?? addDays(date, JOB.noDateDecide);
  if (decideOn < addDays(date, JOB.minDecide)) decideOn = addDays(date, JOB.minDecide);
  if (p.until && p.until < decideOn) p.until = decideOn; // klub czeka z wyborem do dnia decyzji
  const app = { clubId, date, state: 'czeka', interviewOn: addDays(date, JOB.interviewAfter), decideOn };
  J.apps.push(app);
  J.applyLog.push(date); J.applyLog = J.applyLog.slice(-20);
  let board = '';
  if (employed) {
    // Zarząd obecnego klubu wie o aplikacji: zaufanie spada raz na aplikację
    const own = nameOf(game.clubId);
    const hit = boardHit(game, applyTrustCost(game, clubId));
    Object.assign(app, { fromClub: game.clubId, trustHit: hit });
    game.inbox = [createMessage({ date, key: `aplikacja-zarzad:${clubId}:${date}`, category: 'board', from: 'Zarząd', priority: 'important', subject: `Zarząd wie o twojej aplikacji do klubu ${nameOf(clubId)}`,
      body: `Zarząd klubu ${own} dowiedział się, że starasz się o pracę w klubie ${nameOf(clubId)}. Zaufanie zarządu spada o ${hit} pkt (teraz ${game.board?.trust ?? '?'} na 100).\n\nJeśli ${nameOf(clubId)} zechce cię zatrudnić, decyzję podejmiesz w Poczcie: przejście za odstępne, rozwiązanie umowy albo zostajesz.` }), ...(game.inbox ?? [])];
    board = ` Zarząd klubu ${own} wie o aplikacji: zaufanie -${hit}.`;
  }
  // Masowe aplikowanie: 6 aplikacji w 30 dni (raz na 30 dni)
  const recent = J.applyLog.filter((d) => daysBetween(d, date) < JOB.massDays).length;
  let extra = '';
  if (recent >= JOB.massN && !(J.massAt && daysBetween(J.massAt, date) < JOB.massDays)) { J.massAt = date; careerMassApply(game, date); extra = ' Media piszą, że rozsyłasz aplikacje do wielu klubów.'; }
  return { ok: true, text: `Aplikacja wysłana do ${nameOf(clubId)}. Klub wybierze trenera do ${fmtDate(decideOn)}.${board}${extra}` };
}

export function withdrawApplication(game, clubId) {
  const J = ensureJob(game);
  const a = J.apps.find((x) => x.clubId === clubId && ACTIVE.has(x.state));
  if (!a) return { ok: false, text: 'Brak aktywnej aplikacji do tego klubu.' };
  if (a.state === 'oferta' && a.fromClub && !isOut(game) && game.clubId === a.fromClub) {
    // Oferta z odstępnym: wycofanie to droga „zostaję” (zaufanie zarządu spada jak w decyzji z Poczty)
    a.state = 'odmowa'; a.declined = true;
    releaseHold(game, clubId, game.date);
    resolvePoach(game, a);
    const msgs = poachStay(game, a, game.date, false);
    game.inbox = [...msgs, ...(game.inbox ?? [])];
    return { ok: true, text: msgs[0]?.body ?? `Odmówiłeś klubowi ${nameOf(clubId)}.` };
  }
  J.apps = J.apps.filter((x) => x !== a);
  if (a.state === 'oferta') {
    releaseHold(game, clubId, game.date);
    // Tylko oferta z tej aplikacji (jeden klub); oferta agenta z kilkoma klubami zostaje w poczcie
    game.inbox = (game.inbox ?? []).map((m) => (m.refs?.kind === 'jobOffer' && m.refs?.jobClubs?.length === 1 && m.refs.jobClubs[0] === clubId && !m.resolved ? { ...m, resolved: true } : m));
    resolvePoach(game, a);
  }
  return { ok: true, text: `Wycofano aplikację do ${nameOf(clubId)}.` };
}

/** Klub przestaje czekać na odpowiedź gracza: trener AI wybrany następnego dnia. */
function releaseHold(game, clubId, date) {
  const p = game.coaches?.[clubId];
  if (p?.caretaker && p.until && p.until > date) p.until = addDays(date, 1);
}

function refuse(game, a, date, text) {
  const J = ensureJob(game);
  a.state = 'odmowa';
  J.refused[a.clubId] = addDays(date, JOB.cooldown);
  return msg(date, { key: `aplikacja-odmowa:${a.clubId}:${a.date}`, from: nameOf(a.clubId), priority: 'important', subject: `${nameOf(a.clubId)}: odpowiedź na aplikację`, body: `${text} Kolejną aplikację do tego klubu możesz wysłać od ${fmtDate(J.refused[a.clubId])}.` });
}

/** Wiadomość z ofertą pracy (decyzja jak dawniej: refs.kind 'jobOffer'). clubs: [{ clubId, why }]. */
export function offerMessage(game, date, clubs, { subject, body, key, source }) {
  const out = isOut(game);
  return createMessage({
    date, key, category: 'board', from: 'Agent trenera', priority: 'important', subject, body,
    actions: [...clubs.map((c) => ({ id: c.clubId, label: `Przyjmij: ${nameOf(c.clubId)} (${leagueLabel(clubById(c.clubId))})` })), { id: 'stay', label: out ? 'Odrzuć' : 'Zostaję' }],
    refs: { kind: 'jobOffer', jobClubs: clubs.map((c) => c.clubId), source }, optional: true,
  });
}

function processApps(game, date) {
  const J = ensureJob(game);
  const msgs = [];
  for (const a of J.apps) {
    if (!ACTIVE.has(a.state)) continue;
    const p = game.coaches?.[a.clubId];
    if (a.state === 'oferta') {
      if (date > a.offerUntil) { a.state = 'odmowa'; a.expired = true; releaseHold(game, a.clubId, date); if (a.fromClub) msgs.push(...poachExpired(game, a, date)); }
      continue;
    }
    if (!p?.caretaker) { a.state = 'odmowa'; msgs.push(msg(date, { key: `aplikacja-zajete:${a.clubId}:${a.date}`, subject: `${nameOf(a.clubId)}: klub ma już trenera`, body: `${nameOf(a.clubId)} zatrudnił trenera, zanim rozpatrzył twoją aplikację.` })); continue; }
    const rng = new Rng(`aplikacja:${game.seed}:${a.clubId}:${a.date}`);
    const ch = jobChances(game, a.clubId);
    const rInt = rng.next(); const rOff = rng.next();
    if (a.state === 'czeka' && date >= a.interviewOn) {
      if (rInt < ch.pInt) {
        a.state = 'rozmowa';
        msgs.push(msg(date, { key: `aplikacja-rozmowa:${a.clubId}:${a.date}`, from: nameOf(a.clubId), priority: 'important', subject: `${nameOf(a.clubId)}: zaproszenie na rozmowę`, body: `Zarząd ${nameOf(a.clubId)} chce porozmawiać o pracy trenera. Decyzja zapadnie do ${fmtDate(a.decideOn)}.` }));
      } else { msgs.push(refuse(game, a, date, ch.out ? `${nameOf(a.clubId)} szuka trenera o większym nazwisku.` : `Zarząd ${nameOf(a.clubId)} dziękuje za zgłoszenie, ale nie zaprasza na rozmowę.`)); continue; }
    }
    if (a.state === 'rozmowa' && date >= a.decideOn) {
      if (rOff < ch.pOff) {
        a.state = 'oferta'; a.offerUntil = addDays(date, JOB.offerDays);
        if (p.until && p.until < a.offerUntil) p.until = a.offerUntil; // klub czeka na odpowiedź
        if (!isOut(game) && game.clubId && JOB.poach.on) { msgs.push(poachOfferMessage(game, date, a)); continue; } // trener z klubem: odstępne
        msgs.push(offerMessage(game, date, [{ clubId: a.clubId }], { key: `aplikacja-oferta:${a.clubId}:${a.date}`, source: 'aplikacja', subject: `${nameOf(a.clubId)}: oferta pracy`, body: `Po rozmowie zarząd ${nameOf(a.clubId)} proponuje ci pracę. Cel: ${seasonGoalFor(clubById(a.clubId)).text}. Oferta jest ważna do ${fmtDate(a.offerUntil)}.` }));
      } else msgs.push(refuse(game, a, date, `Po rozmowie zarząd ${nameOf(a.clubId)} wybrał innego kandydata.`));
    }
  }
  J.apps = J.apps.filter((a) => ACTIVE.has(a.state) || daysBetween(a.date, date) <= 120).slice(-12);
  return msgs;
}

// ------------------------------------------------------------ Oferty: gwarantowane i niezamówione
function candidates(game, { maxRep = Infinity, minRep = -Infinity, tier = null } = {}) {
  const last = lastClubOf(game);
  return CLUBS_PL.filter((c) => !c.parent && c.tier <= squadTierMax() && game.world?.clubs?.[c.id] && c.id !== game.clubId && c.id !== last && (tier == null || c.tier === tier))
    .map((c) => {
      const g = seasonGoalFor(c); const t = tablePos(game, c.id);
      return { c, rep: clubReputation(c), under: t.pos ? t.pos - g.target : 0, vac: !!game.coaches?.[c.id]?.caretaker };
    }).filter((x) => x.rep <= maxRep && x.rep > minRep);
}

/** Gwarantowane oferty bez pracy: po 60 dniach 2 kluby w zasięgu, po 120 dniach klub III ligi. */
function fallbackOffers(game, date) {
  const J = ensureJob(game);
  if (!J.since) return [];
  const d = daysBetween(J.since, date);
  const reach = reachOf(game.manager.rep);
  const rng = new Rng(`oferty-gwarantowane:${game.seed}:${J.since}:${d}`);
  if (d >= JOB.fallback2 && !J.fallback[120]) {
    J.fallback[120] = date;
    const xs = candidates(game, { tier: 4 }).sort((a, b) => Number(b.vac) - Number(a.vac) || b.under - a.under || a.rep - b.rep);
    const pick = xs[0] ?? rng.pick(candidates(game, {}));
    if (!pick) return [];
    return [offerMessage(game, date, [{ clubId: pick.c.id }], { key: `oferta-120:${J.since}`, source: 'gwarantowana', subject: `Oferta pracy: ${pick.c.name}`, body: `Agent znalazł pracę po ${d} dniach bez klubu: ${pick.c.name} (${leagueLabel(pick.c)}). Cel: ${seasonGoalFor(pick.c).text}.` })];
  }
  if (d >= JOB.fallback1 && !J.fallback[60]) {
    J.fallback[60] = date;
    // Najpierw wakaty w zasięgu, potem kluby poniżej celu (zarząd szuka zmiany), najbliżsi poziomem trenera
    let xs = candidates(game, { maxRep: Math.max(reach, 20) });
    xs = [...rng.shuffle(xs.filter((x) => x.vac)), ...rng.shuffle(xs.filter((x) => !x.vac && x.under > 0)).sort((a, b) => b.rep - a.rep).slice(0, 6), ...xs.filter((x) => !x.vac && x.under <= 0)].slice(0, 2);
    if (!xs.length) return [];
    return [offerMessage(game, date, xs.map((x) => ({ clubId: x.c.id })), { key: `oferta-60:${J.since}`, source: 'gwarantowana', subject: 'Agent: kluby gotowe cię zatrudnić', body: `Po ${d} dniach bez pracy agent ma propozycje: ${xs.map((x) => `${x.c.name} (${leagueLabel(x.c)})`).join(', ')}.` })];
  }
  return [];
}

/** Waga oferty od klubu: popularność w mediach, wymagający kibice nie chcą trenera bez nazwiska. */
function mediaOk(game, c) { return !((game.manager?.career?.pop?.media ?? 50) < JOB.mediaBlock && fanProfile(c.id).big); }
const mediaMul = (game) => 1 + (game.manager?.career?.pop?.media ?? 50) / JOB.mediaW;

/** Osiągnięcia sezonu do ofert po sezonie: awans (miejsce premiowane), trofea, cel wyprzedzony. */
function seasonAchievements(game) {
  const club = clubById(game.clubId);
  const t = tablePos(game, game.clubId);
  const C = game.manager.career; const key = game.season?.seasonId;
  let n = 0;
  if (t.pos && ((club.tier === 4 && t.pos === 1) || (club.tier > 1 && t.pos <= 2))) n++;
  n += (C?.awards ?? []).filter((a) => a.season === key && a.clubId === game.clubId && ['puchar_polski', 'superpuchar_polski', 'mp_ekstraklasa', 'liga_mistrzow', 'liga_europy', 'liga_konferencji', 'superpuchar_europy'].includes(a.badgeId)).length;
  const g = game.board?.goal;
  if (t.pos && g?.target && g.target - t.pos >= 1) n += g.target - t.pos >= 3 ? 2 : 1;
  return n;
}

/**
 * Oferty niezamówione dla zatrudnionego trenera. kind 'summer' (3 czerwca, po udanym sezonie) albo 'month'
 * (pierwszy dzień miesiąca, po serii udanych miesięcy). Zwraca listę klubów [{ clubId, name, league }].
 */
export function unsolicitedOffers(game, date, kind) {
  if (isOut(game) || !game.clubId) return [];
  const rep = game.manager.rep;
  const reach = reachOf(rep);
  const cur = clubReputation(clubById(game.clubId));
  const rng = new Rng(`oferty-pracy:${kind}:${game.seed}:${date}`);
  let p;
  if (kind === 'summer') {
    const n = seasonAchievements(game);
    if (!n) return [];
    p = Math.min(JOB.summer.max, JOB.summer.base + JOB.summer.perAchievement * n);
  } else {
    const rv = game.board?.reviews ?? [];
    const t = tablePos(game, game.clubId);
    const good = (rv.length >= 2 && rv[0].delta > 0 && rv[1].delta > 0) || (t.pos && game.board?.goal?.target && t.played >= 8 && t.pos <= game.board.goal.target - 2);
    if (!good) return [];
    p = Math.min(JOB.month.max, JOB.month.base + JOB.month.w * Math.max(0, rep - 0.6 * cur));
  }
  if (!rng.chance(Math.min(0.9, p * mediaMul(game)))) return [];
  const pool = candidates(game, { minRep: cur + 4, maxRep: reach + 6 }).filter((x) => x.under >= (kind === 'summer' ? 1 : 3) && mediaOk(game, x.c));
  const n = kind === 'summer' ? rng.int(1, 2) : 1;
  return rng.shuffle(pool).sort((a, b) => b.under - a.under).slice(0, n).map((x) => ({ clubId: x.c.id, name: x.c.name, league: leagueLabel(x.c) }));
}

/**
 * Przegląd po sezonie (coachMarket.summerReview): klub zmieniający trenera rozważa trenera gracza bez klubu (ta sama
 * szansa co aplikacja: rozmowa x oferta). Przy sukcesie klub czeka na odpowiedź (trener tymczasowy), oferta trafia do
 * poczty następnego dnia. Najwyżej 2 takie oferty na lato. Zwraca true, gdy klub złożył ofertę.
 */
export function summerUserBid(game, clubId, date) {
  if (!isOut(game) || !game.manager) return false;
  const J = ensureJob(game);
  const y = date.slice(0, 4);
  if ((J.summerBids?.[y] ?? 0) >= JOB.summerBids || (J.refused[clubId] && J.refused[clubId] > date)) return false;
  const c = clubById(clubId);
  const ch = jobChances(game, clubId);
  if (!c || ch.out || clubReputation(c) > ch.reach + JOB.summerReach) return false;
  if (!new Rng(`lato-kandydat:${game.seed}:${clubId}:${date}`).chance(ch.p)) return false;
  J.summerBids = { ...(J.summerBids ?? {}), [y]: (J.summerBids?.[y] ?? 0) + 1 };
  const until = addDays(date, JOB.offerDays + 1);
  holdVacancy(game, clubId, date, until);
  J.apps.push({ clubId, date, state: 'oferta', interviewOn: date, decideOn: date, offerUntil: until, agent: true });
  (J.outbox ??= []).push(offerMessage(game, addDays(date, 1), [{ clubId }], { key: `lato-oferta:${clubId}:${date}`, source: 'po sezonie', subject: `${c.name}: oferta pracy`, body: `${c.name} zmienia trenera po sezonie i chce cię zatrudnić. Cel: ${seasonGoalFor(c).text}. Oferta jest ważna do ${fmtDate(until)}.` }));
  return true;
}

/** Nowe wakaty z rozsądną szansą (bez pracy): krótka wiadomość od agenta. */
function vacancyNews(game, date) {
  const J = ensureJob(game);
  const seen = new Set(J.seenVac ?? []);
  const fresh = vacancyList(game).filter((v) => !seen.has(`${v.clubId}:${game.coaches[v.clubId]?.from}`));
  for (const v of fresh) seen.add(`${v.clubId}:${game.coaches[v.clubId]?.from}`);
  J.seenVac = [...seen].slice(-60);
  const good = fresh.filter((v) => jobChances(game, v.clubId).label !== 'niska' && !(J.refused[v.clubId] > date));
  if (!good.length) return [];
  return [msg(date, { key: `wakaty:${date}`, subject: good.length === 1 ? `Wakat: ${good[0].club.name}` : `Nowe wakaty (${good.length})`, body: `${good.map((v) => `${v.club.name} (${leagueLabel(v.club)}) szuka trenera, decyzja do ${fmtDate(v.closes)}.`).join('\n')}\n\nAplikację wyślesz w widoku Trener, karta Rynek pracy.` })];
}

// ------------------------------------------------------------ Odejście i zatrudnienie
/** Mecze ostatniego klubu z datą do dziś, nierozegrane: rozgrywa je AI (zmiana pracy w dniu meczu). */
export function playPending(game, clubId, date) {
  const todo = (game.fixtures ?? []).filter((f) => !f.played && f.home && f.away && f.date <= date && (f.home === clubId || f.away === clubId));
  if (!todo.length) return;
  const keep = game.clubId; game.clubId = null;
  try {
    for (const f of todo) { const rng = new Rng(`po-odejsciu:${game.seed}:${f.id}${liveSalt()}`); applyResult(game, f, playQuick(game, f, rng), rng); }
  } finally { if (game.clubId == null) game.clubId = keep; }
}

/**
 * Trener traci pracę: why 'zwolnienie' | 'rezygnacja'. Zapis kariery (kary, blizny, okres pracy), stan bez pracy,
 * trener tymczasowy w ostatnim klubie (klub szuka trenera jak każdy klub AI). Zwraca wiadomości.
 */
/** Liga po spadku klubu gracza bez kadr (dopełniacz): IV liga albo poziom 6 (grywalna IV liga, decyzja E1). */
const droppedTo = (id) => { const c = clubById(id); return c?.tier === 6 ? (/V liga/.test(leagueLabel(c)) ? 'V ligi' : 'klasy okręgowej') : 'IV ligi'; };

export function enterUnemployment(game, date, why, { inSeason = true, dropped = false } = {}) {
  const J = ensureJob(game);
  const clubId = game.clubId;
  if (!clubId || isOut(game)) return [];
  ensureCareerHistory(game);
  const repBefore = game.manager.rep;
  const out = careerLeave(game, date, why, { inSeason });
  game.manager.history = (game.manager.history ?? []).map((h) => (h.club === clubId && !h.to ? { ...h, to: date } : h));
  if (why === 'zwolnienie') game.manager.fired = (game.manager.fired ?? 0) + 1;
  // Aplikacje wysłane z klubem (JOB.poach) zostają ważne; oferta z odstępnym staje się zwykłą ofertą pracy
  const keep = J.apps.filter((a) => a.fromClub && ACTIVE.has(a.state));
  Object.assign(J, { status: 'unemployed', since: date, lastClub: clubId, apps: keep, fallback: {} });
  J.refused[clubId] = addDays(date, JOB.ownClubCooldown);
  game.market && (game.market.userListed = {});
  if (game.squadLimit) game.squadLimit.case = null;
  // Decyzje dawnego klubu (oferty za zawodników, sponsorzy, wypożyczenia, sztab) przestają dotyczyć trenera:
  // bez tego blokowały Dalej albo pozwalały decydować za klub prowadzony już przez AI (jak przy switchClub)
  for (const o of game.market?.offers ?? []) if (o.kind === 'incoming' && o.status === 'open') o.status = 'expired'; // wiadomości zamknie przegląd dnia
  game.inbox = (game.inbox ?? []).map((m) => (!m.resolved && m.actions?.length && m.refs?.kind !== 'jobOffer' ? { ...m, resolved: true } : m));
  playPending(game, clubId, date);
  userLeftClub(game, clubId, date, why);
  for (const a of keep) {
    delete a.fromClub; delete a.fee; delete a.feeMonths;
    if (a.state === 'oferta') out.push(offerMessage(game, date, [{ clubId: a.clubId }], { key: `aplikacja-oferta-wolny:${a.clubId}:${a.date}`, source: 'aplikacja', subject: `${nameOf(a.clubId)}: oferta nadal aktualna`, body: `Jesteś bez klubu, a zarząd ${nameOf(a.clubId)} nadal chce cię zatrudnić, już bez odstępnego. Oferta jest ważna do ${fmtDate(a.offerUntil)}.` }));
  }
  const d = Math.round((game.manager.rep - repBefore) * 10) / 10;
  const name = nameOf(clubId);
  out.push(createMessage({
    date, key: `bez-pracy:${clubId}:${date}`, category: 'board', from: why === 'zwolnienie' ? 'Zarząd' : 'Agent trenera', priority: 'important',
    subject: why === 'zwolnienie' ? `${name}: zarząd rozwiązuje umowę` : `Odchodzisz z ${name}`,
    body: `${why === 'zwolnienie' ? (dropped ? `${name} spada do ${droppedTo(clubId)}, której gra nie prowadzi. ` : 'Zarząd stracił zaufanie i zwalnia cię z funkcji trenera. ') : 'Rozwiązałeś umowę z klubem. '}Jesteś trenerem bez klubu${d ? ` (reputacja ${d > 0 ? '+' : ''}${String(d).replace('.', ',')})` : ''}.\n\nWakaty i aplikacje znajdziesz w widoku Trener, karta Rynek pracy. Dni mijają przyciskiem Dalej. Jeśli nic nie znajdziesz, po ${JOB.fallback1} dniach agent przyniesie oferty.`,
  }));
  return out;
}

/** Zwolnienie przez zarząd (miesięczna ocena albo koniec sezonu). */
export function coachFired(game, date, opts = {}) {
  return enterUnemployment(game, date, 'zwolnienie', opts);
}

/** Rezygnacja: po 6 miesiącach w klubie albo po sezonie (czerwiec). */
export function canResign(game) {
  if (isOut(game) || !game.clubId) return { ok: false, text: 'Nie prowadzisz teraz klubu.' };
  const C = ensureCareerHistory(game);
  const st = C.stints.filter((s) => !s.to).at(-1);
  const from = st?.from ?? game.manager.history?.at(-1)?.from ?? game.date;
  const days = daysBetween(from, game.date);
  const y = seasonYear(game);
  const after = game.date >= `${y + 1}-06-01`;
  if (after) return { ok: true, text: 'Sezon zakończony: rezygnacja bez kary dla reputacji.', inSeason: false };
  if (days >= JOB.resignDays) return { ok: true, text: `Rezygnacja w trakcie sezonu kosztuje reputację (ok. -${CAREER.pen.resign}).`, inSeason: true };
  return { ok: false, text: `Zrezygnować możesz po 6 miesiącach pracy (od ${fmtDate(addDays(from, JOB.resignDays))}) albo po sezonie.` };
}

export function resign(game) {
  const c = canResign(game);
  if (!c.ok) return { ok: false, text: c.text };
  const name = nameOf(game.clubId);
  const msgs = enterUnemployment(game, game.date, 'rezygnacja', { inSeason: c.inSeason });
  game.inbox = [...msgs, ...(game.inbox ?? [])];
  return { ok: true, text: `Odchodzisz z ${name}. Jesteś trenerem bez klubu.` };
}

/**
 * Nowa praca (switchClub): stan zatrudniony, aplikacje zamknięte, okres pracy w karierze, zaufanie na start.
 * Zwraca { trustShift } (odejście w trakcie umowy obniża zaufanie w nowym klubie).
 */
export function jobAccepted(game, clubId, date, { midContract = false } = {}) {
  const J = ensureJob(game);
  for (const a of J.apps) if (ACTIVE.has(a.state) && a.clubId !== clubId) { if (a.state === 'oferta') releaseHold(game, a.clubId, date); a.state = 'odmowa'; a.withdrawn = true; }
  J.apps = J.apps.filter((a) => a.clubId !== clubId);
  Object.assign(J, { status: 'employed', since: null, lastClub: null, fallback: {} });
  careerJoin(game, clubId, date, midContract ? 'oferta w trakcie umowy' : 'oferta');
  game.inbox = (game.inbox ?? []).map((m) => ((m.refs?.kind === 'jobOffer' || m.refs?.kind === 'poachOffer') && !m.resolved ? { ...m, resolved: true } : m));
  return { trustShift: midContract ? -5 : 0 };
}

/** Odrzucenie oferty z poczty (bez pracy: klub wybiera trenera AI). */
export function jobDeclined(game, m) {
  const J = ensureJob(game);
  for (const id of m?.refs?.jobClubs ?? []) {
    const a = J.apps.find((x) => x.clubId === id && x.state === 'oferta');
    if (a) { a.state = 'odmowa'; a.declined = true; }
    releaseHold(game, id, game.date);
  }
}

// ------------------------------------------------------------ Odstępne: decyzja gracza (refs.kind 'poachOffer')
const fmtMonths = (m) => `${String(m).replace('.', ',')} ${!Number.isInteger(m) ? 'miesiąca' : m < 5 ? 'miesiące' : 'miesięcy'}`;

/** Oferta dla trenera z ważną umową: trzy drogi (odstępne, rozwiązanie umowy, zostaję). a: aplikacja w stanie 'oferta'. */
function poachOfferMessage(game, date, a) {
  const f = userPoachFee(game, date);
  Object.assign(a, { fromClub: game.clubId, fee: f.fee, feeMonths: f.months });
  const club = clubById(a.clubId); const nw = nameOf(a.clubId); const old = nameOf(game.clubId);
  // Kara za rozwiązanie umowy liczona w dniu oferty (tekst i skutek zgodne także po przełomie sezonu 1 lipca)
  const inSeason = date < `${seasonYear(game) + 1}-06-01`;
  a.inSeason = inSeason;
  return createMessage({
    date, key: `aplikacja-odstepne:${a.clubId}:${a.date}`, category: 'board', from: nw, priority: 'important',
    subject: `${nw} chce cię zatrudnić`,
    body: `Po rozmowie zarząd ${nw} (${leagueLabel(club)}) proponuje ci pracę. Cel: ${seasonGoalFor(club).text}. Masz ważną umowę z klubem ${old}, więc wybierz jedną z dróg.\n\n`
      + `Przejście za odstępne: klub ${nw} płaci klubowi ${old} ${fmtZl(f.fee)} (${fmtMonths(f.months)} twojej pensji, do końca umowy zostało ok. ${f.left} mies.). Jeśli klubu nie będzie na to stać, wycofa ofertę.\n\n`
      + `Sam rozwiązujesz umowę: ${inSeason ? `reputacja spada o ok. ${CAREER.pen.resign} pkt` : 'po sezonie reputacja bez zmian'}, a do klubu ${old} nie wrócisz przez rok.\n\n`
      + `Zostajesz w klubie ${old}: zarząd wie o rozmowach, zaufanie spada o ${JOB.poach.stayTrust} pkt.\n\n`
      + `W nowym klubie zaufanie na start jest niższe, bo odchodzisz w trakcie umowy. Oferta jest ważna do ${fmtDate(a.offerUntil)}. Bez odpowiedzi zostajesz w klubie ${old}.`,
    actions: [{ id: 'fee', label: `Przejście za odstępne (${fmtZl(f.fee)})` }, { id: 'break', label: 'Sam rozwiązuję umowę' }, { id: 'stay', label: 'Zostaję w klubie' }],
    refs: { kind: 'poachOffer', clubId: a.clubId, fromClub: game.clubId, fee: f.fee, appDate: a.date, inSeason }, optional: true,
  });
}

function resolvePoach(game, a) {
  game.inbox = (game.inbox ?? []).map((m) => (m.refs?.kind === 'poachOffer' && m.refs.clubId === a.clubId && m.refs.appDate === a.date && !m.resolved ? { ...m, resolved: true } : m));
}

/** Zostajesz (droga c albo oferta wygasła bez odpowiedzi): zaufanie zarządu spada. */
function poachStay(game, a, date, expired) {
  const hit = game.clubId === a.fromClub && !isOut(game) ? boardHit(game, JOB.poach.stayTrust) : 0;
  a.stayed = true;
  return [createMessage({ date, key: `odstepne-zostaje:${a.clubId}:${a.date}`, category: 'board', from: 'Zarząd', priority: 'info',
    subject: `Zostajesz w klubie ${nameOf(a.fromClub)}`,
    body: `${expired ? `Oferta ${nameOf(a.clubId)} wygasła bez odpowiedzi. ` : `Odmówiłeś klubowi ${nameOf(a.clubId)}. `}Zostajesz w klubie ${nameOf(a.fromClub)}.${hit ? ` Zarząd wie o rozmowach: zaufanie spada o ${hit} pkt (teraz ${game.board?.trust} na 100).` : ''}` })];
}

function poachExpired(game, a, date) {
  resolvePoach(game, a);
  return a.stayed || isOut(game) ? [] : poachStay(game, a, date, true);
}

/**
 * Wybór gracza w decyzji 'poachOffer': 'fee' (odstępne płaci nowy klub; brak pieniędzy: klub wycofuje ofertę),
 * 'break' (gracz rozwiązuje umowę: reputacja jak przy rezygnacji, rok bez powrotu), 'stay' (zostaje, zaufanie spada).
 * Trener nie ma prywatnych pieniędzy (decyzja właściciela Dec 4, 2026): droga 'break' bez kary finansowej.
 * Zwraca { msgs, move: { clubId, leaveWhy, inSeason, fee } | null }; przejście robi careerSystem.switchClub.
 */
export function poachDecision(game, m, action) {
  const J = ensureJob(game);
  const date = game.date;
  const { clubId, fromClub, appDate } = m?.refs ?? {};
  const a = J.apps.find((x) => x.clubId === clubId && x.state === 'oferta' && x.date === appDate);
  const info = (subject, body, from = 'Agent trenera') => createMessage({ date, key: `odstepne-info:${clubId}:${appDate}`, category: 'board', from, priority: 'info', subject, body });
  if (!a || isOut(game) || game.clubId !== fromClub || !game.coaches?.[clubId]?.caretaker || date > a.offerUntil) {
    if (a) { a.state = 'odmowa'; releaseHold(game, clubId, date); }
    return { msgs: [info(`${nameOf(clubId)}: oferta nieaktualna`, `Oferta ${nameOf(clubId)} nie jest już aktualna.`)], move: null };
  }
  if (action === 'stay') {
    a.state = 'odmowa'; a.declined = true; releaseHold(game, clubId, date);
    return { msgs: poachStay(game, a, date, false), move: null };
  }
  // Ta sama kara co w tekście oferty: inSeason z dnia oferty (stara oferta bez pola: liczona dziś)
  const inSeason = a.inSeason ?? m.refs.inSeason ?? date < `${seasonYear(game) + 1}-06-01`;
  if (action === 'fee') {
    const fee = a.fee ?? m.refs.fee ?? 0;
    if (!canAffordFee(game, clubId, fee)) {
      a.state = 'odmowa'; a.noMoney = true; releaseHold(game, clubId, date);
      return { msgs: [info(`${nameOf(clubId)} wycofuje ofertę`, `${nameOf(clubId)} nie ma pieniędzy na odstępne (${fmtZl(fee)}) i wycofuje ofertę. Zostajesz w klubie ${nameOf(fromClub)}.`, nameOf(clubId))], move: null };
    }
    const who = `${game.manager?.profile?.firstName ?? ''} ${game.manager?.profile?.lastName ?? ''}`.trim() || 'pierwszej drużyny';
    bookFee(game, clubId, fromClub, fee, date, who);
    return { msgs: [], move: { clubId, leaveWhy: 'oferta', inSeason, fee } };
  }
  if (action === 'break') {
    J.refused[fromClub] = addDays(date, JOB.ownClubCooldown); // rok bez powrotu, jak po rezygnacji
    return { msgs: [], move: { clubId, leaveWhy: 'rezygnacja', inSeason, fee: 0 } };
  }
  return { msgs: [], move: null };
}

// ------------------------------------------------------------ System dnia
/**
 * Rynek pracy dnia (order 56, przed rynkiem trenerów AI): aplikacje, oferty gwarantowane, oferty po sezonie.
 * W pętli dnia trener bez klubu ma game.clubId = null (src/core/gameLoop.js).
 */
export function jobMarketDay(game, date) {
  if (!game.world || !game.fixtures || !game.manager) return [];
  ensureJob(game);
  const msgs = [];
  if (isOut(game)) {
    const J = game.manager.job;
    if (J.outbox?.length) { msgs.push(...J.outbox.map((m) => ({ ...m, date }))); J.outbox = []; }
    msgs.push(...processApps(game, date));
    msgs.push(...vacancyNews(game, date));
    msgs.push(...fallbackOffers(game, date));
    return msgs;
  }
  // Aplikacje wysłane z klubem (JOB.poach): rozmowa, decyzja klubu, oferta z odstępnym
  if (game.manager.job.apps.some((a) => ACTIVE.has(a.state))) msgs.push(...processApps(game, date));
  const y = seasonYear(game);
  if (date === `${y + 1}-06-03`) {
    const offers = unsolicitedOffers(game, date, 'summer');
    if (offers.length) msgs.push(offerMessage(game, date, offers, { key: `praca-lato:${y}`, source: 'po sezonie', subject: 'Propozycje pracy po sezonie', body: `Po udanym sezonie odzywają się kluby: ${offers.map((o) => `${o.name} (${o.league})`).join(', ')}. Przyjęcie oznacza odejście z obecnego klubu od razu.` }));
  }
  return msgs;
}

registerDailySystem({
  id: 'jobMarket', order: 56,
  run(game, date) {
    if (!game.season || !game.world) return {};
    return { messages: jobMarketDay(game, date) };
  },
});
