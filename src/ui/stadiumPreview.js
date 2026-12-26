// Podglądy ukrytych narzędzi (tools/stadion, tools/stroje) w nakładce. Otwierają je skróty
// Ctrl+Alt+T (stadion) i Ctrl+Alt+K (stroje) w głównym menu (src/app.js). Tylko podgląd, nic nie zmienia w grze.

let host = null;
let returnFocus = null;

function closePreview() {
  if (!host) return;
  document.removeEventListener('keydown', onKey, true);
  host.remove();
  host = null;
  returnFocus?.focus?.({ preventScroll: true });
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
  host = document.createElement('div');
  host.className = 'stadion-preview';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', title);
  host.innerHTML = `
    <div class="stadion-preview__bar">
      <span>${title}</span>
      <button type="button" class="btn btn--quiet" data-close>Zamknij <kbd>Esc</kbd></button>
    </div>
    <iframe class="stadion-preview__frame" title="${title}"></iframe>`;
  host.querySelector('iframe').src = new URL(path, document.baseURI).href;
  host.querySelector('[data-close]').addEventListener('click', closePreview);
  document.body.append(host);
  document.addEventListener('keydown', onKey, true);
  host.querySelector('[data-close]').focus({ preventScroll: true });
}

export function openStadiumPreview() {
  openToolPreview('tools/stadion/index.html', 'Podgląd stadionu 3D');
}

// Podgląd strojów (tools/stroje/index.html), skrót Ctrl+Alt+K w głównym menu
export function openKitPreview() {
  openToolPreview('tools/stroje/index.html', 'Podgląd strojów 3D');
}
