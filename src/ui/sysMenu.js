// Menu systemowe gry (u dołu bocznego menu na PC, na telefonie przycisk w nagłówku): Opcje (motyw, Edytor), Zapis (plik
// JSON na urządzeniu), Wyjście (zapis i powrót do strony startowej).

import { esc, icon } from './dom.js';
import { THEMES } from './menuView.js';
import { GAME_VERSION } from '../config/version.js';
import { DAY_SPEEDS } from './daySpeed.js';
import { CHANGELOG } from '../config/changelog.js';


/** Trzy przyciski u dołu bocznego menu (PC). */
export function sysNavHtml() {
  return `<div class="nav__sys" role="group" aria-label="Gra">
    ${[['sys-options', 'opcje', 'Opcje'], ['sys-save', 'zapis', 'Zapis'], ['sys-exit', 'wyjscie', 'Wyjście']].map(([act, ic, l]) => `<button class="nav__btn nav__btn--sys" data-act="${act}">${icon(ic)}<span>${l}</span></button>`).join('')}
  </div>`;
}

/** Przycisk menu w nagłówku (telefon i tablet): domyślnie trzy kreski; awatar trenera podaje coachHeaderBtn (src/ui/coachView.js). */
export const sysHeaderBtn = (avatarHtml = '') => avatarHtml || `<button class="hub__sys" data-act="sys-menu" aria-label="Menu gry: opcje, zapis, wyjście">${icon('menu')}</button>`;

/** Treść okna „Co nowego” (lista zmian najnowszej wersji). closeAct: akcja przycisku Zamknij. */
export function newsHtml(closeAct = 'sys-close') {
  const v = CHANGELOG[0];
  return `<h2 id="newsTitle">Co nowego w wersji ${esc(v.ver)}</h2>
    <div class="sysdlg__news">${v.sections.map((sec) => `<section class="sysdlg__sec"><h3>${esc(sec.title)}</h3>
      <ul class="sysdlg__items">${sec.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('')}</div>
    <button class="btn btn--primary sysdlg__x" data-act="${closeAct}">Zamknij</button>`;
}

/** Treść okna. kind: menu | options | save | news. ctx: { theme, slot, msg, busy, coachSheet } (coachSheet: początek arkusza
 * trenera z coachView.js; menu z nim to arkusz dolny z pozycjami trenera, kreską i pozycjami systemowymi). */
export function sysDialogHtml(kind, ctx = {}) {
  const close = '<button class="btn btn--quiet sysdlg__x" data-act="sys-close">Zamknij</button>';
  const msg = ctx.msg ? `<p class="sysdlg__msg" role="status">${esc(ctx.msg)}</p>` : '';
  if (kind === 'menu' && ctx.coachSheet) {
    return `${ctx.coachSheet}<div class="sheet__list" role="group" aria-label="Gra">
      <button type="button" class="sheet__item" data-act="sys-options">${icon('opcje')}<span>Opcje</span></button>
      <button type="button" class="sheet__item" data-act="sys-save">${icon('zapis')}<span>Zapis</span></button>
      <button type="button" class="sheet__item" data-act="sys-exit">${icon('wyjscie')}<span>Wyjście</span></button></div>`;
  }
  if (kind === 'menu') {
    return `<h2 id="sysTitle">Menu gry</h2>
      <div class="sysdlg__list">
        <button class="btn" data-act="sys-options">${icon('opcje')}Opcje</button>
        <button class="btn" data-act="sys-save">${icon('zapis')}Zapis</button>
        <button class="btn" data-act="sys-exit">${icon('wyjscie')}Wyjście</button>
      </div>${close}`;
  }
  if (kind === 'news') return newsHtml();
  if (kind === 'options') {
    return `<h2 id="sysTitle">Opcje</h2>
      <fieldset class="sysdlg__themes"><legend>Jasność motywu</legend>
        ${Object.entries(THEMES).map(([k, l]) => `<label class="sysdlg__opt"><input type="radio" name="sysTheme" value="${k}" data-act="sys-theme" data-t="${k}" ${ctx.theme === k ? 'checked' : ''}><span>${esc(l)}${k === 'auto' ? '<small>jak w systemie</small>' : ''}</span></label>`).join('')}
      </fieldset>
      <fieldset class="sysdlg__themes"><legend>Tempo upływu dni</legend>
        ${Object.entries(DAY_SPEEDS).map(([k, l]) => `<label class="sysdlg__opt"><input type="radio" name="sysSpeed" value="${k}" data-act="sys-speed" data-v="${k}" ${(ctx.speed ?? 'std') === k ? 'checked' : ''}><span>${esc(l)}${k === 'std' ? '<small>dni mijają szybko</small>' : ''}</span></label>`).join('')}
        <p class="sysdlg__note">Wolniejsze tempo daje czas, żeby przyciskiem Zatrzymaj zatrzymać grę na wybranej dacie.</p>
      </fieldset>
      <section class="sysdlg__sec"><h3>Edytor</h3>
        <p class="sysdlg__note">Zmień nazwy klubów, stadiony, finanse oraz dane i atrybuty zawodników. Zmiany zapiszesz jako datapack.</p>
        <button class="btn btn--primary" data-act="sys-editor">Edytor</button></section>
      <section class="sysdlg__sec"><h3>Co nowego</h3>
        <p class="sysdlg__note">Lista zmian w tej wersji gry.</p>
        <button class="btn" data-act="sys-news">Co nowego</button></section>
      <p class="sysdlg__ver">Wersja gry <b>${esc(GAME_VERSION)}</b></p>${close}`;
  }
  // Zapis
  return `<h2 id="sysTitle">Zapis gry</h2>
    <p class="sysdlg__note">Gra zapisuje się sama w slocie ${esc(String(ctx.slot ?? ''))} w tej przeglądarce. Tutaj zrobisz kopię zapasową.</p>
    <section class="sysdlg__sec"><h3>Plik na tym urządzeniu</h3>
      <p class="sysdlg__note">Plik JSON, który wczytasz z ekranu startowego (Importuj).</p>
      <button class="btn btn--primary" data-act="sys-file" ${ctx.busy ? 'disabled' : ''}>Zapisz plik</button></section>
    ${msg}${close}`;
}
