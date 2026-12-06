// Oczekiwana rola zawodnika z prawdziwej kadry klubu gracza (decyzja właściciela Dec 5, 2026, etap 1;
// docs/negocjacje.md, rozdz. 18). Rozmowy z klubem gracza: podpis, transfer, przedłużenie, wykup po wypożyczeniu.
// Porównania ofert (bramka „czy chce rozmawiać”, propozycje, prekontrakty, zostać czy odejść): ten sam wzór dla klubu
// gracza i klubów AI (decyzja znawcy futbolu, Dec 5, 2026, compareRole). Rozmowy klubów AI (aiNegotiate) bez zmian:
// expectedRole w negotiation.js (poziom klubu L z danych).
//
// Zasady (wszystkie liczby [SZAC], wyłącznik SQUAD_ROLE.on: false = jak dawniej):
// - poziom kadry = średnia 11 najlepszych OVR (z zawodnikiem) - 0,3;
// - miejsce w grupie pozycji z rankingu OVR (po dołączeniu zawodnika; przy przedłużeniu kadra z nim); miejsca w pierwszej 11
//   z formacji (klub gracza: najczęstsza w 8 meczach, zmiana od 5 z 8, wcześniej 4-2-3-1; klub AI: jego formacja),
//   bez formacji stałe BR 1, ŚO 2, boczni 2 (BO, WB), pomoc 3 (DP, ŚP, OP, BP), atak 3 (SN, NAP);
// - samoocena: OVR + 0,06 x (ego - 10), tylko w górę (egoSelfDown), wyłącznie do miejsca w rankingu; zawodnik uniwersalny
//   bierze najlepsze miejsce spośród grup, w których traci najwyżej 0,5 OVR (ocena na pozycji x biegłość, src/engine/positions.js);
// - kluczowy: najlepszy w grupie (ŚO: jeden z dwóch najlepszych) i OVR >= poziom kadry + 0,8; podstawowy: w pierwszej 11;
//   rotacja: pierwszy zmiennik (III i IV liga: także drugi); rezerwowy: dalej; do 21 lat zmiennik i dalej: perspektywiczny;
// - bramkarze: drugi rotacja, gdy traci do pierwszego najwyżej 0,5 albo III i IV liga, inaczej rezerwowy; trzeci rezerwowy;
// - ego 15+: razem z samooceną +1 stopień od prawdziwego miejsca (ławka najwyżej do podstawowego, spoza kadry nigdy);
//   33+: -1 stopień (z pierwszej 11 nie niżej niż rotacja); wolny bez klubu: po 90 dniach -1, po 180 dniach -2; przedłużenie: nie niżej niż faktyczna rola (udział minut),
//   jeśli nikt lepszy na jego pozycji nie przyszedł w ostatnim roku.
// Skutki w rozmowach (valueOffer i propose w negotiation.js, tylko sesje z d.sr): oferta roli niższej o 1 stopień
// ok. +8 % żądanej pensji, o 2 ok. +20 %, morale -2 po podpisie i uraza na 12 miesięcy (zgoda tylko ego < 14 albo wolny
// po 90 dniach), o 3 odmowa rozmów (wyjątek: wolny po 180 dniach albo 33+).

import { clamp } from '../core/rng.js';
import { GAME_START } from '../config/calendar2026.js';
import { FORMATIONS, DEFAULT_FORMATION } from '../data/formations.js';
import { clubById } from '../data/clubs_pl.js';
import { ovrAt } from '../data/attributes.js';
import { proficiency, posEff } from '../engine/positions.js';
import { personalityOf } from './personality.js';

export const SQUAD_ROLE = {
  on: true, // wyłącznik: false = oczekiwana rola jak dawniej (L klubu z danych) i dawna kara 7 % za stopień
  levelOff: -0.3, // poziom kadry = średnia 11 najlepszych + levelOff
  groups: { GK: ['BR'], CB: ['ŚO'], FB: ['BO', 'WB'], MID: ['DP', 'ŚP', 'OP', 'BP'], ATT: ['SN', 'NAP'] },
  slots: { GK: 1, CB: 2, FB: 2, MID: 3, ATT: 3 }, // miejsca w pierwszej 11 bez formacji (formSlots: false albo brak danych)
  // Decyzje znawcy futbolu (Dec 5, 2026, właściciel): [SZAC]
  compareAll: true, // porównania ofert (bramka, propozycje, prekontrakty, zostać czy odejść): ten sam wzór dla każdego klubu
  formSlots: true, // miejsca w pierwszej 11 z formacji: klub gracza z ostatnich 8 meczów, klub AI z jego formacji
  form: { window: 8, switchAt: 5 }, // formacja klubu gracza: najczęstsza w 8 meczach, zmiana od 5 z 8; wcześniej domyślna
  grudge: { months: 12, share: 0.35, hazard: 1.5, okShare: 0.5, okMonths: 2 }, // uraza po zgodzie na rolę o 2 stopnie niższą
  keySlots: { GK: 1, CB: 2, FB: 1, MID: 1, ATT: 1 }, // ilu w grupie może być kluczowych
  keyMargin: 0.8, // kluczowy: OVR >= poziom kadry + 0,8
  egoSelf: 0.06, // samoocena: OVR + 0,06 x (ego - 10)
  // Samoocena tylko podnosi (ego > 10): przy obniżaniu skromnych (ego < 10) ławka jako rotacja spadała do 51-66 %
  // (cel > 75 %, pomiar Dec 5, 2026). true: wzór symetryczny OVR + 0,06 x (ego - 10)
  egoSelfDown: false,
  egoBump: 15, // ego 15+: +1 stopień
  versatile: 0.5, // inna grupa pozycji, gdy traci najwyżej 0,5 OVR
  versatileProf: 70, // i biegłość na pozycji co najmniej 70 %
  lowTier: 4, // III liga (4) i IV liga (5): drugi zmiennik też rotacja, drugi bramkarz zawsze rotacja
  gkGap: 0.5, // drugi bramkarz: rotacja przy stracie do pierwszego <= 0,5
  youngAge: 21, vetAge: 33,
  freeDays: [90, 180], // wolny bez klubu: -1 i -2 stopnie
  renew: { starter: 0.75, rotation: 0.35, newcomerDays: 365 }, // przedłużenie: faktyczna rola z udziału minut
  // Skutki w rozmowach z klubem gracza: kara za ofertę roli niższej o 0, 1, 2, 3 stopnie (część żądanej pensji x waga roli)
  pen: [0, 0.08, 0.2, 0.35],
  gap2: { egoBelow: 14, morale: -2 }, // o 2 stopnie: zgoda tylko ego < 14 albo wolny po 90 dniach; morale -2 po podpisie (przy +2: 0)
  gap3: { freeDays: 180, age: 33, lockMonths: 4 }, // o 3 stopnie: odmowa rozmów (blokada przy rozmowach o transferze 4 mies.), wyjątek wolny po 180 dniach albo 33+
  minMatches: 3, // udział minut liczony od 3. meczu klubu (jak minutesShareOf w ui/negotiationView.js)
};

const LADDER = ['kluczowy', 'podstawowy', 'rotacja', 'rezerwowy'];
const GROUP_OF = Object.fromEntries(Object.entries(SQUAD_ROLE.groups).flatMap(([g, list]) => list.map((pos) => [pos, g])));
export const roleGroupOf = (pos) => GROUP_OF[pos] ?? 'MID';

const dayNo = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};
const daysBetween = (a, b) => (a && b ? dayNo(b) - dayNo(a) : 0);

/**
 * Dni bez klubu (wolny zawodnik), inaczej 0. Bez daty odejścia (wolni od startu gry, pula z generatora świata)
 * liczone od startu kariery GAME_START (1 lipca 2026).
 */
export function freeDaysOf(p, date) {
  if (!p || p.clubId || !date) return 0;
  if (!p.freeSince && !p.free && (p.abroad || p.contract)) return 0; // zawodnik z kontraktem za granicą (pula) nie jest wolny
  return Math.max(0, daysBetween(p.freeSince || GAME_START, date));
}

/** Udział w minutach klubu w tym sezonie (0-1) albo null przed 3. meczem (jak minutesShareOf w ui/negotiationView.js). */
export function seasonShareOf(game, p, clubId) {
  if (!clubId) return null;
  const n = (game?.fixtures ?? []).filter((f) => f.played && (f.home === clubId || f.away === clubId)).length;
  if (n < SQUAD_ROLE.minMatches) return null;
  return clamp((p.season?.min ?? 0) / (n * 90), 0, 1);
}

/** Wartość zawodnika w grupach pozycji: naturalna grupa i grupy, w których traci najwyżej 0,5 OVR. */
function groupValues(p) {
  const S = SQUAD_ROLE;
  const nat = roleGroupOf(p.pos);
  const out = { [nat]: p.ovr ?? 10 };
  if (!p.attr || p.pos === 'BR') return out;
  for (const [g, list] of Object.entries(S.groups)) {
    if (g === nat || g === 'GK') continue;
    for (const pos of list) {
      const prof = proficiency(p, pos);
      if (prof < S.versatileProf) continue;
      const v = Math.round(ovrAt(p.attr, pos) * posEff(prof) * 10) / 10;
      if (v >= (p.ovr ?? 10) - S.versatile && v > (out[g] ?? -Infinity)) out[g] = Math.min(v, p.ovr ?? 10);
    }
  }
  return out;
}

/** Miejsca w pierwszej 11 na grupę z formacji (id z src/data/formations.js) albo null dla nieznanej. */
export function formSlots(formId) {
  const f = FORMATIONS.find((x) => x.id === formId);
  if (!f) return null;
  const out = { GK: 0, CB: 0, FB: 0, MID: 0, ATT: 0 };
  for (const sl of f.slots) out[roleGroupOf(sl.pos)]++;
  return out;
}

/**
 * Formacja klubu gracza do liczby miejsc: najczęstsza w ostatnich 8 meczach o stawkę (dziennik analizy rywali
 * game.scouting.log), zmiana dopiero, gdy nowa zagrała co najmniej 5 z 8 (pamięć w game.roleForm); wcześniej domyślna.
 */
export function userFormation(game) {
  const F = SQUAD_ROLE.form;
  const log = game?.scouting?.club === game?.clubId ? game.scouting.log ?? [] : [];
  const last = log.slice(-F.window).map((x) => x.fp?.formation).filter(Boolean);
  const kept = game?.roleForm?.club === game?.clubId ? game.roleForm.form : null;
  if (last.length < F.window) return kept ?? DEFAULT_FORMATION;
  const n = {};
  for (const f of last) n[f] = (n[f] ?? 0) + 1;
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  if (top[1] >= F.switchAt && top[0] !== kept) {
    if (game) game.roleForm = { club: game.clubId, form: top[0] };
    return top[0];
  }
  return kept ?? top[0];
}

/** Miejsca w pierwszej 11 dla klubu: z formacji (klub gracza: userFormation, klub AI: formacja w zgraniu), inaczej stałe. */
export function slotsFor(game, clubId) {
  const S = SQUAD_ROLE;
  if (!S.formSlots) return S.slots;
  const form = clubId === game?.clubId ? userFormation(game) : game?.training?.clubs?.[clubId]?.form ?? null;
  return (form && formSlots(form)) || S.slots;
}

/** Kadra klubu (bez wypożyczonych do innych klubów), bez zawodnika p. */
function squadWithout(world, clubId, pid) {
  const ids = world?.clubs?.[clubId]?.squad ?? [];
  const out = [];
  for (const id of ids) {
    const x = world.players?.[id];
    if (!x || x.id === pid) continue;
    if (x.loan && x.loan.from === clubId && x.clubId !== clubId) continue;
    out.push(x);
  }
  return out;
}

/**
 * Oczekiwana rola zawodnika w klubie gracza z prawdziwej kadry.
 * opts: { kind: 'sign'|'renew', clubId (domyślnie game.clubId), club (tier), date, minutesShare (przedłużenie) }.
 * Zwraca { role, idx, group, rank, level, eff, place } albo null (wyłącznik, pusta kadra).
 * place: 'xi' | 'bench' | 'out' (prawdziwe miejsce bez samooceny, w grupie wybranej z samooceną).
 */
export function squadRole(game, p, opts = {}) {
  const S = SQUAD_ROLE;
  if (!S.on || !p || !game?.world) return null;
  if (p.ovr != null && !Number.isFinite(p.ovr)) return null; // zepsuty OVR: dawny wzór
  const clubId = opts.clubId ?? game.clubId;
  const date = opts.date ?? game.date;
  const kind = opts.kind ?? (p.clubId === clubId ? 'renew' : 'sign');
  const others = squadWithout(game.world, clubId, p.id);
  if (others.length < 11) return null; // za mała kadra: jak dawniej
  if (others.some((x) => x.ovr != null && !Number.isFinite(x.ovr))) return null; // zepsuty OVR w kadrze: dawny wzór
  const tier = opts.club?.tier ?? clubById(clubId)?.tier ?? 1;
  const SL = slotsFor(game, clubId);
  const KS = Object.fromEntries(Object.entries(S.keySlots).map(([g, k]) => [g, Math.min(k, SL[g] ?? 0)]));
  const low = tier >= S.lowTier;
  const t = opts.traits ?? personalityOf(p).traits;
  const ego = t?.ego ?? 10;
  const age = p.age ?? 25;
  const ovr = p.ovr ?? 10;

  // Poziom kadry: średnia 11 najlepszych OVR (z zawodnikiem) - 0,3
  const top = others.map((x) => x.ovr ?? 10);
  top.push(ovr);
  top.sort((a, b) => b - a);
  const level = top.slice(0, 11).reduce((s, x) => s + x, 0) / 11 + S.levelOff;

  const byGroup = {};
  for (const x of others) (byGroup[roleGroupOf(x.pos)] ??= []).push(x.ovr ?? 10);
  for (const g of Object.keys(byGroup)) byGroup[g].sort((a, b) => b - a);

  // Miejsce w każdej grupie, w której może grać; najlepsze miejsce wygrywa (remis: grupa naturalna)
  const self = S.egoSelf * (S.egoSelfDown ? ego - 10 : Math.max(0, ego - 10));
  const subs = low ? 2 : 1;
  // Stopień z miejsca (rank) w grupie g przy prawdziwym OVR v; progi kluczowego i bramkarza z prawdziwego OVR
  const placeOf = (g, v, rank, list) => {
    if (g === 'GK') {
      if (rank === 1) return { idx: v >= level + S.keyMargin ? 0 : 1, place: 'xi' };
      if (rank === 2 && (low || list[0] - v <= S.gkGap + 1e-9)) return { idx: 2, place: 'bench' }; // drugi bramkarz blisko pierwszego
      if (rank === 2) return { idx: 3, place: 'out' };
      return { idx: 3, place: 'out' };
    }
    if (rank <= KS[g] && v >= level + S.keyMargin) return { idx: 0, place: 'xi' };
    if (rank <= SL[g]) return { idx: 1, place: 'xi' };
    if (rank <= SL[g] + subs) return { idx: 2, place: 'bench' };
    return { idx: 3, place: 'out' };
  };
  let best = null;
  for (const [g, v] of Object.entries(groupValues(p))) {
    const list = byGroup[g] ?? [];
    const eff = v + self; // samoocena: tylko do miejsca w rankingu
    const rank = 1 + list.filter((x) => x > eff).length;
    const own = placeOf(g, v, rank, list);
    const real = placeOf(g, v, 1 + list.filter((x) => x > v).length, list); // miejsce bez samooceny (limit ego)
    if (!best || own.idx < best.idx || (own.idx === best.idx && g === roleGroupOf(p.pos))) best = { idx: own.idx, group: g, rank, eff, place: real.place, realIdx: real.idx };
  }
  let idx = best.idx;
  const inXI = idx <= 1;
  // Ego 15+: +1 stopień od prawdziwego miejsca, gdy samoocena nie dała więcej; z ławki najwyżej podstawowy; spoza kadry
  // bez dodatkowego stopnia (zostaje miejsce z samooceną). Rola nie maleje, gdy ego rośnie (min z samooceną).
  if (ego >= S.egoBump && best.place !== 'out') idx = Math.min(idx, Math.max(best.realIdx - 1, best.place === 'bench' ? 1 : 0));
  // Weteran 33+: -1 stopień, z pierwszej 11 nie niżej niż rotacja
  if (age >= S.vetAge) idx = Math.min(idx + 1, inXI ? 2 : 3);
  // Wolny bez klubu: po 90 dniach -1, po 180 dniach -2
  const fd = freeDaysOf(p, date);
  if (fd >= S.freeDays[1]) idx = Math.min(3, idx + 2);
  else if (fd >= S.freeDays[0]) idx = Math.min(3, idx + 1);
  // Przedłużenie: nie niżej niż faktyczna rola (udział minut), jeśli nikt lepszy nie przyszedł w ostatnim roku
  if (kind === 'renew') {
    const share = opts.minutesShare ?? seasonShareOf(game, p, clubId);
    const R = S.renew;
    const floor = share == null ? 3 : share >= R.starter ? 1 : share >= R.rotation ? 2 : 3;
    if (floor < idx) {
      const g = roleGroupOf(p.pos);
      const newcomer = others.some((x) => roleGroupOf(x.pos) === g && (x.ovr ?? 10) > ovr && x.lastMove
        && daysBetween(x.lastMove, date) <= R.newcomerDays && (!p.lastMove || x.lastMove > p.lastMove));
      if (!newcomer) idx = floor;
    }
  }
  let role = LADDER[idx];
  if (age <= S.youngAge && idx >= 2) role = 'perspektywiczny';
  return { role, idx, group: best.group, rank: best.rank, level: Math.round(level * 100) / 100, eff: Math.round(best.eff * 100) / 100, place: best.place };
}

/** Rola dla rozmów z klubem gracza (string) albo null: inny klub, wyłącznik, za mała kadra (wtedy dawne expectedRole). */
export function userRole(game, p, clubId, opts = {}) {
  if (!SQUAD_ROLE.on || !game || !clubId || clubId !== game.clubId) return null;
  return squadRole(game, p, { ...opts, clubId })?.role ?? null;
}

/**
 * Rola do porównań ofert (bramka „czy chce rozmawiać”, propozycje, prekontrakty, zostać czy odejść) albo null (dawny
 * wzór): ten sam wzór dla klubu gracza i klubów AI (kadra klubu po dołączeniu zawodnika). Rozmowy AI (aiNegotiate)
 * nadal bez roli z kadry. compareAll: false: tylko klub gracza.
 */
export function compareRole(game, p, clubId, opts = {}) {
  if (!SQUAD_ROLE.on || !game || !clubId) return null;
  if (clubId !== game.clubId && !SQUAD_ROLE.compareAll) return null;
  if (!game.world?.clubs?.[clubId]) return null;
  return squadRole(game, p, { ...opts, clubId })?.role ?? null;
}

/** Uraza po zgodzie na rolę o 2 stopnie niższą (kontrakt.roleGrudge): aktywna w dniu date. */
export const grudgeActive = (p, date) => !!(p?.contract?.roleGrudge && date && date < p.contract.roleGrudge.until);

/**
 * Miesięczne rozliczenie urazy (1. dnia miesiąca, moveWish.js): udział minut w meczach klubu od poprzedniego
 * rozliczenia; 2 miesiące z rzędu z 50 %+ minut albo koniec 12 miesięcy: uraza znika. Mutuje kontrakt.
 */
export function grudgeMonth(p, clubGamesN, date) {
  const g = p?.contract?.roleGrudge;
  if (!g) return;
  if (!grudgeActive(p, date)) { const { roleGrudge, ...c } = p.contract; p.contract = c; return; }
  const min = p.season?.min ?? 0;
  const seen = g.seen ?? { min, g: clubGamesN };
  const dMin = min >= seen.min ? min - seen.min : min;
  const dG = clubGamesN >= seen.g ? clubGamesN - seen.g : clubGamesN;
  const ng = { ...g, seen: { min, g: clubGamesN } };
  if (g.seen && dG > 0) ng.ok = dMin / (dG * 90) >= SQUAD_ROLE.grudge.okShare ? (g.ok ?? 0) + 1 : 0;
  if ((ng.ok ?? 0) >= SQUAD_ROLE.grudge.okMonths) { const { roleGrudge, ...c } = p.contract; p.contract = c; return; }
  p.contract = { ...p.contract, roleGrudge: ng };
}

/** Kontekst rozmów (ctx openNegotiation/aiNegotiate) z rolą z kadry klubu gracza albo {} (dawne expectedRole). */
export function userRoleCtx(game, p, opts = {}) {
  const role = userRole(game, p, game?.clubId, opts);
  return role ? { expectedRole: role, squadRole: true } : {};
}

/** Kara za ofertę roli niższej o gap stopni (interpolacja tabeli SQUAD_ROLE.pen, część żądanej pensji). */
export function rolePenalty(gap) {
  const P = SQUAD_ROLE.pen;
  if (gap <= 0) return 0;
  const i = Math.min(Math.floor(gap), P.length - 2);
  return P[i] + (P[i + 1] - P[i]) * Math.min(1, gap - i);
}
