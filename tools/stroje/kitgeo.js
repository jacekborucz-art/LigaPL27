// Geometria proceduralna kompletu (jednostka: 1 cm). Oś y w górę, przód stroju patrzy w +z,
// lewa strona zawodnika to +x. Każda część to siatka (u dookoła, v wzdłuż) z fałdami i cieniem z krzywizny.
import * as THREE from './vendor/three.module.min.js';

export const DEG = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- szum (Perlin, z ziarnem)
function makeNoise(seed) {
  const perm = [...Array(256).keys()];
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  return (x, y, z) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
}
const noise = makeNoise(20261226);

/** Interpolacja Hermite'a po tabeli wierszy [y, ...wartości] (węzły nierówne). */
export function profile(tab, y) {
  const n = tab.length;
  if (y <= tab[0][0]) return tab[0].slice(1);
  if (y >= tab[n - 1][0]) return tab[n - 1].slice(1);
  let k = 0;
  while (y > tab[k + 1][0]) k++;
  const y0 = tab[k][0], y1 = tab[k + 1][0], h = y1 - y0, t = (y - y0) / h, t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  const out = [];
  for (let c = 1; c < tab[k].length; c++) {
    const p0 = tab[k][c], p1 = tab[k + 1][c];
    const m0 = k > 0 ? (p1 - tab[k - 1][c]) / (y1 - tab[k - 1][0]) : (p1 - p0) / h;
    const m1 = k + 2 < n ? (tab[k + 2][c] - p0) / (tab[k + 2][0] - y0) : (p1 - p0) / h;
    out.push(h00 * p0 + h10 * h * m0 + h01 * p1 + h11 * h * m1);
  }
  return out;
}

// ---------------------------------------------------------------- pierścienie z parametrem długości łuku
const RING_N = 400;
function ringTable(a, bF, bB, n, zc = 0) {
  const pts = new Float32Array((RING_N + 1) * 2), cum = new Float32Array(RING_N + 1), e = 2 / n;
  for (let i = 0; i <= RING_N; i++) {
    const th = Math.PI - (TAU * i) / RING_N, c = Math.cos(th), s = Math.sin(th);
    pts[i * 2] = a * Math.sign(c) * Math.abs(c) ** e;
    pts[i * 2 + 1] = zc + (s > 0 ? bF : bB) * Math.sign(s) * Math.abs(s) ** e;
    if (i) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
  }
  return { pts, cum, L: cum[RING_N] };
}
function ringAt(tab, u) {
  const target = (((u % 1) + 1) % 1) * tab.L;
  let lo = 0, hi = RING_N;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tab.cum[mid] < target) lo = mid; else hi = mid; }
  const t = (target - tab.cum[lo]) / (tab.cum[hi] - tab.cum[lo] || 1);
  return [lerp(tab.pts[lo * 2], tab.pts[hi * 2], t), lerp(tab.pts[lo * 2 + 1], tab.pts[hi * 2 + 1], t)];
}

// ---------------------------------------------------------------- siatka, normalne, cień z krzywizny
function buildGrid(nu, nv, fn) {
  const cols = nu + 1, n = cols * (nv + 1);
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), meta = new Float32Array(n * 4);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = i + j * cols, r = fn(i, j);
    pos.set(r.p, k * 3); uv.set(r.uv, k * 2);
    if (r.m) meta.set(r.m, k * 4);
  }
  const idx = new Uint32Array(nu * nv * 6);
  let t = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = i + j * cols, b = a + 1, c = a + cols, d = c + 1;
    idx[t++] = a; idx[t++] = b; idx[t++] = c; idx[t++] = b; idx[t++] = d; idx[t++] = c;
  }
  return { pos, uv, meta, idx, nu, nv, cols, n };
}

function normalsInto(geo, G, closedU) {
  geo.computeVertexNormals();
  if (!closedU) return;
  const N = geo.attributes.normal.array;
  for (let j = 0; j <= G.nv; j++) {
    const a = j * G.cols * 3, b = (G.nu + j * G.cols) * 3;
    const x = N[a] + N[b], y = N[a + 1] + N[b + 1], z = N[a + 2] + N[b + 2], l = Math.hypot(x, y, z) || 1;
    N[a] = N[b] = x / l; N[a + 1] = N[b + 1] = y / l; N[a + 2] = N[b + 2] = z / l;
  }
}

function concavity(P, N, G, closedU, step) {
  // krok w oczkach siatki: [wokół, wzdłuż], żeby cień z fałd miał tę samą skalę w cm przy rzadszej siatce
  const out = new Float32Array(G.n), { nu, nv, cols } = G, [su, sv] = Array.isArray(step) ? step : [step, step];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = i + j * cols;
    const il = closedU ? (((i - su) % nu) + nu) % nu : Math.max(0, i - su);
    const ir = closedU ? (i + su) % nu : Math.min(nu, i + su);
    const qs = [il + j * cols, ir + j * cols, i + Math.max(0, j - sv) * cols, i + Math.min(nv, j + sv) * cols];
    let lx = -4 * P[k * 3], ly = -4 * P[k * 3 + 1], lz = -4 * P[k * 3 + 2];
    for (const q of qs) { lx += P[q * 3]; ly += P[q * 3 + 1]; lz += P[q * 3 + 2]; }
    out[k] = (lx * N[k * 3] + ly * N[k * 3 + 1] + lz * N[k * 3 + 2]) / 4;
  }
  return out;
}

/** Siatka tkaniny: orientacja na zewnątrz, przesunięcie fałd wzdłuż normalnej, cień w zagłębieniach (kolor wierzchołka). */
function makeCloth(G, { center, disp, ao, closedU = true, aoStep = 3, aoK = 2.0 }) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(G.pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(G.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(G.idx, 1));
  normalsInto(geo, G, closedU);
  const P = G.pos;
  let N = geo.attributes.normal.array, s = 0;
  for (let k = 0; k < G.n; k += 5) {
    const c = center(k);
    s += (P[k * 3] - c[0]) * N[k * 3] + (P[k * 3 + 1] - c[1]) * N[k * 3 + 1] + (P[k * 3 + 2] - c[2]) * N[k * 3 + 2];
  }
  if (s < 0) {
    const I = G.idx;
    for (let t = 0; t < I.length; t += 3) { const b = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = b; }
    geo.index.needsUpdate = true;
    normalsInto(geo, G, closedU);
    N = geo.attributes.normal.array;
  }
  const NB = N.slice();
  const c0 = concavity(P, NB, G, closedU, aoStep);
  if (disp) {
    for (let k = 0; k < G.n; k++) {
      const d = disp(k);
      P[k * 3] += NB[k * 3] * d; P[k * 3 + 1] += NB[k * 3 + 1] * d; P[k * 3 + 2] += NB[k * 3 + 2] * d;
    }
    geo.attributes.position.needsUpdate = true;
    normalsInto(geo, G, closedU);
    N = geo.attributes.normal.array;
  }
  const c1 = concavity(P, N, G, closedU, aoStep);
  const col = new Float32Array(G.n * 3);
  for (let k = 0; k < G.n; k++) {
    let a = clamp(1 - (c1[k] - c0[k]) * aoK, 0.58, 1.1);
    if (ao) a *= ao(k);
    col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = a;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- koszulka: tułów
// Profil tułowia: y, pół-szerokość a, głębokość przód bF i tył bB, wykładnik kształtu n.
const TORSO_PROF = [
  [-4, 20.7, 12.1, 11.9, 2.45],
  [0, 20.4, 11.9, 11.6, 2.5],
  [8, 19.9, 11.4, 11.1, 2.55],
  [20, 19.3, 10.9, 10.5, 2.6],
  [32, 19.8, 11.7, 10.7, 2.6],
  [40, 20.2, 12.1, 11.0, 2.6],
  [48, 20.6, 11.7, 11.1, 2.55],
  [54, 20.8, 11.0, 10.6, 2.45],
  [58, 20.5, 10.1, 9.8, 2.35],
];
const NECK = { y: 66.5, a: 7.8, bF: 7.2, bB: 6.8, zc: 0.5 };
const V_NECK = { depth: 12.5, w: 0.17, soft: 0.2 }; // serek: głębokość (cm), szerokość ramion (część obwodu), miękkość przejścia w bark
export const TORSO_H = { min: -3.5, max: 74, hS: 58 };

export class TorsoShape {
  constructor(collar) {
    this.collar = collar;
    this.cache = new Map();
    this.cones = new Map();
    this.neckTab = ringTable(NECK.a, NECK.bF, NECK.bB, 2, NECK.zc);
  }
  tab(k) {
    let t = this.cache.get(k);
    if (!t) { const [a, bF, bB, n] = profile(TORSO_PROF, k / 2); t = ringTable(a, bF, bB, n); this.cache.set(k, t); }
    return t;
  }
  ringXZ(y, u) {
    const y2 = y * 2, k0 = Math.floor(y2), t = y2 - k0;
    const p0 = ringAt(this.tab(k0), u), p1 = ringAt(this.tab(k0 + 1), u);
    return [lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)];
  }
  /** Obwód tułowia na wysokości y (cm). */
  perimeter(y) {
    y = clamp(y, TORSO_H.min, TORSO_H.hS);
    const y2 = y * 2, k0 = Math.floor(y2);
    return lerp(this.tab(k0).L, this.tab(k0 + 1).L, y2 - k0);
  }
  cone(u) {
    const key = Math.round(u * 1e5);
    let c = this.cones.get(key);
    if (c) return c;
    const hS = TORSO_H.hS, [x0, z0] = this.ringXZ(hS, u), [x2, z2] = ringAt(this.neckTab, u);
    const P0 = [x0, hS, z0], P2 = [x2, NECK.y, z2], P1 = [x0 * 0.97, hS + 0.45 * (NECK.y - hS), z0 * 0.97];
    const S = 48, pts = [], cum = [0];
    for (let i = 0; i <= S; i++) {
      const t = i / S, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
      pts.push([a * P0[0] + b * P1[0] + d * P2[0], a * P0[1] + b * P1[1] + d * P2[1], a * P0[2] + b * P1[2] + d * P2[2]]);
      if (i) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    }
    c = { pts, cum, L: cum[S] };
    this.cones.set(key, c);
    return c;
  }
  /**
   * Głębokość dekoltu z przodu (cm) w kolumnie u. Funkcja gładka dookoła szyi: linia schodzi z tyłu na przód
   * łagodnym łukiem, bez załamania na barkach. Serek: proste ramiona, przejście w bark zaokrąglone.
   */
  dip(u) {
    const d = ((((u - 0.25) % 1) + 1.5) % 1) - 0.5;
    if (this.collar === 'v') {
      const arm = (s) => V_NECK.soft * Math.log1p(Math.exp((1 - s / V_NECK.w) / V_NECK.soft));
      return (V_NECK.depth * arm(Math.sqrt(d * d + 0.00004))) / arm(0.0063);
    }
    return (this.collar === 'polo' ? 4.8 : 6.8) * ((1 + Math.cos(TAU * d)) / 2) ** 4;
  }
  topH(u) { return TORSO_H.hS + this.cone(u).L - this.dip(u); }
  botH(u) { const back = Math.max(0, -Math.cos(TAU * (u - 0.25))); return -2.6 * back ** 1.5 - 0.5 * Math.max(0, Math.cos(TAU * (u - 0.25))) ** 2; }
  point(u, h) {
    if (h <= TORSO_H.hS) { const [x, z] = this.ringXZ(h, u); return [x, h, z]; }
    const c = this.cone(u), s = clamp(h - TORSO_H.hS, 0, c.L);
    let lo = 0, hi = c.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.cum[mid] < s) lo = mid; else hi = mid; }
    const t = (s - c.cum[lo]) / (c.cum[hi] - c.cum[lo] || 1), A = c.pts[lo], B = c.pts[hi];
    return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
  }
}

// Rękaw: oś od barku w dół i na zewnątrz. Pozycja "A-pose", jak na manekinie bez ciała.
const SLEEVE_SHORT = { alpha: 46, len: 24.5, prof: [[0, 8.6, 7.4], [6, 8.1, 7.3], [14, 7.5, 7.0], [22, 7.25, 6.9], [24.5, 7.4, 7.05]] };
const SLEEVE_LONG = { alpha: 40, alpha2: 27, len: 58, prof: [[0, 8.2, 7.2], [8, 7.0, 6.6], [20, 6.2, 6.0], [32, 5.85, 5.55], [46, 4.9, 4.65], [53, 4.35, 4.15], [58, 4.2, 4.05]] };

export function sleeveSpec(long) { return long ? SLEEVE_LONG : SLEEVE_SHORT; }

export function sleeveCurve(side, long) {
  const S = sleeveSpec(long), a = S.alpha * DEG, r0 = S.prof[0][1];
  const top = new THREE.Vector3(20.0 * side, 59.4, 0.3);
  const up = new THREE.Vector3(Math.cos(a) * side, Math.sin(a), 0);
  const A = top.clone().addScaledVector(up, -r0);
  const d1 = new THREE.Vector3(Math.sin(a) * side, -Math.cos(a), 0.05).normalize();
  let pts;
  if (!long) pts = [A, A.clone().addScaledVector(d1, S.len * 0.5), A.clone().addScaledVector(d1, S.len)];
  else {
    const a2 = S.alpha2 * DEG, d2 = new THREE.Vector3(Math.sin(a2) * side, -Math.cos(a2), 0.16).normalize();
    const E = A.clone().addScaledVector(d1, 30);
    pts = [A, A.clone().addScaledVector(d1, 15), E, E.clone().addScaledVector(d2, 14), E.clone().addScaledVector(d2, 28.5)];
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return { curve, L: curve.getLength(), A };
}

function frameAt(curve, t) {
  const C = curve.getPointAt(t), T = curve.getTangentAt(t);
  const F = new THREE.Vector3(0, 0, 1).addScaledVector(T, -T.z).normalize();
  const D = new THREE.Vector3().crossVectors(T, F);
  if (D.y > 0) D.negate();
  return { C, T, F, D };
}

// ---------------------------------------------------------------- budowa części
export function buildShirt(cut) {
  const shape = new TorsoShape(cut.collar), long = cut.sleeve === 'long';
  const sleeves = [-1, 1].map((side) => ({ side, ...sleeveCurve(side, long) }));
  // siatka: ok. 0,78 cm wokół (fałdy przy dole mają 6,7 cm) i 0,62 cm w pionie jak dawniej (fale w talii co 4,2 cm)
  const nu = 128, nv = 124;
  const G = buildGrid(nu, nv, (i, j) => {
    const u = i / nu, hb = shape.botH(u), ht = shape.topH(u), h = hb + ((ht - hb) * j) / nv;
    return { p: shape.point(u, h), uv: [u, (h - TORSO_H.min) / (TORSO_H.max - TORSO_H.min)], m: [u, h, ht, hb] };
  });
  const M = G.meta, P = G.pos;
  const disp = (k) => {
    const u = M[k * 4], h = M[k * 4 + 1], ht = M[k * 4 + 2], hb = M[k * 4 + 3];
    const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    const per = shape.perimeter(h), ds = Math.min(u, Math.abs(u - 0.5), 1 - u) * per;
    let d = 0;
    // fałdy opadające przy dole koszulki (w stronę na zewnątrz, by nie wchodziły w spodenki)
    const A = 0.62 * smooth(30, hb, h), ph = noise(u * 4, h * 0.04, 1.3) * 0.55;
    d += A * (0.55 * (0.5 + 0.5 * Math.sin(TAU * (u * 9 + ph))) + 0.45 * (0.5 + 0.5 * Math.sin(TAU * (u * 15 + 0.7 * ph + 0.3))));
    // naprężenia skośne od pach
    const w2 = Math.exp(-(((ds - 6) / 6.5) ** 2) - ((h - 43) / 6.5) ** 2);
    d += 0.34 * w2 * Math.sin((TAU * (ds * 0.77 + (h - 40) * 0.64)) / 5.2 + noise(u * 6, h * 0.1, 4.1) * 1.2);
    // drobne fale w talii na bokach
    const w3 = Math.exp(-((ds / 5) ** 2)) * smooth(12, 18, h) * smooth(34, 28, h);
    d += 0.22 * w3 * Math.sin((TAU * h) / 4.2 + noise(u * 8, h * 0.2, 2.2) * 2.0);
    // miękkość materiału
    d += 0.36 * noise(x * 0.07, y * 0.07, z * 0.07) + 0.12 * noise(x * 0.17 + 9, y * 0.17, z * 0.17);
    return d * smooth(ht - 0.4, ht - 4.5, h);
  };
  const ao = (k) => {
    const h = M[k * 4 + 1], ht = M[k * 4 + 2], hb = M[k * 4 + 3];
    let a = 1 - 0.16 * smooth(ht - 2.2, ht, h); // cień przy kołnierzu
    a *= 1 - 0.1 * smooth(hb + 1.5, hb, h); // podwinięty dół
    const p = new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    for (const s of sleeves) {
      // odległość od nasady rękawa: pacha i szew pachowy
      const dir = s.curve.getTangentAt(0), rel = p.clone().sub(s.A), along = clamp(rel.dot(dir), 0, 9);
      const dist = rel.addScaledVector(dir, -along).length() - 8.2;
      a *= 1 - 0.28 * smooth(3.5, -0.5, dist) * smooth(-2, 3, along + 1);
    }
    return a;
  };
  const torso = makeCloth(G, { center: (k) => [0, P[k * 3 + 1], 0.4], disp, ao, aoStep: [2, 3] });

  // rękawy
  const S = sleeveSpec(long), sleeveGeos = sleeves.map((s) => {
    const nuS = 48, nvS = long ? 110 : 52; // wzdłuż jak dawniej (zagniecenia przy łokciu i nadgarstku), wokół rzadziej
    const GS = buildGrid(nuS, nvS, (i, j) => {
      const u = i / nuS, sArc = (s.L * j) / nvS, f = frameAt(s.curve, j / nvS);
      const [rud, rfb] = profile(S.prof, sArc), ph = TAU * u;
      const p = f.C.clone().addScaledVector(f.D, rud * Math.cos(ph)).addScaledVector(f.F, rfb * Math.sin(ph));
      const a = s.side > 0 ? u : 1 - u; // lustro: napis czytelny od zewnątrz
      return { p: [p.x, p.y, p.z], uv: [(s.side > 0 ? 0.5 : 0) + a * 0.5, 1 - sArc / SLEEVE_TEX_LEN(long)], m: [u, sArc, f.C.x, f.C.y] };
    });
    const MS = GS.meta, cuff = long ? 5.5 : 2.4;
    return makeCloth(GS, {
      center: (k) => { const t = MS[k * 4 + 1] / s.L; const c = s.curve.getPointAt(clamp(t, 0, 1)); return [c.x, c.y, c.z]; },
      disp: (k) => {
        const u = MS[k * 4], sa = MS[k * 4 + 1], ud = Math.min(u, 1 - u), L = s.L;
        // szum okresowy dookoła rękawu (bez szczeliny na szwie pod pachą)
        const pn = (r, y, seed) => noise(Math.cos(TAU * u) * r + seed, Math.sin(TAU * u) * r + 3 * s.side, y);
        // skośne zmarszczki od szwu pachowego
        let d = 0.42 * Math.exp(-((ud / 0.13) ** 2)) * smooth(1, 4, sa) * smooth(13, 7, sa) * Math.sin(TAU * (sa / 3.1 + ud * 2.2) + pn(1.2, sa * 0.2, 3.3));
        // luz tkaniny: miękkie, nieregularne fałdy wzdłuż rękawa
        d += 0.24 * pn(1.1, sa * 0.035, 1.7) + 0.1 * pn(2.4, sa * 0.08, 6.1);
        if (long) {
          // łokieć: ukośne zagniecenia po wewnętrznej stronie (u około 0.2), różnej długości
          const du = Math.abs(((u - 0.2 + 1.5) % 1) - 0.5), side = Math.exp(-((du / 0.2) ** 2));
          const el = Math.exp(-(((sa - 31) / 6.5) ** 2)) * (0.25 + 0.75 * side) * clamp(0.55 + 0.9 * pn(1.6, sa * 0.12, 8.8), 0, 1);
          d += 0.34 * el * Math.sin(TAU * ((sa - 31) / 2.9 + 1.4 * du) + pn(1.4, sa * 0.1, 5.5) * 1.6);
          // nadgarstek: materiał zebrany nad mankietem, fałdy skręcone wokół ręki
          const wr = smooth(L - cuff - 10, L - cuff - 6, sa) * smooth(L - cuff - 0.3, L - cuff - 2.2, sa);
          d += 0.3 * wr * clamp(0.5 + 0.8 * pn(1.3, sa * 0.15, 2.9), 0.15, 1) * Math.sin(TAU * (sa / 3.3 + 0.32 * Math.cos(TAU * u)) + pn(1.8, sa * 0.2, 4.4) * 1.3);
        }
        d += 0.12 * pn(3.2, sa * 0.12, 9.7);
        return d * (0.15 + 0.85 * smooth(L - 0.2, L - cuff - 0.6, sa));
      },
      ao: (k) => { const sa = MS[k * 4 + 1], ud = Math.min(MS[k * 4], 1 - MS[k * 4]); return (1 - 0.3 * smooth(6, 0, sa)) * (1 - 0.18 * smooth(0.2, 0, ud) * smooth(14, 4, sa)); },
      aoStep: [2, 3],
    });
  });

  return { shape, torso, sleeves: sleeveGeos, sleeveCurves: sleeves, collar: buildCollar(shape, cut.collar) };
}

export const SLEEVE_TEX_LEN = (long) => (long ? 61 : 25.6); // cm na wysokość tekstury rękawa

// Kołnierz: taśma ściągacza wzdłuż linii dekoltu, polo: stójka z wykładanym kołnierzem.
// Przekrój: [wzdłuż taśmy (cm, 0 = szew), grubość (cm, + na zewnątrz), v tekstury]. Brzeg zaokrąglony, nie ścięty.
const bandProf = (t) => [ // t = wysokość taśmy
  [-0.1, 0.03, 0], [0.12, 0.13, 0.03], [0.6, 0.21, 0.11], [t * 0.55, 0.23, 0.22], [t * 0.82, 0.19, 0.33], [t * 0.95, 0.11, 0.385],
  [t, -0.02, 0.42], [t * 0.99, -0.15, 0.46], [t * 0.92, -0.25, 0.5], [t * 0.55, -0.3, 0.66], [0.3, -0.32, 0.84], [-0.4, -0.34, 1],
];
const COLLAR_PROF = {
  crew: bandProf(2.2),
  v: bandProf(2.4),
  polo: [ // od środka stójki przez zagięcie do brzegu wyłożonego płata
    [-0.35, -0.12, 0], [0.5, -0.14, 0.1], [1.25, -0.08, 0.2], [1.66, 0.1, 0.27], [1.8, 0.34, 0.33], [1.66, 0.6, 0.4], [1.1, 0.8, 0.47],
    [0.2, 0.86, 0.59], [-0.9, 0.78, 0.73], [-2.0, 0.6, 0.86], [-3.0, 0.44, 0.96], [-3.09, 0.26, 0.98], [-3.02, 0.05, 1], // brzeg zawinięty do koszulki, bez szczeliny
  ],
};
export const COLLAR_NU = 192; // kolumny taśmy = liczba prążków ściągacza
function buildCollar(shape, collar) {
  const prof = COLLAR_PROF[collar], polo = collar === 'polo', gap = 0.013, nu = COLLAR_NU, nv = prof.length - 1;
  const up = new THREE.Vector3(0, 1, 0), pt = (u, h) => new THREE.Vector3(...shape.point(u, h)), at = (u) => pt(u, shape.topH(u));
  // normalna powierzchni koszulki w punkcie (u, h), na zewnątrz
  const surfN = (u, h) => {
    const n = new THREE.Vector3().crossVectors(pt(u + 0.002, h).sub(pt(u - 0.002, h)), pt(u, h + 0.15).sub(pt(u, h - 0.15))).normalize(), q = pt(u, h);
    return n.dot(new THREE.Vector3(q.x, 0, q.z - 0.4)) < 0 ? n.negate() : n;
  };
  const frames = Array.from({ length: nu + 1 }, (_, i) => {
    const u = polo ? 0.25 + gap + ((1 - 2 * gap) * i) / nu : i / nu, h = shape.topH(u);
    const B = at(u), E = at(u + 0.002).sub(at(u - 0.002)).normalize(), n = surfN(u, h - 0.3);
    const perp = new THREE.Vector3().crossVectors(n, E).normalize();
    if (perp.dot(B.clone().sub(pt(u, h - 0.5))) < 0) perp.negate();
    const dir = perp.addScaledVector(up, 1.6).normalize(); // taśma: w górę i lekko do szyi
    const nb = n.clone().addScaledVector(dir, -n.dot(dir)).normalize(); // grubość prostopadle do taśmy
    return { u, h, B, dir, nb };
  });
  const G = buildGrid(nu, nv, (i, j) => {
    const f = frames[i], [a0, b, v] = prof[j];
    let a = a0;
    if (polo && j > 5) {
      const back = (1 - Math.cos(TAU * (f.u - 0.25))) / 2;
      // z przodu dłuższe rogi, z tyłu płat kończy się 1,7 cm pod szwem (nie zasłania sponsora na karku)
      a += 1.4 * back * smooth(1.2, -0.9, a0) - 1.6 * smooth(0.06, 0, Math.min(i, nu - i) / nu) * smooth(1.2, -3, a0);
    }
    const p = f.B.clone().addScaledVector(f.dir, a).addScaledVector(f.nb, b);
    if (polo && j > 5) {
      // wyłożony płat leży na koszulce: poniżej szwu idzie po powierzchni barku, a nie prosto w dół
      const w = smooth(0.8, -0.8, a), h = f.h + Math.min(0, a);
      p.lerp(pt(f.u, h).addScaledVector(surfN(f.u, h - 0.2), b), w);
    }
    const c = f.B.clone().addScaledVector(f.dir, polo ? 0.2 : 1).addScaledVector(f.nb, polo ? 0.35 : -0.05);
    return { p: [p.x, p.y, p.z], uv: [i / nu, v], m: [c.x, c.y, c.z, v] };
  });
  const M = G.meta;
  // cień: szew u nasady i wnętrze (im głębiej, tym ciemniej)
  const ao = (k) => {
    const v = M[k * 4 + 3];
    return polo ? 1 - 0.42 * smooth(0.24, 0, v) - 0.25 * smooth(0.97, 1, v) : (1 - 0.2 * smooth(0.05, 0, v)) * (1 - 0.2 * smooth(0.44, 0.52, v) - 0.3 * smooth(0.5, 1, v));
  };
  return makeCloth(G, { center: (k) => [M[k * 4], M[k * 4 + 1], M[k * 4 + 2]], ao, closedU: !polo, aoK: 0 });
}

// ---------------------------------------------------------------- spodenki
export const SHORTS = { top: 3.5, hem: -40.5, crotch: -21, texTop: 4, texLen: 45 };
const HIP = [[3.5, 17.0, 10.2], [0, 17.5, 10.6], [-6, 18.6, 11.2], [-14, 19.2, 11.6], [-21, 19.4, 11.8]];

function shortsPoint(leg, u, y) {
  const w = smooth(1.5, SHORTS.crotch + 1.5, y), [aw, bw] = profile(HIP, y);
  let dx, dz;
  if (u >= 0.25 && u <= 0.75) { const psi = Math.PI / 2 + (u - 0.25) * TAU; dx = aw * Math.cos(psi); dz = bw * Math.sin(psi); }
  else { const uu = u < 0.25 ? u + 1 : u; dx = -0.05; dz = -bw + (uu - 0.75) * 4 * bw; }
  const below = Math.max(0, SHORTS.crotch - y), cx = -(9.5 + below * 0.14), R = 9.9 + below * 0.05;
  let x = lerp(dx, cx + R * Math.cos(TAU * u), w);
  const z = lerp(dz, 0.3 + R * Math.sin(TAU * u), w);
  if (leg > 0) x = -x;
  return [x, y, z];
}

export function buildShorts() {
  return [-1, 1].map((leg) => {
    const nu = 76, nv = 60; // ok. 0,85 cm wokół nogawki i 0,73 cm w pionie (marszczenie w pasie: 5 punktów na falę)
    const G = buildGrid(nu, nv, (i, j) => {
      const u = i / nu, y = SHORTS.top + ((SHORTS.hem - SHORTS.top) * j) / nv, p = shortsPoint(leg, u, y);
      const a = leg < 0 ? 1 - u : u;
      return { p, uv: [(leg < 0 ? 0 : 0.5) + a * 0.5, 1 - (SHORTS.texTop - y) / SHORTS.texLen], m: [u, y, 0, 0] };
    });
    const M = G.meta, P = G.pos;
    return makeCloth(G, {
      center: (k) => { const y = M[k * 4 + 1], below = Math.max(0, SHORTS.crotch - y), w = smooth(1.5, SHORTS.crotch + 1.5, y); return [leg * lerp(0, 9.5 + below * 0.14, w) * 0.9, y, 0.3]; },
      disp: (k) => {
        const u = M[k * 4], y = M[k * 4 + 1];
        let d = 0.2 * smooth(-3, 2.5, y) * Math.sin(TAU * (u * 14 + 0.3 * noise(u * 5, y * 0.2, leg)));
        const A = 0.5 * smooth(-14, -40, y) + 0.1, ph = noise(u * 3 + leg * 5, y * 0.05, 6.6);
        d += A * (0.6 * Math.sin(TAU * (u * 4 + ph)) + 0.4 * Math.sin(TAU * (u * 7 + 0.6 * ph + 0.2)));
        const inner = Math.min(u, 1 - u), wc = Math.exp(-((inner / 0.12) ** 2)) * Math.exp(-(((y + 19) / 5) ** 2));
        d += 0.35 * wc * Math.sin(TAU * ((y + 19) / 3.2 + inner * 6) + noise(u * 7, y * 0.2, 2.9) * 1.5);
        d += 0.3 * noise(P[k * 3] * 0.08, P[k * 3 + 1] * 0.08, P[k * 3 + 2] * 0.08);
        return d * smooth(SHORTS.hem + 0.2, SHORTS.hem + 1.5, y) + 0.15 * (1 - smooth(SHORTS.hem + 0.2, SHORTS.hem + 1.5, y));
      },
      ao: (k) => { const u = M[k * 4], y = M[k * 4 + 1], inner = Math.min(u, 1 - u); return (1 - 0.35 * smooth(-5, 1, y)) * (1 - 0.25 * smooth(0.1, 0, inner) * smooth(-30, -20, y)); },
      aoStep: 2,
    });
  });
}

// ---------------------------------------------------------------- getry ze stopą
export const SOCK = { texLen: 64 };
const SOCK_PROF = [
  [0, 5.25, 5.45, 0], [6.4, 5.45, 5.65, 0], [7.0, 5.2, 5.4, 0.1], [13, 5.75, 6.25, 0.55], [22, 5.25, 5.55, 0.35],
  [31, 4.2, 4.35, 0.1], [37, 3.85, 4.0, 0], [41.5, 4.05, 4.7, -0.2], [47, 4.55, 3.85, 0], [55, 4.75, 3.25, 0], [60, 4.4, 2.95, 0],
];
export function sockCurve(side) {
  const x = side * 10.8, yaw = side * 7 * DEG, c = Math.cos(yaw), s = Math.sin(yaw);
  const pts = [[0, -47, 0], [0, -60, -0.3], [0, -73, 0], [0, -83, 0.1], [0, -88.6, 0.5], [0, -92.4, 3.0], [0, -93.8, 8.0], [0, -94.1, 13.5], [0, -94.1, 18.6]];
  const curve = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(x + px * c + pz * s, py, -px * s + pz * c)), false, 'centripetal');
  return { curve, L: curve.getLength(), X: new THREE.Vector3(c, 0, -s) };
}

export function buildSocks() {
  return [-1, 1].map((side) => {
    const { curve, L, X } = sockCurve(side), nu = 32, nv = 150, toe = 3.2; // wzdłuż jak dawniej (zmarszczki przy kostce co 2,4 cm), wokół rzadziej
    const G = buildGrid(nu, nv, (i, j) => {
      const u = i / nu, t = j / nv, s = L * t;
      const C = curve.getPointAt(t), T = curve.getTangentAt(t), N = new THREE.Vector3().crossVectors(T, X).normalize();
      let [rx, rn, back] = profile(SOCK_PROF, Math.min(s, 60));
      if (s > L - toe) { const f = Math.sqrt(Math.max(0, 1 - ((s - (L - toe)) / toe) ** 2)); rx *= f; rn *= f; }
      const p = C.clone().addScaledVector(N, -back).addScaledVector(X, rx * Math.sin(TAU * u)).addScaledVector(N, -rn * Math.cos(TAU * u));
      return { p: [p.x, p.y, p.z], uv: [(side < 0 ? 0 : 0.5) + (1 - u) * 0.5, 1 - s / SOCK.texLen], m: [u, s, 0, 0] };
    });
    const M = G.meta, P = G.pos;
    return makeCloth(G, {
      center: (k) => { const c = curve.getPointAt(clamp(M[k * 4 + 1] / L, 0, 1)); return [c.x, c.y, c.z]; },
      disp: (k) => {
        const u = M[k * 4], s = M[k * 4 + 1];
        let d = 0.26 * smooth(27, 31, s) * smooth(39, 35, s) * Math.sin((TAU * s) / 2.4 + noise(u * 5, s * 0.2, side * 3) * 2.2);
        d += 0.09 * smooth(8, 11, s) * smooth(26, 20, s) * Math.sin(TAU * u * 5 + noise(u * 3, s * 0.1, 9) * 1.5);
        d += 0.16 * noise(P[k * 3] * 0.12, P[k * 3 + 1] * 0.12, P[k * 3 + 2] * 0.12);
        return d * smooth(L - 0.5, L - 4, s) * smooth(0, 1.2, s);
      },
      ao: (k) => { const s = M[k * 4 + 1]; return (1 - 0.22 * Math.exp(-(((s - 7.6) / 0.9) ** 2))) * (1 - 0.15 * smooth(1.5, 0, s)); },
      aoK: 1.6, aoStep: [2, 3],
    });
  });
}
