// Stroje klubu w grze, tylko do oglądania: koszulka 3D w Klub > Sponsorzy ([data-kit-mount="full"], kitPanel.js i sponsorsView.js)
// i płaska miniatura w Kadrze ([data-kit-mount="mini"]). Komplety z barw klubu i strefy z umów: src/career/kits.js.
// Model 3D (tools/stroje, three.js) wczytuje się dopiero po wejściu do Sponsorów. Jeden podgląd na całą grę: przerysowanie
// ekranu przenosi go do nowego kontenera, a 20 s po wyjściu z zakładki zwalnia pamięć. Opis: docs/stroje-gra.md.
import { anyClub } from '../season/season.js';
import { LEAGUES, ZONES, kitForClub, kitBySet, kitZones, zonePrints, kitPlayer, resolvePrint } from '../career/kits.js';
import { crestHtml } from './crest.js';
import { esc } from './dom.js';
import { kitSvg } from './kitSvg.js';
import { sponsorMark } from './sponsorLogos.js'; // wspólne logo stadionu i strojów

const RELEASE_MS = 20000;
const SET_LABELS = { home: 'komplet główny', away: 'komplet wyjazdowy', third: 'komplet alternatywny', gk: 'główny strój bramkarza', gkAway: 'wyjazdowy strój bramkarza', gkThird: 'alternatywny strój bramkarza' };
const NO_COLORS = 'Klub nie ma zapisanych barw. Pokazuję domyślne, zmienisz je w Edytorze.';

let modulePromise = null; // wczytany raz moduł 3D
let viewer = null; // KitViewer
let box = null; // element z obrazem 3D, przenoszony między przerysowaniami
let creating = false;
let failed = false; // brak WebGL albo pliku: zostaje płaska koszulka
let releaseTimer = 0;
let current = null; // ostatnio pokazane dane: { key, zone }
let wanted = null; // dane dla bieżącego ekranu
let pick = null; // klik w strefę na modelu

/** Dane do pokazania bez DOM: komplet, nadruki z umów, naszywka ligi i zawodnik na plecach. */
export function kitViewData(game, set = 'home', zone = '') {
  const club = anyClub(game.clubId);
  const kits = kitForClub(club);
  const kit = kitBySet(kits, set);
  // Bez ensureSponsors: listę obok rysuje sponsorsView, który umowy już przygotował
  const contracts = game.sponsors?.clubs?.[game.clubId]?.contracts ?? [];
  return {
    club, missing: kits.missing, set, zone: ZONES.some((z) => z.id === zone) ? zone : null,
    spec: {
      cut: kit.cut, shirt: kit.shirt, shorts: kit.shorts, socks: kit.socks, print: resolvePrint(kit), prints: zonePrints(kitZones(contracts, game.date)),
      maker: false, league: LEAGUES.find((l) => l.level === club?.tier) ?? null, shortsNumber: true, ...kitPlayer(game, set.startsWith('gk')),
    },
  };
}

// ---------------------------------------------------------------- herb jako obraz dla malarza
const crests = new Map();
function crestImage(club) {
  if (!club) return Promise.resolve(null);
  const t = document.createElement('template');
  t.innerHTML = crestHtml(club, { size: 128 }); // te same zasady co w całej grze: nowy herb, własny z Edytora albo tarcza
  const img = t.content.querySelector('img'); const svg = t.content.querySelector('svg');
  if (svg) { svg.setAttribute('width', '400'); svg.setAttribute('height', '480'); } // bez wymiarów część przeglądarek nie rysuje SVG na canvasie
  const src = img?.getAttribute('src') ?? (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}` : null);
  if (!src) return Promise.resolve(null);
  if (!crests.has(src)) {
    crests.clear(); // jeden klub naraz
    const el = new Image(); el.src = src;
    crests.set(src, el.decode().then(() => el, () => null));
  }
  return crests.get(src);
}

// ---------------------------------------------------------------- logo firm z umów
const logos = new Map(); // adres i część -> Promise(płótno z samym kształtem albo null)
const SIGN = 0.29; // znak graficzny zajmuje lewe 139 z 480 px pliku, dalej jest nazwa (tools/sponsor-logos.mjs)
/** Logo przycięte do znaku albo null (brak pliku, tło bez przezroczystości): wtedy strefa pokazuje nazwę firmy. sign: sam znak graficzny. */
function logoImage(url, sign = false) {
  if (!url) return Promise.resolve(null);
  const key = `${url}${sign ? '#znak' : ''}`;
  if (!logos.has(key)) {
    const el = new Image(); el.src = url;
    logos.set(key, el.decode().then(() => {
      const w = Math.round(el.naturalWidth * (sign ? SIGN : 1)); const h = el.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.drawImage(el, 0, 0);
      const px = x.getImageData(0, 0, w, h).data;
      let x0 = w; let y0 = h; let x1 = -1; let y1 = -1; let n = 0;
      for (let i = 0; i < w * h; i++) {
        if (px[i * 4 + 3] < 24) continue;
        const cx = i % w; const cy = (i - cx) / w; n++;
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      }
      if (!n || n > w * h * 0.97) return null; // pełne tło po pokolorowaniu dałoby prostokąt
      const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(c, -x0, -y0);
      return out;
    }).catch(() => null));
  }
  return logos.get(key);
}
/** Znak pakietu partnerów (trzy sylwetki kibiców, celowo bez podobieństwa do znaków marek), gdy klub nie ma żadnego partnera z nazwą. */
let packMark = null;
function packLogo() {
  if (packMark) return packMark;
  const c = document.createElement('canvas'); c.width = 400; c.height = 170;
  const x = c.getContext('2d');
  for (const [cx, k] of [[70, 0.8], [200, 1], [330, 0.8]]) {
    x.beginPath(); x.arc(cx, 170 - 128 * k, 40 * k, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(cx, 170, 74 * k, Math.PI, 0); x.fill();
  }
  return (packMark = c);
}
/** Znaki partnerów obok siebie, każdy w polu tej samej wielkości. */
function logoRow(list) {
  const W = 170; const H = 170; const gap = 45;
  const c = document.createElement('canvas'); c.width = list.length * (W + gap) - gap; c.height = H;
  const x = c.getContext('2d');
  list.forEach((l, i) => {
    const f = Math.min(W / l.width, H / l.height); const w = l.width * f; const h = l.height * f;
    x.drawImage(l, i * (W + gap) + (W - w) / 2, (H - h) / 2, w, h);
  });
  return c;
}
async function printLogo(p) {
  if (!p.mark) return null;
  if (!p.pack) return logoImage(sponsorMark(p.text).url);
  // Jedna firma: pełne logo. Dwie i trzy: same znaki, bo napisy w polu 8 cm byłyby nieczytelne
  const many = p.pack.length > 1;
  const list = (await Promise.all(p.pack.map((n) => logoImage(sponsorMark(n).url, many)))).filter(Boolean);
  return !list.length ? packLogo() : many ? logoRow(list) : list[0];
}
async function withLogos(prints) {
  const out = await Promise.all(Object.entries(prints).map(async ([id, p]) => [id, { text: p.text, logo: await printLogo(p) }]));
  return Object.fromEntries(out);
}

// ---------------------------------------------------------------- podgląd 3D
function release() {
  clearTimeout(releaseTimer);
  viewer?.dispose();
  viewer = null; box = null; current = null;
}
const flatHtml = (d, note) => `${kitSvg(d.spec, `Koszulka klubu, ${SET_LABELS[d.set] ?? SET_LABELS.home}`)}<p class="kit3d-note">${esc(note)}</p>`;

async function paint() {
  const d = wanted; const v = viewer;
  if (!d || !v) return;
  const [crestImg, prints] = await Promise.all([crestImage(d.club), withLogos(d.spec.prints)]);
  if (viewer !== v || wanted !== d) return; // w tym czasie wybrano coś innego
  const zone = d.zone;
  const key = JSON.stringify([d.club?.id, d.spec, crestImg?.src?.slice(0, 200), crestImg?.src?.length]);
  const moved = !current || current.zone !== zone;
  if (moved || current.key !== key) v.setKit({ ...d.spec, prints, crestImg, showName: !!d.spec.name, showZones: 'active', activeZone: zone });
  if (moved) { v.userZoomed = false; if (zone) v.focusZone(zone); else v.setPreset('full', -0.32); }
  current = { key, zone };
}

function attach(host) {
  clearTimeout(releaseTimer);
  host.replaceChildren(box);
  box.setAttribute('aria-label', `Koszulka 3D, ${SET_LABELS[wanted.set] ?? SET_LABELS.home}. Obracasz przeciągnięciem, strefy wybierasz też z listy.`);
  if (wanted.missing) { const p = document.createElement('p'); p.className = 'kit3d-note'; p.textContent = NO_COLORS; host.append(p); }
  viewer.resume();
  paint();
}
const fullHost = () => document.querySelector('[data-kit-mount="full"]');

async function create() {
  creating = true;
  try {
    modulePromise ??= import('../../tools/stroje/kit3d.js');
    const { KitViewer } = await modulePromise;
    if (!fullHost()) return; // gracz wyszedł z zakładki przed wczytaniem
    const el = document.createElement('div');
    el.className = 'kit3d'; el.setAttribute('role', 'img');
    const v = await KitViewer.create(el, {
      embedded: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onZone: (id) => { if (ZONES.some((z) => z.id === id)) pick?.(id); },
      onDetach: () => { clearTimeout(releaseTimer); releaseTimer = setTimeout(release, RELEASE_MS); },
      onLost: () => { release(); const h = fullHost(); if (h) mountFull(h); }, // telefon odebrał kontekst graficzny: budowa od nowa
    });
    viewer = v; box = el;
    const host = fullHost();
    if (host) attach(host); // bez kontenera pętla sama zgłosi onDetach i zwolni pamięć
  } catch (e) {
    console.error(e);
    failed = true; modulePromise = null;
    const host = fullHost();
    if (host && wanted) host.innerHTML = flatHtml(wanted, 'Podgląd 3D nie działa w tej przeglądarce.');
  } finally { creating = false; }
}

function mountFull(host) {
  if (viewer) { attach(host); return; }
  host.innerHTML = flatHtml(wanted, failed ? 'Podgląd 3D nie działa w tej przeglądarce.' : wanted.missing ? NO_COLORS : 'Wczytuję podgląd 3D.');
  if (!creating && !failed) create();
}

/** Po każdym przerysowaniu ekranu gry (renderHub w app.js). onZone(id): klik w strefę na koszulce. */
export function mountKits(root, game, { onZone } = {}) {
  for (const el of root.querySelectorAll('[data-kit-mount="mini"]')) {
    const d = kitViewData(game, el.dataset.kit);
    el.innerHTML = kitSvg(d.spec, `Koszulka klubu, ${SET_LABELS[d.set] ?? SET_LABELS.home}`);
  }
  const host = root.querySelector('[data-kit-mount="full"]');
  if (!host) return;
  pick = onZone ?? null;
  wanted = kitViewData(game, host.dataset.kit, host.dataset.zone);
  mountFull(host);
}
