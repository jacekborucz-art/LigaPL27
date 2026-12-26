// Stroje klubu: trzy komplety zawodników z pola i trzy bramkarza wyliczone z barw klubu, strefy sponsorów z umów, kolory nadruku.
// Jedno źródło dla gry (src/ui/kitView.js) i dema (tools/stroje przez kitdata.js). Czysta logika: bez DOM, importów i zapisu.
// Kompletów nie ma w zapisie gry; barwy zmienia tylko Edytor. Wymiary w cm to szacunki [SZAC]. Opis: docs/stroje-gra.md.

/** Wyłącznik logo firm na stroju (włączone: decyzja właściciela, Dec 26, 2026). false albo brak pliku = nazwa firmy z umowy. */
export const KIT_LOGOS = true;
export const PACK_LOGOS = 3; // tyle logo partnerów mieści jedna strefa pakietu

export const WHITE = '#F4F5F2';
export const BLACK = '#17191D';
export const ANTHRACITE = '#2A2F37';

export const KIT_KEYS = ['home', 'away', 'third'];
export const KIT_NAMES = { home: 'główny', away: 'wyjazdowy', third: 'alternatywny' };
export const GROUP_NAMES = { outfield: 'Zawodnicy z pola', gk: 'Bramkarz' };

// Wzory: szachownica i pasy skośne tylko w komplecie alternatywnym (decyzja właściciela).
export const PATTERNS = [
  { id: 'solid', label: 'jednolity', kits: KIT_KEYS },
  { id: 'vstripes', label: 'pasy pionowe', kits: KIT_KEYS },
  { id: 'halves', label: 'połowy', kits: KIT_KEYS },
  { id: 'hoops', label: 'pasy poziome', kits: KIT_KEYS },
  { id: 'checker', label: 'szachownica', kits: ['third'] },
  { id: 'diagonal', label: 'pasy skośne', kits: ['third'] },
];
export const patternAllowed = (pattern, kitKey) => !!PATTERNS.find((p) => p.id === pattern)?.kits.includes(kitKey);

// Strefy sponsorów: limit logo równy liczbie stref. box = największy nadruk [szer, wys] w cm [SZAC].
// Hierarchia: pierś największa, rękaw i plecy mniejsze, spodenki małe, getry opcjonalnie.
// Prawy rękaw nie jest strefą: nosi naszywkę ligi (decyzja eksperta marketingu, LEAGUES niżej).
// contract: miejsce z umów sponsorskich gry (src/career/sponsors.js, SLOT_NAMES). Spodenki z przodu i z tyłu to jeden pakiet partnerów.
export const ZONES = [
  { id: 'chest', label: 'Pierś', where: 'przód koszulki', contract: 'main', box: [25, 10] },
  { id: 'nape', label: 'Plecy nad numerem', where: 'pod kołnierzem', contract: 'partners', box: [8, 3] },
  { id: 'back', label: 'Plecy pod numerem', where: 'tył koszulki', contract: 'sleeve', box: [20, 6] },
  { id: 'sleeveL', label: 'Lewy rękaw', where: 'zewnętrzna strona', contract: 'sleeve', box: [9, 7] },
  { id: 'shorts', label: 'Spodenki przód', where: 'prawa nogawka', contract: 'partners', box: [8, 5] },
  { id: 'shortsBack', label: 'Spodenki tył', where: 'prawa nogawka', contract: 'partners', box: [8, 5] },
  { id: 'socks', label: 'Getry', where: 'pod opaską, obie', contract: 'partners', box: [6, 3], optional: true },
];
/** Producent strojów: stałe miejsce na prawej piersi (umowa kit), poza listą stref sponsorów. */
export const MAKER_ZONE = { id: 'maker', label: 'Producent strojów', where: 'prawa pierś', contract: 'kit', box: [8, 3.4] };
export const MAX_LOGOS = ZONES.length;
export const SIZE_SCALE = { S: 0.72, M: 0.86, L: 1 };
export const SIZE_NAMES = { S: 'mały', M: 'średni', L: 'duży' };

// Stałe elementy stroju [SZAC]
export const FIXED = {
  crest: { h: 7.5, shortsH: 5.5 }, // herb: lewa pierś i lewa nogawka z przodu
  maker: { box: [5, 5], shortsBox: [4, 3], socksBox: [3.4, 2.4], fill: 0.82 }, // producent: prawa pierś, mniejszy niż sponsor
  name: { h: 7, min: 5, max: 8 }, // nazwisko nad numerem, wielkie litery
  number: { h: 28, min: 25, max: 35 }, // numer na plecach
  shortsNumber: { h: 10 }, // mały numer z tyłu lewej nogawki
  // naszywka ligi: prawy rękaw, zewnętrzna oś, środek 7,5 cm pod szwem barku, obwódka 0,3 cm
  leaguePatch: { h: 7, w: 5.8, s: 7.5, line: 0.3 },
  // płytka pod numerem (pasy i obręcze): stała szerokość dla wszystkich numerów, wysokość numeru + 2 x 1,5 cm
  plate: { w: 30, padX: 2, padY: 1.5, r: 1.5, line: 0.3 },
  // jasna płytka pod logo sponsora na wzorze: margines 1 cm wokół logo, lekko zaokrąglone rogi; mieści się w polu strefy
  // (padMax: najwyżej 1/5 wysokości strefy, więc na karku ok. 0,5 cm, inaczej logo w strefie 3 cm byłoby za małe)
  logoPlate: { pad: 1, padMax: 0.2, r: 0.8 },
};

// Naszywka ligi: neutralna tarcza z nazwą ligi, bez znaków towarowych rozgrywek (decyzja właściciela).
// III i IV liga bez naszywki. patch: tło, obwódka, napis, piłka.
export const LEAGUES = [
  { level: 1, name: 'Ekstraklasa', patch: { bg: '#17223A', line: '#C9A54A', ink: '#F4F5F2', mark: '#C9A54A' } },
  { level: 2, name: '1 Liga', patch: { bg: '#1D2B35', line: '#B9C3CB', ink: '#F4F5F2', mark: '#B9C3CB' } },
  { level: 3, name: '2 Liga', patch: { bg: '#2A2F37', line: '#B48D66', ink: '#F4F5F2', mark: '#B48D66' } },
  { level: 4, name: 'III liga', patch: null },
  { level: 5, name: 'IV liga', patch: null },
];

// ------------------------------------------------------------------ kolory
export const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const rgbToHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, t) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance(h) { const [r, g, b] = hexToRgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
export function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
export const minContrast = (ink, backs) => Math.min(...backs.map((b) => contrast(ink, b)));
export const normHex = (h) => (/^#[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : '#808080');

function toLab(h) {
  const [r, g, b] = hexToRgb(h).map(lin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
/** Różnica barw CIEDE2000 (0 = ten sam kolor, ok. 20+ = wyraźnie różne stroje). */
export function deltaE(h1, h2) {
  const [L1, a1, b1] = toLab(h1), [L2, a2, b2] = toLab(h2), rad = Math.PI / 180;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h1p = (Math.atan2(b1, a1p) / rad + 360) % 360, h2p = (Math.atan2(b2, a2p) / rad + 360) % 360;
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) { if (Math.abs(h1p - h2p) > 180) hbp += h1p + h2p < 360 ? 360 : -360; hbp /= 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTh = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}

// ------------------------------------------------------------------ czytelny nadruk
export const CONTRAST_OK = 3; // duże znaki (numer, nazwisko, logo): próg 3:1 (WCAG, duży tekst)
export const CONTRAST_WEAK = 2; // poniżej: krótka informacja dla gracza

/** Kolory tła pod nadrukiem danej części stroju (wzór tonalny liczy się jak jednolity). */
export function backdrop(part) {
  if (!part.pattern || part.pattern === 'solid' || deltaE(part.c1, part.c2) < 6) return [part.c1];
  return [part.c1, part.c2];
}
/** Kolory pod logo producenta (prawa pierś zawodnika): na połowach leży ono w całości na pierwszym kolorze. */
export const makerBacks = (shirt) => (shirt.pattern === 'halves' ? [shirt.c1] : backdrop(shirt));

/**
 * Auto kolor nadruku: akcent, gdy kontrast wystarcza, inaczej biel albo czerń.
 * Gdy wzór łączy jasne i ciemne pola (żaden kolor nie ma 3:1 z obydwoma), numer dostaje obrys w drugim kolorze.
 */
export function autoInk(backs, accent) {
  if (accent) {
    const c = minContrast(accent, backs);
    if (c >= CONTRAST_OK && !backs.some((b) => deltaE(b, accent) < 8)) return { color: accent, source: 'akcent', contrast: c };
  }
  const w = minContrast(WHITE, backs), k = minContrast(BLACK, backs);
  const color = w >= k ? WHITE : BLACK;
  return { color, source: w >= k ? 'biały' : 'czarny', contrast: Math.max(w, k) };
}
/** Obrys potrzebny, gdy kolor nadruku nie ma 3:1 ze wszystkimi polami wzoru. */
export function outlineFor(ink, backs) {
  if (minContrast(ink, backs) >= CONTRAST_OK) return null;
  return contrast(ink, WHITE) >= contrast(ink, BLACK) ? WHITE : BLACK;
}

// ------------------------------------------------------------------ płytka pod numerem (pasy i obręcze)
export const PLATE_PATTERNS = ['vstripes', 'hoops'];
export const CREAM = '#F1EAD8';
export const LIGHT_KIT = 0.65; // [SZAC] średnia luminancja dwóch kolorów pasów, od której strój jest jasny (biel z mocnym kolorem to ok. 0,55 do 0,6)
export const CONTRAST_PLATE = 4.5; // numer na płytce: co najmniej 4,5:1

/** Najmniej przyciemniony odcień pasa, na którym któraś z barw stroju, biel albo czerń ma 4,5:1 (np. stroje bramkarzy). */
function readablePlate(base, cands) {
  for (let t = 0; t <= 40; t++) {
    const p = t ? mix(base, BLACK, t / 100) : base;
    if (cands.some((c) => c && contrast(c, p) >= CONTRAST_PLATE)) return p;
  }
  return base;
}
/** Kolor płytki: ciemniejszy z kolorów pasów (w razie potrzeby jeszcze przyciemniony); przy jasnym stroju biały albo kremowy. null = bez płytki. */
export function plateColor(shirt) {
  if (!PLATE_PATTERNS.includes(shirt.pattern)) return null;
  const b = backdrop(shirt);
  if (b.length < 2) return null; // pasy tonalne czyta się jak strój jednolity
  if ((luminance(b[0]) + luminance(b[1])) / 2 > LIGHT_KIT) return b.some((c) => deltaE(c, WHITE) < 8) ? WHITE : CREAM;
  return readablePlate(luminance(b[0]) <= luminance(b[1]) ? b[0] : b[1], [shirt.trim, shirt.c1, shirt.c2, WHITE, BLACK]);
}
/**
 * Numer na płytce: pierwszy kolor z kontrastem co najmniej 4,5:1 (preferowany, barwy stroju, biały, czarny).
 * Gdy żaden go nie ma, najlepszy z nich i obrys tylko jako dodatek.
 */
export function plateInk(plate, preferred, kitColors = []) {
  const cands = [preferred, ...kitColors, WHITE, BLACK].filter(Boolean);
  const ok = cands.find((c) => contrast(c, plate) >= CONTRAST_PLATE);
  if (ok) return { color: ok, outline: null };
  const best = cands.reduce((m, c) => (contrast(c, plate) > contrast(m, plate) ? c : m));
  return { color: best, outline: luminance(best) > 0.3 ? BLACK : WHITE };
}
/** Linia brzegowa płytki (0,3 cm): ciemniejszy odcień płytki. */
export const plateLine = (plate) => mix(plate, BLACK, luminance(plate) > 0.5 ? 0.17 : 0.34);
// ------------------------------------------------------------------ logo sponsora i producenta na wzorze (decyzja eksperta marketingu, Dec 26, 2026)
// Tło z dwóch kolorów (pasy, obręcze, połowy, szachownica, skos): logo potrzebuje co najmniej 4,5:1 z każdym polem.
// Gdy żaden kolor tego nie daje, logo stoi na jasnej płytce (biała albo kremowa). Nazwisko to tekst, więc zostaje z obrysem.
export const CONTRAST_LOGO = 4.5;
/** Margines płytki w cm dla strefy o wysokości h (cm). */
export const logoPlatePad = (h) => Math.min(FIXED.logoPlate.pad, h * FIXED.logoPlate.padMax);
/** Płytka pod logo: biel ze stroju (ten sam odcień co białe pasy), gdy biel w nim jest, inaczej kremowa. */
export const logoPlateColor = (kitColors) => kitColors.find((c) => c && deltaE(c, WHITE) < 8) ?? CREAM;
/**
 * Logo na wzorze z dwóch kolorów: pierwszy kolor z 4,5:1 na każdym polu (nadruk kompletu, barwy części, biały, czarny).
 * Bez takiego koloru: płytka, a logo w barwie stroju (w razie potrzeby przyciemnionej) albo czarne.
 */
export function logoOnPattern(backs, cands, kitColors) {
  const ok = [...cands, WHITE, BLACK].find((c) => c && minContrast(c, backs) >= CONTRAST_LOGO);
  if (ok) return { color: ok, plate: null };
  const plate = logoPlateColor(kitColors);
  const inks = [...kitColors.filter(Boolean).flatMap((c) => [c, mix(c, BLACK, 0.3)]), BLACK];
  return { color: inks.find((c) => contrast(c, plate) >= CONTRAST_LOGO) ?? BLACK, plate };
}

/** Nazwisko na pasach: kolor numeru i cienki obrys (ok. 0,4 cm), gdy kolor nie ma 3:1 ze wszystkimi pasami. */
export function nameOutline(ink, backs, plate) {
  if (minContrast(ink, backs) >= CONTRAST_OK) return null;
  if (plate && contrast(plate, ink) >= CONTRAST_OK) return plate;
  return contrast(ink, WHITE) >= contrast(ink, BLACK) ? WHITE : BLACK;
}

// ------------------------------------------------------------------ komplety z barw klubu
const isDark = (c) => luminance(c) < 0.16;
const isLight = (c) => luminance(c) > 0.5;
const bestOf = (cands, score) => cands.reduce((b, c) => (score(c) > score(b) ? c : b));
const accentOn = (base, opts) => {
  const ok = opts.find((c) => contrast(c, base) >= 2.2 && deltaE(c, base) > 15);
  return ok ?? (contrast(WHITE, base) >= contrast(BLACK, base) ? WHITE : BLACK);
};

function makeKit({ cut, pattern = 'solid', c1, c2, trim, shorts, shortsTrim, socks, socksTrim }) {
  return {
    cut: { collar: cut.collar, sleeve: cut.sleeve },
    shirt: { pattern, c1, c2: c2 ?? trim, trim },
    shorts: { color: shorts, trim: shortsTrim, sideStripe: true },
    socks: { color: socks, trim: socksTrim },
    print: { mode: 'auto', color: null },
  };
}

/** Trzy komplety zawodników z pola (główny, wyjazdowy, alternatywny) z dwóch barw klubu. */
export function deriveOutfield(club) {
  const [c1, c2] = club.colors.map(normHex);
  const home = makeKit({
    cut: { collar: 'crew', sleeve: 'short' }, pattern: club.homePattern ?? 'solid', c1, c2, trim: c2,
    shorts: deltaE(c1, c2) > 10 ? c2 : c1, shortsTrim: c1, socks: c1, socksTrim: c2,
  });
  // Wyjazdowy: odwrócone barwy, a gdy obie są ciemne (albo obie jasne) biel lub grafit z akcentem barwy 1.
  let base, acc;
  if (deltaE(c1, c2) >= 25 && !(isDark(c1) && isDark(c2)) && !(isLight(c1) && isLight(c2))) { base = c2; acc = c1; }
  else if (luminance(c1) < 0.4) { base = WHITE; acc = c1; }
  else { base = ANTHRACITE; acc = c1; }
  const away = makeKit({
    cut: { collar: 'v', sleeve: 'short' }, c1: base, c2: acc, trim: acc,
    shorts: acc, shortsTrim: base, socks: base, socksTrim: acc,
  });
  // Alternatywny: ciemny lub stonowany wariant barw, inny od obu poprzednich, wzór tonalny skośny.
  const used = [home.shirt.c1, away.shirt.c1];
  // przyciemniamy tylko barwy ciemniejsze (żółć i pomarańcz po przyciemnieniu robią się oliwkowe i brązowe)
  const deep = (c) => (luminance(c) < 0.3 ? [mix(c, BLACK, 0.6)] : []);
  const cands = [...(isLight(c2) ? [] : [c2]), ...deep(c1), ANTHRACITE, ...(isLight(c2) ? [] : deep(c2)), mix(c1, WHITE, 0.78), '#C9CED5', WHITE, BLACK];
  const third0 = cands.find((c) => used.every((u) => deltaE(c, u) >= 22)) ?? bestOf(cands, (c) => Math.min(...used.map((u) => deltaE(c, u))));
  const tAcc = accentOn(third0, [c1, c2].filter((c) => deltaE(c, third0) > 15));
  const third = makeKit({
    cut: { collar: 'crew', sleeve: 'short' }, pattern: 'diagonal', c1: third0,
    c2: mix(third0, luminance(third0) < 0.3 ? WHITE : BLACK, 0.1), trim: tAcc,
    shorts: third0, shortsTrim: tAcc, socks: third0, socksTrim: tAcc,
  });
  return { home, away, third };
}

// Typowe barwy bramkarskie; wybór: najdalej od wszystkich strojów z pola klubu i od siebie nawzajem.
export const GK_POOL = ['#C5EE3B', '#FF7A1A', '#7A3FC4', '#14B3C4', '#E8458B', '#2A2F37', '#F2D21B', '#3A9E4F', '#8F98A3', '#2457D6'];

export const outfieldColors = (kits) => KIT_KEYS.flatMap((k) => backdrop(kits[k].shirt));

/** Trzy komplety bramkarza: kolory odległe od strojów z pola (min. różnica barw rośnie zachłannie). */
export function deriveGk(outfield) {
  const avoid = outfieldColors(outfield);
  const picks = [];
  for (let i = 0; i < 3; i++) {
    const score = (c) => Math.min(...avoid.map((a) => deltaE(c, a)), ...picks.map((p) => deltaE(c, p) * 1.15));
    picks.push(bestOf(GK_POOL.filter((c) => !picks.includes(c)), score));
  }
  const kits = {};
  KIT_KEYS.forEach((k, i) => {
    const g = picks[i];
    const trim = contrast(BLACK, g) >= contrast(WHITE, g) ? BLACK : WHITE;
    kits[k] = makeKit({
      cut: { collar: 'crew', sleeve: 'long' }, c1: g, c2: mix(g, BLACK, 0.16), trim,
      shorts: g, shortsTrim: trim, socks: g, socksTrim: trim,
    });
  });
  return kits;
}

export function deriveClubKits(club) {
  const outfield = deriveOutfield(club);
  return { outfield, gk: deriveGk(outfield) };
}

/** Mecz: rywal zmienia strój przy kolizji barw; bramkarze dostają komplet odległy od pola obu drużyn. */
export const CLASH = 20; // [SZAC] próg różnicy barw (CIEDE2000)
const setDist = (A, B) => Math.min(...A.flatMap((a) => B.map((b) => deltaE(a, b))));
export function matchKits(home, away) {
  const hOut = backdrop(home.outfield.home.shirt);
  const pick = (opts, ok, dist) => opts.find(ok) ?? opts.reduce((b, k) => (dist(k) > dist(b) ? k : b));
  const aKey = pick(KIT_KEYS, (k) => setDist(backdrop(away.outfield[k].shirt), hOut) >= CLASH, (k) => setDist(backdrop(away.outfield[k].shirt), hOut));
  const aOut = backdrop(away.outfield[aKey].shirt);
  const field = [...hOut, ...aOut];
  const gkDist = (team, k, extra = []) => setDist(backdrop(team.gk[k].shirt), [...field, ...extra]);
  const hGk = pick(KIT_KEYS, (k) => gkDist(home, k) >= CLASH, (k) => gkDist(home, k));
  const hGkCol = backdrop(home.gk[hGk].shirt);
  const aGk = pick(KIT_KEYS, (k) => gkDist(away, k, hGkCol) >= CLASH, (k) => gkDist(away, k, hGkCol));
  return {
    home: { out: 'home', gk: hGk, gkDist: gkDist(home, hGk) },
    away: { out: aKey, outDist: setDist(aOut, hOut), gk: aGk, gkDist: gkDist(away, aGk, hGkCol) },
  };
}

/** Kolor nadruku kompletu: automatyczny (akcent, biel albo czerń, płytka pod numerem na pasach) albo ręczny (tylko demo). */
export function resolvePrint(k) {
  const backs = backdrop(k.shirt), plate = plateColor(k.shirt);
  let color, outline = null, source = null;
  if (k.print.mode === 'auto') {
    if (plate) ({ color, outline } = plateInk(plate, k.shirt.trim, [k.shirt.c1, k.shirt.c2]));
    else { const a = autoInk(backs, k.shirt.trim); color = a.color; outline = outlineFor(a.color, backs); source = a.source; }
  } else {
    color = k.print.mode === 'white' ? WHITE : k.print.mode === 'black' ? BLACK : k.print.mode === 'accent' ? k.shirt.trim : k.print.color ?? WHITE;
  }
  const out = { color, outline, mode: k.print.mode, source, plate, contrast: plate ? contrast(color, plate) : minContrast(color, backs) };
  if (plate) {
    out.plateLine = plateLine(plate);
    out.name = { color, outline: nameOutline(color, backs, plate), outlineCm: 0.4 };
  }
  return out;
}

// ------------------------------------------------------------------ gra: komplety klubu i strefy z umów
const HEX = /^#[0-9a-f]{6}$/i;
export const DEFAULT_COLORS = ['#1E6B3A', '#F3F6F1']; // te same co tarcza klubu bez barw (src/ui/crest.js)

/** Dwie barwy klubu do kompletów; missing = klub nie ma żadnej poprawnej barwy i dostaje domyślne. */
export function kitColorsOf(club) {
  const ok = (club?.colors ?? []).slice(0, 2).filter((c) => typeof c === 'string' && HEX.test(c));
  if (!ok.length) return { colors: [...DEFAULT_COLORS], missing: true };
  if (ok.length === 1) ok.push(contrast(WHITE, ok[0]) >= contrast(BLACK, ok[0]) ? WHITE : BLACK);
  return { colors: ok, missing: false };
}

/** Komplety klubu: { main, away, alt, gk: { main, away, alt }, missing }. */
export function kitForClub(club) {
  const { colors, missing } = kitColorsOf(club);
  const { outfield: o, gk } = deriveClubKits({ colors, ...(patternAllowed(club?.homePattern, 'home') ? { homePattern: club.homePattern } : {}) });
  return { main: o.home, away: o.away, alt: o.third, gk: { main: gk.home, away: gk.away, alt: gk.third }, missing };
}
/** Komplet po nazwie z przełącznika (home, away, third, gk, gkAway, gkThird); nieznana nazwa daje główny. */
export function kitBySet(kits, set) {
  return { home: kits.main, away: kits.away, third: kits.alt, gk: kits.gk.main, gkAway: kits.gk.away, gkThird: kits.gk.alt }[set] ?? kits.main;
}

/** Strefy z umów klubu na dzień date: state free (brak umowy), active (umowa trwa) albo expired (po dacie końca). */
export function kitZones(contracts, date) {
  // Partnerzy: firmy z pakietu (każda płaci równą część) i umowy „Partner dodatkowy” (slot extra), od najwyższej kwoty
  const live = (contracts ?? []).filter((c) => !(c.end < date));
  const partners = live.flatMap((c) => (c.slot === 'extra' && c.name ? [[c.name, c.annual ?? 0]]
    : c.slot === 'partners' ? (c.firms ?? []).map((n) => [n, (c.annual ?? 0) / c.firms.length]) : []))
    .sort((a, b) => b[1] - a[1]).slice(0, PACK_LOGOS).map(([n]) => n);
  return [...ZONES, MAKER_ZONE].map((z) => {
    const all = z.contract ? (contracts ?? []).filter((c) => c.slot === z.contract) : [];
    const c = all.find((x) => !(x.end < date)) ?? all[0] ?? null;
    return { ...z, state: !c ? 'free' : c.end < date ? 'expired' : 'active', name: c?.name ?? null, contractId: c?.id ?? null, end: c?.end ?? null, firms: z.contract === 'partners' ? partners : [] };
  });
}
/** Nadruk stref: nazwa z umowy, czy pokazać logo (src/ui/sponsorLogos.js), a w pakiecie partnerów firmy obok siebie (pusto = znak pakietu). */
export function zonePrints(zones, { logos = KIT_LOGOS } = {}) {
  return Object.fromEntries(zones.filter((z) => z.state === 'active' && z.name)
    .map((z) => [z.id, { text: z.name, mark: logos, pack: z.contract === 'partners' ? z.firms : null }]));
}

/** Zawodnik na plecach: najlepszy z numerem (bramkarz dla stroju bramkarza). Tylko odczyt; kontrakt nie jest potrzebny. */
export function kitPlayer(game, gk = false) {
  const nums = game?.shirts?.[game.clubId] ?? {};
  let best = null;
  for (const [id, number] of Object.entries(nums)) {
    const p = game.world?.players?.[id];
    if (!p || p.clubId !== game.clubId || (p.pos === 'BR') !== gk) continue;
    if (!best || (p.ovr ?? 0) > best.ovr) best = { name: String(p.name ?? '').trim().split(/\s+/).pop() ?? '', number, ovr: p.ovr ?? 0 };
  }
  return best ? { name: best.name, number: best.number } : { name: '', number: gk ? 1 : 9 };
}
