// Logo sponsorów (src/ui/sponsorLogos.js): spis plików, znak firmy, dane band w podglądzie stadionu 3D.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOGO_FILES, LOGO_NAMES, sponsorMark, logoSlug, logoHtml, logoFailed, cleanFirm, logoGround, logoBox, fitName, LINE, adContrast, AD_LIGHT, AD_DARK_BG } from '../src/ui/sponsorLogos.js';
import { stadiumSpec, boardAds, MAX_BOARD_ADS, GAME_AD } from '../src/career/stadiumSpec.js';
import { stadiumHash, readStadiumHash } from '../src/ui/stadiumLink.js';
import '../src/ui/sponsorsView.js';
import '../src/ui/kitPanel.js';

const root = new URL('..', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');

test('spis logo zgadza się z katalogiem i z firmami w grze, nazwy plików ASCII', () => {
  assert.deepEqual([...LOGO_FILES].sort(), fs.readdirSync(new URL('assets/sponsors/', root)).sort());
  assert.ok(LOGO_FILES.every((f) => /^[a-z0-9-]+\.webp$/.test(f)));
  const src = read('src/career/sponsors.js'); const block = src.slice(src.indexOf('const FIRMS'), src.indexOf('const KIT ='));
  const firms = [...block.matchAll(/\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])).filter((n) => LOGO_NAMES.includes(n) || n.includes(' '));
  assert.deepEqual(LOGO_NAMES, firms);
});

test('znak firmy: adres pliku albo nazwa, tekst zawsze przez esc', () => {
  assert.equal(logoSlug('Mleczarnia Biała Łąka'), 'mleczarnia-biala-laka');
  const m = sponsorMark('Bank Regionalny Północ');
  assert.match(m.url, /\/assets\/sponsors\/bank-regionalny-polnoc\.webp$/); assert.ok(fs.existsSync(new URL(m.url)));
  assert.match(logoHtml('Telekom Fala'), /^<img class="sp-logo" src="[^"]+telekom-fala\.webp" alt="Telekom Fala"/);
  assert.equal(sponsorMark('Velkor Sport').url, null); assert.equal(logoHtml('Velkor Sport'), '<b>Velkor Sport</b>');
  assert.equal(logoHtml('<img onerror=x>'), '<b>&lt;img onerror=x&gt;</b>');
  for (const bad of ['', null, undefined, '../../x', '__proto__']) assert.equal(sponsorMark(bad).url, null);
  assert.equal(cleanFirm('  A|B<script>  &  Syn '), 'ABscript & Syn');
});

test('plik się nie wczytał: obraz zamienia się w nazwę, inne obrazy zostają', () => {
  let put = null;
  const img = (cls) => ({ alt: 'Telekom <Fala>', classList: { contains: (c) => c === cls }, ownerDocument: { createElement: (tag) => ({ tag }) }, replaceWith: (x) => { put = x; } });
  assert.equal(logoFailed(img('crest')), false); assert.equal(put, null); assert.equal(logoFailed(null), false);
  assert.equal(logoFailed(img('sp-logo')), true); assert.deepEqual(put, { tag: 'b', textContent: 'Telekom <Fala>' });
});

const con = (slot, name, annual, o = {}) => ({ slot, name, industry: 'x', annual, start: '2026-07-01', end: '2027-06-30', ...o });
const withContracts = (contracts, id = 'widzew') => ({ clubId: id, date: '2026-10-01', sponsors: { clubs: { [id]: { contracts } } } });
const boards = (spots) => con('boards', 'Reklamy na bandach', 8, { industry: 'firmy z regionu', spots });

test('bandy: najpierw firmy z umów, sprzedane miejsca na bandach z puli bez powtórzeń', () => {
  const own = ['Bank Regionalny Północ', 'Telekom Fala', 'Velkor Sport', 'Warsztaty Tłok'];
  const g = withContracts([con('partners', 'Pakiet partnerów lokalnych', 9, { firms: ['Warsztaty Tłok', 'Telekom Fala'] }), boards(3),
    con('sleeve', 'Telekom Fala', 3), con('main', 'Bank Regionalny Północ', 7), con('kit', 'Velkor Sport', 2), con('naming', 'Paliwa Bałtyckie', 9, { end: '2026-09-30' })]);
  const before = JSON.stringify(g); const names = boardAds(g, 'widzew');
  assert.deepEqual(names.slice(0, 4), own); assert.equal(names.length, 7);
  assert.ok(names.slice(4).every((n) => LOGO_NAMES.includes(n) && sponsorMark(n).url));
  assert.equal(new Set(names).size, 7); assert.ok(!names.some((n) => /regionu|Pakiet|Reklamy/.test(n)));
  assert.deepEqual(boardAds(g, 'widzew'), names, 'te same reklamy przy każdym wejściu'); assert.equal(JSON.stringify(g), before, 'tylko odczyt');
  g.sponsors.clubs.widzew.contracts[1].spots = 0;
  assert.deepEqual(boardAds(g, 'widzew'), own, 'bez sprzedanych band tylko firmy klubu');
  assert.deepEqual(readStadiumHash(stadiumHash(stadiumSpec(g, 'widzew'))).ads.names, own);
  g.sponsors.clubs.widzew.contracts.push(...LOGO_NAMES.map((n) => con('extra', n, 1)));
  assert.equal(boardAds(g, 'widzew').length, MAX_BOARD_ADS); assert.ok(readStadiumHash(stadiumHash(stadiumSpec(g, 'widzew'))), 'najdłuższy adres się czyta');
});

test('bandy: klub bez firm bierze pulę według id klubu, a bez puli nazwę gry', () => {
  const a = boardAds({}, 'widzew');
  assert.equal(a.length, 4); assert.ok(a.every((n) => LOGO_NAMES.includes(n)));
  assert.deepEqual(boardAds(withContracts([]), 'widzew'), a); assert.notDeepEqual(boardAds({}, 'korona'), a);
  assert.deepEqual(boardAds(withContracts([boards(3)]), 'widzew', []), [GAME_AD]);
  assert.deepEqual(boardAds(withContracts([con('main', 'Velkor Sport', 1)]), 'widzew', ['Telekom Fala']), ['Velkor Sport', 'Telekom Fala', GAME_AD]);
  assert.equal(GAME_AD, 'Liga27');
});

test('banda: nazwa mieści się w module, tło daje kontrast', () => {
  const measure = (t) => t.length * 0.6;
  for (const name of [...LOGO_NAMES, 'Velkor Sport', GAME_AD, 'X'.repeat(48)]) for (const w of [2.5, 5.5]) {
    const { lines, size } = fitName(name, w, 0.7, measure, 0.6);
    assert.equal(lines.join(' '), name); assert.ok(lines.every((l) => measure(l) * size <= w + 1e-9)); assert.ok(lines.length * LINE * size <= 0.7 + 1e-9);
  }
  assert.equal(logoGround([20, 70, 122, 255, 0, 0, 0, 0]), AD_LIGHT); assert.equal(logoGround([255, 240, 200, 255]), AD_DARK_BG);
  const px = new Uint8Array(4 * 3 * 4); px[(1 * 4 + 1) * 4 + 3] = 255; px[(1 * 4 + 2) * 4 + 3] = 255;
  assert.deepEqual(logoBox(px, 4, 3), [1, 1, 2, 1]); assert.equal(logoBox(new Uint8Array(16), 2, 2), null);
  const html = read('tools/stadion/index.html'); const pairs = [...html.match(/const AD_BG = (.*);/)[1].matchAll(/'(#\w{6})', '(#\w{6})'/g)];
  assert.equal(pairs.length, 4); for (const [, a, b] of pairs) assert.ok(adContrast(a, b) >= 4.5, `${a} ${b}`);
});
