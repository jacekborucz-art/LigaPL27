// Podgląd stadionu 3D (tools/stadion/index.html) w nakładce. Narzędzie ukryte: otwiera je
// skrót Ctrl+T w głównym menu (src/app.js). Tylko podgląd, nic nie zmienia w grze.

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

export function openStadiumPreview() {
  if (host) return;
  returnFocus = document.activeElement;
  host = document.createElement('div');
  host.className = 'stadion-preview';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', 'Podgląd stadionu 3D');
  host.innerHTML = `
    <div class="stadion-preview__bar">
      <span>Podgląd stadionu 3D</span>
      <button type="button" class="btn btn--quiet" data-close>Zamknij <kbd>Esc</kbd></button>
    </div>
    <iframe class="stadion-preview__frame" title="Podgląd stadionu 3D"></iframe>`;
  host.querySelector('iframe').src = new URL('tools/stadion/index.html', document.baseURI).href;
  host.querySelector('[data-close]').addEventListener('click', closePreview);
  document.body.append(host);
  document.addEventListener('keydown', onKey, true);
  host.querySelector('[data-close]').focus({ preventScroll: true });
}
