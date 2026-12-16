// Swobodne przesunięcie pieniędzy między budżetem transferowym a budżetem płac (decyzja właściciela Dec 4, 2026, opcja A;
// docs/finanse.md, rozdz. „Przesunięcia między budżetami”). Gracz przesuwa sam w Klub, Finanse, bez prośby do zarządu;
// klub AI przesuwa część budżetu transferowego do płac, gdy na zawodnika brakuje mu budżetu płac (aiBuy, transfers.js).
// Granice: płace przy pełnym budżecie płac najwyżej 80 % przychodów (ten sam wskaźnik co w zasadzie zgody zarządu),
// budżety nie schodzą poniżej zera, pieniądze zarezerwowane w transakcjach w toku zostają na miejscu (odstępne:
// pendingFees; pensje: transakcje i propozycje w toku oraz zawodnicy czekający na dołączenie). Weto zarządu bez zmian.
// Wszystkie liczby [SZAC] są w SHIFT. SHIFT.on = false przywraca zachowanie sprzed zmiany: przesunięcie tylko prośbą do
// zarządu, a wolne kwoty bez odjęcia pensji z transakcji w toku.

import { wageBill, wageRoom, spendable } from './finance.js';
import { wageRevenue, zl } from './boardRequests.js';
import { openDeals, pendingFees } from './transferDeals.js';
import { SEASON_YEAR } from '../config/calendar2026.js';
import { staffBudget, ensureStaff } from './staffMarket.js';

export const SHIFT = {
  on: true, // wyłącznik: false = jak przed Dec 4, 2026 (kafel „Przesunięcie do budżetu płac” w prośbach do zarządu)
  WEEKS: 104, // przelicznik: 1 mln zł budżetu transferowego = 1 mln / 104 zł tygodniowo w płacach (2 lata); jak REQ.WAGE_WEEKS_PER_ZL
  W_MAX: 0.8, // płace (pełny budżet płac x 52) do przychodów po przesunięciu do płac najwyżej 80 %; jak REQ.W_MAX
  WAGE_STEP: 100, // krok: 100 zł tygodniowo = 10 400 zł budżetu transferowego, więc tam i z powrotem bez zysku i straty
  PRESETS: [0.25, 0.5, 1], // gotowe kwoty: część największego możliwego przesunięcia w danym kierunku
  LOG: 8, // tyle ostatnich przesunięć pamięta klub (c.shifts, tylko gdy było przesunięcie)
  // Kluby AI: przesuwają tylko przy zakupie, gdy pensja zawodnika nie mieści się w wolnym budżecie płac; najwyżej
  // 40 % wolnych pieniędzy transferowych, które zostają po odstępnym za tego zawodnika, i najwyżej raz na 30 dni
  AI_SHARE: 0.4,
  AI_DAYS: 30,
};

const T_STEP = () => SHIFT.WAGE_STEP * SHIFT.WEEKS; // 10 400 zł
const dayNo = (iso) => Date.parse(`${iso}T12:00:00Z`) / 864e5;
const seasonEnd = () => `${SEASON_YEAR + 1}-06-30`;

/** Kwota z odstępami tysięcy: 10 400 zł (dokładnie, bez zaokrąglania do tysięcy). */
export function zlExact(n) {
  const s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n < 0 ? '-' : ''}${s} zł`;
}

/**
 * Pensje tygodniowe zarezerwowane w transakcjach w toku klubu, które nie są jeszcze w płacach: otwarte transakcje
 * (warunki uzgodnione), propozycje czekające na decyzję zawodnika. Transakcje i propozycje z rejestracją w następnym
 * sezonie nie liczą się do budżetu tego sezonu (nowy budżet płac liczy się 1 lipca). Zawodnicy czekający na dołączenie
 * są już w wageRoom (joinWages). Zgłoszony wykup z opcji: różnica pensji (buyoutReserve). exceptPid: zawodnik, o którego chodzi w rozmowie (jego pensja nie blokuje samego siebie).
 */
export function pendingWages(game, clubId, exceptPid = null) {
  if (!SHIFT.on) return 0;
  const end = seasonEnd();
  let s = 0;
  for (const d of openDeals(game)) {
    if (d.to !== clubId || d.pid === exceptPid || (d.deferred?.regDate ?? '') > end) continue;
    if (game.world?.players?.[d.pid]?.clubId === clubId) continue; // już w kadrze (płace liczą się w wageBill)
    s += d.contract?.wage ?? 0;
  }
  for (const x of game.market?.pending ?? []) {
    if (x.to !== clubId || x.pid === exceptPid || !(x.status === 'open' || x.status === 'changes') || (x.regDate ?? '') > end) continue;
    if (openDeals(game).some((d) => d.pid === x.pid && d.to === clubId)) continue; // ta sama sprawa już jako transakcja
    s += x.contract?.wage ?? 0;
  }
  return s + buyoutReserve(game, clubId, exceptPid).wage; // wykup z opcji: pensja z nowego kontraktu ponad obecną część
}

/** Wolny budżet płac po rezerwacjach (tygodniowo): budżet minus płace, czekający na dołączenie i transakcje w toku. */
export function freeWageRoom(game, clubId, exceptPid = null) {
  return Math.max(0, wageRoom(game.finance, game.world, clubId) - pendingWages(game, clubId, exceptPid));
}

/**
 * Wolne pieniądze transferowe: budżet ograniczony saldem minus odstępne zarezerwowane w transakcjach i ofertach
 * (pendingFees). Przy wyłączniku: sam spendable, jak przed zmianą.
 */
export function freeTransfer(game, clubId) {
  if (!game.finance?.clubs?.[clubId]) return 0;
  return Math.max(0, spendable(game.finance, clubId) - (SHIFT.on ? reservedFees(game, clubId) : 0));
}

/**
 * Odstępne zarezerwowane: transakcje, propozycje i oferty w toku (pendingFees) oraz zgłoszone wykupy z opcji po
 * wypożyczeniu w tym sezonie (kwota uzgodniona, płatna w dniu końca wypożyczenia).
 */
export function reservedFees(game, clubId) {
  return pendingFees(game, clubId); // od Dec 4, 2026 pendingFees zawiera zgłoszone wykupy (buyoutReserve)
}

/**
 * Zgłoszone wykupy z opcji po wypożyczeniu (gracz i AI), płatne w dniu końca wypożyczenia w tym sezonie: odstępne
 * (fee, dopisane do pendingFees w transferDeals.js) i różnica pensji po wykupie wobec tego, co klub płaci dziś
 * (wage, w pendingWages). Zwraca { fee, wage }; przy wyłączniku zera.
 */
export function buyoutReserve(game, clubId, exceptPid = null) {
  const out = { fee: 0, wage: 0 };
  if (!SHIFT.on) return out;
  const end = seasonEnd();
  for (const id of game.world?.clubs?.[clubId]?.squad ?? []) {
    const p = game.world.players[id];
    const L = p?.loan;
    if (!L?.exercised || !L.option || L.from === clubId || (L.until ?? '') > end) continue;
    out.fee += L.option.fee ?? 0;
    if (id !== exceptPid) out.wage += Math.max(0, (L.exercised.contract?.wage ?? 0) - (p.contract?.wage ?? 0));
  }
  return out;
}

/**
 * Limity klubu gracza w rozmowach o kontrakcie, po odjęciu rezerwacji transakcji w toku: pensja do wolnego budżetu
 * płac (przy przedłużeniu plus obecna pensja), premia za podpis do 25 % wolnych pieniędzy transferowych.
 * Liczone na nowo przy każdej ofercie (przesunięcie w trakcie rozmów od razu zmienia limit). { maxWage, maxSignOn }.
 */
export function contractMoneyLimits(game, kind, p) {
  const renew = kind === 'renew' ? p?.contract?.wage ?? 0 : 0;
  const room = freeWageRoom(game, game.clubId, p?.id ?? null) + renew;
  return { maxWage: Math.max(room, renew), maxSignOn: Math.round(freeTransfer(game, game.clubId) * 0.25 / 1000) * 1000 };
}

/** Wskaźnik płac przy danym budżecie płac: większe z płac i budżetu x 52 do przychodów (jak zarząd). */
export function budgetRatio(game, clubId, wageBudget) {
  const c = game.finance?.clubs?.[clubId];
  return (Math.max(wageBill(game.world, clubId), wageBudget) * 52) / wageRevenue(c);
}

/**
 * Granice przesunięcia dla klubu. Kwoty w zł budżetu transferowego (wielokrotności 10 400 zł), tygodniowe w zł.
 * Zwraca null bez klubu albo { toWages, toWagesW, whyWages: 'ratio'|'transfer', toTransfers, toTransfersW,
 * reservedFees, reservedWages, cap (największy budżet płac w granicy 80 %), ratio (teraz), tb, wb, bill }.
 */
export function shiftLimits(game, clubId = game.clubId) {
  const c = game.finance?.clubs?.[clubId];
  if (!c || !game.world?.clubs?.[clubId]) return null;
  const bill = wageBill(game.world, clubId);
  const rev = wageRevenue(c);
  const cap = (SHIFT.W_MAX * rev) / 52;
  const st = SHIFT.WAGE_STEP;
  const byRatio = bill > cap ? 0 : Math.max(0, Math.floor((cap - c.wageBudget) / st) * st);
  const resFees = reservedFees(game, clubId);
  const free = freeTransfer(game, clubId);
  const byMoney = Math.floor(free / T_STEP()) * st;
  const toWagesW = Math.min(byRatio, byMoney);
  const reservedWages = (c.joinWages ?? 0) + pendingWages(game, clubId);
  const toTransfersW = Math.floor(freeWageRoom(game, clubId) / st) * st;
  return {
    toWages: toWagesW * SHIFT.WEEKS, toWagesW, whyWages: byRatio <= byMoney ? 'ratio' : 'transfer',
    toTransfers: toTransfersW * SHIFT.WEEKS, toTransfersW,
    reservedFees: resFees, reservedWages, freeTransfer: free, cap, ratio: budgetRatio(game, clubId, c.wageBudget),
    tb: c.transferBudget, wb: c.wageBudget, bill,
  };
}

// ------------------------------------------------------------ Do budżetu sztabu (decyzja właściciela, Dec 16, 2026)
// Tak samo jak płace: 1 mln zł budżetu transferowego to 1 mln / WEEKS x 52 = 500 000 zł rocznie w budżecie sztabu
// (2 lata). Cofnąć można tylko tyle, ile dodano, i nie więcej, niż zostaje ponad obecne pensje sztabu i wolne oferty
// (budżet sztabu nie schodzi poniżej tego, co już zapłacone i zaplanowane).
/** Roczna kwota w budżecie sztabu za kwotę z budżetu transferowego (zł, zaokrąglone). */
export const staffPerYear = (amount) => Math.round(amount * 52 / SHIFT.WEEKS);

/**
 * Granice przesunięcia do budżetu sztabu. toStaff: najwięcej zł z wolnego budżetu transferowego (krok 10 400 zł);
 * backMax: najwięcej zł do transferów z przesuniętej kwoty (nie więcej niż dodano, nie poniżej pensji i ofert).
 */
export function staffShiftLimits(game, clubId = game.clubId) {
  const c = game.finance?.clubs?.[clubId];
  if (!c || !game.world?.clubs?.[clubId]) return null;
  ensureStaff(game);
  const free = freeTransfer(game, clubId);
  const toStaff = Math.floor(free / T_STEP()) * T_STEP();
  const sb = staffBudget(game, clubId);
  const slackAnnual = Math.max(0, Math.floor(sb.room * 12 / K_STAFF_BASE)); // roczne miejsce ponad pensje i oferty
  const backAnnual = Math.min(Math.max(0, c.staffShift ?? 0), slackAnnual);
  const backMax = Math.floor((backAnnual * SHIFT.WEEKS / 52) / T_STEP()) * T_STEP();
  return { toStaff, toStaffAnnual: staffPerYear(toStaff), backMax, backAnnual: staffPerYear(backMax), shift: c.staffShift ?? 0, budget: sb.budget, pay: sb.pay, pending: sb.pending, freeTransfer: free };
}
const K_STAFF_BASE = 1.10; // mnożnik budżetu sztabu (K.budget.base w staffMarket.js)

/**
 * Przesunięcie do budżetu sztabu. amount > 0: z budżetu transferowego do sztabu, < 0: z sztabu do transferów.
 * Zwraca { ok, text, amount, annual }. Mutuje klub i dopisuje wpis do c.shifts (to: 'staff').
 */
export function shiftStaff(game, amount, { clubId = game.clubId, date = game.date, by = 'user' } = {}) {
  const c = game.finance?.clubs?.[clubId];
  const lim = staffShiftLimits(game, clubId);
  if (!c || !lim) return { ok: false, text: 'Bez klubu nie ma budżetów do przesunięcia.' };
  const a = Math.trunc((Number(amount) || 0) / T_STEP()) * T_STEP();
  if (a === 0) return { ok: false, text: `Wybierz kwotę (co najmniej ${zlExact(T_STEP())}).` };
  if (a > 0 && a > lim.toStaff) return { ok: false, text: 'Dalej się nie da: wolny budżet transferowy (po odstępnym w transakcjach w toku) się skończył.' };
  if (a < 0 && -a > lim.backMax) return { ok: false, text: 'Dalej się nie da: z budżetu sztabu wraca tylko kwota ponad obecne pensje sztabu i wolne oferty.' };
  const annual = staffPerYear(Math.abs(a)) * Math.sign(a);
  c.transferBudget -= a;
  c.staffShift = (c.staffShift ?? 0) + annual;
  c.shifts ??= [];
  c.shifts.unshift({ date, amount: a, weekly: 0, annual, to: 'staff', by });
  c.shifts.length = Math.min(c.shifts.length, SHIFT.LOG);
  const text = a > 0
    ? `Przesunięto ${zl(a)} z budżetu transferowego do budżetu sztabu (+${zlExact(annual)} rocznie). Budżet transferowy: ${zl(c.transferBudget)}.`
    : `Przesunięto ${zlExact(-annual)} rocznie z budżetu sztabu do transferów (+${zl(-a)}). Budżet transferowy: ${zl(c.transferBudget)}.`;
  return { ok: true, text, amount: a, annual };
}

/** Kwota przesunięcia przycięta do kroku 10 400 zł (w stronę zera). amount > 0: do płac, < 0: do transferów. */
export function snapShift(amount) {
  const v = Number(amount) || 0;
  return Math.trunc(v / T_STEP()) * T_STEP();
}

/** Skutki przesunięcia bez zmiany stanu: { amount, weekly, tb, free (wolny budżet transferowy po), wb, ratio, ratioNow, ok, why }. */
export function shiftPreview(game, clubId, amount, lim = shiftLimits(game, clubId)) {
  if (!lim) return null;
  const a = snapShift(amount);
  const weekly = Math.round(a / SHIFT.WEEKS);
  const wb = lim.wb + weekly;
  let why = null;
  if (a > lim.toWages) why = lim.whyWages === 'ratio' ? 'ratio' : 'transfer';
  else if (-a > lim.toTransfers) why = 'wages';
  return { amount: a, weekly, tb: lim.tb - a, free: Math.max(0, lim.freeTransfer - a), wb, ratio: budgetRatio(game, clubId, wb), ratioNow: lim.ratio, ok: a !== 0 && !why, why };
}

/** Wyjaśnienie granicy po polsku. */
export function limitText(why) {
  if (why === 'ratio') return `Dalej się nie da: płace przy pełnym budżecie płac przekroczyłyby ${Math.round(SHIFT.W_MAX * 100)} % przychodów klubu.`;
  if (why === 'transfer') return 'Dalej się nie da: wolny budżet transferowy (po odjęciu odstępnego w transakcjach w toku) się skończył.';
  if (why === 'wages') return 'Dalej się nie da: do transferów wraca tylko wolne miejsce w budżecie płac. Pensje podpisanych kontraktów i transakcji w toku zostają.';
  return '';
}

function record(c, date, amount, weekly, by) {
  c.shifts ??= [];
  c.shifts.unshift({ date, amount, weekly, by });
  c.shifts.length = Math.min(c.shifts.length, SHIFT.LOG);
}

/**
 * Przesunięcie gracza (albo klubu AI z by: 'ai'). amount w zł budżetu transferowego: > 0 do płac, < 0 do transferów.
 * Zwraca { ok, text, amount, weekly }. Mutuje budżety klubu i dopisuje wpis do c.shifts.
 */
export function shiftBudget(game, amount, { clubId = game.clubId, date = game.date, by = 'user' } = {}) {
  if (!SHIFT.on) return { ok: false, text: 'Przesunięcie między budżetami wymaga prośby do zarządu.' };
  const c = game.finance?.clubs?.[clubId];
  const lim = shiftLimits(game, clubId);
  if (!c || !lim) return { ok: false, text: 'Bez klubu nie ma budżetów do przesunięcia.' };
  const pv = shiftPreview(game, clubId, amount, lim);
  if (pv.amount === 0) return { ok: false, text: `Wybierz kwotę (co najmniej ${zlExact(T_STEP())}).` };
  if (pv.why) return { ok: false, text: limitText(pv.why) };
  c.transferBudget -= pv.amount;
  c.wageBudget += pv.weekly;
  record(c, date, pv.amount, pv.weekly, by);
  const text = pv.amount > 0
    ? `Przesunięto ${zl(pv.amount)} z budżetu transferowego do płac (+${zlExact(pv.weekly)} tygodniowo). Budżet transferowy: ${zl(c.transferBudget)}, budżet płac: ${zlExact(c.wageBudget)} tygodniowo.`
    : `Przesunięto ${zlExact(-pv.weekly)} tygodniowo z budżetu płac do transferów (+${zl(-pv.amount)}). Budżet transferowy: ${zl(c.transferBudget)}, budżet płac: ${zlExact(c.wageBudget)} tygodniowo.`;
  return { ok: true, text, amount: pv.amount, weekly: pv.weekly };
}

// ------------------------------------------------------------ Kluby AI
/**
 * Zapas klubu AI na przesunięcie do płac (raz na zakup, tanio): null przy wyłączniku, przerwie krótszej niż 30 dni od
 * ostatniego przesunięcia albo braku miejsca w granicy 80 %; inaczej { maxW } (tygodniowo).
 */
export function aiShiftBase(game, clubId, date = game.date) {
  if (!SHIFT.on) return null;
  const c = game.finance?.clubs?.[clubId];
  if (!c) return null;
  const last = c.shifts?.[0];
  if (last && dayNo(date) - dayNo(last.date) < SHIFT.AI_DAYS) return null;
  const lim = shiftLimits(game, clubId);
  return lim && lim.toWagesW > 0 ? { maxW: lim.toWagesW } : null;
}

/** Ile tygodniowo klub AI może dołożyć do płac przy zakupie za odstępne fee. money: wolne pieniądze po rezerwacjach. */
export function aiShiftRoom(base, money, fee = 0) {
  if (!base) return 0;
  const avail = SHIFT.AI_SHARE * Math.max(0, money - fee);
  return Math.max(0, Math.min(base.maxW, Math.floor(avail / T_STEP()) * SHIFT.WAGE_STEP));
}

/** Klub AI przesuwa tyle, ile brakuje do pensji (needW tygodniowo, w górę do 100 zł). Zwraca przesunięte tygodniowo. */
export function aiShiftFor(game, clubId, needW, date = game.date) {
  if (!SHIFT.on || !(needW > 0)) return 0;
  const w = Math.ceil(needW / SHIFT.WAGE_STEP) * SHIFT.WAGE_STEP;
  const r = shiftBudget(game, w * SHIFT.WEEKS, { clubId, date, by: 'ai' });
  return r.ok ? r.weekly : 0;
}
