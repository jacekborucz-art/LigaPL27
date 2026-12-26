// Podglądy narzędzi 3D (tools/stadion, tools/stroje) w nakładce. Otwierają je skróty Ctrl+Alt+T (stadion) i Ctrl+Alt+K
// (stroje) w głównym menu (src/app.js) oraz przycisk „Zobacz stadion” w Klub, Infrastruktura (dane klubu w adresie,
// src/ui/stadiumLink.js). Tylko podgląd, nic nie zmienia w grze.
import { esc } from './dom.js';

let host = null;
let returnFocus = null;
let backTo = null;

function closePreview() {
  if (!host) return;
  document.removeEventListener('keydown', onKey, true);
  host.remove();
  host = null;
  // Widok mógł się w tym czasie przerysować: wtedy fokus wraca na ten sam przycisk w nowym widoku
  const back = returnFocus?.isConnected ? returnFocus : backTo && document.querySelector(backTo);
  back?.focus?.({ preventScroll: true });
  backTo = null;
  returnFocus = null;
}

function onKey(ev) {
  if (ev.key !== 'Escape') return;
  ev.preventDefault();
  ev.stopPropagation();
  closePreview();
}

// Wspólna nakładka dla ukrytych narzędzi (tools/...): ten sam wygląd, inny plik i tytuł
function openToolPreview(path, title) {
  if (host) return;
  returnFocus = document.activeElement;
  const { act, phase } = returnFocus?.dataset ?? {};
  backTo = act === 'inf-view' ? `[data-act="inf-view"]${phase ? '[data-phase]' : ':not([data-phase])'}` : null;
  host = document.createElement('div');
  host.className = 'stadion-preview';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', title);
  host.innerHTML = `
    <div class="stadion-preview__bar">
      <span>${esc(title)}</span>
      <button type="button" class="btn btn--quiet" data-close>Zamknij <kbd>Esc</kbd></button>
    </div>
    <iframe class="stadion-preview__frame" title="${esc(title)}"></iframe>`;
  const frame = host.querySelector('iframe');
  // Esc działa także po kliknięciu w widok 3D (klawisze trafiają wtedy do ramki)
  frame.addEventListener('load', () => frame.contentWindow?.addEventListener('keydown', onKey, true));
  frame.src = new URL(path, document.baseURI).href;
  host.querySelector('[data-close]').addEventListener('click', closePreview);
  document.body.append(host);
  document.addEventListener('keydown', onKey, true);
  host.querySelector('[data-close]').focus({ preventScroll: true });
}

/** hash: dane stadionu klubu (stadiumHash); bez nich pełne narzędzie z panelem ustawień. */
export function openStadiumPreview({ hash = '', title = 'Podgląd stadionu 3D' } = {}) {
  openToolPreview(`tools/stadion/index.html${hash}`, title);
}

// Podgląd strojów (tools/stroje/index.html), skrót Ctrl+Alt+K w głównym menu
export function openKitPreview() {
  openToolPreview('tools/stroje/index.html', 'Podgląd strojów 3D');
}
