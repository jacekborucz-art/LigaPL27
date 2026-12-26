// Tekstury kompletu na canvasie: kolor (wzór, wykończenia, nadruki) i maska (G = szorstkość, R = nadruk bez faktury).
// Rysunek w centymetrach stroju: każda część ma własne odwzorowanie (u dookoła, wysokość albo długość).
import { TORSO_H, SHORTS, SOCK, SLEEVE_TEX_LEN, sleeveSpec, profile, clamp } from './kitgeo.js';
import { FIXED, ZONES, MAKER_ZONE, SIZE_SCALE, BRANDS, backdrop, makerBacks, autoInk, WHITE, BLACK, minContrast, mix, luminance, CONTRAST_OK, logoOnPattern, logoPlatePad } from './kitdata.js';

export const LED = '#FFB21A';
const TAU = Math.PI * 2;
const FONT = {
  c700: (s) => `700 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`,
  c500: (s) => `500 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`,
  b600: (s) => `600 ${s}px Barlow, system-ui, sans-serif`,
};
const CAP = {}; // wysokość wersaliku / rozmiar fontu
// R = gładkość nadruku (bez faktury siatki), G = szorstkość. Płytka: gładka, półmatowa. Naszywka: gładka, matowa.
// Płytka pod logo: gładka jak nadruk, ale prawie tak matowa jak dzianina, więc biel płytki i białych pasów wygląda tak samo.
const MASK = { base: 'rgb(0,199,0)', print: 'rgb(255,104,0)', crest: 'rgb(150,150,0)', rib: 'rgb(0,214,0)', plate: 'rgb(240,150,0)', patch: 'rgb(255,226,0)', logoPlate: 'rgb(230,185,0)' };

export async function loadFonts() {
  await Promise.all([FONT.c700(64), FONT.c500(64), FONT.b600(64)].map((f) => document.fonts.load(f, 'AĄŻ09kx')));
  const c = document.createElement('canvas').getContext('2d');
  for (const k of Object.keys(FONT)) { c.font = FONT[k](200); const m = c.measureText('H'); CAP[k] = m.actualBoundingBoxAscent / 200 || 0.7; }
  c.font = FONT.c700(200); CAP.digit = c.measureText('0').actualBoundingBoxAscent / 200 || CAP.c700;
}

export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- normalne: faktura siatki i ściągacza
function heightToNormal(hgt, size, strength) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  const H = (x, y) => hgt[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * size + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
/** Siatka koszulkowa: przesunięte rzędy okrągłych oczek (ok. 3 mm) i drobne prążki dzianiny. */
export function knitTile(size = 256) {
  const hgt = new Float32Array(size * size), cols = 8, rows = 9, cw = size / cols, rh = size / rows, rad = cw * 0.3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0.5 + 0.08 * Math.cos((TAU * x) / (cw / 2));
    for (let r = -1; r <= rows; r++) {
      const cy = (r + 0.5) * rh, off = r % 2 ? cw / 2 : 0;
      if (Math.abs(y - cy) > rad * 2.2) continue;
      for (let q = -1; q <= cols; q++) {
        const cx = (q + 0.5) * cw + off, ddx = x - cx, ddy = y - cy;
        h -= 0.55 * Math.exp(-(ddx * ddx + ddy * ddy) / (rad * rad));
      }
    }
    hgt[y * size + x] = h;
  }
  return heightToNormal(hgt, size, 0.9);
}
/** Ściągacz: pionowe prążki (kołnierz, mankiety, getry); cross = siła poprzecznego splotu. */
export function ribTile(size = 128, ribs = 12, cross = 0.05) {
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hgt[y * size + x] = 0.5 + 0.5 * Math.cos((TAU * x * ribs) / size) + cross * Math.cos((TAU * y * 16) / size);
  return heightToNormal(hgt, size, 0.55);
}

// ---------------------------------------------------------------- pomocnicze
function tracked(ctx, text, x, y, track, align = 'center') {
  const ws = [...text].map((ch) => ctx.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + track * (ws.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const out = [];
  [...text].forEach((ch, i) => { out.push([ch, cx]); cx += ws[i] + track; });
  return { total, draw: (fn) => out.forEach(([ch, px]) => fn(ch, px, y)) };
}
/** Lokalny układ w cm: 1 jednostka = 1 px w pionie, 1 cm = k jednostek, poziomo skala sx/sy. */
function local(ctx, res, xPx, yPx, sx, sy) { ctx.setTransform((res * sx) / sy, 0, 0, res, res * xPx, res * yPx); return sy; }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ---------------------------------------------------------------- logo marek (fikcyjne)
const MARKS = {
  spark(ctx, s) { const r = s / 2; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * 0.24 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); },
  brackets(ctx, s) { // romb z dwóch nawiasów: jeden kształt z otworem, bez zadziorów na styku
    const r = s / 2;
    ctx.beginPath();
    for (const [x, y] of [[-0.15, -1], [0.15, -1], [1, 0], [0.15, 1], [-0.15, 1], [-1, 0]]) ctx.lineTo(x * r, y * r);
    ctx.closePath();
    ctx.moveTo(-0.6 * r, 0); ctx.lineTo(0, -0.72 * r); ctx.lineTo(0.6 * r, 0); ctx.lineTo(0, 0.72 * r); ctx.closePath();
    ctx.fill('evenodd');
  },
  wave(ctx, s) {
    ctx.lineWidth = s * 0.15; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); for (let x = -s / 2; x <= s / 2 + 0.01; x += s / 20) ctx.lineTo(x, i * s * 0.3 + Math.sin(((x / s) * TAU) * 1.1) * s * 0.09); ctx.stroke(); }
  },
  drops(ctx, s) { const w = s * 0.26; for (let i = 0; i < 3; i++) { roundRect(ctx, -s / 2 + i * (w + s * 0.11), -s / 2 + i * s * 0.18, w, s - i * s * 0.18, w * 0.3); ctx.fill(); } },
  maker(ctx, s) { // producent: stylizowane "V" z poziomym cięciem (bez przezroczystości, bo maska musi zostać pełna)
    const r = s / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(-r * 1.1, -r * 1.1, r * 2.2, r * 0.98); ctx.rect(-r * 1.1, r * 0.04, r * 2.2, r * 1.1); ctx.clip();
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.7); ctx.lineTo(-r * 0.42, -r * 0.7); ctx.lineTo(0, r * 0.25); ctx.lineTo(r * 0.42, -r * 0.7); ctx.lineTo(r, -r * 0.7); ctx.lineTo(r * 0.12, r * 0.95); ctx.lineTo(-r * 0.12, r * 0.95); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
};
/** Nazwa firmy z umowy (gra): 1 do 3 wierszy, podział na wiersze z największą literą w pudełku w×h. */
function textLayout(ctx, text, w, h) {
  const words = String(text).trim().split(/\s+/), LEAD = 1.42, F = 100, cap = CAP.c700;
  ctx.font = FONT.c700(F);
  let best = null;
  const tryLines = (lines) => {
    const natW = Math.max(...lines.map((l) => ctx.measureText(l).width)) / (cap * F), natH = 1 + (lines.length - 1) * LEAD;
    const s = Math.min(w / natW, h / natH);
    if (!best || s > best.s) best = { lines, s, natW, natH };
  };
  const n = words.length, part = (a, b) => words.slice(a, b).join(' ');
  tryLines([part(0, n)]);
  for (let i = 1; i < n; i++) { tryLines([part(0, i), part(i, n)]); for (let j = i + 1; j < n; j++) tryLines([part(0, i), part(i, j), part(j, n)]); }
  const { lines, s, natW, natH } = best, fs = s / cap;
  ctx.font = FONT.c700(fs);
  const m = ctx.measureText(lines[0]), z = ctx.measureText(lines[lines.length - 1]), first = (-natH * s) / 2 + s, last = first + (lines.length - 1) * LEAD * s;
  return { lines, s, fs, first, step: LEAD * s, box: [(-natW * s) / 2, first - Math.max(s, m.actualBoundingBoxAscent), (natW * s) / 2, last + Math.max(0, z.actualBoundingBoxDescent)] };
}
/** Układ logo marki w pudełku w×h (jednostki lokalne), środek w (0,0); box = faktyczny obrys z wydłużeniami dolnymi (np. "g"). */
function brandLayout(ctx, brand, w, h) {
  if (brand.logo) { // płótno logo z assets/sponsors (gra, wyłącznik KIT_LOGOS w src/career/kits.js)
    const f = Math.min(w / brand.logo.width, h / brand.logo.height), lw = brand.logo.width * f, lh = brand.logo.height * f;
    return { img: brand.logo, box: [-lw / 2, -lh / 2, lw / 2, lh / 2] };
  }
  if (brand.text) return textLayout(ctx, brand.text, w, h);
  const f = brand.font, cap = CAP[f], measureAt = 100;
  ctx.font = FONT[f](measureAt);
  const tr = tracked(ctx, brand.word, 0, 0, brand.track * measureAt), wordW = tr.total / (cap * measureAt); // w jednostkach wysokości wersaliku
  const hasMark = brand.mark && brand.mark !== 'none', markS = 1.3, gap = 0.4, sub = brand.sub ? 0.46 : 0;
  const natW = (hasMark ? markS + gap : 0) + wordW, natH = Math.max(hasMark ? markS : 1, 1 + (sub ? 0.2 + sub : 0));
  const s = Math.min(w / natW, h / natH); // wysokość wersaliku w jednostkach
  const x0 = (-natW * s) / 2, yMid = sub ? -(0.2 + sub) * s * 0.5 : 0, base = yMid + s / 2, fs = s / cap;
  let top = hasMark ? (-markS * s) / 2 : yMid - s / 2, bot = hasMark ? (markS * s) / 2 : base;
  ctx.font = FONT[f](fs);
  const wm = ctx.measureText(brand.word);
  top = Math.min(top, base - wm.actualBoundingBoxAscent); bot = Math.max(bot, base + wm.actualBoundingBoxDescent);
  const L = { brand, s, x0, base, fs, hasMark, markS, gap, sub, box: null };
  if (sub) {
    L.fs2 = (sub * s) / CAP.b600; L.subBase = base + (0.2 + sub) * s;
    ctx.font = FONT.b600(L.fs2);
    bot = Math.max(bot, L.subBase + ctx.measureText(brand.sub).actualBoundingBoxDescent);
  }
  L.box = [x0, top, x0 + natW * s, bot];
  return L;
}
/** Logo z pliku to sam kształt (przezroczyste tło): dostaje kolor nadruku, więc zasada kontrastu działa jak przy tekście. */
let tintCanvas = null;
function tinted(img, ink) {
  const c = (tintCanvas ??= makeCanvas(1, 1)), x = c.getContext('2d');
  c.width = img.width; c.height = img.height; // zmiana rozmiaru czyści płótno
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = ink; x.fillRect(0, 0, c.width, c.height);
  return c;
}
/** Rysuje logo według układu z brandLayout. */
function drawBrandLayout(ctx, L, ink) {
  if (L.img) { ctx.drawImage(tinted(L.img, ink), L.box[0], L.box[1], L.box[2] - L.box[0], L.box[3] - L.box[1]); return; }
  if (L.lines) {
    ctx.fillStyle = ink; ctx.font = FONT.c700(L.fs); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    L.lines.forEach((l, i) => ctx.fillText(l, 0, L.first + i * L.step));
    ctx.textAlign = 'left';
    return;
  }
  const { brand, s, x0, base, fs, hasMark, markS, gap, sub } = L;
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  if (hasMark) { ctx.save(); ctx.translate(x0 + (markS * s) / 2, 0); MARKS[brand.mark](ctx, markS * s); ctx.restore(); }
  const wx = x0 + (hasMark ? (markS + gap) * s : 0);
  ctx.font = FONT[brand.font](fs); ctx.textBaseline = 'alphabetic';
  const t2 = tracked(ctx, brand.word, wx, base, brand.track * fs, 'left');
  t2.draw((ch, px, py) => ctx.fillText(ch, px, py));
  if (sub) {
    ctx.font = FONT.b600(L.fs2);
    const t3 = tracked(ctx, brand.sub, wx + t2.total, L.subBase, 0.08 * L.fs2, 'right');
    t3.draw((ch, px, py) => ctx.fillText(ch, px, py));
  }
}

// ---------------------------------------------------------------- tusz: czytelny kolor nadruku na tle
/** Kolor nadruku na danym tle: kolor nadruku kompletu, potem kolory zestawu (np. lamówka spodenek), na końcu biały albo czarny. */
export function inkOn(backs, print, extra = []) {
  for (const c of [print?.color, ...extra]) if (c && minContrast(c, backs) >= CONTRAST_OK) return c;
  return autoInk(backs, null).color;
}

// ---------------------------------------------------------------- kadr szczegółu: ta sama część malowana gęściej
/**
 * Kontekst, który przelicza współrzędne płótna podstawowego (px) na kadr szczegółu: x' = (x - x0) * SX, y' = (y - y0) * SY.
 * Malarz używa setTransform i rozmyć cienia w px płótna, więc te dwie rzeczy są skalowane; reszta przechodzi bez zmian.
 */
function detailContext(ctx, W, H, x0, y0, SX, SY) {
  const fake = { width: W, height: H }, S = (SX + SY) / 2;
  return new Proxy(ctx, {
    get(t, p) {
      if (p === 'canvas') return fake;
      if (p === 'setTransform') return (a, b, c, d, e, f) => t.setTransform(a * SX, b * SY, c * SX, d * SY, (e - x0) * SX, (f - y0) * SY);
      const v = Reflect.get(t, p);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, p, v) {
      if (p === 'shadowBlur') v *= S; else if (p === 'shadowOffsetX') v *= SX; else if (p === 'shadowOffsetY') v *= SY;
      return Reflect.set(t, p, v);
    },
  });
}

// ---------------------------------------------------------------- malarz
export class KitPainter {
  constructor(q = 1) {
    const S = (n) => Math.round(n * q);
    this.size = {
      torso: [S(2048), S(1536)], sleeves: { short: [S(2048), S(512)], long: [S(2048), S(1216)] }, shorts: [S(2048), S(896)], socks: [S(1024), S(1280)], collar: [64, 256],
      // kadry szczegółu wokół herbów (ok. 53 px/cm zamiast 20): herb ostry także po przybliżeniu
      detail: { torso: [S(512), S(512)], shorts: [S(384), S(384)] },
    };
    this.zoneRects = {}; this.detailRects = {};
  }

  // obwód rękawa i nogawki do skali poziomej
  static ellipsePer(a, b) { return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); }

  /** Rysuje wszystkie części; ctx: {torso, torsoM, sleeves, sleevesM, shorts, shortsM, socks, socksM, collar}. */
  paint(kit, geo, cv) {
    this.kit = kit; this.geo = geo; this.zoneRects = {}; this.detailRects = {};
    this.paintTorso(cv.torso, 1, 'color'); this.paintTorso(cv.torsoM, cv.torsoM.canvas.width / cv.torso.canvas.width, 'mask');
    this.paintSleeves(cv.sleeves, 1, 'color'); this.paintSleeves(cv.sleevesM, cv.sleevesM.canvas.width / cv.sleeves.canvas.width, 'mask');
    this.paintShorts(cv.shorts, 1, 'color'); this.paintShorts(cv.shortsM, cv.shortsM.canvas.width / cv.shorts.canvas.width, 'mask');
    this.paintSocks(cv.socks, 1, 'color'); this.paintSocks(cv.socksM, cv.socksM.canvas.width / cv.socks.canvas.width, 'mask');
    this.paintCollar(cv.collar, cv.collarM);
  }

  // dodatkowe kolory nadruku dla części innych niż koszulka
  extraInk(part) {
    const K = this.kit;
    if (part === 'shorts') return [K.shorts.trim, K.shirt.c1, K.shirt.trim];
    if (part === 'socks') return [K.socks.trim, K.shirt.c1, K.shirt.trim];
    return [];
  }
  zoneOn(id) { return this.kit.prints ? !!this.kit.prints[id] : !!this.kit.zones[id]?.on; } // gra: prints z umów, demo: zones z panelu
  zoneBox(id) { const Z = ZONES.find((z) => z.id === id) ?? MAKER_ZONE, sc = SIZE_SCALE[this.kit.zones?.[id]?.size ?? 'L']; return [Z.box[0] * sc, Z.box[1] * sc, Z.box[0], Z.box[1]]; }

  /**
   * Kolor logo sponsora i producenta. Jednolite tło: próg 3:1. Koszulka ze wzorem: wszędzie 4,5:1 (na połowach także
   * tam, gdzie pod logo jest jeden kolor), a gdy żaden kolor tego nie daje, jasna płytka.
   */
  logoInk(part, backs) {
    const K = this.kit, patterned = (part === 'torso' || part === 'sleeves') && backdrop(K.shirt).length > 1;
    if (backs.length < 2 && !patterned) return { color: inkOn(backs, K.print, this.extraInk(part)), plate: null };
    return logoOnPattern(backs, [K.print?.color, ...this.extraInk(part)], [K.shirt.c1, K.shirt.c2, K.shirt.trim]);
  }

  /** Ramka strefy i logo sponsora (gdy włączone). Pozycja w px canvasu, skale sx/sy w px na cm. */
  zone(ctx, res, mode, part, id, xPx, yPx, sx, sy, backs) {
    const [w, h, W, H] = this.zoneBox(id), on = this.zoneOn(id), K = this.kit;
    const k = local(ctx, res, xPx, yPx, sx, sy);
    if (mode === 'color') (this.zoneRects[part] ??= []).push({ id, x0: xPx - (W * sx) / 2, x1: xPx + (W * sx) / 2, y0: yPx - (H * sy) / 2, y1: yPx + (H * sy) / 2 });
    if (on) {
      const ink = this.logoInk(part, backs), brand = (K.prints ?? BRANDS)[id];
      if (ink.plate) {
        // płytka mieści się w polu strefy: logo w pudełku mniejszym o margines, płytka = obrys logo + margines
        const pad = logoPlatePad(h) * k;
        let L = brandLayout(ctx, brand, w * k - 2 * pad, h * k - 2 * pad);
        const fit = Math.min(1, (h * k - 2 * pad) / (L.box[3] - L.box[1]), (w * k - 2 * pad) / (L.box[2] - L.box[0]));
        if (fit < 1) L = brandLayout(ctx, brand, (w * k - 2 * pad) * fit, (h * k - 2 * pad) * fit);
        const [bx0, by0, bx1, by1] = L.box;
        ctx.translate(-(bx0 + bx1) / 2, -(by0 + by1) / 2); // płytka i logo na środku strefy
        this.logoPlate(ctx, mode, bx0 - pad, by0 - pad, bx1 - bx0 + 2 * pad, by1 - by0 + 2 * pad, k, ink.plate);
        drawBrandLayout(ctx, L, mode === 'mask' ? MASK.print : ink.color);
        local(ctx, res, xPx, yPx, sx, sy); // ramka strefy niżej w osi strefy
      } else {
        if (mode === 'color') this.vinyl(ctx);
        drawBrandLayout(ctx, brandLayout(ctx, brand, w * k, h * k), mode === 'mask' ? MASK.print : ink.color);
        ctx.shadowColor = 'transparent';
      }
    }
    if (mode === 'color' && (K.showZones === 'active' ? K.activeZone === id : K.showZones)) {
      ctx.setLineDash([0.9 * k, 0.55 * k]); ctx.lineWidth = Math.max(2, 0.18 * k); ctx.strokeStyle = LED;
      if (K.activeZone === id && K.showZones !== 'active') { ctx.fillStyle = 'rgba(255,178,26,0.22)'; ctx.fillRect((-W * k) / 2, (-H * k) / 2, W * k, H * k); }
      ctx.strokeRect((-W * k) / 2, (-H * k) / 2, W * k, H * k);
      ctx.setLineDash([]);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Jasna płytka pod logo: płaska folia z delikatnym cieniem krawędzi, bez tłoczenia, rogi 0,8 cm. */
  logoPlate(ctx, mode, x, y, w, h, k, color) {
    if (mode === 'color') this.vinyl(ctx);
    roundRect(ctx, x, y, w, h, Math.min(FIXED.logoPlate.r * k, h / 4));
    ctx.fillStyle = mode === 'mask' ? MASK.logoPlate : color; ctx.fill();
    ctx.shadowColor = 'transparent';
  }
  vinyl(ctx) { ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.2; }

  // ---------------------------------------------------- koszulka: tułów
  paintTorso(ctx, res, mode) {
    const K = this.kit, sh = K.shirt, shape = this.geo.shape, cv = ctx.canvas, W = cv.width / res, H = cv.height / res;
    const py = H / (TORSO_H.max - TORSO_H.min), Y = (h) => (TORSO_H.max - h) * py, sx = (h) => W / shape.perimeter(h);
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.fillStyle = mode === 'mask' ? MASK.base : sh.c1; ctx.fillRect(0, 0, W, H);
    if (mode === 'color') {
      ctx.fillStyle = sh.c2;
      this.patternUH(ctx, sh.pattern, W, H, Y, { per: 100, hoopC: 41 });
      // szwy boczne i podwinięcie dołu
      ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(0, 0, 2, H); ctx.fillRect(W - 2, 0, 2, H); ctx.fillRect(W / 2 - 1, 0, 2, H);
      ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 1.5;
      for (const off of [1.1, 1.5]) { ctx.beginPath(); for (let i = 0; i <= 96; i++) { const u = i / 96; ctx.lineTo(u * W, Y(shape.botH(u) + off)); } ctx.stroke(); }
      if (K.cut.collar === 'polo') this.placket(ctx, W, Y, sx, py);
    }
    const backs = backdrop(sh), print = K.print;
    // herb (lewa pierś) i producent (prawa pierś)
    const hc = 51.6, pc = shape.perimeter(hc);
    if (K.crestImg) {
      this.crest(ctx, res, mode, K.crestImg, (0.25 + 9.8 / pc) * W, Y(hc), sx(hc), py, FIXED.crest.h);
      if (mode === 'color') this.detailRects.torso = detailRect((0.25 + 9.8 / pc) * W, Y(hc), sx(hc), py, 9.6);
    }
    if (K.maker) this.maker(ctx, res, mode, (0.25 - 9.8 / pc) * W, Y(hc), sx(hc), py, FIXED.maker.box, this.logoInk('torso', makerBacks(sh)));
    if (K.prints?.maker) this.zone(ctx, res, mode, 'torso', 'maker', (0.25 - 9.8 / pc) * W, Y(hc), sx(hc), py, makerBacks(sh)); // gra: nazwa producenta z umowy
    this.zone(ctx, res, mode, 'torso', 'chest', 0.25 * W, Y(41), sx(41), py, backs);
    // tył: kark, nazwisko, numer, sponsor pod numerem
    // numer: górna krawędź 16,5 cm pod kołnierzem; nazwisko 1 cm wyżej, a sponsor 1 cm niżej niż dawniej,
    // żeby płytka pod numerem (wys. numeru + 2 x 1,5 cm) niczego nie dotykała; kark 1,2 cm wyżej, by nie dotykał nazwiska
    const top = shape.topH(0.75), numTop = top - 16.5, numC = numTop - FIXED.number.h / 2, nameC = top - 10;
    const backC = numTop - FIXED.number.h - 2 - 4;
    this.zone(ctx, res, mode, 'torso', 'nape', 0.75 * W, Y(top - 3.4), sx(top - 3.4), py, backs);
    if (K.showName) this.lettering(ctx, res, mode, K.name.toUpperCase(), 'name', 0.75 * W, Y(nameC), sx(nameC), py, FIXED.name.h, print.name ? { ...print, ...print.name } : print);
    if (print.plate) this.numberPlate(ctx, res, mode, 0.75 * W, Y(numC), sx(numC), py, print);
    const P = FIXED.plate;
    this.lettering(ctx, res, mode, String(K.number), 'number', 0.75 * W, Y(numC), sx(numC), py, FIXED.number.h, print, print.plate ? P.w - 2 * P.padX : 40);
    this.zone(ctx, res, mode, 'torso', 'back', 0.75 * W, Y(backC), sx(backC), py, backs);
    this.layout = { nameC, numC, backC, top };
  }

  /** Wzór w układzie (u, h): pasy w u, obręcze w h. per = obwód odniesienia (cm). */
  patternUH(ctx, pattern, W, H, Y, { per, hoopC, uFront = 0.25, uFn = null }) {
    const X = uFn ?? ((u) => u * W);
    if (pattern === 'vstripes') {
      for (let k = 0; k < 8; k++) { const uc = uFront + (k + 0.5) / 8; for (const o of [-1, 0, 1]) { const x0 = X(uc - 1 / 32 + o), x1 = X(uc + 1 / 32 + o); ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); } }
    } else if (pattern === 'hoops') {
      for (let h = hoopC + 3.75 - 15 * 8; h < hoopC + 15 * 8; h += 15) { const y0 = Y(h + 7.5), y1 = Y(h); ctx.fillRect(0, y0, W, y1 - y0); }
    } else if (pattern === 'halves') {
      const x0 = X(uFront), x1 = X(uFront + 0.5); ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H);
    } else if (pattern === 'checker') {
      const cell = per / 12;
      for (let c = -1; c < 13; c++) for (let r = -12; r < 14; r++) {
        if ((((c + r) % 2) + 2) % 2 === 0) continue;
        const u0 = uFront - 1 / 24 + c / 12, h0 = hoopC - cell / 2 + r * cell;
        for (const o of [0, -1, 1]) { const x0 = X(u0 + o), x1 = X(u0 + 1 / 12 + o); ctx.fillRect(Math.min(x0, x1), Y(h0 + cell), Math.abs(x1 - x0), Y(h0) - Y(h0 + cell)); }
      }
    } else if (pattern === 'diagonal') {
      // linie u*per + h = const: skos 45 stopni, okres dobrany tak, by wzór domykał się na szwie
      const period = per / 10;
      for (let c = -per - 40; c < per + 80; c += period) { // do góry pleców: u = 1 i h = 74 to c = per + 74
        ctx.beginPath(); ctx.moveTo(X(0), Y(c)); ctx.lineTo(X(1), Y(c - per)); ctx.lineTo(X(1), Y(c - per + period / 2)); ctx.lineTo(X(0), Y(c + period / 2)); ctx.closePath(); ctx.fill();
      }
    }
  }

  placket(ctx, W, Y, sx, py) {
    const shape = this.geo.shape, top = shape.topH(0.25), K = this.kit, s = sx(top - 5), xc = 0.25 * W, w = 3.2 * s, hh = 9.5;
    ctx.fillStyle = mix(K.shirt.c1, BLACK, 0.06); ctx.fillRect(xc - w / 2, Y(top + 0.5), w, (hh + 0.5) * py);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.6; ctx.strokeRect(xc - w / 2, Y(top + 0.5), w, (hh + 0.5) * py);
    ctx.beginPath(); ctx.moveTo(xc, Y(top)); ctx.lineTo(xc, Y(top - hh)); ctx.stroke();
    for (const b of [2.6, 6.4]) { ctx.beginPath(); ctx.ellipse(xc, Y(top - b), 0.55 * s, 0.55 * py, 0, 0, TAU); ctx.fillStyle = K.shirt.trim; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke(); }
  }

  crest(ctx, res, mode, img, xPx, yPx, sx, sy, hCm) {
    const k = local(ctx, res, xPx, yPx, sx, sy), h = hCm * k, w = (h * img.naturalWidth) / img.naturalHeight;
    if (mode === 'color') {
      // herb 512 px zmniejszany do tekstury: wygładzanie wysokiej jakości, bez schodków na krawędziach
      ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.shadowColor = 'transparent'; ctx.imageSmoothingQuality = 'low';
    } else {
      // sylwetka herbu w masce: haft jest gładszy od siatki
      const t = this._tmp ??= makeCanvas(256, 256), tc = t.getContext('2d');
      tc.clearRect(0, 0, 256, 256); tc.globalCompositeOperation = 'source-over'; tc.drawImage(img, 0, 0, 256, 256);
      tc.globalCompositeOperation = 'source-in'; tc.fillStyle = MASK.crest; tc.fillRect(0, 0, 256, 256); tc.globalCompositeOperation = 'source-over';
      ctx.drawImage(t, -w / 2, -h / 2, w, h);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Logo producenta: kolor albo jasna płytka jak u sponsora (logoInk). Płytka mieści się w polu logo. */
  maker(ctx, res, mode, xPx, yPx, sx, sy, box, ink) {
    const k = local(ctx, res, xPx, yPx, sx, sy), field = Math.min(box[0], box[1]), full = field * FIXED.maker.fill;
    const pad = ink.plate ? logoPlatePad(full) : 0, s = ink.plate ? field - 2 * pad : full; // s = szerokość znaku (cm)
    if (ink.plate) {
      const h = s * 0.825 + 2 * pad; // znak ma proporcje 1 x 0,825
      this.logoPlate(ctx, mode, (-field / 2) * k, (-h / 2) * k, field * k, h * k, k, ink.plate);
      ctx.translate(0, -0.0625 * s * k); // środek znaku na środku płytki
    }
    ctx.fillStyle = mode === 'mask' ? MASK.print : ink.color;
    if (mode === 'color' && !ink.plate) this.vinyl(ctx); // na płytce bez cienia: znak i płytka to jeden nadruk
    MARKS.maker(ctx, s * k);
    ctx.shadowColor = 'transparent';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Kadr szczegółu wokół herbu: ta sama część jeszcze raz, gęściej (po paint). Zwraca [u0, v0, 1/du, 1/dv] albo null. */
  paintDetail(part, dctx) {
    const r = this.detailRects[part];
    if (!r) return null;
    const [W, H] = this.size[part], cv = dctx.canvas, keep = this.zoneRects;
    this.zoneRects = {};
    const px = detailContext(dctx, W, H, r.x, r.y, cv.width / r.w, cv.height / r.h);
    if (part === 'torso') this.paintTorso(px, 1, 'color'); else this.paintShorts(px, 1, 'color');
    this.zoneRects = keep; this.detailRects[part] = r;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    return [r.x / W, 1 - (r.y + r.h) / H, W / r.w, H / r.h];
  }

  /** Nazwisko (wielkie litery) i numer: kolor nadruku, opcjonalny obrys dla czytelności na wzorze. */
  numberPlate(ctx, res, mode, xPx, yPx, sx, sy, print) {
    // gładka płytka: stała szerokość dla wszystkich numerów, promień 1,5 cm, ciemniejsza linia 0,3 cm,
    // lekkie wypukłe tłoczenie tylko wewnątrz płytki (bez cienia i poświaty)
    const P = FIXED.plate, k = local(ctx, res, xPx, yPx, sx, sy), w = P.w * k, h = (FIXED.number.h + 2 * P.padY) * k;
    const path = () => roundRect(ctx, -w / 2, -h / 2, w, h, P.r * k);
    path(); ctx.fillStyle = mode === 'mask' ? MASK.plate : print.plate; ctx.fill();
    if (mode === 'color') {
      ctx.save(); path(); ctx.clip();
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.13)'); g.addColorStop(0.05, 'rgba(255,255,255,0.05)'); g.addColorStop(0.3, 'rgba(255,255,255,0)');
      g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(0.95, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
      path(); ctx.lineWidth = 2 * P.line * k; ctx.strokeStyle = print.plateLine; ctx.stroke(); // połowa linii wewnątrz płytki = 0,3 cm
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Naszywka ligi: neutralna tarcza z własnym tłem, obwódka 0,3 cm, piłka i nazwa ligi. Matowa, lekko wypukła. */
  leaguePatch(ctx, res, mode, xPx, yPx, sx, sy, league) {
    const L = FIXED.leaguePatch, Pc = league.patch, k = local(ctx, res, xPx, yPx, sx, sy), H = L.h * k, x = (L.w * k) / 2, t = -H / 2, b = H / 2;
    const shield = () => {
      ctx.beginPath(); ctx.moveTo(-x, t + 0.5 * k);
      ctx.quadraticCurveTo(0, t - 0.3 * k, x, t + 0.5 * k);
      ctx.lineTo(x, t + H * 0.48);
      ctx.bezierCurveTo(x, b - H * 0.2, x * 0.5, b - H * 0.07, 0, b);
      ctx.bezierCurveTo(-x * 0.5, b - H * 0.07, -x, b - H * 0.2, -x, t + H * 0.48);
      ctx.closePath();
    };
    if (mode === 'mask') { shield(); ctx.fillStyle = MASK.patch; ctx.fill(); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 0.3 * k * res; ctx.shadowOffsetY = 0.1 * k * res;
    shield(); ctx.fillStyle = Pc.bg; ctx.fill(); ctx.restore();
    ctx.save(); shield(); ctx.clip();
    const g = ctx.createLinearGradient(0, t, 0, b); // wypukłość: jaśniejsza góra, ciemniejszy dół
    g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g; ctx.fillRect(-x * 2, t * 2, x * 4, H * 2);
    shield(); ctx.lineWidth = 2 * L.line * k; ctx.strokeStyle = Pc.line; ctx.stroke();
    ctx.restore();
    // piłka: koło, środkowy pięciokąt i szwy w kolorze tła
    const r = 1.2 * k, cy = -0.95 * k, pr = 0.42 * r;
    ctx.beginPath(); ctx.arc(0, cy, r, 0, TAU); ctx.fillStyle = Pc.mark; ctx.fill();
    const pt = (i, R) => { const a = -Math.PI / 2 + (i * TAU) / 5; return [Math.cos(a) * R, cy + Math.sin(a) * R]; };
    ctx.beginPath(); for (let i = 0; i < 5; i++) ctx.lineTo(...pt(i, pr)); ctx.closePath(); ctx.fillStyle = Pc.bg; ctx.fill();
    ctx.strokeStyle = Pc.bg; ctx.lineWidth = 0.12 * k; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(...pt(i, pr)); ctx.lineTo(...pt(i, r * 0.97)); ctx.stroke(); }
    // nazwa ligi, wersaliki, dopasowana do szerokości tarczy
    const capH = 0.62 * k, fs = capH / CAP.c700;
    ctx.font = FONT.c700(fs); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = Pc.ink;
    const tr = tracked(ctx, league.name.toUpperCase(), 0, 1.15 * k + capH / 2, 0.06 * fs), maxW = 4.2 * k;
    if (tr.total > maxW) ctx.scale(maxW / tr.total, 1);
    tr.draw((ch, px, py) => ctx.fillText(ch, px, py));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  lettering(ctx, res, mode, text, kind, xPx, yPx, sx, sy, hCm, print, maxWcm) {
    const k = local(ctx, res, xPx, yPx, sx, sy), cap = kind === 'number' ? CAP.digit : CAP.c700, fs = (hCm * k) / cap;
    ctx.font = FONT.c700(fs); ctx.textBaseline = 'alphabetic';
    const track = kind === 'name' ? 0.07 * fs : 0.02 * fs, t = tracked(ctx, text, 0, (hCm * k) / 2, track);
    const maxW = (maxWcm ?? (kind === 'name' ? 30 : 40)) * k;
    if (t.total > maxW) { ctx.setTransform(((res * sx) / sy) * (maxW / t.total), 0, 0, res, res * xPx, res * yPx); }
    if (print.outline) {
      ctx.lineJoin = 'round'; ctx.lineWidth = print.outlineCm ? 2 * print.outlineCm * k : fs * (kind === 'number' ? 0.075 : 0.11);
      ctx.strokeStyle = mode === 'mask' ? MASK.print : print.outline;
      t.draw((ch, px, py) => ctx.strokeText(ch, px, py));
    }
    ctx.fillStyle = mode === 'mask' ? MASK.print : print.color;
    if (mode === 'color') this.vinyl(ctx);
    t.draw((ch, px, py) => ctx.fillText(ch, px, py));
    ctx.shadowColor = 'transparent';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------------------------------------------- rękawy (lewa połowa: prawy rękaw, prawa połowa: lewy)
  paintSleeves(ctx, res, mode) {
    const K = this.kit, sh = K.shirt, long = K.cut.sleeve === 'long', S = sleeveSpec(long), cv = ctx.canvas, W = cv.width / res, H = cv.height / res;
    const py = H / SLEEVE_TEX_LEN(long), L = this.geo.sleeveCurves[0].L, cuff = long ? 5.5 : 2.4;
    const per = (s) => KitPainter.ellipsePer(...profile(S.prof, s));
    for (const side of [-1, 1]) {
      // zone() zeruje transformację, więc skalę maski ustawiamy dla każdego rękawa osobno
      ctx.setTransform(res, 0, 0, res, 0, 0);
      const off = side > 0 ? W / 2 : 0, HW = W / 2;
      // u rękawu: 0 spód, 0.25 przód, 0.5 góra; a = u (lewy) albo 1-u (prawy)
      const X = (u) => off + (side > 0 ? u : 1 - u) * HW;
      let base = sh.c1, pat = sh.pattern, col2 = sh.c2;
      if (pat === 'halves') { base = side < 0 ? sh.c2 : sh.c1; pat = 'solid'; } // rękaw w kolorze przeciwnej połowy
      ctx.save(); ctx.beginPath(); ctx.rect(off, 0, HW, H); ctx.clip();
      ctx.fillStyle = mode === 'mask' ? MASK.base : base; ctx.fillRect(off, 0, HW, H);
      if (mode === 'color') {
        ctx.fillStyle = col2;
        if (pat === 'vstripes') this.patternUH(ctx, 'vstripes', W, H, null, { per: 50, uFront: 0.5 - 1 / 16, uFn: X });
        else if (pat === 'hoops') for (let s = 4; s < 70; s += 15) ctx.fillRect(off, s * py, HW, 7.5 * py);
        else if (pat === 'checker') { const n = 6; for (let c = 0; c < n; c++) for (let r = 0; r * (50 / n) < 70; r++) if ((c + r) % 2) { const x0 = X(c / n), x1 = X((c + 1) / n); ctx.fillRect(Math.min(x0, x1), r * (50 / n) * py, Math.abs(x1 - x0), (50 / n) * py); } }
        else if (pat === 'diagonal') { const p = 5; for (let c = -60; c < 80; c += p) { ctx.beginPath(); ctx.moveTo(X(0), (c) * py); ctx.lineTo(X(1), (c + 50) * py); ctx.lineTo(X(1), (c + 50 + p / 2) * py); ctx.lineTo(X(0), (c + p / 2) * py); ctx.closePath(); ctx.fill(); } }
        // mankiet w kolorze wykończeń
        ctx.fillStyle = sh.trim; ctx.fillRect(off, (L - cuff) * py, HW, (cuff + 2) * py);
        ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(off, (L - cuff) * py - 1, HW, 2);
        ctx.fillRect(off, 0, 2, H); ctx.fillRect(off + HW - 2, 0, 2, H);
      } else {
        ctx.fillStyle = MASK.rib; ctx.fillRect(off, (L - cuff) * py, HW, (cuff + 2) * py);
      }
      ctx.restore();
      const backs = sh.pattern === 'halves' ? [base] : backdrop(sh), sz = long ? 12 : 11;
      if (side > 0) this.zone(ctx, res, mode, 'sleeves', 'sleeveL', X(0.4167), sz * py, HW / per(sz), py, backs);
      else if (K.league?.patch) {
        // prawy rękaw: naszywka ligi na zewnętrznej osi (u = 0,5), środek 7,5 cm pod szwem barku
        const s = FIXED.leaguePatch.s, xc = X(0.5), yc = s * py, sxs = HW / per(s);
        this.leaguePatch(ctx, res, mode, xc, yc, sxs, py, K.league);
        if (mode === 'color') {
          const hw = (FIXED.leaguePatch.w / 2) * sxs, hh = (FIXED.leaguePatch.h / 2) * py;
          (this.zoneRects.sleeves ??= []).push({ id: 'leaguePatch', x0: xc - hw, x1: xc + hw, y0: yc - hh, y1: yc + hh });
        }
      }
    }
  }

  // ---------------------------------------------------- spodenki (lewa połowa: prawa nogawka)
  paintShorts(ctx, res, mode) {
    const K = this.kit, so = K.shorts, cv = ctx.canvas, W = cv.width / res, H = cv.height / res, HW = W / 2;
    const py = H / SHORTS.texLen, Y = (y) => (SHORTS.texTop - y) * py;
    const legPer = (y) => 2 * Math.PI * (9.9 + Math.max(0, SHORTS.crotch - y) * 0.05);
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.fillStyle = mode === 'mask' ? MASK.base : so.color; ctx.fillRect(0, 0, W, H);
    for (const leg of [-1, 1]) {
      const off = leg > 0 ? HW : 0, X = (u) => off + (leg > 0 ? u : 1 - u) * HW;
      if (mode === 'color') {
        if (so.sideStripe) { const x0 = X(0.5 - 0.022), x1 = X(0.5 + 0.022); ctx.fillStyle = so.trim; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); }
        ctx.fillStyle = so.trim; ctx.fillRect(off, Y(SHORTS.hem + 1.6), HW, 0.7 * py);
        ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(off, Y(SHORTS.top - 3.2), HW, 2); ctx.fillRect(off, 0, 2, H); ctx.fillRect(off + HW - 2, 0, 2, H);
        ctx.fillRect(off, Y(SHORTS.hem + 0.9), HW, 1.5);
      } else {
        ctx.fillStyle = MASK.rib; ctx.fillRect(off, 0, HW, Y(SHORTS.top - 3.2));
      }
    }
    const backs = [so.color];
    // prawa nogawka z przodu: sponsor i producent; lewa: herb z przodu i numer z tyłu
    this.zone(ctx, res, mode, 'shorts', 'shorts', X2(-1, 0.31, HW), Y(-27), HW / legPer(-27), py, backs);
    this.zone(ctx, res, mode, 'shorts', 'shortsBack', X2(-1, 0.69, HW), Y(-29), HW / legPer(-29), py, backs); // tył prawej nogawki
    if (K.maker) this.maker(ctx, res, mode, X2(-1, 0.31, HW), Y(-35.2), HW / legPer(-35), py, FIXED.maker.shortsBox, this.logoInk('shorts', backs));
    if (K.crestImg) {
      this.crest(ctx, res, mode, K.crestImg, X2(1, 0.31, HW), Y(-31), HW / legPer(-31), py, FIXED.crest.shortsH);
      if (mode === 'color') this.detailRects.shorts = detailRect(X2(1, 0.31, HW), Y(-31), HW / legPer(-31), py, 7.2);
    }
    if (K.shortsNumber) {
      const pr = { ...K.print, color: inkOn(backs, K.print, this.extraInk('shorts')), outline: null };
      this.lettering(ctx, res, mode, String(K.number), 'number', X2(1, 0.69, HW), Y(-31), HW / legPer(-31), py, FIXED.shortsNumber.h, pr);
    }
  }

  // ---------------------------------------------------- getry (lewa połowa: prawa getra), przód na środku
  paintSocks(ctx, res, mode) {
    const K = this.kit, so = K.socks, cv = ctx.canvas, W = cv.width / res, H = cv.height / res, HW = W / 2, py = H / SOCK.texLen;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.fillStyle = mode === 'mask' ? MASK.rib : so.color; ctx.fillRect(0, 0, W, H);
    if (mode === 'color') {
      ctx.fillStyle = so.trim; ctx.fillRect(0, 0, W, 5.6 * py);
      ctx.fillStyle = so.color; ctx.fillRect(0, 2.3 * py, W, 0.75 * py);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, 2, H); ctx.fillRect(HW - 1, 0, 2, H); ctx.fillRect(W - 2, 0, 2, H);
    }
    for (const off of [0, HW]) {
      const per = 2 * Math.PI * 5.6;
      this.zone(ctx, res, mode, 'socks', 'socks', off + HW / 2, 11.5 * py, HW / per, py, [so.color]);
      if (K.maker) this.maker(ctx, res, mode, off + HW / 2, 4.1 * py, HW / per, py, FIXED.maker.socksBox, { color: inkOn([so.trim], K.print, [so.color, K.shirt.c1]), plate: null });
    }
  }

  paintCollar(ctx, mctx) {
    const K = this.kit, W = ctx.canvas.width, H = ctx.canvas.height, polo = K.cut.collar === 'polo';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = K.shirt.trim; ctx.fillRect(0, 0, W, H);
    // v tekstury (przekrój w kitgeo.js): taśma od szwu (0) do brzegu (0,4), dalej strona wewnętrzna; polo: od stójki do brzegu płata (1)
    const stripe = K.shirt.c2 === K.shirt.trim ? K.shirt.c1 : K.shirt.c2, band = (v0, v1) => ctx.fillRect(0, (1 - v1) * H, W, (v1 - v0) * H);
    ctx.fillStyle = stripe;
    if (polo) band(0.885, 0.925); else band(0.28, 0.33);
    // maska: prążki ściągacza tylko na zewnątrz; środek i zawinięty brzeg płata gładkie (gęste prążki w cieniu dawały morę)
    const mw = mctx.canvas.width, mh = mctx.canvas.height, g = mctx.createLinearGradient(0, mh, 0, 0), out = MASK.rib, inn = 'rgb(240,214,0)';
    if (polo) { g.addColorStop(0, inn); g.addColorStop(0.24, inn); g.addColorStop(0.34, out); g.addColorStop(0.93, out); g.addColorStop(0.96, inn); g.addColorStop(1, inn); }
    else { g.addColorStop(0, out); g.addColorStop(0.4, out); g.addColorStop(0.5, inn); g.addColorStop(1, inn); }
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.fillStyle = g; mctx.fillRect(0, 0, mw, mh);
  }
}
const X2 = (leg, u, HW) => (leg > 0 ? HW : 0) + (leg > 0 ? u : 1 - u) * HW;
/** Kwadratowy kadr (cm x cm) wokół punktu, w px płótna podstawowego. */
const detailRect = (xc, yc, sx, sy, cm) => ({ x: xc - (cm * sx) / 2, y: yc - (cm * sy) / 2, w: cm * sx, h: cm * sy });
export { clamp };
