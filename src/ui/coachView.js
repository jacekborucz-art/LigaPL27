// Widok Trener: karty Kariera, Rynek pracy i Lista życzeń oraz wejścia do niego: karta trenera w bocznym menu (PC),
// awatar w nagłówku z arkuszem dolnym (telefon, src/ui/sysMenu.js) i przycisk „Rynek pracy trenera” w Transferach.
// Dane: careerSummary i jobState (karty Kariera, Rynek pracy), game.market.wishlist przez src/career/wishlist.js
// (jedna lista danych, ta sama co w Transfery, Rynek, Lista życzeń). Trener bez klubu i zawodnik bez klubu lub kontraktu
// są obsłużeni. Akcje (prefiks co-): co-go, co-tab, co-toggle, co-league, co-leave-ask, co-leave-no, co-wish-open
// (obsługa w app.js: coachAction). Wygląd: src/styles/trener.css.

import { esc, icon, fmtDate } from './dom.js';
import { managerName } from './menuView.js';
import { clubById } from '../data/clubs_pl.js';
import { isUnemployed } from '../core/gameLoop.js';
import { vacancyList } from '../career/jobMarket.js';
import { list as wishList, count as wishCount } from '../career/wishlist.js';
import { whereLabel } from '../career/foreignPool.js';
import { plural } from '../career/postMatchReport.js'; // odmiana: 1, 2-4 (poza 12-14), reszta
import { renderCareer, renderJobMarket } from './careerView.js';

/** Pozycje grupy trenera (menu PC, arkusz telefonu, karty widoku). Nowa pozycja = jeden wpis w tej tablicy. */
export const COACH_ITEMS = [
  { id: 'kariera', label: 'Kariera', icon: 'kariera' },
  { id: 'praca', label: 'Rynek pracy', icon: 'praca', count: 'jobs', countLabel: (n) => `${n} ${plural(n, ['wolna posada', 'wolne posady', 'wolnych posad'])}` },
  { id: 'zyczenia', label: 'Lista życzeń', icon: 'zyczenia', count: 'wish', countLabel: (n) => `${n} ${plural(n, ['zawodnik', 'zawodnicy', 'zawodników'])} na liście` },
];
export const COACH_TABS = COACH_ITEMS.map((i) => i.id);

/** Karta Trener bez klubu: pozycje zawsze te same, tylko napisy się zmieniają. */
export function coachInfo(game) {
  const name = managerName(game);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'T';
  const out = isUnemployed(game);
  const club = !out && game.clubId ? clubById(game.clubId)?.name ?? null : null;
  return { name, initials, out, club, jobs: vacancyList(game).length, wish: wishCount(game) };
}

const countHtml = (item, info, cls = 'trk__count') => {
  const n = item.count ? info[item.count] : 0;
  return item.count && n > 0 ? `<span class="${cls}" aria-label="${esc(item.countLabel(n))}">${n > 99 ? '99+' : n}</span>` : '';
};

/** Aktywna pozycja trenera: bieżąca karta widoku Trener, gdy otwarta zakładka Trener. */
const currentItem = (ui) => (ui.tab === 'trener' ? (COACH_TABS.includes(ui.trTab) ? ui.trTab : 'kariera') : null);

/** Karta trenera u góry bocznego menu (PC): awatar, imię, klub albo „Bez klubu”, rozwijana lista pozycji. */
export function coachNavHtml(game, ui = {}) {
  const info = coachInfo(game);
  const open = ui.coachOpen !== false;
  const cur = currentItem(ui);
  return `<div class="trk${info.out ? ' trk--out' : ''}">
    <button type="button" class="trk__head" data-act="co-toggle" aria-expanded="${open}" aria-controls="coachGrp">
      <span class="trk__av" aria-hidden="true">${esc(info.initials)}</span>
      <span class="trk__who"><b>${esc(info.name)}</b><span>${esc(info.club ?? 'Bez klubu')}</span></span>${icon('chevron')}
    </button>
    <div class="trk__grp" id="coachGrp" role="group" aria-label="Trener"${open ? '' : ' hidden'}>${COACH_ITEMS.map((it) => `<button type="button" class="trk__item" data-act="co-go" data-t="${it.id}"${cur === it.id ? ' aria-current="page"' : ''}>${icon(it.icon)}<span>${esc(it.label)}</span>${countHtml(it, info)}</button>`).join('')}</div>
  </div>`;
}

/** Przycisk w nagłówku (telefon): awatar z inicjałami i znaczkiem z liczbą wolnych posad. */
export function coachHeaderBtn(game) {
  const info = coachInfo(game);
  const dot = info.jobs > 0 ? `<span class="hub__dot" aria-hidden="true">${info.jobs > 99 ? '99+' : info.jobs}</span>` : '';
  const jobs = info.jobs > 0 ? `, ${COACH_ITEMS[1].countLabel(info.jobs)}` : '';
  return `<button type="button" class="hub__sys hub__sys--av" data-act="sys-menu" aria-haspopup="dialog" aria-label="${esc(`Menu trenera ${info.name}${jobs}: kariera, rynek pracy, lista życzeń, opcje, zapis, wyjście`)}"><span class="trk__av" aria-hidden="true">${esc(info.initials)}</span>${dot}</button>`;
}

/** Początek arkusza telefonu: trener, jego pozycje i kreska przed Opcje, Zapis, Wyjście. */
export function coachSheetHtml(game, ui = {}) {
  const info = coachInfo(game);
  const cur = currentItem(ui);
  return `<div class="sheet__who"><span class="trk__av" aria-hidden="true">${esc(info.initials)}</span><div><h2 id="sysTitle">${esc(info.name)}</h2><span>${esc(info.club ? `Trener, ${info.club}` : 'Trener bez klubu')}</span></div>
      <button type="button" class="sheet__x" data-act="sys-close" aria-label="Zamknij menu">${icon('zamknij')}</button></div>
    <div class="sheet__list" role="group" aria-label="Trener">${COACH_ITEMS.map((it) => `<button type="button" class="sheet__item" data-act="co-go" data-t="${it.id}"${cur === it.id ? ' aria-current="page"' : ''}>${icon(it.icon)}<span>${esc(it.label)}</span>${countHtml(it, info, 'sheet__count')}</button>`).join('')}</div>
    <hr class="sheet__sep">`;
}

/** Przycisk „Rynek pracy trenera” z licznikiem przy tytule Transferów. */
export function jobMarketLinkHtml(game) {
  const n = vacancyList(game).length;
  return `<button type="button" class="btn btn--link" data-act="co-go" data-t="praca">${icon('praca')}<span>Rynek pracy trenera</span>${n > 0 ? `<span class="trk__count" aria-label="${esc(COACH_ITEMS[1].countLabel(n))}">${n}</span>` : ''}</button>`;
}

// ---------- Lista życzeń (skrót do listy z Transferów) ----------

const WISH_ROWS = 8;
function wishlistCard(game, info) {
  const rows = wishList(game);
  const note = `<div class="cv-note">${icon('zyczenia')}<p>Zawodnicy, których obserwujesz. Listę prowadzisz w Transferach: dodajesz zawodników z ich karty albo z menu pod prawym przyciskiem myszy.</p></div>`;
  const nameOfClub = (id) => clubById(id)?.name ?? '';
  const list = rows.length
    ? `<ul class="cv-wish">${rows.slice(0, WISH_ROWS).map(({ p, added }) => `<li><span class="cv-wish__pos">${esc(p.pos ?? '')}</span><span class="cv-wish__n"><b>${esc(p.name)}</b><span class="muted">${esc([`${p.age} lat`, whereLabel(p, nameOfClub) || 'wolny zawodnik'].join(', '))}${added ? esc(`, na liście od ${fmtDate(added)}`) : ''}</span></span></li>`).join('')}</ul>
       ${rows.length > WISH_ROWS ? `<p class="muted">i jeszcze ${rows.length - WISH_ROWS}. Pełna lista jest w Transferach.</p>` : ''}`
    : '<p class="kr-empty-t">Lista życzeń jest pusta. Kliknij nazwisko zawodnika w Transferach i wybierz „Do listy życzeń”.</p>';
  const open = info.out
    ? '<p class="muted">Transfery otworzą się, gdy znajdziesz klub. Lista czeka na ciebie.</p>'
    : '<button type="button" class="btn btn--link" data-act="co-wish-open">' + icon('zyczenia') + '<span>Otwórz w Transferach</span></button>';
  return `<div class="kr kr--wish">${note}${list}<div class="cv-row">${open}</div></div>`;
}

// ---------- Widok ----------

/** Widok Trener. ui: trTab, trLeague, kMsg, crSel, crFresh, crFilter. data: { summary, jobs } (testy). */
export function renderCoachView(game, ui = {}, data = {}) {
  const info = coachInfo(game);
  const tab = COACH_TABS.includes(ui.trTab) ? ui.trTab : (info.out ? 'praca' : 'kariera');
  const tabs = `<div class="subtabs subtabs--scroll cv-tabs" role="tablist" aria-label="Trener">${COACH_ITEMS.map((it) => `<button type="button" role="tab" id="trTab-${it.id}" data-act="co-tab" data-t="${it.id}" aria-selected="${tab === it.id}" aria-controls="trPanel" tabindex="${tab === it.id ? 0 : -1}">${esc(it.label)}${countHtml(it, info, 'cv-count')}</button>`).join('')}</div>`;
  let body;
  if (tab === 'praca') body = renderJobMarket(game, ui, data);
  else if (tab === 'zyczenia') body = wishlistCard(game, info);
  else body = renderCareer(game, ui, data);
  const msg = ui.kMsg ? `<p class="tf-msg" role="status">${esc(ui.kMsg)}</p>` : '';
  return `<div class="tfx cv" data-tab="${esc(tab)}"><div class="tfx__head"><h2 id="trTitle" tabindex="-1">Trener</h2><p class="muted cv__sub">${esc(info.name)}, ${esc(info.club ?? 'bez klubu')}</p></div>${tabs}${msg}<div id="trPanel" role="tabpanel" aria-labelledby="trTab-${tab}">${body}</div></div>`;
}

export const isCoachAction = (act) => String(act).startsWith('co-');
