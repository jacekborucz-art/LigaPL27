// Logo sponsorów: jedno wejście dla widoków gry (logoHtml), strojów i stadionu 3D (sponsorMark). Wczytuje je też strona
// podglądu tools/stadion, dlatego jedyny import to dom.js. Pliki: assets/sponsors/<slug>.webp, 480 x 192, przezroczyste tło,
// jeden ciemny kolor (generator: tools/sponsor-logos.mjs). Firma bez pliku pokazuje nazwę. Opis: docs/stadion-integracja.md, rozdz. 6.
import { esc } from './dom.js';

const MAX_NAME = 48;
/** Nazwa firmy z umowy albo z adresu: litery, cyfry, spacje i kilka znaków; pusta, gdy nie nadaje się do pokazania. */
export function cleanFirm(name) {
  const s = typeof name === 'string' ? name.replace(/[^\p{L}\p{N} .,&'+-]/gu, '').replace(/\s+/g, ' ').trim() : '';
  return s.slice(0, MAX_NAME).trim();
}

/** „Bank Regionalny Północ” -> „bank-regionalny-polnoc” */
export const logoSlug = (name) => cleanFirm(name).replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Firmy z logo: nazwy i kolejność jak w FIRMS (src/career/sponsors.js), tak samo w generatorze. */
export const LOGO_NAMES = [
  'Bank Regionalny Północ', 'Bank Kupiecki Warta', 'Bank Inwestycyjny Horyzont', 'Bank Rodzinny Dolina', 'Bank Pomorski Kotwica',
  'Towarzystwo Ubezpieczeń Tarcza', 'Ubezpieczenia Spokojna Głowa', 'Grupa Ubezpieczeniowa Opoka',
  'Grupa Energetyczna Iskra', 'Zielona Moc Energia', 'Elektrownie Wschodnie', 'Ciepłownie Miejskie Żar',
  'Paliwa Bałtyckie', 'Stacje Paliw Szlak', 'Rafineria Nadodrzańska',
  'Telekom Fala', 'Sieć Komórkowa Zasięg', 'Światłowody Puls',
  'Grupa Budowlana Fundament', 'Mosty i Drogi Granit', 'Osiedla Słoneczne Deweloper',
  'Trafny Typ Zakłady', 'Złoty Strzał Bukmacher', 'Kursownik Zakłady',
  'Kodex Systemy IT', 'Chmura Danych Nimbus', 'Programiści Północy',
  'Spedycja Karawana', 'Logistyka Szeroki Tor', 'Transport Szybka Paczka',
  'Sieć Sklepów Koszyk', 'Markety Swojskie', 'Hurtownia Spiżarnia',
  'Salony Aut Rondo', 'Opony Przyczepność', 'Warsztaty Tłok',
  'Mleczarnia Biała Łąka', 'Piekarnie Złoty Kłos', 'Wody Źródlane Kaskada',
];
/** Pliki w assets/sponsors/ (tests/sponsorLogos.test.mjs pilnuje zgodności z katalogiem). */
export const LOGO_FILES = LOGO_NAMES.map((n) => `${logoSlug(n)}.webp`);

/** Znak firmy: { name, slug, url }; url = null, gdy firma nie ma logo (wtedy pokazujemy nazwę). */
export function sponsorMark(name, files = LOGO_FILES) {
  const slug = logoSlug(name);
  const file = slug ? files.find((f) => f.replace(/\.(svg|webp|png)$/, '') === slug) : null;
  return { name: cleanFirm(name), slug, url: file ? new URL(`../../assets/sponsors/${file}`, import.meta.url).href : null };
}

/** Znak firmy w HTML: obraz na jasnej płytce (.sp-logo w app.css) albo nazwa tekstem. opts.cls: dodatkowa klasa obrazu. */
export function logoHtml(name, { cls = '' } = {}) {
  const { url } = sponsorMark(name);
  if (!url) return `<b>${esc(name)}</b>`;
  return `<img class="${esc(`sp-logo ${cls}`.trim())}" src="${esc(url)}" alt="${esc(name)}" title="${esc(name)}" width="120" height="48" decoding="async">`;
}

/** Obraz znaku się nie wczytał (brak pliku, brak sieci): w jego miejsce wchodzi nazwa firmy. */
export function logoFailed(img) {
  if (!img?.classList?.contains('sp-logo')) return false;
  const b = img.ownerDocument.createElement('b');
  b.textContent = img.alt;
  img.replaceWith(b);
  return true;
}
// Zdarzenie error nie wędruje w górę drzewa, dlatego nasłuch w fazie przechwytywania obejmuje każdy widok
if (typeof document !== 'undefined') document.addEventListener('error', (e) => logoFailed(e.target), true);

// ------------------------------------------------------------ Rysowanie na bandzie
export const AD_LIGHT = '#F4F5F2';
export const AD_DARK_BG = '#12263F';
const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const lumHex = (h) => lum(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
export const adContrast = (a, b) => ratio(lumHex(a), lumHex(b));

/** Tło pod logo: jasne albo ciemne, zależnie od tego, na którym większa część znaku ma kontrast 3:1. rgba: piksele z canvasu. */
export function logoGround(rgba) {
  const L = lumHex(AD_LIGHT); const D = lumHex(AD_DARK_BG); let light = 0; let dark = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const x = lum(rgba[i], rgba[i + 1], rgba[i + 2]);
    if (ratio(x, L) >= 3) light += 1;
    if (ratio(x, D) >= 3) dark += 1;
  }
  return dark > light ? AD_DARK_BG : AD_LIGHT;
}

/** Obrys widocznego znaku w obrazie w x h: [x, y, szerokość, wysokość] bez przezroczystych marginesów; pusty obraz: null. */
export function logoBox(rgba, w, h) {
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] < 16) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Nazwa w polu w x h: jeden albo dwa wiersze, ten podział, który daje większe litery. measure(tekst) = szerokość przy literze 1.
 * Zwraca { lines, size }: każdy wiersz mieści się w szerokości, a wszystkie (odstęp LINE) w wysokości.
 */
export const LINE = 1.08;
export function fitName(name, w, h, measure, maxSize = Infinity) {
  const words = name.split(' '); const splits = [[name]];
  for (let i = 1; i < words.length; i++) splits.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  let best = null;
  for (const lines of splits) {
    const size = Math.min(maxSize, w / Math.max(...lines.map(measure)), h / (lines.length * LINE));
    if (!best || size > best.size + 1e-9) best = { lines, size };
  }
  return best;
}
