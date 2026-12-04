// Prośby do zarządu (zakładka Klub > Zarząd, prawa kolumna): rodzaje próśb z kwotami, dostępność, warunki,
// weta z odwołaniem i historia odpowiedzi. Logika: src/career/boardRequests.js. Akcje z prefiksem „br-”.

import { esc, fmtDate, fmtDay } from './dom.js';
import { kpi, panel, meter } from './transfersView.js';
import { wageBill } from '../career/finance.js';
import {
  REQ, REQ_TYPES, VERDICT_LABELS, ensureRequests, requestStatus, amountPresets, askBoard, appealVeto, appealStatus,
  wageRatio, lowerGoal, zl, placeAt,
} from '../career/boardRequests.js';
import { clubById } from '../data/clubs_pl.js';
import { SHIFT } from '../career/budgetShift.js'; // wyłącznik swobodnych przesunięć między budżetami
import { directorOf, listFreeStaff } from '../career/staffMarket.js'; // dyrektor sportowy (docs/dyrektor-sportowy.md)
import { ownerOf, ownerBlurb, OWNER_KEYS, OWNER_TYPES } from '../career/owners.js';
import { startQuiz, tenureText } from '../career/presidentQuiz.js';
import { ROLE_ATTRS, DIRECTOR_ROLE } from '../training/config.js';
import { staffLabel } from '../training/staff.js';
import { NAT_NAMES } from '../data/names.js';

// ------------------------------------------------------------ Zarząd klubu: właściciel i dyrektor sportowy (podgląd)
const OWNER_TRAITS = { cierpliwosc: ['Cierpliwość', 'Ile czasu daje trenerowi przy słabych wynikach'], ambicja: ['Ambicja', 'Jak wysoko stawia cele'], temperament: ['Temperament', 'Porywczość: krótkie serie porażek ważą więcej'], media: ['Media', 'Wrażliwość na kibiców i media'], zasobnosc: ['Zasobność', 'Pieniądze właściciela: dopłaty i odprawy'] };
const toneOf = (v) => (v >= 14 ? 'good' : v >= 8 ? 'info' : 'warn');
const attrRow = (label, v, tip) => `<li title="${esc(tip)}"><span>${esc(label)}</span>${meter((v / 20) * 100, toneOf(v))}<b>${esc(String(Math.round(v)))}</b></li>`;

function ownerCard(game) {
  const o = game.world?.clubs?.[game.clubId] ? ownerOf(game, game.clubId) : null;
  if (!o) return '<article class="brp-card" data-k="owner"><h4>Właściciel</h4><p class="brp-empty">Brak danych o właścicielu klubu.</p></article>';
  const type = OWNER_TYPES[o.type]?.label ?? '';
  return `<article class="brp-card" data-k="owner" aria-labelledby="brp-owner">
    <header class="brp-head"><span class="brp-role">Właściciel i prezes</span><h4 id="brp-owner">${esc(o.name)}</h4>${type ? `<small>${esc(type)}</small>` : ''}</header>
    <p class="brp-blurb">${esc(ownerBlurb(o))}</p>
    <ul class="brp-attrs" aria-label="Cechy właściciela, skala 1 do 20">${OWNER_KEYS.map((k) => attrRow(OWNER_TRAITS[k][0], o[k] ?? 10, OWNER_TRAITS[k][1])).join('')}</ul>
  </article>`;
}

function directorPanelCard(game) {
  const d = game.staff ? directorOf(game, game.clubId) : null;
  if (!d) {
    return `<article class="brp-card" data-k="dir" aria-labelledby="brp-dir"><header class="brp-head"><span class="brp-role">Dyrektor sportowy</span><h4 id="brp-dir">Wakat</h4></header>
      <p class="brp-empty">${game.staff ? 'Klub nie ma teraz dyrektora sportowego. Obowiązki przejmuje zarząd, który sam szuka nowej osoby.' : 'Brak danych o dyrektorze sportowym.'}</p></article>`;
  }
  const A = ROLE_ATTRS[DIRECTOR_ROLE];
  const nat = d.nat && d.nat !== 'POL' ? `, ${NAT_NAMES[d.nat] ?? d.nat}` : '';
  const facts = [
    ['Jakość', `${d.q}, ${staffLabel(d.q, DIRECTOR_ROLE).toLowerCase()}`],
    ['Umowa do', fmtDate(d.until)],
    ['Pensja', `${zl(d.wage ?? 0)} / mies.`],
    ['W klubie', d.since ? `od ${fmtDate(d.since)} (${tenureText(d.since, game.date)})` : 'od niedawna'],
  ];
  return `<article class="brp-card" data-k="dir" aria-labelledby="brp-dir">
    <header class="brp-head"><span class="brp-role">Dyrektor sportowy</span><h4 id="brp-dir">${esc(d.name)}</h4><small>${esc(`${d.age} lat${nat}`)}</small></header>
    <dl class="brp-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <ul class="brp-attrs" aria-label="Atrybuty dyrektora, skala 1 do 20">${Object.entries(A).map(([k, a]) => attrRow(k === 'KAD' ? 'Kadra i płace' : a.name, d.a?.[k] ?? d.q, `${a.name}: ${a.text}`)).join('')}</ul>
  </article>`;
}

/** Panel „Zarząd klubu” (Klub, Zarząd): karta właściciela i karta dyrektora sportowego, tylko podgląd. */
export function boardPeoplePanel(game) {
  if (!game?.clubId) return '';
  return panel('Zarząd klubu', 'misc', `<p class="tf-p__txt">O dyrektorze sportowym decyduje zarząd. Możesz poprosić o jego zmianę w Prośbach do zarządu.</p>
    <div class="brp">${ownerCard(game)}${directorPanelCard(game)}</div>`, { cls: 'tf-board__people' });
}

const VERDICT_TONE = { yes: 'good', partial: 'info', cond: 'warn', no: 'bad' };
const shortDate = (iso) => fmtDay(iso);
const pctTxt = (x) => `${Math.round(x * 100)} %`;

// ------------------------------------------------------------ Okno „Prośba do zarządu” (kroki: wybór rodzaju, formularz, wynik)
const ICON = {
  transfer: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  wage: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  shift: '<path d="M4 12h16M16 8l4 4-4 4M8 8l-4 4 4 4"/>',
  goal: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  director: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M17 8h4M19 6v4"/>',
};
const icoSvg = (type) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[type] ?? ''}</svg>`;
const CLOCK = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="6" cy="6" r="4.5"/><path d="M6 3.5V6l1.8 1"/></svg>';
const CHECK = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 6.5l2.5 2.5L10 3"/></svg>';
const DLG_TITLE = { transfer: 'Większy budżet transferowy', wage: 'Większy budżet płac', shift: 'Przesunięcie do budżetu płac', goal: 'Niższy cel sezonu', director: 'Zmiana dyrektora sportowego' };

/** Opis rodzaju prośby: linia „Teraz” i objaśnienie zasady (te same teksty co dawniej na karcie). */
function typeInfo(game, type, c) {
  if (type === 'transfer') return { now: `Teraz: ${zl(c.transferBudget)}`, help: 'W oknie transferowym albo do 30 dni przed nim. Zgoda na ponad 20 % budżetu podnosi cel sezonu o jedno miejsce.' };
  if (type === 'wage') return { now: `Teraz: ${zl(c.wageBudget)} tygodniowo`, help: 'Zarząd patrzy na wskaźnik płac: powyżej 80 % przychodów zgodzi się tylko bogaty właściciel, który dopłaci.' };
  if (type === 'shift') return { now: `1 mln zł transferów = ${zl(1e6 / REQ.WAGE_WEEKS_PER_ZL)} tygodniowo w płacach`, help: 'Zgoda zawsze, gdy płace po przesunięciu zmieszczą się w 80 % przychodów.' };
  if (type === 'director') {
    const d = game.staff ? directorOf(game, game.clubId) : null;
    return {
      now: d ? `Teraz: ${d.name}, jakość ${d.q}, umowa do ${fmtDate(d.until)}` : 'Teraz: wakat, zarząd szuka dyrektora',
      help: 'Prezes zaprosi cię na rozmowę i zada kilka pytań. Decyduje wynik rozmowy, zaufanie, wyniki, ocena obecnego dyrektora (słaby: łatwiej), staż, odprawa i charakter właściciela. Możesz wskazać kandydata z listy wolnych dyrektorów.',
    };
  }
  const club = clubById(game.clubId);
  const lower = lowerGoal(club?.tier ?? 1, game.board.goal?.target ?? 15);
  return { now: `Teraz: ${game.board.goal?.text ?? ''}`, help: lower ? `Nowy cel: ${lower.text}. Raz w sezonie, przed 1 listopada.` : 'Niższego celu nie ma.' };
}

/** Skutki prośby o kwotę: wartości po zmianie (te same wzory co requestScore w src/career/boardRequests.js). */
export function requestPreview(game, type, amount) {
  const c = game.finance?.clubs?.[game.clubId];
  if (!c || !(amount > 0)) return [];
  const wRatio = (add) => pctTxt(wageRatio(game, game.clubId, Math.max(wageBill(game.world, game.clubId), c.wageBudget) + add));
  if (type === 'transfer') return [['Budżet transferowy po zmianie', zl(c.transferBudget + amount)]];
  if (type === 'wage') return [['Budżet płac po zmianie', `${zl(c.wageBudget + amount)} tygodniowo`], ['Płace do przychodów', wRatio(amount)]];
  if (type === 'shift') {
    const add = amount / REQ.WAGE_WEEKS_PER_ZL;
    return [['Budżet transferowy po zmianie', zl(Math.max(0, c.transferBudget - amount))], ['Płace tygodniowo po zmianie', `+${zl(add)}`], ['Płace do przychodów', wRatio(add)]];
  }
  return [];
}

/** Okno próśb. br: { step: 'pick'|'form'|'sent', type, amount, err, text }. Bez klubu pokazuje tylko komunikat. */
export function boardRequestDialogHtml(game, br = {}) {
  const c = game?.finance?.clubs?.[game.clubId];
  if (!c || !game.board) return '<header class="brd__head"><h2 id="brTitle" tabindex="-1">Prośba do zarządu</h2></header><div class="brd__body"><p class="brd__help">Bez klubu nie ma zarządu, do którego można się zwrócić.</p></div><footer class="brd__foot"><button class="btn btn--quiet" data-act="br-close">Zamknij</button></footer>';
  const R = ensureRequests(game);
  const month = game.date.slice(0, 7);
  const used = R.log.filter((x) => x.date.slice(0, 7) === month).length;
  const step = br.step ?? 'pick';
  // Przesunięcie do płac bez prośby (Klub, Finanse, src/career/budgetShift.js): kafla nie ma, gdy działa SHIFT.on
  const type = REQ_TYPES[br.type] && !(br.type === 'shift' && SHIFT.on) ? br.type : null;
  const x = '<button class="brd__x" data-act="br-close" aria-label="Zamknij okno">×</button>';
  if (step === 'sent' && type) {
    return `<header class="brd__head"><h2 id="brTitle" tabindex="-1">Prośba złożona</h2>${x}<p>Zarząd klubu</p></header>
    <div class="brd__body"><div class="brd__sent" role="status"><span class="brd__ico">${icoSvg(type)}</span><h3>${esc(DLG_TITLE[type])}</h3><p>${esc(br.text ?? '')}</p><p class="brd__later">Pełna odpowiedź czeka w Poczcie i w historii odpowiedzi zarządu.</p></div></div>
    <footer class="brd__foot"><button class="btn btn--quiet" data-act="br-back">Złóż kolejną prośbę</button><button class="btn btn--primary" data-act="br-close">Zamknij</button></footer>`;
  }
  if (step === 'form' && type) {
    const info = typeInfo(game, type, c);
    const sub = type === 'director' ? 'Krok 2 z 2: wybierz kandydata' : type === 'goal' ? 'Krok 2 z 2: potwierdź prośbę' : 'Krok 2 z 2: wybierz kwotę';
    let form;
    if (type === 'goal') form = `<p class="brd__help">${esc(info.help)}</p>`;
    else if (type === 'director') {
      const free = game.staff ? listFreeStaff(game, { role: 'dyrektor' }) : [];
      const q = (r) => (r.q.prec === 'exact' ? String(r.q.lo) : r.q.prec === 'approx' ? `${r.q.lo}-${r.q.hi}` : r.q.label.toLowerCase());
      form = `<div class="brd__field"><label for="brDir">Kandydat (opcjonalnie)</label><select id="brDir"><option value="">Zarząd wybierze sam</option>${free.map((r) => `<option value="${esc(r.id)}">${esc(`${r.name}, jakość ${q(r)}, oczekuje ${zl(r.wage.mid)} / mies.`)}</option>`).join('')}</select></div><p class="brd__help">${esc(info.help)}</p>`;
    } else {
      const presets = amountPresets(game, type);
      const amount = Number.isFinite(br.amount) ? br.amount : (presets[1] ?? presets[0])?.amount ?? 0;
      const legend = type === 'shift' ? 'Kwota z budżetu transferowego' : type === 'wage' ? 'Kwota tygodniowo' : 'Kwota';
      const label = type === 'shift' ? 'Inna kwota z budżetu transferowego (zł)' : type === 'wage' ? 'Inna kwota (zł tygodniowo)' : 'Inna kwota (zł)';
      const calc = requestPreview(game, type, amount);
      form = `<fieldset class="brd__presets"><legend>${esc(legend)}</legend>${presets.map((p) => `<button class="brd__preset" data-act="br-preset" data-a="${p.amount}" aria-pressed="${p.amount === amount}"><b>+${Math.round(p.pct * 100)} %</b><span>${esc(zl(p.amount))}</span></button>`).join('')}</fieldset>
      <div class="brd__field"><label for="brAmt-${type}">${esc(label)}</label><input id="brAmt-${type}" data-act="br-amt" type="number" inputmode="numeric" min="0" step="${type === 'wage' ? 100 : 10000}" value="${amount || ''}"></div>
      ${calc.length ? `<dl class="brd__calc" aria-live="polite">${calc.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <p class="brd__help">${esc(info.help)}</p>`;
    }
    return `<header class="brd__head"><h2 id="brTitle" tabindex="-1">${esc(DLG_TITLE[type])}</h2>${x}<p>${esc(sub)}</p></header>
    <div class="brd__body"><button class="brd__back" data-act="br-back">Zmień rodzaj prośby</button><p class="brd__now brd__now--lead">${esc(info.now)}</p>
    <div class="brd__form">${form}${br.err ? `<p class="brd__err" role="alert">${esc(br.err)}</p>` : ''}</div></div>
    <footer class="brd__foot"><button class="btn btn--quiet" data-act="br-back">Wróć</button><button class="btn btn--primary" data-act="br-ask" data-t="${type}" data-custom="1">Złóż prośbę</button></footer>`;
  }
  const tiles = Object.keys(REQ_TYPES).filter((t) => !(t === 'shift' && SHIFT.on)).map((t) => {
    const st = requestStatus(game, t, game.date);
    const info = typeInfo(game, t, c);
    const future = !st.ok && st.from && st.from > game.date;
    const badge = st.ok ? `${CHECK}Możesz złożyć prośbę` : `${CLOCK}${future ? `Od ${esc(fmtDate(st.from))}` : 'Niedostępne'}`;
    return `<li><button class="brd__tile" data-act="br-pick" data-t="${t}"${st.ok ? '' : ` aria-disabled="true" aria-describedby="brWhy-${t}"`}><span class="brd__ico">${icoSvg(t)}</span><h3>${esc(DLG_TITLE[t])}</h3><p class="brd__now">${esc(info.now)}</p><span class="brd__st">${badge}</span>${st.ok ? '' : `<p class="brd__why" id="brWhy-${t}">${esc(st.text)}</p>`}</button></li>`;
  }).join('');
  return `<header class="brd__head"><h2 id="brTitle" tabindex="-1">Prośba do zarządu</h2>${x}<p>Wybierz, o co chcesz poprosić. Odpowiedź przyjdzie listem do poczty. W tym miesiącu: ${used} z ${REQ.PER_MONTH} próśb.</p></header>
  <div class="brd__body"><ul class="brd__tiles">${tiles}</ul></div>
  <footer class="brd__foot"><button class="btn btn--quiet" data-act="br-close">Zamknij</button></footer>`;
}

function condsPanel(R) {
  const open = R.conds.filter((x) => x.status === 'open');
  if (!open.length) return '';
  const rows = open.map((x) => `<li><span>${esc(`${REQ_TYPES[x.type].label}: ${zl(x.amount)}${x.type === 'wage' ? ' tygodniowo' : ''}`)}</span><small>${esc(`jeśli ${fmtDate(x.by)} drużyna będzie ${placeAt(x.top)}`)}</small></li>`).join('');
  return panel('Warunki zarządu', 'warn', `<ul class="br-list">${rows}</ul>`, { count: open.length, cls: 'br-conds' });
}

function vetoPanel(game, R) {
  const list = R.vetoes.slice(0, 5);
  if (!list.length) return '';
  const st = { open: 'Weto', approved: 'Odwołanie przyjęte', refused: 'Odwołanie odrzucone' };
  const rows = list.map((v) => {
    const a = v.status === 'open' ? appealStatus(game, v.playerId, game.date) : null;
    const btn = a?.ok ? `<button class="btn btn--quiet btn--sm" data-act="br-appeal" data-id="${esc(v.playerId)}">Odwołaj się</button>` : '';
    return `<li data-k="${esc(v.status)}"><time>${esc(shortDate(v.date))}</time><span><b>${esc(v.name)}</b> ${esc(st[v.status] ?? '')}<small>${esc(v.issues[0]?.text ?? '')}</small></span>${btn}</li>`;
  }).join('');
  return panel('Weta zarządu', 'bad', `<p class="tf-p__txt">Odwołanie: raz na zawodnika w oknie, najwyżej ${REQ.APPEALS_PER_SEASON} w sezonie. Zgoda kosztuje 3 punkty zaufania, odmowa 5.</p><ol class="br-log">${rows}</ol>`, { cls: 'br-vetoes' });
}

/** Sprzeciwy dyrektora sportowego wobec transakcji trenera i decyzje (docs/dyrektor-sportowy.md, rozdz. 9). */
function objectionsPanel(R) {
  const list = (R.dirLog ?? []).slice(0, 6);
  if (!list.length) return '';
  const what = (e) => (e.action === 'insist' ? [`Nalegałeś (zaufanie ${e.trust})`, 'bad']
    : e.action === 'back' ? ['Wycofałeś się', 'info']
      : e.result === 'ok' ? [`Renegocjacja: ${zl(e.fee)}`, 'good'] : e.result === 'quit' ? ['Renegocjacja: zerwane rozmowy', 'bad'] : ['Renegocjacja bez zmian', 'warn']);
  const rows = list.map((e) => {
    const [label, tone] = what(e);
    const gap = `${Math.round((e.gap ?? 0) * 100)} %`;
    const info = e.kind === 'buy' ? `Kupno za ${zl(e.asked)}, wycena dyrektora ${zl(e.ref)} (przepłata ${gap})` : `Sprzedaż za ${zl(e.asked)}, wycena dyrektora ${zl(e.ref)} (${gap} poniżej)`;
    return `<li data-k="${tone}"><time>${esc(shortDate(e.date))}</time><span><b>${esc(e.name)}</b><small>${esc(info)}</small></span><span class="tf-tag" data-k="${tone}">${esc(label)}</span></li>`;
  }).join('');
  return panel('Sprzeciwy dyrektora sportowego', 'warn', `<p class="tf-p__txt">Nalegasz wbrew dyrektorowi: zaufanie zarządu spada o 1, przy dużej różnicy o 2 lub 3.</p><ol class="br-log">${rows}</ol>`, { cls: 'br-dirobj' });
}

function historyPanel(R) {
  const rows = R.log.slice(0, 10).map((e) => `<li data-k="${e.verdict}"><time>${esc(shortDate(e.date))}</time><span><b>${esc(REQ_TYPES[e.type].hist ?? REQ_TYPES[e.type].label)}</b>${e.amount ? ` <small>${esc(`${zl(e.amount)}${e.type === 'wage' ? ' tygodniowo' : ''}`)}</small>` : ''}<small>${esc(e.text ?? '')}</small></span><span class="tf-tag" data-k="${VERDICT_TONE[e.verdict]}">${esc(VERDICT_LABELS[e.verdict])}</span></li>`).join('');
  return panel('Odpowiedzi zarządu', 'misc', rows ? `<ol class="br-log">${rows}</ol>` : '<p class="tf-p__txt">Nie było jeszcze próśb.</p>', { cls: 'br-hist' });
}

/** Panel „Prośby do zarządu” (HTML) pod oceną zarządu w zakładce Klub > Zarząd. */
export function boardRequestsPanel(game, ui = {}) {
  const c = game.finance?.clubs?.[game.clubId];
  if (!c || !game.board) return '';
  const R = ensureRequests(game);
  const month = game.date.slice(0, 7);
  const used = R.log.filter((x) => x.date.slice(0, 7) === month).length;
  const W = wageRatio(game, game.clubId);
  const WB = wageRatio(game, game.clubId, Math.max(c?.wageBudget ?? 0, 0)); // tak liczy zarząd przy prośbach o płace
  const wTone = W > REQ.W_MAX ? 'bad' : W > REQ.W_HIGH ? 'warn' : 'good';
  const season = Number(game.date.slice(5, 7)) >= 7 ? Number(game.date.slice(0, 4)) : Number(game.date.slice(0, 4)) - 1;
  const appeals = R.appeals.season === season ? R.appeals.count : 0;
  const kpis = `<div class="tf-kpis br-kpis">
    ${kpi('Prośby w tym miesiącu', `${used}<em>/${REQ.PER_MONTH}</em>`, 'najwyżej jedna w tygodniu', used >= REQ.PER_MONTH ? 'warn' : 'info')}
    ${kpi('Płace do przychodów', pctTxt(W), `przy pełnym budżecie płac ${pctTxt(WB)}, limit zarządu ${pctTxt(REQ.W_MAX)}`, wTone, meter(W * 100, wTone))}
    ${kpi('Odwołania od weta', `${appeals}<em>/${REQ.APPEALS_PER_SEASON}</em>`, 'w tym sezonie', appeals >= REQ.APPEALS_PER_SEASON ? 'warn' : 'info')}
  </div>`;
  const intro = '<p class="tf-p__txt">Zarząd decyduje po zaufaniu, miejscu w tabeli, saldzie, płacach i charakterze właściciela. Odpowiedź przychodzi listem do poczty.</p>';
  const last = R.log[0];
  const lastTxt = last ? `Ostatnia odpowiedź: ${esc(REQ_TYPES[last.type].hist ?? REQ_TYPES[last.type].label)}, ${esc(VERDICT_LABELS[last.verdict].toLowerCase())}.` : 'Nie było jeszcze próśb.';
  return `<aside class="klub-side br">
    ${panel('Prośby do zarządu', 'info', `${intro}${kpis}<button class="btn btn--primary br-open" data-act="br-open">Złóż prośbę</button><p class="hint br-last">${lastTxt}</p>`, { cls: 'br-main' })}
    ${condsPanel(R)}
    ${vetoPanel(game, R)}
    ${objectionsPanel(R)}
    ${historyPanel(R)}
  </aside>`;
}

/** Akcje „br-”. root: element z polami formularza (null w testach: kwota z data-a). Zwraca { ui, save }. */
export function handleBoardAction(game, act, ds = {}, root = null) {
  if (act === 'br-ask') {
    const type = ds.t;
    if (type === 'director') {
      // Prośba o zmianę dyrektora: najpierw rozmowa z prezesem (okno, presidentQuiz.js); decyzja po ostatnim pytaniu
      const candidate = root?.querySelector?.('#brDir')?.value || ds.cand || null;
      const r = startQuiz(game, { candidate });
      return r.ok ? { ui: { pq: r.quiz, kMsg: null } } : { ui: { kMsg: r.text } };
    }
    if (type === 'shift' && SHIFT.on) return { ui: { kMsg: 'Pieniądze między budżetami przesuwasz sam w zakładce Klub, Finanse.' } };
    const field = ds.custom ? root?.querySelector?.(`#brAmt-${type}`)?.value : null;
    const amount = Number(String(field ?? ds.a ?? 0).replace(/\s/g, '').replace(',', '.')) || 0;
    const r = askBoard(game, type, amount, game.date);
    return { ui: { kMsg: r.text }, save: r.ok };
  }
  if (act === 'br-appeal') {
    const r = appealVeto(game, ds.id, game.date);
    return { ui: { kMsg: r.text, tfMsg: r.text }, save: r.ok };
  }
  return { ui: {} };
}
