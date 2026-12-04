// Menu kontekstowe zawodnika (prawy przycisk, przytrzymanie palcem, klawisz menu albo Shift+F10).
// Zestaw opcji zależy od widoku i od tego, czyj to zawodnik. Czyste funkcje bez DOM (tests/contextMenu.test.mjs).
// Opcje nie mają własnej logiki gry: run.steps to lista akcji { act, ...dataset }, które app.js wykonuje
// tak samo jak kliknięcia przycisków z data-act (np. tf-renew, tt-talk, tr-focus, tbench, tmove).
//
// Model menu: { title, pos, meta, note, items }. Pozycja: { label, hint?, disabled?: powód, danger?, primary?,
// checked? (opcja wyboru), run?: { steps, focus?: selektor po akcji, toast?: true (komunikat akcji) | tekst },
// items?: podmenu } albo { sep: true } albo { heading: tekst }.
import { canPromote } from '../career/academy.js';
import { ATTRS, ATTR_GROUPS } from '../data/attributes.js';
import { formationById } from '../data/formations.js';
import { clubById } from '../data/clubs_pl.js';
import { DOMESTIC } from '../config/calendar2026.js';
import { proficiency, POSITIONS } from '../engine/positions.js';
import { GROUP, isAvailable } from '../career/squad.js';
import { RENEW_WINDOW_MONTHS, oldRenewBlock } from '../career/negotiation.js';
import { canSign, KEEP_MAX } from '../career/squadLimit.js';
import { limitStatus } from '../career/squadLimitSystem.js';
import { askingPrice, notForSale, playerWillingness, inWindow, releaseCost, fmtZl } from '../career/transfers.js';
import { isPoolContracted, poolClubLabel } from '../career/foreignPool.js';
import { agreementOf, userOffer, offerStatus, inquiryOf, talksBroken, clauseAmount } from '../career/clubOffers.js'; // oferty klub-klub
import { lateFree, joinDateFor, joinStatusText } from '../career/lateJoins.js'; // wolni zawodnicy poza oknem
import { scoutHidden } from '../career/scoutOps.js'; // kandydat skauta: bez OVR (ocenę zna skaut)
import { PLAYER_TALKS, talkBlockedText, talkSuggestions } from '../career/teamTalks.js';
import { PROGRAMS, MODES } from '../training/config.js';
import { locKey, playerAt, resolveMove, resolveTap, sameLoc } from './tacticsMoves.js';
import { monthsLeft, compareText } from './transfersView.js';
import { fmtDate } from './dom.js';
import { canWish, has as wishHas } from '../career/wishlist.js'; // lista życzeń gracza
import { rzMenuItems, rzCtx } from './reservesView.js'; // rezerwy: delegowanie i powołania (docs/rezerwy.md)
import { piSummary } from './playerInstrView.js'; // instrukcje indywidualne (docs/instrukcje-indywidualne.md)
import { arrowsFor, arrowLabel, arrowOf } from '../data/playerInstructions.js'; // strzałki ruchu (docs/strzalki-ruchu.md)
import { observeMenuInfo } from '../career/observerReport.js'; // raport obserwatora (docs/raport-obserwatora.md)
import { isUnemployed, userClubId } from '../core/gameLoop.js'; // trener bez klubu: tylko podgląd (docs/kariera-trenera.md)
import { hasAssistant, NO_ASSISTANT } from '../career/staffMarket.js'; // bez asystenta jego opcje są wyłączone

// 'club': widok innego klubu i profil zawodnika innej drużyny (także w Rozgrywkach i Poczcie)
export const MENU_VIEWS = ['squad', 'profile', 'tactics', 'talks', 'transfers', 'training', 'dashboard', 'club'];
const ROLES = [['captain', 'Kapitan'], ['penalty', 'Rzuty karne'], ['freeKick', 'Rzuty wolne'], ['corner', 'Rzuty rożne']];

// ------------------------------------------------------------ Budowanie pozycji
const SEP = { sep: true };
function item(label, run, { hint = null, disabled = null, danger = false, primary = false, checked } = {}) {
  return { label, hint, disabled: disabled || null, danger, primary, ...(checked === undefined ? {} : { checked }), run };
}
/**
 * Pozycje podmenu „Ruch w ataku (strzałka)” (czysta funkcja, wspólna dla Składu i okna meczu): kierunki dozwolone na miejscu
 * zawodnika i „Bez ruchu” (d = ''), zaznaczony obecny. Zwraca { items: [{ d, label, checked }], hint }.
 */
export function arrowMenuItems({ dirs, cur = null, pos = '' }) {
  return {
    items: [...dirs, ''].map((d) => ({ d, label: d ? arrowLabel(d) : 'Bez ruchu', checked: (cur ?? '') === d })),
    hint: cur ? `Teraz: ${arrowLabel(cur).toLowerCase()}` : `${pos}: kierunek na boisku`,
  };
}
/** Ruch w ataku (strzałka) zawodnika z pierwszego składu: kierunki dozwolone na jego miejscu i „Bez ruchu”. */
function arrowMenu(p, L) {
  const i = L?.tactics?.xi?.indexOf(p.id) ?? -1;
  const slot = i >= 0 ? formationById(L.tactics.formation).slots[i] : null;
  const pos = slot?.pos ?? null;
  const dirs = pos ? arrowsFor(pos, slot.x) : []; // przy linii bocznej bez ruchu na zewnątrz
  if (!dirs.length) return null;
  const cur = arrowOf(L.tactics.playerInstr?.[p.id]);
  const last = p.name.split(' ').slice(-1)[0];
  const m = arrowMenuItems({ dirs, cur, pos });
  return sub('Ruch w ataku (strzałka)', m.items.map(({ d, label, checked }) => item(label, { steps: [{ act: 'tarrow-set', id: p.id, d }], toast: `${last}: ${d ? `ruch ${label.toLowerCase()}` : 'bez ruchu'}.` }, { checked })), { hint: m.hint });
}
function sub(label, list, { hint = null, disabled = null } = {}) {
  const items = tidy(list);
  return { label, hint, disabled: disabled || (items.length ? null : 'Brak opcji'), items };
}
/** Usuwa puste pozycje i zbędne separatory (na początku, na końcu, podwójne). */
function tidy(list) {
  const out = [];
  for (const x of list.filter(Boolean)) {
    if (x.sep && (!out.length || out[out.length - 1].sep)) continue;
    out.push(x);
  }
  while (out.length && out[out.length - 1].sep) out.pop();
  return out;
}

const q = (v) => String(v).replace(/["\\]/g, '\\$&');
const shortName = (p) => p.last ?? p.name;

// ------------------------------------------------------------ Nawigacja (sekwencje istniejących akcji)
export const NAV = {
  profile: (id) => ({ steps: [{ act: 'tab', tab: 'kadra' }, { act: 'tsub', s: 'players' }, { act: 'player', id }], focus: '[data-act="squadback"]' }),
  // Profil przewinięty do statystyk (src/ui/playerStatsView.js, nagłówek #pst-h)
  stats: (id) => ({ steps: [{ act: 'tab', tab: 'kadra' }, { act: 'tsub', s: 'players' }, { act: 'player', id }], focus: '#pst-h' }),
  lineup: (loc) => ({ steps: [{ act: 'tab', tab: 'kadra' }, { act: 'tsub', s: 'tactics' }, { act: 'tpick', loc }], focus: `[data-act="tpick"][data-loc="${q(loc)}"]` }),
  training: (id) => ({ steps: [{ act: 'tab', tab: 'trening' }, { act: 'tr-tab', tab: 'zawodnicy' }, { act: 'tr-player', id }], focus: '[data-act="tr-pback"]' }),
  report: () => ({ steps: [{ act: 'tab', tab: 'trening' }, { act: 'tr-tab', tab: 'rozwoj' }], focus: '[data-act="tr-tab"][data-tab="rozwoj"]' }),
  card: (id, own) => ({ steps: [{ act: 'tab', tab: 'transfery', sub: own ? 'kontrakty' : 'rynek' }, { act: 'tf-open', id }], focus: '[data-act="tf-close"]' }),
  // Raport asystenta o zawodniku (src/ui/assistantReportView.js): otwiera się w bieżącej zakładce, „Wróć” wraca na ekran
  assistant: (id) => ({ steps: [{ act: 'arep', id }], focus: '[data-act="arepback"]' }),
  // Karta zawodnika w okienku (ta sama co po kliknięciu nazwiska w Transferach), bez zmiany ekranu
  pcard: (id) => ({ steps: [{ act: 'pcard', id }], focus: 'dialog.tf-pcard' }),
};
const withSteps = (nav, extra, more = {}) => ({ ...nav, steps: [...nav.steps, ...extra], ...more });

// ------------------------------------------------------------ Stan zawodnika
function offText(p) {
  if (p.injuryDays > 0) return `Kontuzja, ${p.injuryDays} ${p.injuryDays === 1 ? 'dzień' : 'dni'}`;
  if (p.suspended > 0) return 'Zawieszony';
  if (p.callUp) return 'Zgrupowanie reprezentacji';
  if (p.loanBlock) return 'Mecz z klubem macierzystym: zakaz gry w umowie wypożyczenia';
  return isAvailable(p) ? null : 'Niedostępny';
}

function locOf(t, pid) {
  const i = t.xi.indexOf(pid);
  if (i >= 0) return { zone: 'xi', idx: i };
  const j = t.bench.indexOf(pid);
  if (j >= 0) return { zone: 'bench', idx: j };
  return { zone: 'out', id: pid };
}

function closedWindowText(date) {
  const next = DOMESTIC.transferWindows.filter((w) => w.from > date).sort((a, b) => a.from.localeCompare(b.from))[0];
  return next ? `Okno transferowe zamknięte, otwarcie ${fmtDate(next.from)}` : 'Okno transferowe zamknięte';
}

function renewFrom(until) {
  const [y, m] = until.split('-').map(Number);
  const k = y * 12 + (m - 1) - RENEW_WINDOW_MONTHS;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}-01`;
}

// ------------------------------------------------------------ Skład i taktyka
/** Opcje składu meczowego. L: { tactics, byId, benchSize }. inTactics: menu otwarte na ekranie składu. */
function lineupItems(p, L, { inTactics = false, ui = {} } = {}) {
  const t = L.tactics;
  const lp = L.byId.get(p.id);
  if (!t || !lp) return [];
  const ctx = { byId: L.byId, benchSize: L.benchSize };
  const f = formationById(t.formation);
  const src = locOf(t, p.id);
  const off = offText(lp);
  const toast = !inTactics;
  const name = (id) => { const x = L.byId.get(id); return x ? shortName(x) : 'zawodnik'; };
  const slotName = (i) => `${f.slots[i].pos}${f.slots[i].side ? ` ${f.slots[i].side}` : ''}`;
  const move = (dst, label, hint) => {
    const r = resolveMove(t, src, dst, ctx);
    return item(label, { steps: [{ act: 'tmove', src: locKey(src), dst: locKey(dst) }], toast }, { hint, disabled: r.ok ? null : (r.reason || 'Ten ruch nic nie zmienia') });
  };
  // Bramkarz tylko na bramkę, zawodnik z pola tylko na miejsca w polu
  const slots = (skip) => f.slots.map((s, i) => ({ i, prof: proficiency(lp, s.pos, s.side) }))
    .filter((x) => x.i !== skip && (f.slots[x.i].pos === 'BR') === (lp.pos === 'BR'))
    .sort((a, b) => b.prof - a.prof || a.i - b.i)
    .map(({ i, prof }) => move({ zone: 'xi', idx: i }, `${slotName(i)}: ${t.xi[i] ? name(t.xi[i]) : 'wolne miejsce'}`, `${prof}% na tej pozycji`));
  const benchList = (hintFor) => t.bench.map((id, j) => {
    const b = L.byId.get(id);
    return b ? move({ zone: 'bench', idx: j }, `${b.name} (${b.pos})`, hintFor(b)) : null;
  }).filter(Boolean);

  const out = [];
  if (src.zone === 'xi') {
    const s = f.slots[src.idx];
    out.push(sub('Przesuń na inną pozycję', slots(src.idx), { hint: `Teraz: ${slotName(src.idx)}, zamiana miejscami` }));
    out.push(sub('Zamień z rezerwowym', benchList((b) => `${offText(b) ?? `${proficiency(b, s.pos, s.side)}% na pozycji ${slotName(src.idx)}`}`), { disabled: t.bench.length ? null : 'Ławka jest pusta' }));
  } else {
    out.push(sub('Do pierwszego składu', slots(-1), { disabled: off, hint: 'Wybierz pozycję' }));
    if (src.zone === 'bench') out.push(item('Poza kadrę meczową', { steps: [{ act: 'tunbench', id: p.id }], toast }));
    else if (t.bench.length < L.benchSize) out.push(item('Na ławkę rezerwowych', { steps: [{ act: 'tbench', id: p.id }], toast }, { disabled: off, hint: off ? null : `Ławka: ${t.bench.length} z ${L.benchSize}` }));
    else out.push(sub('Na ławkę zamiast…', benchList((b) => (offText(b) ?? `OVR ${Math.round(b.ovr)}`)), { disabled: off, hint: `Ławka pełna (${L.benchSize} z ${L.benchSize})` }));
  }

  if (inTactics) {
    const sel = ui.tSel ?? null;
    const loc = locKey(src);
    if (sel && sameLoc(sel, src)) out.push(item('Anuluj wybór', { steps: [{ act: 'tcancel' }] }));
    else if (sel) {
      const r = resolveTap(t, sel, src, ctx);
      const selId = playerAt(t, sel);
      const label = selId ? `Zamień z: ${name(selId)}` : `Wstaw na wybrane miejsce (${sel.zone === 'xi' ? slotName(sel.idx) : 'ławka'})`;
      out.push(item(label, { steps: [{ act: 'tpick', loc }] }, { primary: true, disabled: r.ok ? null : (r.reason || 'Ten ruch nic nie zmienia') }));
    } else out.push(item('Zamień z…', { steps: [{ act: 'tpick', loc }] }, { primary: true, hint: 'Potem wskaż drugiego zawodnika albo miejsce' }));

    const roles = ROLES.map(([r, l]) => item(l, { steps: [{ act: 'trole', role: r, id: p.id }], toast: `${p.name}: ${l.toLowerCase()}.` }, {
      checked: t[r] === p.id, hint: t[r] && t[r] !== p.id ? `Teraz: ${name(t[r])}` : null,
    }));
    out.push(sub('Kapitan i stałe fragmenty', roles, { disabled: src.zone === 'xi' ? null : 'Tylko zawodnik z pierwszego składu' }));
  }
  return out;
}

// ------------------------------------------------------------ Rozmowy
function talkMenu(game, p, label = 'Rozmowa indywidualna') {
  const blocked = talkBlockedText(game, p.id);
  const why = new Map();
  if (hasAssistant(game)) for (const [k, text] of talkSuggestions(game).find((x) => x.p.id === p.id)?.reasons ?? []) if (!why.has(k)) why.set(k, text);
  const items = Object.entries(PLAYER_TALKS).map(([k, t]) => item(t.label, { steps: [{ act: 'tt-talk', id: p.id, kind: k }], toast: true }, {
    hint: why.has(k) ? `Sugestia asystenta: ${why.get(k).toLowerCase()}` : null,
  }));
  return sub(label, items, {
    disabled: blocked,
    hint: blocked ? null : 'Z każdym zawodnikiem raz w tygodniu',
  });
}

// ------------------------------------------------------------ Trening indywidualny
function focusItems(p) {
  const t = p.training;
  const gk = p.pos === 'BR';
  const who = shortName(p);
  const groups = Object.entries(ATTR_GROUPS).filter(([k]) => gk || k !== 'gk');
  return [...groups, ['', 'Bez akcentu']].map(([k, v]) => item(v, { steps: [{ act: 'tr-focus', id: p.id, v: k }], toast: `${who}: ${k ? `akcent ${v.toLowerCase()}` : 'bez akcentu'}.` }, { checked: (t.focus ?? '') === k }));
}

function modeItems(p) {
  const who = shortName(p);
  return Object.entries(MODES).map(([k, m]) => item(m.name, { steps: [{ act: 'tr-mode', id: p.id, v: k }], toast: `${who}: ${m.name.toLowerCase()}.` }, { checked: (p.training.mode ?? 'normal') === k }));
}

function posItems(p) {
  const t = p.training;
  const who = shortName(p);
  const list = POSITIONS.filter((x) => x !== 'BR' && x !== p.pos).map((x) => {
    const prof = Math.round(proficiency(p, x));
    return item(x, { steps: [{ act: 'tr-pos', id: p.id, v: x }], toast: `${who}: nauka pozycji ${x}.` }, { checked: t.pos === x, hint: `Teraz ${prof}%`, disabled: prof >= 90 ? `Gra tu już na ${prof}%` : null });
  });
  return [...list, item('Bez nauki', { steps: [{ act: 'tr-pos', id: p.id, v: '' }], toast: `${who}: bez nauki pozycji.` }, { checked: !t.pos })];
}

function progItems(p) {
  const t = p.training;
  const who = shortName(p);
  return [
    ...Object.entries(PROGRAMS).filter(([, v]) => !v.maxAge || p.age <= v.maxAge)
      .map(([k, v]) => item(v.name, { steps: [{ act: 'tr-prog', id: p.id, v: k }], toast: `${who}: ${v.name.toLowerCase()}.` }, { checked: t.prog === k })),
    item('Bez programu', { steps: [{ act: 'tr-prog', id: p.id, v: '' }], toast: `${who}: bez programu.` }, { checked: !t.prog }),
  ];
}

/** Opcje treningu indywidualnego. inEditor: otwarty edytor tego zawodnika (bez „Ustawienia treningu”). */
function trainingItems(p, { inEditor = false } = {}) {
  if (!p.training) return [item('Trening indywidualny', null, { disabled: 'Brak danych treningu' })];
  const t = p.training;
  const cur = t.focus ? (ATTR_GROUPS[t.focus] ?? ATTRS[t.focus]?.name ?? t.focus) : null;
  return [
    sub('Akcent indywidualny', focusItems(p), { hint: cur ? `Teraz: ${cur}` : 'Teraz: brak' }),
    sub('Obciążenie', modeItems(p), { hint: `Teraz: ${(MODES[t.mode ?? 'normal'] ?? MODES.normal).name.toLowerCase()}` }),
    p.pos === 'BR' ? item('Nauka pozycji', null, { disabled: 'Bramkarz nie uczy się gry w polu' })
      : sub('Nauka pozycji', posItems(p), { hint: t.pos ? `Teraz: ${t.pos}` : 'Teraz: brak' }),
    sub('Program', progItems(p), { hint: t.prog ? `Teraz: ${PROGRAMS[t.prog]?.name ?? t.prog}` : null }),
    inEditor ? null : item('Ustawienia treningu', NAV.training(p.id), { hint: 'Akcent na atrybut, ACWR, historia OVR' }),
  ].filter(Boolean);
}

// ------------------------------------------------------------ Kontrakt
function contractItems(game, p, { view, ui = {} } = {}) {
  const loanFrom = p.loan ? `Wypożyczony z ${clubById(p.loan.from)?.name ?? 'innego klubu'}` : null;
  const items = [];
  const until = p.contract?.until;
  const ml = monthsLeft(game, p);
  const renewSteps = { steps: [{ act: 'tab', tab: 'transfery', sub: 'kontrakty' }, { act: 'tf-renew', id: p.id }] };
  items.push(item('Przedłuż kontrakt', renewSteps, {
    hint: until ? `Kontrakt do ${fmtDate(until)}` : null,
    disabled: loanFrom ?? (until && ml > RENEW_WINDOW_MONTHS ? `Rozmowy możliwe od ${fmtDate(renewFrom(until))}` : oldRenewBlock(p, game.date)?.text ?? null),
  }));
  const listed = game.market?.userListed?.[p.id];
  const cardOpen = view === 'transfers' && ui.tfPlayer === p.id;
  if (listed) items.push(item('Zdejmij z listy transferowej', { steps: [{ act: 'tf-unlist', id: p.id }], toast: !cardOpen }, { hint: `Na liście za ${fmtZl(listed)}` }));
  else {
    const price = Math.round((p.value ?? 0) * 1.2 / 10000) * 10000;
    items.push(item('Wystaw na listę transferową', { steps: [{ act: 'tf-list-own', id: p.id, price }], toast: !cardOpen }, { hint: loanFrom ? null : `Za ${fmtZl(price)}, cenę zmienisz w karcie`, disabled: loanFrom }));
  }
  const L = limitStatus(game);
  if (L.case) {
    const kept = L.case.keep.includes(p.id);
    const target = L.targets.some((x) => x.id === p.id);
    if (kept || target) {
      items.push(item(kept ? 'Zdejmij osłonę przed zarządem' : 'Osłoń przed decyzją zarządu', { steps: [{ act: 'tf-keep', id: p.id }], toast: true }, {
        hint: `Osłonięci: ${L.case.keep.length} z ${KEEP_MAX}, kadra ${L.counted}/${L.soft}`,
        disabled: !kept && L.case.keep.length >= KEEP_MAX ? `Osłonięci już ${KEEP_MAX} z ${KEEP_MAX}` : null,
      }));
    }
  }
  items.push(item('Rozwiąż kontrakt…', withSteps(NAV.card(p.id, true), [{ act: 'tf-release', id: p.id }], { focus: '[data-act="tf-release-ok"]' }), {
    danger: true, disabled: loanFrom, hint: loanFrom ? null : `Koszt ok. ${fmtZl(releaseCost(game, p))}, potwierdzisz w karcie`,
  }));
  return items;
}

// ------------------------------------------------------------ Trener bez klubu: tylko podgląd
/** Powód wyłączenia akcji, które wymagają klubu (oferta, rozmowy, wypożyczenie, obserwacja). */
export const NO_CLUB_TEXT = 'Bez klubu: najpierw znajdź pracę (Trener, Rynek pracy)';
function joblessItems(game, p) {
  const items = [item('Profil i statystyki', { steps: [{ act: 'extplayer', id: p.id }], focus: '[data-act="extback"]' }, { primary: true, hint: 'Atrybuty, mecze, gole, oceny, historia klubowa' })];
  if (canWish(game, p)) {
    const on = wishHas(game, p.id);
    items.push(item(on ? 'Usuń z listy życzeń' : 'Do listy życzeń', { steps: [{ act: 'tf-wl', id: p.id }], toast: on ? `${p.name} usunięty z listy życzeń.` : `${p.name} dodany do listy życzeń.` }, { hint: 'Trener, Lista życzeń' }));
  }
  const info = observeMenuInfo(game, p);
  if (info?.last) items.push(item('Pokaż raport', { steps: [{ act: 'obs-open', id: p.id }], focus: '[data-act="obs-back"]' }, { hint: `Raport z ${fmtDate(info.last.date)}${info.stale ? ', nieaktualny' : ''}` }));
  items.push(SEP);
  const free = !p.clubId && !isPoolContracted(p);
  items.push(item(free ? 'Rozmawiaj o kontrakcie' : 'Złóż ofertę…', null, { disabled: NO_CLUB_TEXT }));
  if (!free) items.push(item('Wypożycz…', null, { disabled: NO_CLUB_TEXT }));
  items.push(item('Raport obserwatora…', null, { disabled: 'Bez klubu nie masz obserwatorów' }));
  return items;
}

// ------------------------------------------------------------ Zawodnik innego klubu (rynek)
function otherItems(game, p, { view, ui = {} } = {}) {
  const cardOpen = view === 'transfers' && ui.tfPlayer === p.id;
  const card = NAV.card(p.id, false);
  const items = [];
  if (!cardOpen) items.push(item('Karta zawodnika', card, { primary: true, hint: 'Cena, kontrakt, nastawienie' }));
  items.push(item('Profil i statystyki', { steps: [{ act: 'extplayer', id: p.id }], focus: '[data-act="extback"]' }, { hint: 'Atrybuty, mecze, gole, oceny, historia klubowa' }));
  if (canWish(game, p)) {
    const on = wishHas(game, p.id);
    items.push(item(on ? 'Usuń z listy życzeń' : 'Do listy życzeń', { steps: [{ act: 'tf-wl', id: p.id }], toast: on ? `${p.name} usunięty z listy życzeń.` : `${p.name} dodany do listy życzeń.` }, { hint: 'Transfery, Rynek, Lista życzeń' }));
  }
  items.push(...observeItems(game, p));
  const cap = canSign(game);
  const capTxt = cap.ok ? null : `Limit kadry ${cap.count.counted}/${cap.count.hard}`;
  const refuse = playerWillingness(game, p).verdict === 'odmowa' ? 'Nie chce przejść do twojego klubu' : null;
  const winTxt = inWindow(game.date) ? null : closedWindowText(game.date);
  const abroad = isPoolContracted(p); // kontrakt w klubie zagranicznym (src/career/foreignPool.js)
  if (!p.clubId && !abroad) {
    const late = lateFree(game, p) ? `, dołączy ${fmtDate(joinDateFor(game.date))} (otwarcie okna)` : ''; // wolny po zamknięciu okna (lateJoins.js)
    items.push(item('Rozmawiaj o kontrakcie', withSteps(card, [{ act: 'tf-negotiate', id: p.id }], { focus: null }), {
      hint: `Wolny zawodnik, oczekuje ok. ${fmtZl(p.askWage ?? 0)} tygodniowo${late}`, disabled: joinStatusText(game, p) ?? capTxt ?? refuse,
    }));
    return items;
  }
  const talk = game.market?.talks?.[p.id];
  const nfs = notForSale(game, p) && !clauseAmount(p.contract);
  if (abroad) { // klub zagraniczny: odpowiedź od razu, tylko w oknie (foreignPool.js)
    if (talk?.accepted) items.push(item('Rozmawiaj z zawodnikiem', withSteps(card, [{ act: 'tf-negotiate', id: p.id }], { focus: null }), { hint: `Klub przyjął ofertę ${fmtZl(talk.accepted)}`, disabled: winTxt ?? capTxt ?? refuse }));
    else items.push(item('Złóż ofertę…', { ...card, focus: '#tfFee' }, { hint: `Cena klubu ok. ${fmtZl(askingPrice(game, p))}`, disabled: winTxt ?? capTxt ?? refuse }));
    return items;
  }
  // Polski klub: oferta klub-klub w każdej chwili (zapytanie o cenę, pakiet, namysł klubu; clubOffers.js)
  const ag = agreementOf(game, p.id);
  const rec = userOffer(game, p.id);
  if (ag) {
    items.push(item('Rozmawiaj z zawodnikiem', withSteps(card, [{ act: 'tf-negotiate', id: p.id }], { focus: null }), {
      hint: `Porozumienie klubów do ${fmtDate(ag.talkUntil)}`, disabled: refuse,
    }));
  } else {
    const st = rec && rec.seller === p.clubId ? offerStatus(game, rec) : null;
    items.push(item('Złóż ofertę…', { ...card, focus: '#tfFee, [data-act="tf-inquire"], [data-act="tf-co-accept"]' }, {
      hint: st && ['thinking', 'counter', 'broken'].includes(st.k) ? st.text : nfs ? 'Klub raczej go nie sprzeda (ważny zawodnik): zapytaj o cenę' : inquiryOf(game, p.id) ? 'Odpowiedź klubu w karcie, także poza oknem' : 'Zapytaj o cenę, potem oferta (także poza oknem)',
      disabled: talksBroken(game, p.id) ? 'Rozmowy wstrzymane' : refuse ?? (winTxt ? null : capTxt), // poza oknem oferta na najbliższe okno albo od następnego sezonu
    }));
  }
  const loanable = game.market?.listed?.[p.id]?.kind === 'loan' || (p.age <= 21 && !nfs);
  items.push(item('Wypożycz…', { ...card, focus: '#tfShare' }, {
    hint: loanable ? 'Do końca sezonu, część pensji' : null,
    disabled: loanable ? (winTxt ?? capTxt ?? refuse) : 'Klub go nie wypożycza (tylko do 21 lat albo z listy)',
  }));
  return items;
}

/** Raport obserwatora: zlecenie, stan w toku, ostatni raport i nowa obserwacja (src/career/observerReport.js). */
function observeItems(game, p) {
  if (!userClubId(game)) return [];
  const info = observeMenuInfo(game, p);
  if (info.nobody && !info.order) return [info.last ? item('Pokaż raport', { steps: [{ act: 'obs-open', id: p.id }], focus: '[data-act="obs-back"]' }, { hint: `Raport z ${fmtDate(info.last.date)}` }) : null, item('Raport obserwatora…', null, { disabled: 'Brak skauta i asystenta w sztabie' })].filter(Boolean);
  const order = { steps: [{ act: 'obs-order', id: p.id }], focus: '[data-act="obs-back"]' };
  const show = info.last ? item('Pokaż raport', { steps: [{ act: 'obs-open', id: p.id }], focus: '[data-act="obs-back"]' }, { hint: `Raport z ${fmtDate(info.last.date)}${info.stale ? ', nieaktualny' : ''}` }) : null;
  if (info.order) return [item('Raport obserwatora…', order, { hint: `Obserwacja: ${info.statusText}` }), show].filter(Boolean);
  if (show) return [show, item('Nowa obserwacja…', order, { hint: info.hint })];
  return [item('Raport obserwatora…', order, { hint: info.hint })];
}

// ------------------------------------------------------------ Nagłówek
function header(game, p, own, L) {
  const club = p.clubId ? clubById(p.clubId)?.name : p.abroad ? poolClubLabel(p) : null; // także sprzedany za granicę
  const meta = [`${p.age} lat`, scoutHidden(game, p) ? 'ocenę zna skaut' : `OVR ${Math.round(p.ovr)}`, own ? null : (club ?? 'wolny zawodnik')].filter(Boolean).join(', ');
  let note = null;
  if (own) {
    const lp = L?.byId?.get(p.id) ?? p;
    const off = offText(lp);
    const t = L?.tactics;
    const where = t && L.byId?.has(p.id) ? (() => {
      const loc = locOf(t, p.id);
      if (loc.zone === 'xi') { const s = formationById(t.formation).slots[loc.idx]; return `Pierwszy skład (${s.pos}${s.side ? ` ${s.side}` : ''})`; }
      return loc.zone === 'bench' ? 'Ławka rezerwowych' : 'Poza kadrą meczową';
    })() : null;
    const listed = game.market?.userListed?.[p.id];
    note = [off, where, listed ? `na liście za ${fmtZl(listed)}` : null, p.loan ? 'wypożyczony do klubu' : null].filter(Boolean).join(', ') || null;
  } else note = compareText(game, p);
  return { title: p.name, pos: p.pos, group: GROUP[p.pos] ?? 'MID', meta, note };
}

// ------------------------------------------------------------ Wejście
/**
 * Menu zawodnika pid w widoku view.
 * opts: { view, ui: stan ekranu (tSel, tfPlayer, trPlayer, trTab...), why: powód z wiersza pulpitu
 * ('inj' | 'susp' | 'call' | 'contract' | 'move'), lineup: { tactics, byId, benchSize } }.
 * Zwraca { title, pos, meta, note, items } albo null (nieznany zawodnik lub widok).
 */
export function playerMenu(game, pid, { view, ui = {}, why = null, lineup = null } = {}) {
  const p = game?.world?.players?.[pid];
  if (!p || !MENU_VIEWS.includes(view)) return null;
  const own = p.clubId === userClubId(game); // trener bez klubu: zawodnicy ostatniego klubu jak każdy inny (podgląd)
  const L = lineup?.tactics && lineup?.byId ? lineup : null;
  const head = header(game, p, own, L);
  if (isUnemployed(game)) return { ...head, note: 'Tylko podgląd: jesteś bez klubu', items: tidy(joblessItems(game, p)) };
  // Zawodnik rezerw klubu gracza: powołanie, przeniesienie na stałe, profil (bez rynku: to nie obcy klub)
  const rz = rzCtx(game);
  if (!own && rz.ok && p.clubId === rz.R.id) {
    const ext = item('Profil i statystyki', { steps: [{ act: 'extplayer', id: p.id }], focus: '[data-act="extback"]' }, { hint: 'Atrybuty, mecze, gole, oceny' });
    const lp = view === 'tactics' && L?.byId?.get(p.id) ? lineupItems(p, L, { inTactics: true, ui }) : [];
    return { ...head, note: rz.R.name, items: tidy([...lp, lp.length ? SEP : null, ...rzMenuItems(game, p, item), SEP, ext]) };
  }
  if (!own) return { ...head, items: tidy(otherItems(game, p, { view, ui })) };

  const academy = !!game.world.clubs?.[game.clubId]?.academy?.includes(p.id);
  // Trening i Pulpit: profil w okienku (atrybuty, pozycje, statystyki, kontrakt), trener zostaje na swoim ekranie
  const profile = ['training', 'dashboard'].includes(view)
    ? item('Profil zawodnika', NAV.pcard(p.id), { hint: 'Atrybuty, pozycje, statystyki, kontrakt w okienku' })
    : item('Profil zawodnika', NAV.profile(p.id), { primary: view === 'squad', hint: 'Atrybuty, stan, kontrakt, charakter' });
  const stats = item('Statystyki i historia', NAV.stats(p.id), { hint: 'Mecze, gole, asysty i oceny w rozgrywkach, kluby' });
  const asst = hasAssistant(game);
  const report = ui.repOpen === p.id ? null : item('Raport asystenta', NAV.assistant(p.id), asst ? { hint: 'Ukryte cechy, stan, zalecenia' } : { disabled: NO_ASSISTANT });
  if (academy) {
    const chk = canPromote(game, p.id);
    const promote = item('Przenieś do pierwszego składu', { steps: [{ act: 'ac-promote', id: p.id }], toast: true }, { primary: true, disabled: chk.ok ? null : chk.text, hint: chk.ok ? 'Pierwszy kontrakt na 3 lata, do 21 lat poza limitem kadry' : null });
    return { ...head, note: 'Akademia', items: tidy([promote, view === 'profile' ? null : profile, report, SEP, ...trainingItems(p, { inEditor: view === 'training' && ui.trPlayer === p.id })]) };
  }
  const inLineup = !!L?.byId?.has(p.id);
  const lineupNav = inLineup ? item('Pokaż w składzie', NAV.lineup(locKey(locOf(L.tactics, p.id))), { hint: 'Skład i taktyka, zawodnik wybrany' }) : null;
  const contract = contractItems(game, p, { view, ui });
  const contractSub = sub('Kontrakt i transfer', contract);
  const training = sub('Trening indywidualny', trainingItems(p));
  const talk = talkMenu(game, p);
  const rzItems = ['squad', 'tactics', 'profile'].includes(view) ? rzMenuItems(game, p, item) : [];

  let items;
  switch (view) {
    case 'tactics':
      items = [
        ...lineupItems(p, L ?? { tactics: null, byId: new Map() }, { inTactics: true, ui }),
        ui.tInfo === p.id ? null : item('Atrybuty', { steps: [{ act: 'tinfo', id: p.id }] }, { hint: 'Panel atrybutów i stanu' }),
        item('Instrukcje zawodnika', { steps: [{ act: 'pi-open', id: p.id }] }, { hint: piSummary(L?.tactics?.playerInstr?.[p.id]) ? `Teraz: ${piSummary(L.tactics.playerInstr[p.id])}` : 'Podania, drybling, odbiór, pressing i inne' }),
        arrowMenu(p, L),
        ...rzItems,
        SEP, profile, report, talk, training, contractSub,
      ];
      break;
    case 'talks':
      items = [talkMenu(game, p, 'Porozmawiaj'), SEP, profile, report, training, lineupNav, contractSub];
      break;
    case 'training': {
      const inEditor = ui.trPlayer === p.id;
      const tr = trainingItems(p, { inEditor }).map((x) => (x.label === 'Ustawienia treningu' ? { ...x, primary: true } : x));
      items = [...tr, ui.trTab === 'rozwoj' ? null : item('Raport rozwoju', NAV.report(), { hint: 'Kto rośnie, a kto spada' }), SEP, profile, report, talk, contractSub];
      break;
    }
    case 'transfers': {
      const cardOpen = ui.tfPlayer === p.id;
      items = [cardOpen ? null : item('Karta transferowa', NAV.card(p.id, true), { primary: true, hint: 'Kontrakt, lista, rozwiązanie' }), profile, report, SEP, ...contract, SEP, talk, training];
      break;
    }
    case 'dashboard': {
      const lp = L?.byId?.get(p.id) ?? p;
      const ret = p.training ? item('Program powrotu po kontuzji', { steps: [{ act: 'tr-prog', id: p.id, v: 'powrot' }], toast: `${p.name}: program powrotu po kontuzji.` }, {
        primary: true, disabled: p.training.prog === 'powrot' ? 'Już w programie powrotu' : null, hint: '10 dni stopniowego powrotu, mniejsze ryzyko urazu',
      }) : null;
      const future = item('Rozmowa o przyszłości', { steps: [{ act: 'tt-talk', id: p.id, kind: 'future' }], toast: true }, {
        disabled: talkBlockedText(game, p.id),
      });
      if (why === 'inj' || (!why && lp.injuryDays > 0)) items = [ret, profile, report, training, lineupNav, SEP, talk];
      else if (why === 'susp' || why === 'call') items = [lineupNav && { ...lineupNav, primary: true, hint: 'Znajdź zastępcę na najbliższy mecz' }, profile, report, SEP, talk];
      else if (why === 'contract') items = [{ ...contract[0], primary: true }, future, SEP, profile, report, ...contract.slice(1)];
      else items = [profile, report, stats, lineupNav, talk, training, contractSub];
      break;
    }
    case 'profile':
      items = [stats, report, lineupNav, inLineup ? sub('Skład meczowy', lineupItems(p, L)) : null, ...rzItems, talk, training, SEP, ...contract];
      break;
    default: // squad
      items = [profile, report, stats, inLineup ? sub('Skład meczowy', [...lineupItems(p, L), SEP, lineupNav]) : null, ...rzItems, talk, training, SEP, ...contract];
  }
  return { ...head, items: tidy(items) };
}

/** Płaska lista pozycji z podmenu (do testów i wyszukiwania): [{ path, ...pozycja }]. */
export function flattenMenu(items, path = []) {
  return items.flatMap((x) => (x.sep || x.heading ? [] : [{ ...x, path: [...path, x.label] }, ...(x.items ? flattenMenu(x.items, [...path, x.label]) : [])]));
}
