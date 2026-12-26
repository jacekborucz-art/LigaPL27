// Przekazanie wyglądu stadionu (src/career/stadiumSpec.js) do podglądu 3D (tools/stadion/index.html) w adresie po znaku #.
// Bez importów z gry (tylko sponsorLogos.js): ten sam plik wczytuje gra i strona podglądu. Dane po # nie idą do sieci i działają offline.
// Odczyt przepuszcza tylko wartości z listy, więc ręcznie zmieniony adres nie wstawi niczego do strony.
// Format i lista zmian w podglądzie: docs/stadion-integracja.md, rozdz. 6.

import { cleanFirm } from './sponsorLogos.js';

const SIDES = ['main', 'opp', 'end1', 'end2'];
const PREFIX = '#gra1:'; // 1 = wersja formatu
const MAX_ADS = 8; // jak MAX_BOARD_ADS w stadiumSpec.js
const HEX = /^[0-9a-f]{6}$/i;
const ENUM = {
  corners: ['open', 'low'], cornerForm: ['arc', 'block', 'pavilion'], roofType: ['none', 'main', 'stands', 'ring', 'glass'],
  roofForm: ['sheet', 'plate', 'mono', 'fold', 'vault', 'cushion', 'opening'],
  facade: ['open', 'concrete', 'brick', 'perforated', 'truss', 'glass'], lightType: ['none', 'masts', 'lattice', 'roof'],
  board: ['none', 'corner', 'end1', 'end2', 'opp', 'center'], surface: ['natural', 'artificial', 'hybrid'],
  adsLayout: ['sides', 'perimeter'],
};
const all4 = (x) => Object.fromEntries(SIDES.map((s) => [s, x]));

/** Specyfikacja -> stan podglądu (nazwy pól jak w obiekcie state w tools/stadion/index.html). */
export function specToState(spec) {
  const k = spec.look;
  return {
    preset: 'custom', stands: { ...spec.stands }, colors: { ...spec.seatColors }, corners: spec.corners, cornerForm: k.cornerForm,
    roofType: k.roofType, roofForm: all4(k.roofForm), facade: all4(k.facade), lightType: k.lights, lamps: k.lights !== 'none',
    board: k.board, vip: spec.vip, track: spec.track, surface: k.surface,
    ads: { layout: spec.ads.layout, rows: spec.ads.rows, names: (spec.ads.names ?? []).map(cleanFirm).filter(Boolean).slice(0, MAX_ADS) },
    works: spec.build ? { sides: [...spec.build.sides], progress: Math.round(spec.build.progress * 100) / 100 } : null,
  };
}

/** Fragment adresu dla ramki, np. tools/stadion/index.html#gra1:s=4444&c=low... */
export function stadiumHash(spec) {
  const s = specToState(spec); const hex = (x) => x.replace('#', '');
  const p = new URLSearchParams({
    s: SIDES.map((k) => s.stands[k]).join(''), k: SIDES.map((k) => hex(s.colors[k])).join('.'), c: s.corners, cf: s.cornerForm,
    rt: s.roofType, rf: s.roofForm.main, f: s.facade.main, l: s.lightType, b: s.board, v: s.vip ? 1 : 0, t: s.track ? 1 : 0,
    g: s.surface, a: s.ads.layout, ar: s.ads.rows,
  });
  if (s.ads.names.length) p.set('an', s.ads.names.join('|'));
  if (s.works) { p.set('w', s.works.sides.join('.')); p.set('wp', Math.round(s.works.progress * 100)); }
  return PREFIX + p;
}

/** Odczyt adresu w podglądzie: stan do Object.assign(state, ...) albo null (brak danych, zły format, nieznana wartość). */
export function readStadiumHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith(PREFIX) || hash.length > 3000) return null;
  const p = new URLSearchParams(hash.slice(PREFIX.length));
  const one = (key, list) => (list.includes(p.get(key)) ? p.get(key) : null);
  const s = p.get('s') ?? ''; const colors = (p.get('k') ?? '').split('.');
  if (!/^[0-5]{4}$/.test(s) || colors.length !== 4 || !colors.every((x) => HEX.test(x))) return null;
  const e = {
    corners: one('c', ENUM.corners), cornerForm: one('cf', ENUM.cornerForm), roofType: one('rt', ENUM.roofType),
    lightType: one('l', ENUM.lightType), board: one('b', ENUM.board), surface: one('g', ENUM.surface),
  };
  const rf = one('rf', ENUM.roofForm); const f = one('f', ENUM.facade); const a = one('a', ENUM.adsLayout); const ar = one('ar', ['1', '2']);
  if (Object.values(e).includes(null) || !rf || !f || !a || !ar) return null;
  const sides = (p.get('w') ?? '').split('.').filter((x) => SIDES.includes(x));
  return {
    preset: 'custom', ...e, stands: Object.fromEntries(SIDES.map((k, i) => [k, Number(s[i])])),
    colors: Object.fromEntries(SIDES.map((k, i) => [k, `#${colors[i].toLowerCase()}`])),
    roofForm: all4(rf), facade: all4(f), lamps: e.lightType !== 'none', vip: p.get('v') === '1', track: p.get('t') === '1',
    ads: { layout: a, rows: Number(ar), names: (p.get('an') ?? '').split('|').map(cleanFirm).filter(Boolean).slice(0, MAX_ADS) },
    works: p.has('w') ? { sides, progress: Math.min(1, Math.max(0, (Number(p.get('wp')) || 0) / 100)) } : null,
  };
}
