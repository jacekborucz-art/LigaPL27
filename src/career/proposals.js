// Namysł zawodnika przed podpisem (docs/transfery.md, rozdz. 10; docs/negocjacje.md, rozdz. 14).
// Udane rozmowy (gracza i klubu AI) to propozycja złożona zawodnikowi, nie podpis. Zawodnik z klubem namyśla się 3-5 dni,
// wolny 2-4 (ziarno: seed, zawodnik, klub, data), zawodnik z klubem najpóźniej do ostatniego dnia okna. Gracz nie widzi
// daty decyzji („Zawodnik się zastanawia”). Decyzja zawodnika przy transferze (docs/negocjacje.md, Nov 25, 2026):
// szansa zmiany zdania z werdyktu bramki (8/15/25 %), zdarzenia namysłu (rozmowa z rodziną, inna oferta, morale,
// kontrakcja obecnego klubu przez przedłużenie kontraktu), dwie ostatnie szanse gracza (poprawka pensji, potem
// kontrpropozycja zawodnika przy r >= 0,97 i nastroju >= 40), odmowa blokuje rozmowy na 14-60 dni.
// W tym czasie może dostać propozycje innych klubów (jedna na klub). W dniu decyzji porównuje wszystkie wzorem
// użyteczności z prekontraktów (offerUtility, src/career/preContracts.js) i odpowiada: zgoda (transakcja od testów
// medycznych), odmowa, wybrał inny klub albo chce zmian (gracz: ostatnia runda rozmów, klub AI: podnosi pensję
// w budżecie albo rezygnuje). Odstępne propozycji w toku jest zarezerwowane (pendingFees). Stan: game.market.pending.
// Licytacja w ciemno (docs/negocjacje.md, rozdz. 15): oferty są tajne, kwoty zna tylko zawodnik. Gdy inny klub złoży
// propozycję, klub z wcześniejszą propozycją może ją raz poprawić, nie znając cudzej kwoty: klub AI wg potrzeby,
// atrybutu Negocjacje (clubNegotiation.js), budżetu i losu (blindRaise), gracz sam (improveUserProposal, +4/8/12 %).
// Wszystkie liczby [SZAC].

import { Rng, clamp } from '../core/rng.js';
import { createMessage, addMessages } from '../core/inbox.js';
import { addDays } from '../core/gameLoop.js';
import { clubById } from '../data/clubs_pl.js';
import { DOMESTIC } from '../config/calendar2026.js';
import { clubReputation } from './reputation.js';
import { relationWith, formatZl, aiNegotiate, lockWords } from './negotiation.js';
import { aiGate, talkGate, timingValue } from './playerMind.js'; // decyzja zawodnika: bramka, termin przejścia
import { personalityOf } from './personality.js';
import { homeRegionOf } from './offerFactors.js';
import { nextWindowOpen } from './wishMemory.js';
import { offerUtility } from './preContracts.js';
import { clubStability } from './offerFactors.js'; // klocki decyzji zawodnika
import { clubNegotiation, negLevers, NEG, Q10 } from './clubNegotiation.js'; // ukryty atrybut Negocjacje klubów AI
import { directorFrom } from './director.js'; // podpis dyrektora sportowego klubu gracza (docs/dyrektor-sportowy.md)
import { boardCaps, contractIssues } from './boardRequests.js';
import { squadDeficits, GROUP } from './squad.js';
import { squadOf } from '../world/worldGen.js';
import { spendable, wageRoom } from './finance.js';
import { freeWageRoom, freeTransfer, aiShiftBase, aiShiftRoom, aiShiftFor } from './budgetShift.js'; // przesunięcia między budżetami (Dec 4, 2026)
import { canSign, squadCount } from './squadLimit.js';
import { startDeal, hasOpenDeal, pendingFees, stat, expectedRegistration, cashOf } from './transferDeals.js';
import { agreementOf, regDateOf, markOfferDone, slotOf, monthsLeftOf } from './clubOffers.js'; // porozumienie klubów: pakiet i data rejestracji
import { isPoolContracted, poolSellerClub } from './foreignPool.js';
import { fmtZl } from './transfers.js';
import { fmtDate } from '../ui/dom.js';
import { lateFree, reserveJoin, joinAgreedMessage } from './lateJoins.js'; // wolny zawodnik poza oknem: dołączy w dniu otwarcia okna
import { compareRole, freeDaysOf } from './squadRole.js'; // oczekiwana rola z prawdziwej kadry klubu (docs/negocjacje.md rozdz. 18)

export const THINK = {
  base: 3, free: 2, min: 0, max: 2, // namysł: zawodnik z klubem 3-5 dni, wolny 2-4 dni
  noise: 0.107, // szum użyteczności: przy 11 000 zł wobec 10 000 zł (reszta równa) lepsza oferta wygrywa ok. 73 % (było 0,08: 80 %)
  accept: 0.787, slope: 0.4, pMin: 0.5, pMax: 0.95, // acceptChance: clamp(0,787 + 0,4 x (U - U_odniesienia), 0,5; ...) (narzędzia)
  // Szansa zgody w dniu decyzji: clamp(1 - zmiana zdania + 0,4 x (U - U_odniesienia), 0,5; 0,95); zmiana zdania z werdyktu
  // bramki (chętny 8 %, otwarty 15 %, do przekonania 25 %), +10 pp po kontrakcji klubu, -5 pp przy zaufaniu >= 70,
  // zdarzenia namysłu: -0,2 x przesunięcie S (rodzina +-0,3, inna oferta -0,2, morale +-0,15)
  mind: { keen: 0.08, open: 0.15, convince: 0.25, reluctant: 0.3, refuse: 0.3, counter: 0.1, trust: 0.05, trustMin: 70, shiftK: 0.2 },
  // Otoczenie zawodnika (bliscy, Dec 6, 2026, redaktor tekstów): 20 %/dzień, najwyżej 2 razy na namysł, bez powtórek;
  // rodzinne strony: za (szansa x1,5); mocno przywiązany i klub daleko: przeciw; inaczej neutralnie (bez wpływu);
  // obecny klub w tym samym regionie (bez przeprowadzki): brak zdarzenia; wolny: tylko rodzinne strony albo neutralnie.
  family: { p: 0.2, ties: 0.04, home: 0.3, away: -0.3, tiesMin: 13, homeP: 1.5, max: 2 },
  // Rekomendacja agenta (Dec 6, 2026, znawca rynku): raz w namyśle; szansa, że się wypowie; za / przeciw wg typu;
  // prowizja < 75 % oczekiwanej: odradza, > 125 %: popiera; inna oferta: odradza (rekin 70 %, inni 50 %);
  // 90+ dni bez klubu: popiera (+0,1), 180+: nigdy nie odradza. Rodzina i agent razem najwyżej +-0,5. [SZAC]
  agent: { say: { rekin: 0.85, rozsadny: 0.6, rodzinny: 0.4 }, pro: { rekin: 0.3, rozsadny: 0.2, rodzinny: 0.15 },
    con: { rekin: -0.4, rozsadny: -0.3, rodzinny: -0.2 }, lowR: 0.75, highR: 1.25, rivalCon: { rekin: 0.7, other: 0.5 },
    freePro: 90, freeAdd: 0.1, freeNoCon: 180, talkCap: 0.5 },
  rival: { p: 0.06, rep: 50, s: -0.2 }, moraleD: 2, moraleS: 0.15, // inna oferta: 6 %/dzień x reputacja / 50
  // Kontrakcja obecnego klubu (AI): p = 0,15 + 0,35 podstawowy + 0,1 (reputacja >= 55) + 0,15 (kontrakt <= 12 mies.), do 0,7;
  // podwyżka 10-25 % przez przedłużenie kontraktu; zawodnik zostaje z szansą 1 / (1 + exp(-(U_obecny - U_nowy) / 0,15))
  cm: { base: 0.15, starter: 0.35, rep: 0.1, repMin: 55, short: 0.15, shortMonths: 12, max: 0.7, raise: [0.1, 0.25], slope: 0.15 },
  // Dwie ostatnie szanse gracza: poprawka pensji (4/8/12 %) w 2 dni, zgoda 15 % + 5 pp za punkt procentowy (do 85 %),
  // potem kontrpropozycja zawodnika, gdy r rozmów >= 0,97 i nastrój >= 40
  final: { days: 2, base: 0.15, per: 0.05, max: 0.85 }, counterR: 0.97, counterMood: 40,
  refuseLock: [14, 60], // odmowa po namyśle: spór o pieniądze, 14-60 dni bez rozmów
  changes: 0.6, // bez zgody: 60 % „chce zmian”, 40 % odmowa
  wantMin: 0.08, wantMax: 0.18, // „chce zmian”: pensja wyżej o 8-18 %
  lastRoundDays: 2, // termin na ostatnią rundę rozmów gracza
  aiRaise: 0.1, // klub AI bez atrybutu przy „chce zmian”: pensja +10 % (z atrybutem jak druga runda aiNegotiate)
  improve: [4, 8, 12], // gracz: jedna poprawka propozycji po cudzej propozycji (pensja +4, 8 albo 12 %)
  freeRepGap: 15, freeStepDown: 0.4, // odniesienie wolnego zawodnika: klub o reputacji +15, minus 0,4 x gotowość do zejścia niżej
  listed: -0.2, unhappy: -0.3, // odniesienie zawodnika z klubem: wystawiony na listę, niezadowolony albo prosi o transfer
  keepDays: 60, // zamknięte propozycje zostają w zapisie 60 dni (lista ostatnich odpowiedzi)
};

const OPEN = new Set(['open', 'changes']);
const isOpen = (x) => OPEN.has(x.status);
const clubName = (id) => clubById(id)?.name ?? 'klub';
const windowOn = (date) => (DOMESTIC.transferWindows ?? []).find((w) => date >= w.from && date <= w.to) ?? null;
const SEASON_END_OF = (date) => `${Number(date.slice(0, 4)) + (date.slice(5) >= '07-01' ? 1 : 0)}-06-30`; // koniec sezonu dla daty
const dayNo = (date) => Math.floor(Date.parse(`${date}T12:00:00Z`) / 864e5);
const r2 = (x) => Math.round(x * 100) / 100;

// ------------------------------------------------------------ Stan
export function ensureProposals(game) {
  const M = game.market;
  if (!M) return [];
  if (!Array.isArray(M.pending)) M.pending = [];
  M.pendingSeq ??= 0;
  return M.pending;
}
export const openProposals = (game) => (game.market?.pending ?? []).filter(isOpen);
/** Otwarte propozycje dla zawodnika (wszystkie kluby). */
export const proposalsFor = (game, pid) => (game.market?.pending ?? []).filter((x) => x.pid === pid && isOpen(x));
/** Otwarta propozycja klubu gracza dla zawodnika (albo null). */
export const userProposal = (game, pid) => (game.market?.pending ?? []).find((x) => x.pid === pid && x.to === game.clubId && x.user && isOpen(x)) ?? null;
/** Dzień decyzji zawodnika (najbliższa decyzja z otwartych propozycji) albo null, gdy się nie namyśla. */
export function thinkingUntil(game, pid) {
  let d = null;
  for (const x of proposalsFor(game, pid)) {
    const day = x.status === 'changes' ? x.deadline : x.decide;
    if (!d || day < d) d = day;
  }
  return d;
}

/** Długość namysłu w dniach (zawodnik z klubem 3-5, wolny 2-4) z ziarna gry, zawodnika, klubu i daty. */
export function thinkDays(game, pid, to, date, free = false) {
  return (free ? THINK.free : THINK.base) + new Rng(`namysl:${game.seed}:${pid}:${to ?? 'z'}:${date}`).int(THINK.min, THINK.max);
}

const stateOf = (p) => (p.clubId ? 'club' : isPoolContracted(p) ? 'pool' : 'free');

// ------------------------------------------------------------ Złożenie propozycji
/**
 * Propozycja klubu dla zawodnika po udanych rozmowach. opts: { playerId, to, fee, contract, kind ('transfer'|'free'),
 * date, maxWage (klub AI: budżet pensji na drugą rundę), maxTotal (próg zarządu: roczny koszt kontraktu),
 * demand (orientacyjne żądanie z rozmów: limit poprawki w ciemno), sale (oferta klubu AI za zawodnika gracza: id oferty),
 * pkg (pakiet oferty klub-klub), regDate (data rejestracji po porozumieniu poza oknem), coff (id oferty klub-klub),
 * r i mood (wynik rozmów: wartość oferty / cel i nastrój, do kontrpropozycji zawodnika), mode (termin przejścia) }.
 * Kluby z wcześniejszymi propozycjami dowiadują się tylko, że zawodnik rozważa inną (bez klubu i kwoty).
 * Zwraca propozycję albo null (zawodnik zajęty albo ten klub już złożył propozycję).
 */
export function makeProposal(game, opts) {
  ensureProposals(game);
  const { playerId, to, fee = 0, contract, kind = 'transfer', maxWage = null, maxTotal = null, demand = null, sale = null, pkg = null, regDate = null, coff = null, r = null, mood = null, agent = null } = opts;
  const date = opts.date ?? game.date;
  const p = game.world.players[playerId];
  if (!p || !to || hasOpenDeal(game, playerId) || p.preContract || p.joinOn) return null;
  const mine = proposalsFor(game, playerId);
  if (mine.some((x) => x.to === to)) return null; // jedna propozycja na klub
  const needsWindow = stateOf(p) !== 'free' && !regDate; // zawodnik z klubem decyduje najpóźniej w ostatnim dniu okna (bez daty rejestracji)
  // W trakcie namysłu nowa propozycja dołącza do tej samej decyzji; w trakcie ostatniej rundy gracza: dzień po terminie
  const waiting = mine.filter((x) => x.status === 'open').map((x) => x.decide).sort();
  const changes = mine.find((x) => x.status === 'changes');
  let decide = waiting[0] ?? (changes ? addDays(changes.deadline, 1) : addDays(date, thinkDays(game, playerId, to, date, stateOf(p) === 'free')));
  const w = needsWindow ? windowOn(date) : null;
  if (w && decide > w.to) decide = w.to;
  if (decide < date) decide = date;
  const M = game.market;
  const x = {
    id: `n${++M.pendingSeq}-${playerId}`, pid: playerId, name: p.name, pos: p.pos, to, user: to === game.clubId,
    from: p.clubId ?? null, fromState: stateOf(p), fee, contract, kind, date, decide, needsWindow,
    maxWage, maxTotal, demand, sale, status: 'open', deadline: null, want: null, end: null,
    ...(pkg ? { pkg } : {}), ...(regDate ? { regDate } : {}), ...(coff ? { coff } : {}),
    ...(r != null ? { r } : {}), ...(mood != null ? { mood } : {}), ...(agent?.type ? { agent } : {}),
  };
  initMind(game, x, p, date, opts.mode);
  M.pending.push(x);
  stat(game, x.user ? 'propsUser' : 'props');
  for (const y of mine) if (y.status === 'open') rivalArrived(game, y, date);
  return x;
}

// ------------------------------------------------------------ Licytacja w ciemno
/**
 * Inny klub złożył propozycję zawodnikowi, który rozważa propozycję y. Klub y wie tylko tyle (bez klubu i kwoty).
 * Klub AI od razu decyduje o jednej poprawce (blindRaise), gracz dostaje list i może raz poprawić (improveUserProposal).
 */
function rivalArrived(game, y, date) {
  y.rivals = (y.rivals ?? 0) + 1;
  if (!y.user) { blindRaise(game, y, date); return; }
  if (y.rivals > 1 || y.improved || y.to !== game.clubId) return; // jeden list na propozycję
  const msg = createMessage({ date, key: `namysl-rywal:${y.pid}:${y.id}`, category: 'transfers', from: `Agent zawodnika ${y.name}`, priority: 'important',
    subject: `${y.name} rozważa też inną propozycję`,
    body: `${y.name} dostał propozycję innego klubu. Nie zdradzę, którego ani na jakich warunkach. Zawodnik się zastanawia. Jeśli chcesz, możesz raz poprawić pensję w swojej propozycji (Transfery, W toku).`,
    refs: { kind: 'proposal', pid: y.pid, propId: y.id } });
  game.inbox = addMessages(game.inbox ?? [], [msg]).inbox;
}

/** Roczny koszt kontraktu w progach zarządu (boardRequests.js contractAnnual). */
const annual = (c) => c.wage * 52 + ((c.signOn ?? 0) + (c.agentFee ?? 0)) / Math.max(1, c.years ?? 1);

/**
 * Klub AI raz poprawia propozycję w ciemno. Szansa: 0,35 + 0,3 przy braku w kadrze + 0,3 x (q - q10)
 * (atrybut Negocjacje), wielkość 4-12 % pensji, najwyżej (1 + 0,1q²) x orientacyjne żądanie, budżet pensji
 * i próg zarządu z rozmów. Ziarno: gra, zawodnik, klub, data. Zwraca true, gdy poprawił.
 */
export function blindRaise(game, y, date = game.date) {
  if (y.user || y.bumpTried || y.status !== 'open') return false;
  y.bumpTried = true;
  const p = game.world.players[y.pid];
  const old = y.contract?.wage ?? 0;
  if (!p || !old || !game.world.clubs[y.to]) return false;
  const lv = negLevers(clubNegotiation(game, y.to));
  const rng = new Rng(`przebicie:${game.seed}:${y.pid}:${y.to}:${date}`);
  const g = GROUP[p.pos] ?? 'MID';
  const need = squadDeficits(squadOf(game.world, y.to)).some((n) => n.scope === 'squad' && (n.group === g || n.group === 'ALL'));
  const B = NEG.bump;
  if (!rng.chance(clamp(B.base + (need ? B.need : 0) + B.q * (lv.q - Q10), 0.05, 0.95))) return false;
  let wage = old * (1 + B.min + (B.max - B.min) * rng.next());
  if (y.demand) wage = Math.min(wage, lv.cap * y.demand);
  if (y.maxWage != null) wage = Math.min(wage, y.maxWage);
  wage = Math.floor(wage / 100) * 100;
  const c = { ...y.contract, wage };
  if (y.maxTotal && annual(c) > y.maxTotal) c.wage = Math.floor((y.maxTotal - ((c.signOn ?? 0) + (c.agentFee ?? 0)) / Math.max(1, c.years ?? 1)) / 52 / 100) * 100;
  if (c.wage < old * 1.02) return false; // za mała poprawka (limit atrybutu albo budżetu)
  y.contract = c;
  y.bumped = true;
  stat(game, 'propsBump');
  return true;
}

/**
 * Czy gracz może poprawić propozycję: zawodnik dostał po niej propozycję innego klubu (jedna poprawka) albo ma
 * wątpliwości po namyśle (ostatnia szansa: jedna poprawka do terminu).
 */
export const finalChance = (game, x) => !!x && x.user && x.to === game.clubId && x.status === 'open' && !!x.final && !x.final.pct && x.final.until >= game.date;
export const canImprove = (game, x) => finalChance(game, x) || (!!x && x.user && x.to === game.clubId && x.status === 'open' && (x.rivals ?? 0) > 0 && !x.improved && !x.final);

/**
 * Gracz raz poprawia swoją propozycję (pensja +4, 8 albo 12 %) w tych samych granicach co w rozmowach: wolne miejsce
 * w budżecie płac i progi zarządu. Nie zna kwoty innego klubu. Zwraca { ok, text }.
 */
export function improveUserProposal(game, propId, pct, date = game.date) {
  const x = (game.market?.pending ?? []).find((y) => y.id === propId);
  if (!canImprove(game, x)) return { ok: false, text: 'Tej propozycji nie można już poprawić.' };
  const k = Number(pct);
  if (!THINK.improve.includes(k)) return { ok: false, text: 'Nieznana poprawka.' };
  const p = game.world.players[x.pid];
  const old = x.contract?.wage ?? 0;
  const c = { ...x.contract, wage: Math.max(old + 50, Math.round((old * (1 + k / 100)) / 50) * 50) };
  const room = freeWageRoom(game, game.clubId, x.pid); // po odjęciu pensji z innych transakcji w toku (budgetShift.js)
  if (c.wage > room) return { ok: false, text: `Pensja ${formatZl(c.wage)} przekracza wolne miejsce w budżecie płac (${formatZl(room)} tygodniowo).` };
  // Progi zarządu dotyczące pensji (pensja i roczny koszt); długość i premie zostały zatwierdzone w rozmowach
  const issues = p ? contractIssues(boardCaps(game, game.clubId, p, 'sign'), c).filter((i) => i.code === 'wage' || i.code === 'total') : [];
  if (issues.length) return { ok: false, text: `Zarząd nie zatwierdzi tej pensji: ${issues.map((i) => i.text).join(' ')}` };
  const fin = finalChance(game, x);
  x.contract = c;
  x.improved = true;
  x.improvedOn = date;
  if (fin) { x.final.pct = k; x.decide = addDays(date, 1); stat(game, 'propsUserFinal'); } // ostatnia szansa: decyzja jutro
  stat(game, 'propsUserImprove');
  return { ok: true, text: `Poprawiono propozycję dla ${x.name}: pensja ${formatZl(c.wage)} tygodniowo zamiast ${formatZl(old)}. Zawodnik się zastanawia, odpowiedź przyjdzie w poczcie.` };
}

/**
 * Propozycja gracza po udanych rozmowach (ekran rozmów). Decyzja przypadająca na dziś (ostatni dzień okna)
 * zapada od razu, bo systemy dnia już się wykonały. Zwraca { ok, text, prop }.
 */
export function submitUserProposal(game, { playerId, fee = 0, contract, fromClub = null, r = null, mood = null, agent = null }) {
  const p = game.world.players[playerId];
  // Porozumienie klubów (clubOffers.js): pakiet i data rejestracji (poza oknem albo od następnego sezonu)
  const ag = fromClub ? agreementOf(game, playerId) : null;
  const extra = ag ? { fee: ag.fee, pkg: ag.pkg, regDate: regDateOf(ag, game.date), coff: ag.id, mode: ag.mode } : {};
  const prop = makeProposal(game, { playerId, to: game.clubId, fee, contract, kind: fromClub ? 'transfer' : 'free', r, mood, agent, ...extra });
  if (!prop) return { ok: false, text: `${p?.name ?? 'Zawodnik'} jest już w trakcie innej transakcji albo czeka na twoją odpowiedź.`, prop: null };
  if (prop.decide <= game.date) {
    resolveNow(game, playerId);
    return { ok: true, text: `Propozycja złożona. ${p.name} odpowiedział od razu, bo to ostatni dzień okna transferowego: sprawdź pocztę.`, prop };
  }
  return { ok: true, text: `Propozycja złożona. ${p.name} się zastanawia, odpowiedź przyjdzie w poczcie.`, prop };
}

/** Decyzje na dziś poza systemem dnia (np. ostatni dzień okna): listy trafiają od razu do poczty. */
export function resolveNow(game, pid = null) {
  const out = [];
  const due = new Set(openProposals(game).filter((x) => x.status === 'open' && x.decide <= game.date && (!pid || x.pid === pid)).map((x) => x.pid));
  for (const id of due) decidePlayer(game, id, game.date, out);
  if (out.length) game.inbox = addMessages(game.inbox ?? [], out).inbox;
  return out;
}

/** Gracz wycofuje swoją propozycję (bez skutków dla relacji). */
export function withdrawProposal(game, propId, date = game.date) {
  const x = (game.market?.pending ?? []).find((y) => y.id === propId && isOpen(y));
  if (!x || !x.user || x.to !== game.clubId) return { ok: false, text: 'Propozycja jest już nieaktualna.' };
  close(x, 'withdrawn', date);
  return { ok: true, text: `Wycofano propozycję dla ${x.name}.` };
}

// ------------------------------------------------------------ Decyzja zawodnika
function close(x, status, date, extra = {}) {
  x.status = status;
  x.end = { date, ...extra };
}

/** Widok oferty dla offerUtility (preContracts.js). Premia za podpis rozłożona na tygodnie kontraktu. */
function offerView(game, p, x, first = false) {
  const c = clubById(x.to) ?? { prestige: 3, tier: 1, L: 11 };
  const ct = x.contract ?? {};
  const wage = (ct.wage ?? 0) + (ct.signOn ?? 0) / Math.max(52, (ct.years ?? 2) * 52);
  const role = compareRole(game, p, x.to, { kind: 'sign', club: c }); // rola z prawdziwej kadry klubu (squadRole.js)
  return { wage, rep: clubReputation(c), L: c.L, prestige: c.prestige, tier: c.tier, europe: inEurope(game, x.to), foreign: false, region: c.region, stab: clubStability(game, x.to), first, timing: x.timing ?? 0, ...(role ? { roleExp: role } : {}) };
}
/** Kolejność złożenia propozycji (numer z id „n<seq>-<zawodnik>”). */
const seqOf = (x) => Number.parseInt(String(x.id).slice(1), 10) || 0;
/** Najwcześniej złożona propozycja z kilku (klocek „Pierwszeństwo oferty”), przy jednej: null. */
export function earliestOf(list) {
  if (list.length < 2) return null;
  return list.reduce((a, b) => (b.date < a.date || (b.date === a.date && seqOf(b) < seqOf(a)) ? b : a));
}
const inEurope = (game, id) => !!id && (game.fixtures ?? []).some((f) => f.comp === 'uefa' && (f.home === id || f.away === id));

/**
 * Użyteczność odniesienia: zostanie w obecnym klubie albo (wolny zawodnik) oferta, na którą może liczyć: klub
 * o reputacji o 15 wyższej od jego własnej, pensja jak oczekuje, pomniejszona o gotowość do zejścia niżej.
 */
export function referenceUtility(game, p, rng) {
  const st = stateOf(p);
  if (st === 'free') {
    const rep = (p.rep ?? 30) + THINK.freeRepGap;
    const tier = rep >= 60 ? 1 : rep >= 48 ? 2 : rep >= 38 ? 3 : 4;
    const u = offerUtility(p, { wage: p.askWage ?? p.wage ?? 1000, rep, L: p.ovr ?? 10, prestige: 3, tier, europe: false, foreign: false }, { noise: rng.gauss(0, THINK.noise) });
    return u - THINK.freeStepDown * Math.max(p.stepDown ?? 0, p.stepDownFree ?? 0);
  }
  const c = st === 'pool' ? poolSellerClub(p) : clubById(p.clubId) ?? { prestige: 3, tier: 2, L: 10 };
  const role = st === 'club' ? compareRole(game, p, p.clubId, { kind: 'renew', club: c }) : null; // zostać: rola z prawdziwej kadry
  const own = { wage: p.contract?.wage ?? 0, rep: clubReputation(c), L: c.L ?? p.abroad?.league ?? 10, prestige: c.prestige, tier: c.tier, europe: st === 'club' && inEurope(game, p.clubId), foreign: false, own: true,
    ...(st === 'club' ? { region: c.region, stab: clubStability(game, p.clubId) } : {}), ...(role ? { roleExp: role } : {}) };
  const trust = st === 'club' ? relationWith(p, p.clubId).trust : 50;
  let u = offerUtility(p, own, { trust, noise: rng.gauss(0, THINK.noise) });
  if (game.market?.listed?.[p.id] || game.market?.userListed?.[p.id]) u += THINK.listed;
  if (p.unhappy || p.transferRequest) u += THINK.unhappy;
  return u;
}

/** Czy propozycja jest wciąż możliwa. Zwraca powód nieaktualności albo null. */
function invalidReason(game, x, date) {
  const p = game.world.players[x.pid];
  if (!p) return 'gone';
  if (x.user && x.to !== game.clubId) return 'club'; // trener zmienił klub albo stracił pracę
  if (!game.world.clubs[x.to]) return 'gone';
  if (hasOpenDeal(game, x.pid) || p.preContract || p.joinOn) return 'deal';
  if ((p.clubId ?? null) !== x.from || stateOf(p) !== x.fromState) return 'moved';
  if (x.needsWindow && !windowOn(date)) return 'window';
  return null;
}

const INVALID_TEXT = {
  gone: 'Zawodnik nie jest już na rynku.',
  deal: 'Zawodnik jest w trakcie innego transferu.',
  moved: 'Zawodnik zmienił klub.',
  window: 'Okno transferowe się zamknęło.',
  limit: 'Kadra jest pełna (limit kadry), więc propozycja została wycofana.',
  money: 'Brakuje pieniędzy na odstępne.',
};

/** Listy dla gracza (tylko jego propozycje i sprzedaż jego zawodników). */
function letter(game, x, kind, subject, body, priority = 'important') {
  const p = game.world.players[x.pid];
  const fromName = x.sale ? directorFrom(game) : `Agent zawodnika ${p?.name ?? x.name}`;
  return createMessage({ date: game.date, key: `namysl${kind === 'changes' ? '-zmiany' : ''}:${x.pid}:${x.id}:${kind}`, category: 'transfers', from: fromName, priority, subject, body,
    refs: { kind: 'proposal', pid: x.pid, propId: x.id, ...(kind === 'changes' ? { lastRound: true } : {}) } });
}
const concerned = (game, x) => x.user || (x.from && x.from === game.clubId);

/** Szansa zgody na propozycję o użyteczności u wobec odniesienia ref. */
export const acceptChance = (u, ref) => clamp(THINK.accept + THINK.slope * (u - ref), THINK.pMin, THINK.pMax);
/** Podwyżka klubu AI przy „chce zmian”: jak druga runda aiNegotiate. */
export const aiRaiseMul = (game, clubId) => (game.world?.clubs?.[clubId] && clubId !== game.clubId ? negLevers(clubNegotiation(game, clubId)).raise : 1 + THINK.aiRaise);

/**
 * Ocena propozycji w dniu decyzji (bez skutków): odniesienie i lista od najlepszej { x, u }.
 * Kolejność losowań: odniesienie, potem propozycje w kolejności listy (tools/negocjacje-fair.mjs używa tej samej).
 */
export function weighProposals(game, p, list, rng) {
  const ref = referenceUtility(game, p, rng);
  const first = earliestOf(list);
  const scored = list.map((x) => ({ x, u: offerUtility(p, offerView(game, p, x, x === first), { noise: rng.gauss(0, THINK.noise) }) }))
    .sort((a, b) => b.u - a.u || a.x.id.localeCompare(b.x.id));
  return { ref, scored };
}

/** Odpowiedź zawodnika na propozycje (wszystkie otwarte w dniu decyzji). */
function decidePlayer(game, pid, date, out) {
  const P = game.market.pending;
  const p = game.world.players[pid];
  if (P.some((x) => x.pid === pid && x.status === 'changes')) return; // czeka na ostatnią rundę gracza
  const list = [];
  for (const x of P) {
    if (x.pid !== pid || x.status !== 'open') continue;
    const why = invalidReason(game, x, date);
    if (!why) { list.push(x); continue; }
    close(x, 'expired', date, { reason: why });
    stat(game, 'propsExpired');
    if (concerned(game, x) && why !== 'club') out.push(letter(game, x, 'expired', `Propozycja dla ${x.name} jest nieaktualna`, `${INVALID_TEXT[why]} ${x.user ? 'Twoja propozycja' : `Propozycja ${clubName(x.to)}`} przestała obowiązywać.`, 'info'));
  }
  if (!list.length || !p) return;
  const rng = new Rng(`namysl-decyzja:${game.seed}:${pid}:${date}`);
  const { ref, scored } = weighProposals(game, p, list, rng);
  for (const { x, u } of scored) x.u = Math.round(u * 100) / 100;
  for (const { x, u } of scored) {
    const pYes = mindAccept(game, p, x, u, ref);
    const r = rng.next();
    let ans = r < pYes ? 'yes' : x.user ? 'no' : r < pYes + (1 - pYes) * THINK.changes ? 'changes' : 'no';
    if (ans === 'no' && x.user && lastChance(game, x, date, rng, out)) {
      // Ostatnia szansa gracza: inne propozycje czekają do dnia po jej terminie
      const until = x.status === 'changes' ? x.deadline : x.decide;
      for (const y of scored) if (y.x !== x && y.x.status === 'open') y.x.decide = addDays(until, 1);
      return;
    }
    if (ans === 'changes' && !x.user) {
      // Klub AI: jak druga runda aiNegotiate (podwyżka z atrybutu Negocjacje), w budżecie albo rezygnacja
      const wage = Math.round(((x.contract?.wage ?? 0) * aiRaiseMul(game, x.to)) / 100) * 100;
      if (x.maxWage == null || wage <= x.maxWage) { x.contract = { ...x.contract, wage }; x.raised = true; ans = 'yes'; } else ans = 'no';
    }
    if (ans === 'yes') {
      const deal = accept(game, x, date, out);
      if (!deal) continue;
      for (const y of scored) if (y.x !== x && y.x.status === 'open') lose(game, y.x, x, date, out);
      return;
    }
    if (ans === 'changes') {
      askChanges(game, x, date, rng, out);
      for (const y of scored) if (y.x !== x && y.x.status === 'open') y.x.decide = addDays(x.deadline, 1);
      return;
    }
    refuse(game, x, date, out);
  }
}

/**
 * Klub AI po zgodzie zawodnika: gdy pensja nie mieści się w wolnym budżecie płac (bez tego zawodnika), przesuwa brakującą
 * kwotę z budżetu transferowego (src/career/budgetShift.js: 40 % wolnych pieniędzy, granica 80 %, raz na 30 dni).
 * Odstępne tej propozycji jest jeszcze zarezerwowane, więc zostaje pokryte. Gdy przesunięcie się nie mieści, kontrakt
 * wchodzi jak przed zmianą (budżet płac nie jest sprawdzany przy zgodzie).
 */
export function aiShiftOnAccept(game, x, date) {
  if (!x.to || x.to === game.clubId || x.user || !game.finance?.clubs?.[x.to]) return 0;
  const need = (x.contract?.wage ?? 0) - freeWageRoom(game, x.to, x.pid);
  if (need <= 0) return 0;
  const room = aiShiftRoom(aiShiftBase(game, x.to, date), freeTransfer(game, x.to), 0);
  return Math.ceil(need / 100) * 100 <= room ? aiShiftFor(game, x.to, need, date) : 0;
}

/** Zgoda: transakcja od testów medycznych (warunki osobiste uzgodnione w rozmowach). Zwraca transakcję albo null. */
function accept(game, x, date, out) {
  const p = game.world.players[x.pid];
  const F = game.finance;
  const full = x.to === game.clubId ? !canSign(game).ok : squadCount(game, x.to).full;
  const cash = cashOf(x); // pakiet: tylko kwota płatna przy rejestracji (clubOffers.js)
  const money = !(x.regDate && x.regDate > SEASON_END_OF(date)) && cash && spendable(F, x.to) - (pendingFees(game, x.to) - cash) < cash;
  if (full || money) {
    const why = full ? 'limit' : 'money';
    close(x, 'expired', date, { reason: why });
    stat(game, 'propsExpired');
    if (concerned(game, x)) out.push(letter(game, x, 'expired', `Propozycja dla ${x.name} wycofana`, `${x.name} chciał przyjąć propozycję ${clubName(x.to)}, ale ${INVALID_TEXT[why].charAt(0).toLowerCase()}${INVALID_TEXT[why].slice(1)}`));
    return null;
  }
  aiShiftOnAccept(game, x, date); // klub AI: brakujący budżet płac z budżetu transferowego dopiero po zgodzie zawodnika
  close(x, 'accepted', date);
  // Wolny po zamknięciu okna (FIFA RSTP art. 6.1): umowa teraz, dołączenie w pierwszym dniu okna (lateJoins.js)
  if (x.fromState === 'free' && lateFree(game, p, date)) {
    const j = reserveJoin(game, p, { to: x.to, contract: x.contract, date, prop: x.id });
    x.end.join = j.date;
    stat(game, x.user ? 'propsUserYes' : 'propsYes');
    if (x.user) { p.morale = clamp((p.morale ?? 12) + 2, 1, 20); out.push(joinAgreedMessage(game, j, date)); }
    return { join: j };
  }
  const deal = startDeal(game, { playerId: x.pid, to: x.to, fee: x.fee, contract: x.contract, kind: x.kind, date, stage: 'medical', prop: x.id, pkg: x.pkg ?? null, regDate: x.regDate ?? null });
  if (!deal) { x.status = 'expired'; x.end.reason = 'deal'; return null; }
  x.end.deal = deal.id;
  if (x.user) markOfferDone(game, x.pid); // porozumienie klubów wykorzystane
  if (x.user && deal.deferred) { // porozumienie poza oknem: rejestracja w dniu otwarcia okna albo od następnego sezonu
    stat(game, 'propsUserYes');
    p.morale = clamp((p.morale ?? 12) + 2, 1, 20);
    out.push(letter(game, x, 'yes', `${x.name} przyjmuje twoją propozycję`, `${x.name} zgodził się na warunki ${clubName(x.to)}${x.fee ? ` (odstępne ${fmtZl(x.fee)})` : ''}. Transfer od ${fmtDate(deal.deferred.regDate)}: do tego dnia zostaje w ${clubName(x.from)} i tam gra. Pieniądze na pierwszą ratę i miejsce w kadrze są zarezerwowane. W dniu rejestracji testy medyczne.`));
    return deal;
  }
  stat(game, x.user ? 'propsUserYes' : 'propsYes');
  if (x.user) p.morale = clamp((p.morale ?? 12) + 2, 1, 20); // podpis: jak po udanych rozmowach (negocjacje.md, rozdz. 7)
  if (x.user) out.push(letter(game, x, 'yes', `${x.name} przyjmuje twoją propozycję`, `${x.name} zgodził się na warunki ${clubName(x.to)}${x.fee ? ` (odstępne ${fmtZl(x.fee)})` : ''}. Teraz testy medyczne, zgłoszenie spodziewane ${fmtDate(expectedRegistration(deal))}.`));
  else if (x.sale) out.push(letter(game, x, 'yes', `${x.name} zgodził się na warunki ${clubName(x.to)}`, `${x.name} przyjął propozycję ${clubName(x.to)}${x.raised ? ' po podwyżce pensji' : ''}. Teraz testy medyczne, spodziewane zgłoszenie: ${fmtDate(expectedRegistration(deal))}. Do zgłoszenia zawodnik zostaje u nas, od testów medycznych nie gra.`));
  return deal;
}

/** Zawodnik wybrał inny klub. */
function lose(game, x, winner, date, out) {
  close(x, 'lost', date, { winner: winner.to });
  stat(game, x.user ? 'propsUserLost' : 'propsLost');
  if (concerned(game, x)) out.push(letter(game, x, 'lost', `${x.name} wybrał ${clubName(winner.to)}`, x.user
    ? `${x.name} rozważył kilka propozycji i wybrał ofertę ${clubName(winner.to)}. Twoja propozycja jest nieaktualna.`
    : `${x.name} wybrał ofertę ${clubName(winner.to)}, a nie ${clubName(x.to)}.`));
}

/**
 * Szansa zgody w dniu decyzji (bez skutków): 1 - zmiana zdania (werdykt bramki, kontrakcja klubu, zaufanie, zdarzenia
 * namysłu) + 0,4 x (U - U_odniesienia). Ostatnia szansa gracza: 15 % + 5 pp za punkt procentowy poprawki, bez poprawki 0.
 */
export function mindAccept(game, p, x, u, ref) {
  if (x.final) return x.final.pct ? clamp(THINK.final.base + THINK.final.per * x.final.pct, 0, THINK.final.max) : 0;
  const M = THINK.mind;
  let change = M[x.verdict ?? 'open'] ?? M.open;
  if (x.cm?.result === 'ignored') change += M.counter;
  if (relationWith(p, x.to).trust >= M.trustMin) change -= M.trust;
  change -= M.shiftK * (x.shift ?? 0);
  return clamp(1 - change + THINK.slope * (u - ref), THINK.pMin, THINK.pMax);
}

/**
 * Dwie ostatnie szanse gracza po odmowie: najpierw poprawka pensji (2 dni), potem kontrpropozycja zawodnika (ostatnia
 * runda), gdy rozmowy skończyły się blisko celu (r >= 0,97) i w dobrym nastroju (>= 40). Zwraca true, gdy szansa jest.
 */
function lastChance(game, x, date, rng, out) {
  if (!x.final) {
    let until = addDays(date, THINK.final.days);
    const w = x.needsWindow ? windowOn(date) : null;
    if (w && until > w.to) until = w.to;
    if (until <= date) return false;
    x.final = { since: date, until, pct: 0 };
    x.decide = until;
    stat(game, 'propsUserDoubt');
    out.push(letter(game, x, 'final', `${x.name} ma wątpliwości`, `${x.name} nie jest przekonany do przejścia do ${clubName(x.to)}. To ostatnia szansa: możesz raz poprawić pensję w propozycji (Transfery, W toku). Bez poprawki zawodnik odmówi.`));
    return true;
  }
  if (!x.wantUsed && (x.r ?? 0) >= THINK.counterR && (x.mood ?? 0) >= THINK.counterMood) {
    x.wantUsed = true;
    askChanges(game, x, date, rng, out);
    return true;
  }
  return false;
}

/** Odmowa: spór o pieniądze, zawodnik nie rozmawia z tym klubem 14-60 dni (uraza na ten czas). */
function refuse(game, x, date, out) {
  const p = game.world.players[x.pid];
  close(x, 'rejected', date);
  stat(game, x.user ? 'propsUserNo' : 'propsNo');
  const until = addDays(date, new Rng(`namysl-blokada:${game.seed}:${x.pid}:${x.to}:${date}`).int(THINK.refuseLock[0], THINK.refuseLock[1]));
  const rel = relationWith(p, x.to);
  if (!rel.lockUntil || rel.lockUntil < until) { rel.lockUntil = until; rel.lockReason = 'odmowa'; }
  if (x.user) { rel.sour = { until: rel.lockUntil, s: -0.3 }; rel.lockCtx = { date, club: p.clubId ?? null, tier: p.clubId ? clubById(p.clubId)?.tier ?? null : null, rep: clubReputation(clubById(x.to) ?? { prestige: 3, tier: 1 }), share: null }; }
  p.relations = { ...(p.relations ?? {}), [x.to]: rel };
  if (x.user) out.push(letter(game, x, 'no', `${x.name} odrzuca twoją propozycję`, `Po namyśle ${x.name} nie przejdzie do ${clubName(x.to)}. Agent prosi, żeby nie wracać do rozmów przez ${lockWords(date, rel.lockUntil)}.`));
  else if (x.sale) out.push(letter(game, x, 'no', `${x.name} nie dogadał się z ${clubName(x.to)}`, `${x.name} odrzucił propozycję ${clubName(x.to)}. Zostaje w klubie.`));
}

/** Gracz: zawodnik chce zmian, ostatnia runda rozmów (pensja wyżej o 8-18 %), termin 2 dni (najpóźniej koniec okna). */
function askChanges(game, x, date, rng, out) {
  x.status = 'changes';
  let deadline = addDays(date, THINK.lastRoundDays);
  const w = x.needsWindow ? windowOn(date) : null;
  if (w && deadline > w.to) deadline = w.to;
  x.deadline = deadline;
  const c = x.contract ?? {};
  const wage = Math.ceil(((c.wage ?? 0) * (1 + THINK.wantMin + (THINK.wantMax - THINK.wantMin) * rng.next())) / 100) * 100;
  x.want = contractOffer({ ...c, wage });
  stat(game, 'propsUserChanges');
  out.push(letter(game, x, 'changes', `${x.name} chce zmian w kontrakcie`, `${x.name} jest blisko zgody, ale chce lepszych warunków: pensja ${fmtZl(wage)} tygodniowo zamiast ${fmtZl(c.wage ?? 0)}. To ostatnia runda rozmów. Odpowiedz do ${fmtDate(deadline)} (Transfery, W toku), potem propozycja wygaśnie. Słabsza oferta zakończy rozmowy.`));
}

/** Kontrakt z rozmów jako oferta dla ekranu rozmów (normalizeOffer). */
export function contractOffer(c = {}) {
  return {
    wage: c.wage ?? 0, years: c.years ?? 2, signOn: c.signOn ?? 0, bonus: { ...(c.bonus ?? {}) }, raise: c.raise ?? 0,
    clause: c.clause ? { amount: c.clause, foreignOnly: !!c.clauseForeignOnly } : null, relegationCut: c.relegationCut ?? 0,
    role: c.promise?.role ?? 'rotacja', agentFee: c.agentFee ?? 0,
  };
}

/**
 * Wynik ostatniej rundy gracza (ekran rozmów). ok: porozumienie (podpis od razu, transakcja od testów medycznych),
 * inaczej koniec propozycji. Inne propozycje: przy podpisie odrzucone, przy fiasku zawodnik decyduje następnego dnia.
 * Zwraca { ok, text }; listy dla gracza trafiają od razu do poczty.
 */
export function finishLastRound(game, propId, contract, ok, date = game.date) {
  const x = (game.market?.pending ?? []).find((y) => y.id === propId);
  if (!x || x.status !== 'changes') return { ok: false, text: 'Propozycja jest już nieaktualna.' };
  const out = [];
  const others = (game.market.pending ?? []).filter((y) => y.pid === x.pid && y !== x && y.status === 'open');
  if (!ok) {
    close(x, 'failed', date);
    stat(game, 'propsUserFailed');
    for (const y of others) if (y.decide > addDays(date, 1)) y.decide = addDays(date, 1);
    return { ok: false, text: `Rozmowy z ${x.name} zakończone bez porozumienia.` };
  }
  x.contract = contract ?? x.contract;
  x.status = 'open';
  const why = invalidReason(game, x, date);
  if (why) { close(x, 'expired', date, { reason: why }); return { ok: false, text: INVALID_TEXT[why] }; }
  const deal = accept(game, x, date, out);
  if (deal) for (const y of others) lose(game, y, x, date, out);
  if (out.length) game.inbox = addMessages(game.inbox ?? [], out).inbox;
  if (!deal) return { ok: false, text: `${x.name}: propozycja wycofana. ${out[0]?.body ?? ''}`.trim() };
  if (deal.join) return { ok: true, text: `${x.name} podpisał umowę. Dołączy ${fmtDate(deal.join.date)} (otwarcie okna transferowego), do tego dnia bez pensji.` };
  return { ok: true, text: `${x.name} podpisał kontrakt. Teraz testy medyczne, zgłoszenie spodziewane ${fmtDate(expectedRegistration(deal))}.` };
}

// ------------------------------------------------------------ Namysł: werdykt, zdarzenia, kontrakcja klubu
/** Stan namysłu w nowej propozycji: werdykt bramki, termin przejścia, morale na start, plan kontrakcji klubu. */
function initMind(game, x, p, date, modeIn) {
  const mode = modeIn ?? (x.fromState === 'free' ? null : x.regDate ? (x.regDate > SEASON_END_OF(date) ? 'season' : 'window') : 'now');
  if (mode) x.mode = mode;
  const gate = x.user ? talkGate(game, p, x.to, { date, mode }) : aiGate(game, p, x.to, date, mode ?? 'now');
  x.verdict = gate.verdict === 'refuse' ? 'reluctant' : gate.verdict;
  x.timing = r2(timingValue(game, p, mode, date));
  x.shift = 0;
  x.m0 = p.morale ?? 12;
  x.cm = planCounter(game, x, p, date);
}

/** Plan kontrakcji obecnego klubu (klub AI): dzień w trakcie namysłu i podwyżka 10-25 %, albo null. */
function planCounter(game, x, p, date) {
  if (x.fromState !== 'club' || !x.from || x.from === game.clubId || !game.world.clubs[x.from] || !p.contract?.wage) return null;
  const C = THINK.cm;
  const span = dayNo(x.decide) - dayNo(date);
  if (span < 2) return null;
  const sl = slotOf(game, p, date);
  const pc = clamp(C.base + (sl?.starter ? C.starter : 0) + ((p.rep ?? 30) >= C.repMin ? C.rep : 0) + (monthsLeftOf(p, date) <= C.shortMonths ? C.short : 0), 0, C.max);
  const rng = new Rng(`mind-kontra:${game.seed}:${x.pid}:${x.to}:${date}`);
  if (!rng.chance(pc)) return null;
  return { day: addDays(date, rng.int(1, span - 1)), raise: r2(C.raise[0] + (C.raise[1] - C.raise[0]) * rng.next()) };
}

/** Notatki namysłu (redaktor tekstów, Dec 6, 2026): krótkie wiadomości z otoczenia zawodnika. */
const NOTES = {
  home: ['Wracałby w rodzinne strony, bliscy go do tego namawiają.', 'Bliscy chcą wrócić w okolice domu. To działa na naszą korzyść.', 'Partnerka z chęcią wróciłaby w rodzinne strony.'],
  away: ['Bliscy wahają się przed przeprowadzką tak daleko od domu.', 'Przeprowadzka i zmiana szkoły dzieci budzą w domu wątpliwości.', 'W domu są obawy, jak będzie wyglądała tak daleka przeprowadzka.'],
  neutral: ['Zawodnik konsultuje decyzję z najbliższymi.', 'Zawodnik rozmawia z bliskimi o przeprowadzce.', 'Rodzina i zawodnik omawiają szczegóły przeprowadzki.'],
  worse: ['Zawodnik zawiedziony sytuacją w klubie, chętniej myśli o zmianie.', 'Słabsza forma i mniej minut: myśli o nowym otoczeniu.'],
  better: ['Zawodnik czuje się w obecnym klubie dobrze i waha się.', 'Ma dobry okres w klubie, nie chce się spieszyć.'],
  rival: ['Do zawodnika dotarła inna oferta.', 'Pojawił się konkurent. Zawodnik analizuje oba warianty.'],
  agentPro: 'Agent namawia do przyjęcia oferty.', agentCon: 'Agent radzi poczekać na inne propozycje.', agentZero: 'Agent zostawia decyzję zawodnikowi.',
};
/** Wariant bez powtórki w tym namyśle. */
function pickNote(x, list, rng) {
  const left = list.filter((n) => !(x.notes ?? []).includes(n));
  const pool = left.length ? left : list;
  return pool[rng.int(0, pool.length - 1)];
}
/** Dwie ostatnie notatki (x.note: ostatnia, zgodność ze starymi zapisami). */
function addNote(x, text) {
  x.notes = [...(x.notes ?? []), text].slice(-2);
  x.note = text;
}

/** Rozmowy (rodzina, agent) przesuwają decyzję łącznie najwyżej o +-cap. */
function talkShift(x, s, cap) {
  const t0 = x.talk ?? 0;
  const t1 = clamp(t0 + s, -cap, cap);
  x.talk = r2(t1);
  x.shift = r2((x.shift ?? 0) + t1 - t0);
}

/** Rekomendacja agenta: raz w namyśle propozycji gracza (x.agent z rozmów: typ i stosunek prowizji do oczekiwanej). */
function agentAdvice(x, p, date, rng) {
  const A = THINK.agent;
  const ag = x.agent;
  if (!ag || x.agentSaid || !A.say[ag.type]) return;
  x.agentSaid = true;
  if (!rng.chance(A.say[ag.type])) return;
  const free = x.fromState === 'free' ? freeDaysOf(p, date) : 0;
  let dir = 0;
  if (ag.feeR < A.lowR) dir = -1;
  else if ((x.compet || x.rivals > 0) && rng.chance(ag.type === 'rekin' ? A.rivalCon.rekin : A.rivalCon.other)) dir = -1;
  else if (ag.feeR > A.highR || free >= A.freePro) dir = 1;
  if (dir < 0 && free >= A.freeNoCon) dir = 0; // długo bez klubu: pewna prowizja lepsza niż żadna
  if (!dir) { addNote(x, NOTES.agentZero); return; }
  const s = dir > 0 ? A.pro[ag.type] + (free >= A.freePro ? A.freeAdd : 0) : A.con[ag.type];
  talkShift(x, s, A.talkCap);
  x.agentAdv = dir > 0 ? 'pro' : 'con';
  addNote(x, dir > 0 ? NOTES.agentPro : NOTES.agentCon);
}

/** Zdarzenia dnia namysłu: rozmowa z rodziną i morale (tylko propozycje gracza), inna oferta (wszystkie). */
function thinkEvents(game, x, p, date) {
  const T = THINK;
  const rng = new Rng(`mind-dzien:${game.seed}:${x.pid}:${x.id}:${date}`);
  const t = personalityOf(p).traits;
  if (x.user) {
    const home = homeRegionOf(p);
    const reg = clubById(x.to)?.region;
    const stays = p.clubId && reg && clubById(p.clubId)?.region === reg; // bez przeprowadzki
    const kind = home && reg === home ? 'home' : home && t.homeTies >= T.family.tiesMin && x.fromState !== 'free' ? 'away' : 'neutral';
    const pf = T.family.p * (1 + T.family.ties * (t.homeTies - 10)) * (kind === 'home' ? T.family.homeP : 1);
    if (!stays && (x.fam ?? 0) < T.family.max && rng.chance(pf)) {
      x.fam = (x.fam ?? 0) + 1;
      const s = kind === 'home' ? T.family.home : kind === 'away' ? T.family.away : 0;
      if (s) talkShift(x, s, T.agent.talkCap);
      addNote(x, pickNote(x, NOTES[kind], rng));
      stat(game, 'mindFamily');
    }
    const dm = (p.morale ?? 12) - (x.m0 ?? p.morale ?? 12);
    if (!x.moraleEv && x.fromState === 'club' && Math.abs(dm) >= T.moraleD) {
      x.moraleEv = true;
      x.shift = r2((x.shift ?? 0) + (dm < 0 ? T.moraleS : -T.moraleS));
      addNote(x, pickNote(x, dm < 0 ? NOTES.worse : NOTES.better, rng));
    }
  }
  if (!x.compet && !(x.rivals > 0) && rng.chance(T.rival.p * (p.rep ?? 30) / T.rival.rep)) {
    x.compet = true;
    x.shift = r2((x.shift ?? 0) + T.rival.s);
    if (x.user) addNote(x, pickNote(x, NOTES.rival, rng));
    stat(game, 'mindRival');
  }
  // Agent wypowiada się po innej ofercie albo dzień przed decyzją (QA: wcześniej zawsze 1. dnia, przed ofertami)
  if (x.user && (x.compet || x.rivals > 0 || date >= addDays(x.decide, -1))) agentAdvice(x, p, date, rng);
}

/**
 * Kontrakcja obecnego klubu AI w trakcie namysłu: przedłużenie kontraktu z podwyżką 10-25 % (aiNegotiate, tryb AI).
 * Zawodnik porównuje obecny klub po podwyżce z nową ofertą (scoreOffer): zostaje albo myśli dalej (zmiana zdania +10 pp).
 */
function counterMove(game, x, p, date, out) {
  x.cm.done = true;
  if (proposalsFor(game, x.pid).some((y) => y !== x && y.cm?.result)) { x.cm.result = 'skip'; return; } // jedna kontrakcja na namysł
  const club = clubById(x.from);
  const cur = p.contract?.wage ?? 0;
  if (!club || !cur) { x.cm.result = 'skip'; return; }
  const rng = new Rng(`mind-kontra-rozmowy:${game.seed}:${x.pid}:${date}`);
  const caps = boardCaps(game, x.from, p, 'renew');
  const r = aiNegotiate({ kind: 'renew', player: p, club, date, rng, ctx: { forceRenew: true }, budget: { wage: Math.min(Math.round((cur * (1 + x.cm.raise)) / 100) * 100, caps.wage), maxYears: caps.years, total: caps.total }, neg: clubNegotiation(game, x.from) });
  stat(game, 'mindCounter');
  if (r.result !== 'signed' || !r.contract) { x.cm.result = 'refused'; return; }
  const stayRole = compareRole(game, p, x.from, { kind: 'renew', club }); // zostać czy odejść: rola z prawdziwej kadry (squadRole.js)
  const own = { wage: r.contract.wage, rep: clubReputation(club), L: club.L, prestige: club.prestige, tier: club.tier, europe: inEurope(game, x.from), foreign: false, own: true, region: club.region, stab: clubStability(game, x.from), ...(stayRole ? { roleExp: stayRole } : {}) };
  const uCur = offerUtility(p, own, { trust: relationWith(p, x.from).trust });
  const uNew = offerUtility(p, offerView(game, p, x));
  const stay = 1 / (1 + Math.exp(-(uCur - uNew) / THINK.cm.slope));
  const mine = proposalsFor(game, x.pid).filter((y) => y.user || y.sale);
  if (!rng.chance(stay)) {
    x.cm.result = 'ignored';
    for (const y of proposalsFor(game, x.pid)) if (y.user) y.note = 'Obecny klub zaproponował mu nowy kontrakt. Zawodnik się zastanawia.';
    for (const y of mine) if (y.user) out.push(letter(game, y, 'cm', `${y.name}: obecny klub walczy o zawodnika`, `${clubName(x.from)} zaproponował ${y.name} nowy kontrakt. Zawodnik się zastanawia, odpowiedź przyjdzie w poczcie.`, 'info'));
    stat(game, 'mindCounterIgnored');
    return;
  }
  // Zostaje: nowy kontrakt w obecnym klubie, wszystkie propozycje odrzucone, rozmowy dopiero w następnym oknie (bez urazy)
  x.cm.result = 'stays';
  p.contract = { ...r.contract, signedOn: date };
  p.wage = p.contract.wage;
  stat(game, 'mindCounterStays');
  const until = windowOn(date) ? addDays(windowOn(date).to, 1) : nextWindowOpen(date);
  for (const y of proposalsFor(game, x.pid)) {
    close(y, 'rejected', date, { reason: 'stays' });
    stat(game, y.user ? 'propsUserNo' : 'propsNo');
    const rel = relationWith(p, y.to);
    if (!rel.lockUntil || rel.lockUntil < until) { rel.lockUntil = until; rel.lockReason = 'zostaje'; }
    p.relations = { ...(p.relations ?? {}), [y.to]: rel };
    if (y.user) out.push(letter(game, y, 'stays', `${y.name} zostaje w ${clubName(x.from)}`, `${clubName(x.from)} zaproponował ${y.name} nowy kontrakt. Zawodnik zostaje, doceniając gest klubu. Twoja propozycja jest nieaktualna.`));
  }
}

// ------------------------------------------------------------ System dnia (src/career/transferSystem.js)
/** Dzień: wygasłe ostatnie rundy, decyzje zawodników, porządki. Zwraca listy dla gracza. */
export function proposalsDay(game, date) {
  const P = ensureProposals(game);
  const out = [];
  for (const x of P) {
    if (x.status !== 'changes' || x.deadline >= date) continue;
    close(x, 'expired', date, { reason: 'lastRound' });
    stat(game, 'propsExpired');
    if (x.user && x.to === game.clubId) out.push(letter(game, x, 'expired', `Propozycja dla ${x.name} wygasła`, `Nie było odpowiedzi na prośbę o zmiany w kontrakcie. ${x.name} nie czeka dłużej.`, 'info'));
    for (const y of P) if (y.pid === x.pid && y.status === 'open' && y.decide > date) y.decide = date;
  }
  // Namysł: zdarzenia dnia i kontrakcja obecnego klubu (przed decyzjami)
  for (const x of P) {
    if (x.status !== 'open' || x.decide <= date || x.final) continue;
    const p = game.world.players[x.pid];
    if (!p || invalidReason(game, x, date)) continue;
    thinkEvents(game, x, p, date);
    if (x.cm && !x.cm.done && x.cm.day <= date) counterMove(game, x, p, date, out);
  }
  const due = new Set();
  for (const x of P) if (x.status === 'open' && x.decide <= date) due.add(x.pid);
  for (const pid of due) decidePlayer(game, pid, date, out);
  const keep = addDays(date, -THINK.keepDays);
  game.market.pending = P.filter((x) => isOpen(x) || (x.end?.date ?? x.date) >= keep);
  return out;
}

