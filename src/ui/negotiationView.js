// Ekran „Rozmowy kontraktowe”: podpisanie zawodnika (transfer albo wolny zawodnik) i przedłużenie kontraktu.
// Silnik negocjacji jest w src/career/negotiation.js (spec: docs/negocjacje.md, rozdz. 13 opisuje ten ekran).
//
// startNegotiation(game, opts) otwiera rozmowy i zwraca obiekt `ng` (tylko w pamięci, nie trafia do zapisu gry).
// renderNegotiation(game, ng) zwraca HTML ekranu; negotiationDialogHtml(game, ng, ui) zawartość okna (dialog#ngDlg,
// te same fragmenty: rozmowa, formularz oferty, wynik), negotiationResumeHtml pasek „Wznów rozmowę” w Transferach.
// handleNegotiationAction(game, ng, act, dataset, form) obsługuje kliknięcia (data-act z prefiksem „ng-”)
// i zwraca { ng, done, save }. Po zakończeniu rozmów skutki trafiają do zawodnika przez applyOutcome.
// Przy podpisaniu zawodnik NIE zmienia klubu: udane rozmowy to propozycja, nad którą zawodnik się namyśla
// (src/career/proposals.js), a klub zmienia moduł transferów. Ostatnia runda (lastRound, gdy zawodnik chce zmian):
// jedno ultimatum zawodnika, porozumienie to podpis od razu, słabsza oferta kończy rozmowy.

import {
  openNegotiation, applyOutcome, normalizeOffer, valueOffer, marketWage, seasonEndOf,
  ROLES, ROLE_LABELS, MAX_YEARS, formatZl, yearsLabel, buildContract,
} from '../career/negotiation.js';
import { anyClub } from '../season/season.js';
import { CLUBS_PL } from '../data/clubs_pl.js';
import { crestHtml } from './crest.js';
import { DOMESTIC } from '../config/calendar2026.js';
import { POS_NAMES } from '../data/attributes.js';
import { Rng, clamp } from '../core/rng.js';
import { contractIssues, recordVeto, appealStatus, appealVeto, boardCaps } from '../career/boardRequests.js';
import { esc, fmtDate } from './dom.js';
import { scoutHidden } from '../career/scoutOps.js'; // kandydat skauta: bez OVR (ocenę zna skaut)
import { directorWageHint } from '../career/director.js'; // widełki dyrektora sportowego (docs/dyrektor-sportowy.md)
import { lockWords, feeRatio } from '../career/negotiation.js';
import { AGENT_TYPES } from '../career/personality.js';
import { noteLock } from '../career/playerMind.js'; // decyzja zawodnika: blokada po fiasku i uraza (docs/negocjacje.md, Nov 25, 2026)
import { WHEN_LABELS } from '../career/clubOffers.js';
import { contractMoneyLimits, SHIFT } from '../career/budgetShift.js'; // limity po rezerwacjach, liczone przy każdej ofercie
import { userRole } from '../career/squadRole.js'; // oczekiwana rola z kadry klubu gracza (docs/negocjacje.md, Dec 5, 2026)

export const isNegotiationAction = (act) => typeof act === 'string' && act.startsWith('ng-');

const MIN_MATCHES_FOR_SHARE = 3; // przed 3. meczem klubu udział w minutach jest za mało wiarygodny
const roundTo = (x, step) => Math.round(x / step) * step;
const floorTo = (x, step) => Math.floor(x / step) * step;
/** 1 rok, 22 lata, 25 lat. */
export function ageLabel(n) {
  if (n == null) return '? lat';
  if (n === 1) return '1 rok';
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? `${n} lata` : `${n} lat`;
}

const MOOD_TONE = { zadowolony: 'ok', spokojny: 'ok', zniecierpliwiony: 'mid', zirytowany: 'bad', obrażony: 'bad' };
const PATIENCE_TONE = { Cierpliwy: 'ok', 'Cierpliwość się kończy': 'mid', 'Cierpliwość na wyczerpaniu': 'bad' };
const BREAK_REASONS = {
  ultimatum: 'Odrzucone ultimatum',
  agentFee: 'Agent zerwał rozmowy: za niska prowizja',
  signOn: 'Bez wymaganej premii za podpis',
  mood: 'Zawodnik stracił cierpliwość',
  insult: 'Zawodnik poczuł się obrażony',
  patience: 'Koniec cierpliwości',
  walkaway: 'Klub zakończył rozmowy',
  ai: 'Brak porozumienia',
  role: 'Za niska rola w ofercie',
};
const DEMAND_LABELS = {
  role: 'rola w zespole', years: 'długość kontraktu', clause: 'klauzula odstępnego',
  agentFee: 'prowizja agenta', relegationCut: 'obniżka po spadku', signOn: 'premia za podpis', bonus: 'premia za występ',
};

// ------------------------------------------------------------ Kontekst z gry
function resolveClub(c) {
  if (!c) return null;
  if (typeof c === 'string') return anyClub(c);
  const base = c.id ? anyClub(c.id) : null;
  return base ? { ...base, ...c } : c;
}

/** Liczba rozegranych meczów klubu w terminarzu gry. */
export function clubMatchesPlayed(game, clubId) {
  return (game.fixtures || []).filter((f) => f.played && (f.home === clubId || f.away === clubId)).length;
}

/** Udział zawodnika w minutach klubu w tym sezonie (0-1); 0,5 na początku sezonu albo bez klubu. */
export function minutesShareOf(game, player, clubId) {
  const n = clubId ? clubMatchesPlayed(game, clubId) : 0;
  if (n < MIN_MATCHES_FOR_SHARE) return 0.5;
  return clamp((player.season?.min ?? 0) / (n * 90), 0, 1);
}

/** Czy klub gra w tym sezonie w pucharach UEFA (ma mecz z comp 'uefa' w terminarzu). */
export function clubInEurope(game, clubId) {
  return !!clubId && (game.fixtures || []).some((f) => f.comp === 'uefa' && (f.home === clubId || f.away === clubId));
}

/** Koniec okna transferowego, w którym jest data; poza oknem koniec sezonu. */
export function windowEndFor(dateIso) {
  const w = (DOMESTIC.transferWindows || []).find((x) => dateIso >= x.from && dateIso <= x.to);
  return w ? w.to : seasonEndOf(dateIso);
}

/** Kontekst rozmów dla openNegotiation z danych gry (czysta funkcja). */
export function negotiationContext(game, { kind, player, club, fromClub, rival = null, relegationRisk } = {}) {
  const ownClubId = kind === 'renew' ? club.id : (fromClub?.id ?? null);
  const ss = player.season || {};
  const ctx = {
    minutesShare: minutesShareOf(game, player, ownClubId),
    avgRating: ss.apps > 0 && ss.rating > 0 ? ss.rating : undefined,
    seasonEnd: seasonEndOf(game.date),
    windowEnd: windowEndFor(game.date),
    inEurope: clubInEurope(game, club.id),
    toEurope: clubInEurope(game, club.id),
    fromEurope: clubInEurope(game, fromClub?.id),
  };
  if (rival) ctx.rival = rival;
  if (relegationRisk != null) ctx.relegationRisk = relegationRisk;
  return ctx;
}

// ------------------------------------------------------------ Oferta (szkic w formularzu)
function emptyLimits(limits = {}) {
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : Infinity);
  return { maxWage: num(limits.maxWage), maxSignOn: num(limits.maxSignOn), board: limits.board ?? null };
}

/**
 * Limity klubu liczone na nowo (wolny budżet płac i transferowy po rezerwacjach, src/career/budgetShift.js): przesunięcie
 * między budżetami albo nowa transakcja w trakcie rozmów od razu zmienia limit. Tylko rozmowy z limitami klubu.
 */
export function refreshMoneyLimits(game, ng) {
  if (!ng?.liveLimits || ng.done || !game.finance?.clubs?.[game.clubId]) return ng;
  const p = game.world?.players?.[ng.playerId];
  if (!p) return ng;
  Object.assign(ng.limits, contractMoneyLimits(game, ng.kind, p));
  return ng;
}

function defaultDraft(player, view, limits, feePct, club, kind = 'sign') {
  const age = player.age ?? 25;
  // Przedłużenie: lata to okres przedłużenia obecnej umowy (krócej niż nowy kontrakt), w granicy zarządu
  const yrs = kind === 'renew' ? (age <= 23 ? 3 : age <= 29 ? 2 : 1) : (age <= 23 ? 4 : age <= 29 ? 3 : age <= 32 ? 2 : 1);
  let wage = player.contract?.wage || player.wage || marketWage(player.ovr ?? 10, club.tier ?? 1);
  if (wage > limits.maxWage) wage = floorTo(limits.maxWage, 100);
  if (limits.board && wage > limits.board.wage) wage = floorTo(limits.board.wage, 100); // próg zarządu (weto)
  wage = roundTo(wage, 100);
  return normalizeOffer({
    wage,
    years: Math.min(yrs, limits.board?.years ?? MAX_YEARS),
    role: view.expectedRole,
    agentFee: feePct ? roundTo(feePct * wage * 52, 1000) : 0, // standard prowizji tego typu agenta (rekin 12 %, rozsądny 7 %, rodzinny 4 %)
  });
}

const cloneOffer = (o) => normalizeOffer(JSON.parse(JSON.stringify(o)));

/** Łączy wartości z formularza (readNegotiationForm) ze szkicem oferty. Brakujące pola zostają bez zmian. */
export function mergeDraft(draft, form) {
  const d = cloneOffer(draft);
  if (!form) return d;
  const n = (v) => {
    if (v === '' || v == null) return null;
    const x = Number(String(v).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(x) ? x : null;
  };
  const set = (key, v) => { const x = n(v); if (x != null) d[key] = x; };
  set('wage', form.wage);
  set('years', form.years);
  set('signOn', form.signOn);
  set('agentFee', form.agentFee);
  const g = n(form.bonusGoal);
  if (g != null) d.bonus.goal = g;
  const a = n(form.bonusApp);
  if (a != null) d.bonus.app = a;
  if (form.role && ROLES.includes(form.role)) d.role = form.role;
  if ('clause' in form) {
    const c = n(form.clause);
    d.clause = c && c > 0 ? { amount: c, foreignOnly: !!form.clauseForeign } : null;
  }
  return normalizeOffer(d);
}

/** Problemy szkicu oferty względem limitów klubu (lista tekstów; pusta = ofertę można wysłać). */
export function offerIssues(ng, draft = ng.draft) {
  const out = [];
  const L = ng.limits;
  if (draft.wage <= 0) out.push('Podaj pensję tygodniową.');
  if (draft.wage > L.maxWage) out.push(`Pensja przekracza limit klubu (${formatZl(L.maxWage)} tygodniowo).`);
  if (draft.signOn > L.maxSignOn) out.push(`Premia za podpis przekracza limit klubu (${formatZl(L.maxSignOn)}).`);
  return out;
}

/** Naruszenia progów zarządu (weto): ofertę można wysłać, ale zarząd jej nie zatwierdzi. Lista { code, text }. */
export function boardIssues(ng, draft = ng.draft) {
  return ng.limits?.board ? contractIssues(ng.limits.board, draft) : [];
}

/** Opis progów zarządu w formularzu. */
/** Okres w ofercie: przy przedłużeniu „przedłużenie o 1 rok”, przy podpisaniu długość kontraktu. */
export const offerYearsText = (n, kind = 'sign') => (kind === 'renew' ? `przedłużenie o ${yearsLabel(n)}` : yearsLabel(n));
/** Koniec umowy po przedłużeniu o szkic oferty (data ISO) albo null. */
export const renewUntil = (ng, draft = ng.draft) => (ng.kind === 'renew' && ng.curUntil ? buildContract(normalizeOffer(draft), ng.date, { extendFrom: ng.curUntil }).until : null);
/** Tekst pod wyborem okresu: nowy koniec umowy; ostrzeżenie, gdy granica 5 lat od dziś nie pozwala go przesunąć. */
export function renewUntilText(ng, u) {
  if (!u) return '';
  if (u <= ng.curUntil) return `Umowa trwa już najdłużej, jak można (${MAX_YEARS} lat od dziś): przedłużenie nie zmieni końca umowy (${fmtDate(ng.curUntil)}).`;
  return `Nowy koniec umowy: ${fmtDate(u)} (teraz ${fmtDate(ng.curUntil)})`;
}

function boardLine(B, kind = 'sign') {
  if (!B) return '';
  const parts = [`pensja do ${formatZl(B.wage)} tygodniowo`, kind === 'renew' ? `przedłużenie najwyżej o ${yearsLabel(B.years)}` : `kontrakt najwyżej na ${yearsLabel(B.years)}`, `łączny koszt do ${formatZl(B.total)}`];
  return B.override ? `Zarząd po odwołaniu zgodził się na te warunki (do ${fmtDate(B.override.until)}).` : `Zarząd zatwierdzi: ${parts.join(', ')}.`;
}

/** Oferta słowami (kwestia gracza w rozmowie i podsumowanie kontroferty). */
export function offerSummary(o, kind = 'sign') {
  const parts = [`${formatZl(o.wage)} tygodniowo`, offerYearsText(o.years, kind), `rola: ${ROLE_LABELS[o.role]}`];
  if (o.signOn) parts.push(`premia za podpis ${formatZl(o.signOn)}`);
  if (o.bonus?.goal) parts.push(`premia za gola ${formatZl(o.bonus.goal)}`);
  if (o.bonus?.assist) parts.push(`premia za asystę ${formatZl(o.bonus.assist)}`);
  if (o.bonus?.cleanSheet) parts.push(`premia za czyste konto ${formatZl(o.bonus.cleanSheet)}`);
  if (o.bonus?.app) parts.push(`premia za występ ${formatZl(o.bonus.app)}`);
  if (o.raise) parts.push(`coroczna podwyżka ${Math.round(o.raise * 100)} %`);
  if (o.relegationCut) parts.push(`obniżka po spadku ${Math.round(o.relegationCut * 100)} %`);
  if (o.clause) parts.push(`klauzula odstępnego ${formatZl(o.clause.amount)}${o.clause.foreignOnly ? ' (tylko kluby zagraniczne)' : ''}`);
  if (o.agentFee) parts.push(`prowizja agenta ${formatZl(o.agentFee)}`);
  return parts.join(', ');
}

// ------------------------------------------------------------ Start rozmów
/**
 * Otwiera rozmowy z danych gry.
 * opts: { kind: 'sign'|'renew', playerId, fromClub = null (id albo obiekt klubu; null = wolny zawodnik),
 *         limits = { maxWage, maxSignOn }, fee = 0 (kwota transferu, tylko do wyświetlenia),
 *         rival = null ({ club, wage }, prawdziwa oferta konkurencji), relegationRisk,
 *         mind = null (bramka playerMind.js: { verdict, timing, words }), when = null (termin przejścia: { mode, regDate }) }
 * Zwraca { ok: true, ng } albo { ok: false, reason, text, speaker?, until?, save }.
 * save: true, gdy odmowa zmieniła zawodnika (odmowa przedłużenia zapisuje renewRefused).
 */
export function startNegotiation(game, opts = {}) {
  const { kind = 'sign', playerId, limits = {}, fee = 0, rival = null, relegationRisk, pre = false, stayBonus = 0, lastRound = null, mind = null, when = null } = opts;
  const player = game.world?.players?.[playerId];
  if (!player) return { ok: false, reason: 'noPlayer', text: 'Nie ma takiego zawodnika.', save: false };
  const club = resolveClub(game.clubId);
  if (!club) return { ok: false, reason: 'noClub', text: 'Nie znaleziono klubu.', save: false };
  const own = (game.world.clubs?.[game.clubId]?.squad ?? []).includes(playerId) || player.clubId === game.clubId;
  if (kind === 'renew' && !own) return { ok: false, reason: 'notOwn', text: 'Przedłużyć można tylko kontrakt zawodnika z własnej kadry.', save: false };
  if (kind === 'renew' && player.loan && player.loan.from !== game.clubId) return { ok: false, reason: 'loanee', text: 'Zawodnik jest u nas na wypożyczeniu: jego kontrakt należy do klubu macierzystego. Możesz go wykupić (opcja wykupu albo oferta transferowa).', save: false };
  if (kind === 'sign' && own) return { ok: false, reason: 'ownPlayer', text: 'Ten zawodnik już gra w Twoim klubie. Wybierz przedłużenie kontraktu.', save: false };

  const fromClub = kind === 'sign' ? resolveClub(opts.fromClub ?? null) : null;
  const ctx = negotiationContext(game, { kind, player, club, fromClub, rival, relegationRisk });
  if (stayBonus) { ctx.stayBonus = stayBonus; ctx.forceRenew = true; } // podwyżka przy prośbie o transfer (career/moveWish.js)
  if (kind === 'sign' && !pre && !lastRound) ctx.proposal = true; // kwestie agenta: propozycja, nie podpis
  if (kind === 'sign' && mind && !lastRound) ctx.mind = { verdict: mind.verdict, timing: mind.timing ?? 0 }; // werdykt bramki i termin
  // Oczekiwana rola z prawdziwej kadry klubu gracza i pozycji (SQUAD_ROLE, squadRole.js); bez niej dawne expectedRole
  const sr = userRole(game, player, club.id, { kind, club });
  if (sr) { ctx.expectedRole = sr; ctx.squadRole = true; }
  const rng = new Rng(`${game.seed}:ng:${playerId}:${game.date}`);
  const r = openNegotiation({ kind, player, club, fromClub, date: game.date, rng, mode: 'player', ctx });
  if (!r.ok) {
    let save = false;
    if (r.outcome) { applyOutcome(player, r.outcome, { seed: game.seed }); save = true; }
    return { ok: false, reason: r.reason, text: r.text, speaker: r.speaker, until: r.until ?? null, save };
  }
  const s = r.session;
  const view = s.view();
  const L = emptyLimits(limits);
  const hasAgent = s.d.agentType !== 'brak';
  const ng = {
    kind, playerId, fromClub: fromClub?.id ?? null, fromClubName: fromClub?.name ?? null, fee: pre ? 0 : Math.max(0, fee || 0), pre: !!pre,
    clubId: club.id, clubName: club.name, date: game.date,
    session: s, limits: L, hasAgent, liveLimits: SHIFT.on && Number.isFinite(L.maxWage),
    draft: defaultDraft(player, view, L, AGENT_TYPES[s.d.agentType]?.feePct ?? 0, club, kind),
    curUntil: kind === 'renew' ? player.contract?.until ?? null : null, // przedłużenie: koniec obecnej umowy
    log: [],
    counter: null, counterType: null, demand: null,
    error: null, notice: null, done: null, veto: null, lastRound: lastRound?.propId ?? null, lastUntil: lastRound?.until ?? null,
    when: kind === 'sign' && !pre ? when : null, mindWords: mind?.words ?? null,
    // Widełki dyrektora sportowego (Znajomość rynku): z minimum zawodnika bez cudzych ofert, tylko informacja
    dirHint: directorWageHint(game, { playerId, min: s.d.hidden.minOwn ?? s.d.hidden.min }),
  };
  if (lastRound?.want) {
    // Ostatnia runda: zawodnik chce zmian i stawia ultimatum (jedna oferta: porozumienie albo koniec rozmów)
    const want = normalizeOffer(lastRound.want);
    const c = { offer: want, weq: valueOffer(want, s.d).weq };
    Object.assign(s.d.st, { ultimatum: c, lastCounter: c, ask: Math.round(c.weq) });
    s.d.hidden.maxRounds = 1;
    ng.draft = cloneOffer(want);
    ng.counter = cloneOffer(want);
    ng.counterType = 'ultimatum';
    pushLine(ng, { speaker: r.opening?.speaker ?? player.name, text: `Jesteśmy blisko, ale ${player.name.split(' ')[0]} chce lepszych warunków: ${offerSummary(want, ng.kind)}. To nasza ostatnia rozmowa.` });
    return { ok: true, ng };
  }
  if (mind?.words) pushLine(ng, { speaker: hasAgent ? s.view().agent : player.name, text: mind.words }); // odpowiedź na zaproszenie (słowa)
  pushLine(ng, r.opening);
  return { ok: true, ng };
}

function pushLine(ng, line) {
  if (!line?.text) return;
  const who = line.speaker === ng.session.d.name ? 'player' : 'agent';
  ng.log.push({ who, speaker: line.speaker, text: line.text });
}

const pushMe = (ng, text) => ng.log.push({ who: 'me', speaker: ng.clubName, text });

// ------------------------------------------------------------ Akcje
/**
 * Obsługa kliknięć z prefiksem „ng-”. form: wynik readNegotiationForm(root) (albo null).
 * Zwraca { ng, done, save }: ng === null oznacza wyjście z ekranu; done (tylko w akcji, która zakończyła
 * rozmowy) = { accepted, outcome, contract, kind, playerId, fromClub, fee }.
 */
export function handleNegotiationAction(game, ng, act, dataset = {}, form = null) {
  const stay = (save = false) => ({ ng, done: null, save });
  if (!ng) return { ng: null, done: null, save: false };
  if (act === 'ng-close') return { ng: null, done: null, save: false };
  if (ng.done) return stay();
  if (form) ng.draft = mergeDraft(ng.draft, form);
  ng.error = null;
  ng.notice = null;
  const s = ng.session;

  switch (act) {
    case 'ng-wage': {
      const delta = Number(dataset.d) || 0;
      ng.draft = normalizeOffer({ ...ng.draft, wage: Math.max(0, roundTo(ng.draft.wage + delta, 100)) });
      return stay();
    }
    case 'ng-wage-step': { // − i +: pensja o kwotę z suwaka (ng.wageStep), liczone od wpisanej w polu pensji
      const sign = Number(dataset.dir) < 0 ? -1 : 1;
      ng.draft = normalizeOffer({ ...ng.draft, wage: Math.max(0, roundTo(ng.draft.wage + sign * WAGE_STEPS[wageStepIndex(ng)], 100)) });
      return stay();
    }
    case 'ng-fill':
      if (ng.counter) ng.draft = cloneOffer(ng.counter);
      return stay();
    case 'ng-take':
      if (!ng.counter) return stay();
      ng.draft = cloneOffer(ng.counter);
      return propose(game, ng, 'Przyjmuję te warunki.');
    case 'ng-propose':
      return propose(game, ng, null);
    case 'ng-appeal': {
      // Odwołanie od weta zarządu (raz na zawodnika w oknie, najwyżej dwa w sezonie)
      const r = appealVeto(game, ng.playerId, game.date);
      if (r.approved) ng.limits.board = boardCaps(game, game.clubId, game.world.players[ng.playerId], ng.kind);
      ng.veto = null;
      if (r.approved) ng.notice = r.text; else ng.error = r.text;
      return { ng, done: null, save: r.ok };
    }
    case 'ng-bluff': {
      if (!s.view().canCallBluff) return stay();
      pushMe(ng, 'Proszę pokazać tę ofertę. Nie wierzę, że istnieje.');
      const r = s.callBluff();
      if (!r.ok) return stay();
      pushLine(ng, r);
      ng.notice = r.truth
        ? 'Oferta innego klubu jest prawdziwa. Brak zaufania zepsuł atmosferę rozmów.'
        : 'Blef zdemaskowany. Żądania spadły, a ustępstwa będą szybsze.';
      return stay();
    }
    case 'ng-walk': {
      pushMe(ng, 'Dziękuję za rozmowę. Na tym kończymy.');
      if (s.round === 0) {
        // Bez żadnej oferty nic się nie wydarzyło: brak skutków w zawodniku.
        s.d.st.status = 'failed';
        ng.done = { accepted: false, outcome: null, contract: null, kind: ng.kind, playerId: ng.playerId, fromClub: ng.fromClub, fee: ng.fee, lastRound: ng.lastRound };
        ng.counter = null;
        return { ng, done: ng.done, save: false };
      }
      // Zerwanie przez klub po złożonych ofertach: te same skutki co zerwanie przez zawodnika (blokada, uraza).
      // Silnik nie ma publicznej metody na odejście od stołu, więc kończymy sesję jego własnym rozliczeniem.
      s.d.st.status = 'failed';
      s._finish(false, 'walkaway');
      s.d.log.push({ round: s.round, action: 'walkAway', mood: s.mood });
      return finish(game, ng);
    }
    default:
      return stay();
  }
}

function propose(game, ng, meText) {
  refreshMoneyLimits(game, ng);
  const issues = offerIssues(ng);
  if (issues.length) {
    ng.error = `${issues.join(' ')} Oferty nie można wysłać.`;
    return { ng, done: null, save: false };
  }
  // Weto zarządu: oferta ponad progi nie trafia do zawodnika, zarząd pisze list (można się odwołać)
  const veto = boardIssues(ng);
  if (veto.length) {
    const v = recordVeto(game, { playerId: ng.playerId, kind: 'contract', issues: veto, offer: ng.draft, date: game.date });
    ng.error = v.text;
    ng.veto = { appeal: appealStatus(game, ng.playerId, game.date).ok };
    return { ng, done: null, save: true };
  }
  ng.veto = null;
  const s = ng.session;
  pushMe(ng, meText ? `${meText} ${offerSummary(ng.draft, ng.kind)}.` : `Proponuję: ${offerSummary(ng.draft, ng.kind)}.`);
  const res = s.propose(ng.draft);
  for (const l of res.lines || []) pushLine(ng, l);
  ng.counter = res.counter ? cloneOffer(res.counter) : null;
  ng.counterType = res.counter ? res.type : null;
  ng.demand = res.demand ?? null;
  if (s.status !== 'open') return finish(game, ng);
  return { ng, done: null, save: false };
}

function finish(game, ng) {
  const s = ng.session;
  const outcome = s.outcome();
  const player = game.world.players[ng.playerId];
  // Propozycja (podpisanie bez prekontraktu i bez ostatniej rundy): morale +2 dopiero, gdy zawodnik się zgodzi (proposals.js)
  const proposal = ng.kind === 'sign' && !ng.pre && !ng.lastRound && outcome?.accepted;
  const hadWish = !!player?.moveWish;
  if (outcome && player) applyOutcome(player, proposal ? { ...outcome, moraleDelta: 0 } : outcome, { seed: game.seed });
  if (outcome?.lock?.mind && player) noteLock(game, player, game.clubId, game.date); // rozmowy o transferze: uraza i warunki otwarcia
  // Podwyżka przy prośbie o transfer: uspokaja tylko z pewną szansą (src/career/wishMemory.js)
  ng.wishAfter = hadWish && outcome?.accepted && ng.kind === 'renew' ? (player.moveWish ? 'stays' : 'calmed') : null;
  ng.counter = null;
  ng.counterType = null;
  ng.demand = null;
  ng.done = {
    accepted: !!outcome?.accepted, outcome, contract: outcome?.contract ?? null,
    kind: ng.kind, playerId: ng.playerId, fromClub: ng.fromClub, fee: ng.fee, pre: !!ng.pre, lastRound: ng.lastRound,
    mind: s.d.mind ? { r: s.d.mind.r, mood: s.d.st.mood } : null, // do kontrpropozycji zawodnika po namyśle (proposals.js)
    agent: { type: s.d.agentType, feeR: Math.round(feeRatio(outcome?.contract?.agentFee ?? 0, s.d) * 100) / 100 }, // rekomendacja agenta w namyśle
  };
  return { ng, done: ng.done, save: true };
}

// ------------------------------------------------------------ Formularz w DOM
const FIELDS = ['wage', 'years', 'role', 'signOn', 'bonusGoal', 'bonusApp', 'clause', 'agentFee'];

/** Czyta pola formularza oferty spod korzenia DOM (np. #app). Zwraca null, gdy formularza nie ma. */
export function readNegotiationForm(root) {
  const box = root?.querySelector?.('[data-ng-form]');
  if (!box) return null;
  const out = {};
  for (const k of FIELDS) {
    const el = box.querySelector(`[name="ng-${k}"]`);
    if (el) out[k] = el.value;
  }
  const cb = box.querySelector('[name="ng-clauseForeign"]');
  if (cb) out.clauseForeign = !!cb.checked;
  return out;
}

/**
 * Odświeża ostrzeżenia o limitach i suwak kwoty pensji bez przerysowania ekranu (do wywołania w zdarzeniu 'input').
 * Zmienia tylko ng.wageStep (kwota na suwaku); oferta w ng nie zmienia się.
 */
export function refreshNegotiationHints(root, ng) {
  if (!ng || ng.done) return;
  syncWageStep(root, ng);
  const form = readNegotiationForm(root);
  if (!form) return;
  const draft = mergeDraft(ng.draft, form);
  const issues = offerIssues(ng, draft);
  const box = root.querySelector('[data-ng-warn]');
  if (box) box.innerHTML = warnHtml(issues) + boardWarnHtml(boardIssues(ng, draft));
  const btn = root.querySelector('[data-act="ng-propose"]');
  if (btn) btn.disabled = issues.length > 0;
  const until = root.querySelector('[data-ng-until]'); // przedłużenie: nowy koniec umowy przy zmianie okresu
  const u = renewUntil(ng, draft);
  if (until && u) { until.textContent = renewUntilText(ng, u); until.classList.toggle('ng-until--warn', u <= ng.curUntil); }
  const msg = root.querySelector('[data-ng-msg]');
  if (msg) msg.textContent = footMessage(issues, boardIssues(ng, draft));
}

/** Komunikat w stopce okna rozmów: czy oferta mieści się w limitach klubu i zarządu. */
export function footMessage(issues, veto) {
  if (issues.length) return 'Oferta przekracza limity klubu. Popraw warunki w zakładce Oferta.';
  if (veto.length) return 'Oferta mieści się w limitach klubu, ale zarząd ją zawetuje.';
  return 'Oferta mieści się w limitach klubu i zarządu.';
}

// ------------------------------------------------------------ Widok
const warnHtml = (issues) => (issues.length
  ? `<p class="notice notice--err ng-warn">${esc(issues.join(' '))} Oferty nie można wysłać.</p>`
  : '');

const boardWarnHtml = (issues) => (issues.length
  ? `<p class="notice ng-board" data-veto>Zarząd zawetuje tę ofertę: ${esc(issues.map((x) => x.text).join(' '))}</p>`
  : '');

function fact(label, value, tone = '') {
  return `<div class="ng-fact"><dt>${esc(label)}</dt><dd${tone ? ` data-tone="${tone}"` : ''}>${esc(value)}</dd></div>`;
}

/** Termin przejścia z porozumienia klubów (teraz, najbliższe okno, następny sezon). */
function whenText(w) {
  const label = WHEN_LABELS[w.mode] ?? WHEN_LABELS.now;
  return w.regDate ? `${label}, od ${fmtDate(w.regDate)}` : `${label}, od razu po zgodzie zawodnika`;
}

/** Wspólne dla ekranu i okna: tytuł rozmów, wiersz o zawodniku i dodatkowe linie (kontrakt, kwota transferu, termin). */
function headInfo(game, ng, player) {
  const pos = POS_NAMES[player.pos] ?? player.pos ?? '';
  const curClub = player.clubId ? anyClub(player.clubId)?.name : null;
  const where = ng.kind === 'renew' ? ng.clubName : (ng.fromClubName ?? curClub ?? 'wolny zawodnik');
  const c = player.contract;
  const contractLine = ng.kind === 'renew'
    ? (c ? `Obecny kontrakt: ${formatZl(c.wage)} tygodniowo do ${fmtDate(c.until)}` : 'Bez kontraktu')
    : ng.pre && c ? `Kontrakt w obecnym klubie kończy się ${fmtDate(c.until)}. Nowa umowa od ${fmtDate(`${c.until.slice(0, 4)}-07-01`)}, bez kwoty odstępnego.`
      : ng.fromClub && c ? `Kontrakt w obecnym klubie: ${formatZl(c.wage)} tygodniowo do ${fmtDate(c.until)}` : 'Wolny zawodnik: bez kwoty odstępnego';
  const title = ng.kind === 'renew' ? 'Przedłużenie kontraktu' : ng.pre ? 'Umowa od 1 lipca (prekontrakt)' : ng.lastRound ? 'Ostatnia runda rozmów' : 'Rozmowy o transferze';
  return {
    title,
    sub: `${ageLabel(player.age)}, ${pos}, ${scoutHidden(game, player) ? 'ocenę zna skaut' : `OVR ${Math.round(player.ovr ?? 0)}`}, ${where}`,
    contractLine,
    extra: [esc(contractLine),
      ...(ng.kind === 'sign' && ng.fee > 0 ? [`Kwota transferu: <b>${esc(formatZl(ng.fee))}</b>`] : []),
      ...(ng.when ? [`Termin przejścia: <b>${esc(whenText(ng.when))}</b>`] : [])],
  };
}

function header(game, ng, player, view) {
  const info = headInfo(game, ng, player);
  return `
  <header class="panel ng-head">
    <div class="ng-who">
      <p class="ng-kicker">${esc(info.title)}</p>
      <h2>${esc(player.name)}</h2>
      <p class="muted">${esc(info.sub)}</p>
      ${info.extra.map((t) => `<p class="ng-contract">${t}</p>`).join('')}
    </div>
    <dl class="ng-facts">
      ${fact(ng.hasAgent ? 'Agent' : 'Rozmowa', view.agent)}
      ${fact('Nastawienie', view.mindset)}
      ${fact('Nastrój', view.mood, MOOD_TONE[view.mood])}
      ${fact('Cierpliwość', view.patience, PATIENCE_TONE[view.patience])}
      ${fact('Oczekiwana rola', ROLE_LABELS[view.expectedRole] ?? view.expectedRole)}
      ${fact('Żądanie rynkowe', `ok. ${view.marketDemand} tygodniowo`)}
      ${fact('Runda', String(view.round))}
    </dl>
  </header>`;
}

function chat(ng) {
  const items = ng.log.map((m) => `<li class="ng-msg ng-msg--${m.who === 'me' ? 'me' : 'them'}" data-who="${esc(m.who)}">
      <span class="ng-msg__who">${esc(m.who === 'me' ? 'Ty' : m.speaker)}</span>
      <p>${esc(m.text)}</p></li>`).join('');
  return `<section class="panel ng-chat" aria-label="Przebieg rozmowy">
    <h3>Rozmowa</h3>
    <ol class="ng-log" role="log">${items}</ol>
    ${counterCard(ng)}
  </section>`;
}

function counterCard(ng) {
  if (!ng.counter || ng.done) return '';
  const c = ng.counter;
  const over = offerIssues(ng, c);
  const veto = boardIssues(ng, c);
  const title = ng.counterType === 'ultimatum' ? 'Ultimatum' : ng.counterType === 'demand' ? 'Żądanie' : 'Kontroferta';
  const dem = ng.demand ? `<p class="muted">Chodzi o: ${esc(DEMAND_LABELS[ng.demand.element] ?? ng.demand.element)}.</p>` : '';
  return `<div class="ng-counter" data-type="${esc(ng.counterType ?? '')}">
    <h4>${esc(title)}</h4>${dem}
    <p>${esc(offerSummary(c, ng.kind))}</p>
    ${over.length ? `<p class="notice notice--err">${esc(over.join(' '))} Tych warunków nie można przyjąć.</p>` : ''}
    ${!over.length && veto.length ? `<p class="notice ng-board">Zarząd nie zatwierdzi tych warunków: ${esc(veto.map((x) => x.text).join(' '))}</p>` : ''}
    <div class="ng-actions">
      <button class="btn btn--primary" data-act="ng-take" ${over.length ? 'disabled' : ''}>Przyjmij te warunki</button>
      <button class="btn btn--quiet" data-act="ng-fill">Wpisz do formularza</button>
    </div>
  </div>`;
}

function numField(name, label, value, { step = 100, hint = '' } = {}) {
  const id = `ng-f-${name}`;
  return `<div class="ng-field">
    <label for="${id}">${esc(label)}</label>
    <input id="${id}" name="ng-${name}" type="number" inputmode="numeric" min="0" step="${step}" value="${esc(value)}">
    ${hint ? `<small class="muted">${esc(hint)}</small>` : ''}
  </div>`;
}

const crestClubs = new Map(CLUBS_PL.map((c) => [c.id, c]));
/** Tarcza zawodnika w nagłówku: herb jego klubu, a bez klubu tarcza w neutralnych barwach (crest.js). */
const WOLNY = { id: 'wolny', name: 'Wolny zawodnik', short: 'WZ', colors: ['#3A4A40', '#B9C7BE'] };
function playerCrestHtml(player, ng) {
  const club = anyClub(player.clubId) ?? anyClub(ng.fromClub);
  return crestHtml(club ?? WOLNY, { size: 48, clubsById: crestClubs });
}

/** Podpowiedź dyrektora sportowego: przedział pensji, przy którym zawodnik prawdopodobnie się zgodzi. */
function dirHintHtml(ng) {
  const h = ng.dirHint;
  if (!h) return '';
  const who = h.name ? `Dyrektor sportowy (${h.name})` : 'Zarząd (brak dyrektora sportowego)';
  return `<p class="ng-dir" data-ng-dir><b>${esc(who)}:</b> zawodnik zgodzi się prawdopodobnie przy ${esc(formatZl(h.lo).replace(/\s*zł$/, ''))}-${esc(formatZl(h.hi))} tygodniowo (cała oferta, licząc premie i prowizję). To szacunek, nie obietnica.</p>`;
}

/** Kwoty zmiany pensji tygodniowej na suwaku (zł). Przyciski − i + przesuwają pensję o wybraną kwotę. */
export const WAGE_STEPS = [100, 500, 1000, 2000, 5000, 10000, 50000, 100000, 500000, 1000000];
const WAGE_STEP_SHORT = ['100 zł', '500 zł', '1 tys. zł', '2 tys. zł', '5 tys. zł', '10 tys. zł', '50 tys. zł', '100 tys. zł', '0,5 mln zł', '1 mln zł'];

/** Indeks kwoty z suwaka (ng.wageStep); brak albo złe dane = najmniejsza kwota. */
export function wageStepIndex(ng) {
  const i = Math.round(Number(ng?.wageStep));
  return Number.isFinite(i) ? clamp(i, 0, WAGE_STEPS.length - 1) : 0;
}

/** Położenie kafelka nad kciukiem suwaka (procent szerokości; kciuk 22 px). */
function wageTileStyle(idx) {
  const p = (idx / (WAGE_STEPS.length - 1)) * 100;
  return `left:calc(${p}% + ${(11 - 0.22 * p).toFixed(2)}px)`;
}

/** Kafelek przy krawędzi suwaka wyrównany do krawędzi, żeby nie wychodził na przyciski. */
function wageTileAlign(idx) {
  const p = (idx / (WAGE_STEPS.length - 1)) * 100;
  return p <= 10 ? ' ng-wage__tile--start' : p >= 90 ? ' ng-wage__tile--end' : '';
}

/** Suwak kwoty zmiany pensji z przyciskami − i +. Stan kwoty trzyma ng.wageStep (odświeżany w refreshNegotiationHints). */
function wageStepHtml(ng) {
  const i = wageStepIndex(ng);
  const kwota = WAGE_STEP_SHORT[i];
  const tekst = formatZl(WAGE_STEPS[i]);
  return `<div class="ng-wage" data-ng-wage>
      <div class="ng-wage__row">
        <button type="button" class="ng-wage__btn" data-act="ng-wage-step" data-dir="-1" aria-label="${esc(`Obniż pensję o ${tekst} tygodniowo`)}" data-ng-wage-minus>−</button>
        <div class="ng-wage__track">
          <output class="ng-wage__tile${wageTileAlign(i)}" data-ng-wage-out style="${wageTileStyle(i)}" aria-hidden="true">${esc(kwota)}</output>
          <input type="range" class="ng-wage__range" data-ng-wage-range min="0" max="${WAGE_STEPS.length - 1}" step="1" value="${i}"
            aria-label="Kwota zmiany pensji" aria-valuetext="${esc(tekst)}">
        </div>
        <button type="button" class="ng-wage__btn" data-act="ng-wage-step" data-dir="1" aria-label="${esc(`Podnieś pensję o ${tekst} tygodniowo`)}" data-ng-wage-plus>+</button>
      </div>
      <small class="muted">Suwak wybiera kwotę zmiany. Przyciski − i + zmieniają pensję tygodniowo o tę kwotę.</small>
    </div>`;
}

/** Odświeża suwak kwoty bez przerysowania okna: kafelek, opisy przycisków i ng.wageStep. */
function syncWageStep(root, ng) {
  const range = root.querySelector?.('[data-ng-wage-range]');
  if (!range) return;
  ng.wageStep = wageStepIndex({ wageStep: range.value });
  const i = ng.wageStep;
  const tekst = formatZl(WAGE_STEPS[i]);
  const out = root.querySelector('[data-ng-wage-out]');
  if (out) {
    out.textContent = WAGE_STEP_SHORT[i];
    out.setAttribute('style', wageTileStyle(i));
    out.className = `ng-wage__tile${wageTileAlign(i)}`;
  }
  range.setAttribute('aria-valuetext', tekst);
  root.querySelector('[data-ng-wage-minus]')?.setAttribute('aria-label', `Obniż pensję o ${tekst} tygodniowo`);
  root.querySelector('[data-ng-wage-plus]')?.setAttribute('aria-label', `Podnieś pensję o ${tekst} tygodniowo`);
}

/** Tekst limitów klubu (pensja i premia za podpis) do panelu oferty i panelu sprawdzenia. */
function limitsLine(L) {
  return [
    `pensja do ${Number.isFinite(L.maxWage) ? `${formatZl(L.maxWage)} tygodniowo` : 'bez limitu'}`,
    `premia za podpis do ${Number.isFinite(L.maxSignOn) ? formatZl(L.maxSignOn) : 'bez limitu'}`,
  ].join(', ');
}

/** Panel „Sprawdzenie oferty” po prawej (PC) albo pod formularzem (telefon): limity, ostrzeżenia i komunikat, który był w stopce. */
function statusHtml(ng) {
  const L = ng.limits;
  const issues = offerIssues(ng);
  return `<aside class="ngd__pane ngd__pane--status" aria-label="Sprawdzenie oferty">
    <h3>Sprawdzenie oferty</h3>
    <p class="ng-limits">Limit klubu: ${esc(limitsLine(L))}.</p>
    ${dirHintHtml(ng)}
    ${L.board ? `<p class="ng-limits ng-limits--board">${esc(boardLine(L.board, ng.kind))}</p>` : ''}
    <div data-ng-warn aria-live="polite">${warnHtml(issues)}${boardWarnHtml(boardIssues(ng))}</div>
    <p class="ngd__msg" data-ng-msg aria-live="polite">${esc(footMessage(issues, boardIssues(ng)))}</p>
  </aside>`;
}

function offerForm(ng, view, { inFoot = false } = {}) {
  const d = ng.draft;
  const L = ng.limits;
  const issues = offerIssues(ng);
  const renew = ng.kind === 'renew';
  const years = Array.from({ length: MAX_YEARS }, (_, i) => i + 1)
    .map((y) => `<option value="${y}" ${d.years === y ? 'selected' : ''}>${esc(renew ? `o ${yearsLabel(y)}` : yearsLabel(y))}</option>`).join('');
  const until = renewUntil(ng);
  const roles = ROLES.map((r) => `<option value="${r}" ${d.role === r ? 'selected' : ''}>${esc(ROLE_LABELS[r])}${r === view.expectedRole ? ' (oczekuje)' : ''}</option>`).join('');
  // W oknie rozmowy limity, podpowiedź dyrektora i ostrzeżenia są w panelu „Sprawdzenie oferty” (statusHtml)
  const topInfo = inFoot ? '' : `<p class="ng-limits">Limit klubu: ${esc(limitsLine(L))}.</p>
    ${dirHintHtml(ng)}
    ${L.board ? `<p class="ng-limits ng-limits--board">${esc(boardLine(L.board, ng.kind))}</p>` : ''}`;
  const warnBox = inFoot ? '' : `<div data-ng-warn aria-live="polite">${warnHtml(issues)}${boardWarnHtml(boardIssues(ng))}</div>`;
  return `<section class="panel ng-offer" aria-label="Twoja oferta">
    <h3>Twoja oferta</h3>
    ${topInfo}
    <div class="ng-form" data-ng-form role="group" aria-label="Warunki oferty">
      <div class="ng-field ng-field--wage">
        <label for="ng-f-wage">Pensja tygodniowa (zł)</label>
        <input id="ng-f-wage" name="ng-wage" type="number" inputmode="numeric" min="0" step="100" value="${esc(d.wage)}">
        ${wageStepHtml(ng)}
      </div>
      <div class="ng-field">
        <label for="ng-f-years">${renew ? 'Przedłużenie umowy' : 'Długość kontraktu'}</label>
        <select id="ng-f-years" name="ng-years"${until ? ' aria-describedby="ng-until"' : ''}>${years}</select>
        ${until ? `<small class="ng-until${until <= ng.curUntil ? ' ng-until--warn' : ''}" id="ng-until" data-ng-until>${esc(renewUntilText(ng, until))}</small>` : ''}
      </div>
      <div class="ng-field">
        <label for="ng-f-role">Obiecana rola</label>
        <select id="ng-f-role" name="ng-role">${roles}</select>
      </div>
      ${numField('signOn', 'Premia za podpis (zł)', d.signOn, { step: 1000 })}
      ${numField('bonusGoal', 'Premia za gola (zł)', d.bonus.goal)}
      ${numField('bonusApp', 'Premia za występ (zł)', d.bonus.app, { step: 50 })}
      ${ng.hasAgent ? numField('agentFee', 'Prowizja agenta (zł)', d.agentFee, { step: 1000 }) : ''}
      <div class="ng-field ng-field--clause">
        <label for="ng-f-clause">Klauzula odstępnego (zł, opcjonalnie)</label>
        <input id="ng-f-clause" name="ng-clause" type="number" inputmode="numeric" min="0" step="10000" value="${d.clause ? esc(d.clause.amount) : ''}" placeholder="brak">
        <label class="ng-check"><input type="checkbox" name="ng-clauseForeign" ${d.clause?.foreignOnly ? 'checked' : ''}> Tylko dla klubów zagranicznych</label>
      </div>
    </div>
    ${warnBox}
    ${inFoot && !ng.veto?.appeal && !view.canCallBluff ? '' : `<div class="ng-actions">
      ${inFoot ? '' : `<button class="btn btn--primary" data-act="ng-propose" ${issues.length ? 'disabled' : ''}>Złóż ofertę</button>`}
      ${ng.veto?.appeal ? '<button class="btn btn--quiet" data-act="ng-appeal">Odwołaj się od weta zarządu</button>' : ''}
      ${view.canCallBluff ? '<button class="btn btn--quiet" data-act="ng-bluff">Sprawdź blef</button>' : ''}
      ${inFoot ? '' : '<button class="btn btn--quiet" data-act="ng-walk">Zakończ rozmowy</button>'}
    </div>`}
  </section>`;
}

function contractRows(c, ng) {
  const rows = [
    ['Pensja', `${formatZl(c.wage)} tygodniowo`],
    ['Kontrakt do', fmtDate(c.until)],
    ['Obiecana rola', ROLE_LABELS[c.promise?.role] ?? ''],
  ];
  if (c.signOn) rows.push(['Premia za podpis', formatZl(c.signOn)]);
  if (c.bonus?.goal) rows.push(['Premia za gola', formatZl(c.bonus.goal)]);
  if (c.bonus?.app) rows.push(['Premia za występ', formatZl(c.bonus.app)]);
  if (c.clause) rows.push(['Klauzula odstępnego', `${formatZl(c.clause)}${c.clauseForeignOnly ? ' (tylko kluby zagraniczne)' : ''}`]);
  if (c.agentFee) rows.push(['Prowizja agenta', formatZl(c.agentFee)]);
  if (ng.kind === 'sign' && ng.fee > 0) rows.push(['Kwota transferu', formatZl(ng.fee)]);
  return `<dl class="ng-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

function outcomePanel(ng, { inFoot = false } = {}) {
  const { outcome, accepted, contract } = ng.done;
  if (accepted && contract) {
    // Propozycja: zawodnik namyśla się 2-5 dni (proposals.js); app.js dopisuje ng.done.proposal z datą decyzji
    const prop = ng.kind === 'sign' && !ng.pre && !ng.lastRound;
    const pr = ng.done.proposal;
    const wish = ng.wishAfter === 'stays' ? ' Mimo podwyżki zawodnik nadal myśli o odejściu: prośba o transfer trwa.'
      : ng.wishAfter === 'calmed' ? ' Podwyżka go przekonała: zostaje i nie prosi już o transfer.' : '';
    const note = ng.kind === 'renew'
      ? `Nowy kontrakt obowiązuje od dziś. Zawodnik pamięta obietnicę roli.${wish}`
      : ng.pre ? 'Zawodnik zgodził się na warunki. Umowa zacznie obowiązywać 1 lipca, do tego czasu gra w swoim klubie.'
        : ng.lastRound ? 'Zawodnik przyjął warunki i podpisał kontrakt. Teraz testy medyczne i zgłoszenie (Transfery, W toku).'
          : pr?.decide > ng.date ? 'Propozycja złożona. Zawodnik się zastanawia i może rozważać oferty innych klubów. Odpowiedź przyjdzie w poczcie.'
            : pr ? 'Propozycja złożona. To ostatni dzień okna, więc zawodnik odpowiedział od razu: sprawdź pocztę.'
              : 'Propozycja złożona. Zawodnik namyśli się kilka dni, odpowiedź przyjdzie w poczcie.';
    return `<section class="panel ng-result" data-result="ok" aria-label="Wynik rozmów">
      <h3>${prop ? 'Propozycja złożona' : 'Porozumienie'}</h3>
      <p>${esc(note)}</p>
      ${contractRows(contract, ng)}
      ${inFoot ? '' : `<div class="ng-actions"><button class="btn btn--primary" data-act="ng-close">${prop ? 'Wróć do transferów' : 'Podpisz kontrakt'}</button></div>`}
    </section>`;
  }
  const lines = [];
  if (!outcome) lines.push(ng.lastRound ? 'Ostatnia runda zakończona bez oferty. Propozycja przepadła.' : 'Rozmowy zakończone przed złożeniem oferty. Zawodnik nie ma pretensji.');
  else {
    lines.push(`${BREAK_REASONS[outcome.reason] ?? 'Brak porozumienia'}.`);
    if (outcome.lock) lines.push(outcome.lock.mind ? `Zawodnik nie chce teraz rozmawiać, wróć za ${lockWords(ng.date, outcome.lock.until)}.` : `Zawodnik nie chce rozmawiać z klubem do ${fmtDate(outcome.lock.until)}.`);
    if (outcome.moraleDelta < 0) lines.push(`Morale zawodnika spadło (${outcome.moraleDelta}).`);
    if (outcome.transferRequest) lines.push('Zawodnik poprosił o wystawienie na listę transferową.');
    else if (outcome.renewRefused) lines.push('Zawodnik nie przedłuży kontraktu.');
  }
  return `<section class="panel ng-result" data-result="fail" aria-label="Wynik rozmów">
    <h3>Rozmowy zakończone</h3>
    ${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
    ${inFoot ? '' : '<div class="ng-actions"><button class="btn btn--primary" data-act="ng-close">Wróć</button></div>'}
  </section>`;
}

/** Podpis przycisku zamykającego wynik rozmów (stopka okna): zgodny z dawnym przyciskiem w panelu wyniku. */
function closeLabel(ng) {
  if (ng.done?.accepted && ng.done.contract) return ng.kind === 'sign' && !ng.pre && !ng.lastRound ? 'Wróć do transferów' : 'Podpisz kontrakt';
  return 'Wróć';
}

/** Komunikaty nad treścią (ostatnia runda, ultimatum, błąd, uwaga), te same co na pełnym ekranie. */
function notices(ng, view) {
  const out = [];
  if (ng.lastRound && !ng.done) out.push(`<p class="notice notice--err">Ostatnia runda: jedna oferta. Warunki zawodnika (albo lepsze) to podpis od razu, słabsza oferta kończy rozmowy.${ng.lastUntil ? ` Termin: ${esc(fmtDate(ng.lastUntil))}.` : ''}</p>`);
  else if (view.ultimatum && !ng.done) out.push('<p class="notice notice--err">Ostatnia szansa: zawodnik postawił ultimatum. Oferta słabsza od jego warunków zerwie rozmowy.</p>');
  if (ng.error) out.push(`<p class="notice notice--err" role="alert">${esc(ng.error)}</p>`);
  if (ng.notice) out.push(`<p class="notice">${esc(ng.notice)}</p>`);
  return out;
}

/**
 * Okno rozmowy (dialog#ngDlg): nagłówek z zawodnikiem i pasem faktów, pasek rundy, na PC dwie kolumny (rozmowa, oferta),
 * na telefonie zakładki; stopka z komunikatem o limitach, „Zakończ rozmowy” i „Złóż ofertę”. ui: { tab, confirm }.
 * Zakończenie po złożonej ofercie wymaga potwierdzenia w stopce (przed ofertą zawodnik nie ma pretensji, więc bez pytania).
 */
export function negotiationDialogHtml(game, ng, ui = {}) {
  if (!ng) return '';
  const player = game.world.players[ng.playerId];
  if (!player) return '';
  refreshMoneyLimits(game, ng);
  const view = ng.session.view();
  const info = headInfo(game, ng, player);
  const tab = ui.tab === 'oferta' ? 'oferta' : 'rozmowa';
  // Liczba rund jest ukryta (część cierpliwości zawodnika), więc kreski liczą tylko rundy za nami, a nie „z ilu”
  const dots = Array.from({ length: Math.min(view.round + 1, 12) }, (_, i) => `<i${i < view.round ? ' class="on"' : ''}></i>`).join('');
  const facts = [
    fact(ng.hasAgent ? 'Agent' : 'Rozmowa', view.agent), fact('Nastawienie', view.mindset), fact('Nastrój', view.mood, MOOD_TONE[view.mood]),
    fact('Cierpliwość', view.patience, PATIENCE_TONE[view.patience]), fact('Oczekiwana rola', ROLE_LABELS[view.expectedRole] ?? view.expectedRole),
    fact('Żądanie rynkowe', `ok. ${view.marketDemand} tygodniowo`),
  ].join('');
  const x = ng.done ? '<button class="ngd__x" data-act="ng-close" aria-label="Zamknij okno">×</button>'
    : '<button class="ngd__x" data-act="ng-hide" aria-label="Ukryj okno, rozmowa zostaje w toku">×</button>';
  const head = `<header class="ngd__head"><div class="ngd__who"><span class="ngd__pos ngd__pos--crest" aria-hidden="true">${playerCrestHtml(player, ng)}</span><div>
      <p class="ngd__kick">${esc(info.title)}</p><h2 id="ngTitle" tabindex="-1">${esc(player.name)}</h2><p class="ngd__sub">${esc(info.sub)}</p>
      ${info.extra.map((t) => `<p class="ngd__sub">${t}</p>`).join('')}</div></div>${x}
    <dl class="ngd__facts">${facts}</dl></header>`;
  const round = ng.done ? '' : `<div class="ngd__round"><b>Runda ${view.round + 1}</b><span class="ngd__dots" aria-hidden="true">${dots}</span><span>${esc(view.patience)}</span></div>`;
  const notes = notices(ng, view);
  const noteHtml = notes.length ? `<div class="ngd__notes">${notes.join('')}</div>` : '';
  if (ng.done) {
    return `${head}${round}${noteHtml}<div class="ngd__body ngd__body--result">${outcomePanel(ng, { inFoot: true })}</div>
    <footer class="ngd__foot"><button class="btn btn--primary" data-act="ng-close">${esc(closeLabel(ng))}</button></footer>`;
  }
  const tabs = `<div class="ngd__tabs" role="tablist" aria-label="Widok rozmowy">
    <button role="tab" id="ngTab-rozmowa" aria-selected="${tab === 'rozmowa'}" aria-controls="ngPane-rozmowa" tabindex="${tab === 'rozmowa' ? 0 : -1}" data-act="ng-tab" data-t="rozmowa">Rozmowa</button>
    <button role="tab" id="ngTab-oferta" aria-selected="${tab === 'oferta'}" aria-controls="ngPane-oferta" tabindex="${tab === 'oferta' ? 0 : -1}" data-act="ng-tab" data-t="oferta">Oferta</button></div>`;
  const issues = offerIssues(ng);
  const walkAsk = ng.session.round > 0; // po złożonej ofercie zerwanie ma skutki: najpierw pytanie
  const foot = ui.confirm && walkAsk
    ? `<div class="ngd__confirm" role="alertdialog" aria-labelledby="ngConfirmQ"><p id="ngConfirmQ">Zakończyć rozmowy z ${esc(player.name)}? Po złożonej ofercie zawodnik może zablokować kolejne rozmowy na kilka dni.</p>
        <button class="btn btn--quiet" data-act="ng-walk-back">Wróć do rozmowy</button><button class="btn btn--primary ngd__danger" data-act="ng-walk">Zakończ rozmowy</button></div>`
    : `<button class="btn btn--quiet btn--walk" data-act="${walkAsk ? 'ng-walk-ask' : 'ng-walk'}">Zakończ rozmowy</button>
        <button class="btn btn--primary" data-act="ng-propose" ${issues.length ? 'disabled' : ''}>Złóż ofertę</button>`;
  return `${head}${round}${tabs}${noteHtml}<div class="ngd__body" data-tab="${tab}">
    <div class="ngd__pane ngd__pane--chat" id="ngPane-rozmowa" role="tabpanel" aria-labelledby="ngTab-rozmowa">${chat(ng)}</div>
    <div class="ngd__pane ngd__pane--offer" id="ngPane-oferta" role="tabpanel" aria-labelledby="ngTab-oferta">${offerForm(ng, view, { inFoot: true })}</div>
    ${statusHtml(ng)}</div>
  <footer class="ngd__foot">${foot}</footer>`;
}

/** Pasek w Transferach, gdy okno rozmowy jest ukryte, a rozmowa trwa. */
export function negotiationResumeHtml(game, ng) {
  const player = ng ? game.world.players[ng.playerId] : null;
  if (!ng || !player) return '';
  return `<div class="ng-resume" role="status"><p>Rozmowa z ${esc(player.name)} trwa. Zawodnik czeka na ciebie.</p><button class="btn btn--primary" data-act="ng-resume">Wznów rozmowę</button></div>`;
}

/** HTML ekranu rozmów. */
export function renderNegotiation(game, ng) {
  if (!ng) return '';
  refreshMoneyLimits(game, ng);
  const player = game.world.players[ng.playerId];
  const view = ng.session.view();
  const notices = [];
  if (ng.lastRound && !ng.done) notices.push(`<p class="notice notice--err">Ostatnia runda: jedna oferta. Warunki zawodnika (albo lepsze) to podpis od razu, słabsza oferta kończy rozmowy.${ng.lastUntil ? ` Termin: ${esc(fmtDate(ng.lastUntil))}.` : ''}</p>`);
  else if (view.ultimatum && !ng.done) notices.push('<p class="notice notice--err">Ostatnia szansa: zawodnik postawił ultimatum. Oferta słabsza od jego warunków zerwie rozmowy.</p>');
  if (ng.error) notices.push(`<p class="notice notice--err" role="alert">${esc(ng.error)}</p>`);
  if (ng.notice) notices.push(`<p class="notice">${esc(ng.notice)}</p>`);
  return `<div class="ng">
    ${header(game, ng, player, view)}
    ${notices.join('')}
    <div class="ng-body">
      ${chat(ng)}
      ${ng.done ? outcomePanel(ng) : offerForm(ng, view)}
    </div>
  </div>`;
}
