// Strzałki ruchu na ekranie składu i w oknie meczu (docs/strzalki-ruchu.md): na PC przytrzymanie PRAWEGO przycisku myszy na zawodniku
// i przeciągnięcie rysuje strzałkę przyciąganą do 8 kierunków (bez osobnego trybu; samo kliknięcie prawym otwiera menu
// zawodnika, a w nim „Ruch w ataku”, także na telefonie). Kierunek względny do strony zawodnika (snapDir
// w arrowsView.js); niedozwolony na pozycji: komunikat zamiast zmiany.
import { snapDir, arrowVec, arrowKind } from './arrowsView.js';
import { arrowLabel } from '../data/playerInstructions.js';

const THRESHOLD = 14;

/** Domyślne opcje: Skład i taktyka (boisko pionowe 68 x 100, żeton .slot-btn). Okno meczu podaje własne (matchdayView.js). */
const DEFAULTS = {
  itemSel: '.tac .pitch2 .slot-btn[data-pid][data-dirs]', // żeton zawodnika z dozwolonymi kierunkami (data-pid, data-sx, data-sy, data-dirs, data-adir)
  leftSel: '.tac.is-arrows .slot-btn[data-act="tarrow-pick"][data-pid]', // dawny tryb strzałek: lewy przycisk (null: tylko prawy)
  dotSel: '.slot-btn__dot', // kółko żetonu (od niego zaczyna się strzałka)
  svgSel: 'svg.pa', // warstwa strzałek w boisku
  markerPrefix: 'tpa', // przedrostek znaczników grotów w warstwie
  endPoint: (sx, sy, v) => [(sx + v.dx) * 0.68, 100 - sy - v.dy], // koniec strzałki w układzie viewBox warstwy
  canDraw: () => true, // false: rysowanie wyłączone (np. boisko poziome na telefonie), zostaje menu zawodnika
};

/**
 * root: element ekranu (delegacja zdarzeń). onSet(pid, dir) zapisuje kierunek, onReject(tekst) pokazuje powód.
 * Opcje itemSel, leftSel, dotSel, svgSel, markerPrefix, endPoint, canDraw mają wartości domyślne ze Składu.
 * Zwraca funkcję zdejmującą nasłuch z okna (okno meczu jest montowane przy każdym meczu).
 */
export function mountArrowDraw(root, { onSet, onReject, ...opts }) {
  const { itemSel, leftSel, dotSel, svgSel, markerPrefix, endPoint, canDraw } = { ...DEFAULTS, ...opts };
  const off = new AbortController();
  const on = { signal: off.signal };
  let pending = null;
  let draw = null;
  let suppressUntil = 0;

  root.addEventListener('pointerdown', (ev) => {
    if (draw || !ev.isPrimary || ev.pointerType === 'touch' || !canDraw()) return;
    // Prawy przycisk na zawodniku (zawsze) albo lewy w dawnym trybie strzałek
    const el = ev.button === 2 ? ev.target.closest(itemSel)
      : ev.button === 0 && leftSel ? ev.target.closest(leftSel) : null;
    if (!el || !el.dataset.dirs) return;
    pending = { el, x: ev.clientX, y: ev.clientY, id: ev.pointerId, right: ev.button === 2 };
  }, on);

  window.addEventListener('pointermove', (ev) => {
    if (!pending || ev.pointerId !== pending.id) return;
    if (!draw) {
      if (Math.hypot(ev.clientX - pending.x, ev.clientY - pending.y) < THRESHOLD) return;
      const pitch = pending.el.closest('.pitch2');
      const svg = pitch?.querySelector(svgSel);
      if (!svg) { pending = null; return; }
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      svg.appendChild(path);
      draw = { ...pending, pitch, svg, path, dir: null };
      pitch.classList.add('is-drawing');
    }
    ev.preventDefault();
    const { el, pitch, path } = draw;
    const r = pitch.getBoundingClientRect();
    const b = el.querySelector(dotSel)?.getBoundingClientRect() ?? el.getBoundingClientRect();
    const cx = b.left + b.width / 2; const cy = b.top + b.height / 2;
    const sx = Number(el.dataset.sx); const sy = Number(el.dataset.sy);
    const dir = snapDir(ev.clientX - cx, ev.clientY - cy, sx);
    const ok = !!dir && el.dataset.dirs.split(' ').includes(dir);
    draw.dir = ok ? dir : null;
    // Podgląd: strzałka przyciągnięta do kierunku (dozwolony) albo linia do kursora (niedozwolony)
    // Warstwa strzałek jest przesunięta w górę o różnicę między środkiem kółka a środkiem przycisku (CSS .tac .pitch2 > .pa)
    const sh = (el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2) - cy;
    const vb = (px, py) => `${((px - r.left) / r.width * 68).toFixed(2)} ${((py + sh - r.top) / r.height * 100).toFixed(2)}`;
    let end;
    if (ok) { const [ex, ey] = endPoint(sx, sy, arrowVec(dir, sx)); end = `${ex.toFixed(2)} ${ey.toFixed(2)}`; }
    else end = vb(ev.clientX, ev.clientY);
    path.setAttribute('d', `M${vb(cx, cy)}L${end}`);
    path.setAttribute('class', `pa__l pa__l--${ok ? arrowKind(dir) : 'bad'} pa__l--preview`);
    if (ok) path.setAttribute('marker-end', `url(#${markerPrefix}-${arrowKind(dir)})`); else path.removeAttribute('marker-end');
    pitch.dataset.drawHint = ok ? arrowLabel(dir) : 'Ten kierunek nie pasuje do pozycji';
  }, { passive: false, ...on });

  let deferred = null; // menu zawodnika wstrzymane, póki prawy przycisk jest wciśnięty (system wysyła „contextmenu” przy wciśnięciu)
  let passThrough = false;
  const end = (commit) => {
    const d = draw; const p = pending; const menu = deferred;
    draw = null; pending = null; deferred = null;
    if (!d) {
      // Bez przeciągnięcia, prawy przycisk: zawodnik ze strzałką traci ją (bez menu); bez strzałki: menu zawodnika
      if (commit && p?.right && p.el.dataset.adir) {
        suppressUntil = performance.now() + 600;
        onSet(p.el.dataset.pid, '');
        return;
      }
      if (commit && menu && p?.el?.isConnected) {
        passThrough = true;
        try { p.el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: menu.x, clientY: menu.y, button: 2, buttons: 0 })); } finally { passThrough = false; }
      }
      return;
    }
    d.path.remove();
    d.pitch.classList.remove('is-drawing');
    delete d.pitch.dataset.drawHint;
    suppressUntil = performance.now() + 600;
    if (!commit) return;
    if (d.dir) onSet(d.el.dataset.pid, d.dir);
    else onReject('Ten kierunek nie pasuje do pozycji zawodnika. Dozwolone kierunki: menu zawodnika (prawy przycisk), „Ruch w ataku”.');
  };
  // Prawy przycisk na zawodniku: menu (gry i przeglądarki) nie otwiera się w trakcie ani po narysowaniu strzałki.
  // Gdy system wysyła „contextmenu” już przy wciśnięciu, menu czeka do puszczenia przycisku (bez ruchu: pokazujemy je).
  root.addEventListener('contextmenu', (ev) => {
    if (passThrough) return;
    // Po rysowaniu kursor bywa już poza zawodnikiem: blokujemy też menu przeglądarki (Wstecz, Odśwież) w całym ekranie
    if (draw || performance.now() < suppressUntil) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    if (pending?.right) {
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (!pending.el.dataset.adir) deferred = { x: ev.clientX, y: ev.clientY };
    }
  }, { capture: true, ...on });
  window.addEventListener('pointerup', (ev) => { if (pending && ev.pointerId === pending.id) end(true); }, on);
  window.addEventListener('pointercancel', (ev) => { if (pending && ev.pointerId === pending.id) end(false); }, on);
  window.addEventListener('keydown', (ev) => { if (draw && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false); } }, { capture: true, ...on });
  // Po narysowaniu przeglądarka wysyła „click”: nie otwieramy wtedy kompasu ani wyboru zawodnika
  root.addEventListener('click', (ev) => { if (performance.now() < suppressUntil && ev.target.closest(itemSel)) { ev.preventDefault(); ev.stopPropagation(); } }, { capture: true, ...on });
  return () => off.abort();
}
