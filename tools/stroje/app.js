// Edytor strojów (demo): stan, panel i połączenie z podglądem 3D.
import { KitViewer } from './kit3d.js';
import * as D from './kitdata.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x) => x.toFixed(1).replace('.', ',');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  clubId: 'lech', group: 'outfield', key: 'home', part: 'shirt',
  zones: { chest: { on: true, size: 'L' }, sleeveL: { on: true, size: 'M' }, back: { on: true, size: 'M' }, nape: { on: false, size: 'M' }, shorts: { on: true, size: 'M' }, socks: { on: false, size: 'M' } },
  league: 1,
  maker: true, name: 'Kowalski', number: 9, showName: true, shortsNumber: true,
  showZones: false, activeZone: null, spin: false, view: null, preset: 'full', rival: 'widzew',
};
const clubKits = new Map();
const crestImgs = new Map();
const club = () => D.CLUBS.find((c) => c.id === state.clubId);
const kitsOf = (id) => { if (!clubKits.has(id)) clubKits.set(id, D.deriveClubKits(D.CLUBS.find((c) => c.id === id))); return clubKits.get(id); };
const kit = () => kitsOf(state.clubId)[state.group][state.key];
const loadCrest = (id) => {
  if (crestImgs.has(id)) return crestImgs.get(id);
  const img = new Image(); img.decoding = 'async'; img.src = `herby/${id}.webp`;
  const p = img.decode().then(() => img).catch(() => null);
  crestImgs.set(id, p); return p;
};

// ---------------------------------------------------------------- nadruk: kolor auto albo ręczny
// Pasy i obręcze: numer na gładkiej płytce (kontrast z płytką co najmniej 4,5:1), nazwisko w kolorze numeru
// na pasach, z cienkim obrysem 0,4 cm, gdy kolor nie odcina się od wszystkich pasów.
function resolvePrint(k) {
  const backs = D.backdrop(k.shirt), plate = D.plateColor(k.shirt);
  let color, outline = null, source = null;
  if (k.print.mode === 'auto') {
    if (plate) ({ color, outline } = D.plateInk(plate, k.shirt.trim, [k.shirt.c1, k.shirt.c2]));
    else { const a = D.autoInk(backs, k.shirt.trim); color = a.color; outline = D.outlineFor(a.color, backs); source = a.source; }
  } else {
    color = k.print.mode === 'white' ? D.WHITE : k.print.mode === 'black' ? D.BLACK : k.print.mode === 'accent' ? k.shirt.trim : k.print.color ?? D.WHITE;
  }
  const out = { color, outline, mode: k.print.mode, source, plate, contrast: plate ? D.contrast(color, plate) : D.minContrast(color, backs) };
  if (plate) {
    out.plateLine = D.plateLine(plate);
    out.name = { color, outline: D.nameOutline(color, backs, plate), outlineCm: 0.4 };
  }
  return out;
}
const league = () => D.LEAGUES.find((l) => l.level === state.league);
/** Logo na koszulce ze wzorem: kolor i płytka, gdy żaden kolor nie ma 4,5:1 z tłem (to samo co w malarzu). null = strój jednolity. */
const logoPlate = (k, p, backs = D.backdrop(k.shirt)) =>
  D.backdrop(k.shirt).length < 2 ? null : D.logoOnPattern(backs, [p.color], [k.shirt.c1, k.shirt.c2, k.shirt.trim]);

// ---------------------------------------------------------------- miniatura koszulki (SVG)
let uid = 0;
export function shirtSvg(k, title = '') {
  const sh = k.shirt, id = 'p' + uid++, long = k.cut.sleeve === 'long';
  const body = long
    ? 'M23 7 L41 7 L55 13 L63 47 L55 50 L49 25 L49 58 L15 58 L15 25 L9 50 L1 47 L9 13 Z'
    : 'M23 7 L41 7 L55 13 L61 27 L52 31 L49 24 L49 58 L15 58 L15 24 L12 31 L3 27 L9 13 Z';
  let pat = '';
  if (sh.pattern === 'vstripes') pat = `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" x="0"><rect x="4" width="4" height="8" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'hoops') pat = `<pattern id="${id}" width="8" height="9" patternUnits="userSpaceOnUse" y="2"><rect width="8" height="4.5" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'checker') pat = `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse" x="2"><rect width="5" height="5" fill="${sh.c2}"/><rect x="5" y="5" width="5" height="5" fill="${sh.c2}"/></pattern>`;
  if (sh.pattern === 'diagonal') pat = `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.5" height="7" fill="${sh.c2}"/></pattern>`;
  const fillPat = pat ? `<rect width="64" height="64" fill="url(#${id})" clip-path="url(#c${id})"/>` : '';
  const halves = sh.pattern === 'halves' ? `<rect x="32" width="32" height="64" fill="${sh.c2}" clip-path="url(#c${id})"/>` : '';
  const neck = k.cut.collar === 'v' ? 'M24 7 L32 17 L40 7' : k.cut.collar === 'polo' ? 'M24 7 L32 12 L40 7' : 'M24 7 Q32 14 40 7';
  const cuffs = long ? `<path d="M55 50 L63 47 M9 50 L1 47" stroke="${sh.trim}" stroke-width="3"/>` : `<path d="M52 31 L61 27 M12 31 L3 27" stroke="${sh.trim}" stroke-width="3"/>`;
  const polo = k.cut.collar === 'polo' ? `<path d="M23 6 L31 13 L27 15 Z M41 6 L33 13 L37 15 Z" fill="${sh.trim}"/>` : '';
  return `<svg viewBox="0 0 64 64" role="img" aria-label="${esc(title)}"><defs>${pat}<clipPath id="c${id}"><path d="${body}"/></clipPath></defs>
    <path d="${body}" fill="${sh.c1}"/>${fillPat}${halves}${cuffs}
    <path d="${body}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
    <path d="${neck}" fill="none" stroke="${sh.trim}" stroke-width="3" stroke-linecap="round"/>${polo}</svg>`;
}

// ---------------------------------------------------------------- 3D
let viewer = null, paintQueued = false;
async function viewerKit() {
  const k = kit(), crest = await loadCrest(state.clubId);
  return {
    cut: k.cut, shirt: k.shirt, shorts: k.shorts, socks: k.socks, print: resolvePrint(k), zones: state.zones,
    maker: state.maker, crestImg: crest, name: state.name || 'Kowalski', number: state.number || 9, league: league(),
    showName: state.showName, shortsNumber: state.shortsNumber, showZones: state.showZones, activeZone: state.activeZone,
  };
}
function repaint() {
  if (paintQueued || !viewer) return;
  paintQueued = true;
  requestAnimationFrame(async () => { paintQueued = false; viewer.setKit(await viewerKit()); });
}

// ---------------------------------------------------------------- panel
function opt(label, pressed, onClick, { disabled = false, title = '' } = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'opt'; b.textContent = label; b.setAttribute('aria-pressed', String(pressed));
  if (disabled) b.disabled = true;
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}
const fill = (el, items) => { el.replaceChildren(...items); };

function renderKits() {
  const K = kitsOf(state.clubId), box = $('kits');
  box.innerHTML = '';
  for (const g of ['outfield', 'gk']) {
    const lab = document.createElement('div'); lab.className = 'g'; lab.textContent = D.GROUP_NAMES[g]; box.appendChild(lab);
    for (const key of D.KIT_KEYS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kitbtn';
      b.setAttribute('aria-pressed', String(state.group === g && state.key === key));
      b.setAttribute('aria-label', `${D.GROUP_NAMES[g]}, komplet ${D.KIT_NAMES[key]}`);
      b.innerHTML = shirtSvg(K[g][key]) + `<span>${esc(D.KIT_NAMES[key])}</span>`;
      b.addEventListener('click', () => { state.group = g; state.key = key; renderAll(); });
      box.appendChild(b);
    }
  }
  $('kitTitle').innerHTML = `<b>${esc(club().name)}</b><span>${esc(D.GROUP_NAMES[state.group])}, komplet ${esc(D.KIT_NAMES[state.key])}</span>`;
}

function renderCut() {
  const k = kit();
  fill($('collarOpts'), D.COLLARS.map((c) => opt(c.label, k.cut.collar === c.id, () => { k.cut.collar = c.id; renderAll(); })));
  fill($('sleeveOpts'), D.SLEEVES.map((c) => opt(c.label, k.cut.sleeve === c.id, () => { k.cut.sleeve = c.id; viewer?.setPreset(viewer.preset); renderAll(); })));
  fill($('patternOpts'), D.PATTERNS.map((p) => {
    const ok = D.patternAllowed(p.id, state.key);
    return opt(p.label, k.shirt.pattern === p.id, () => { k.shirt.pattern = p.id; renderAll(); }, { disabled: !ok, title: ok ? '' : 'Tylko w komplecie alternatywnym' });
  }));
  $('patternNote').textContent = state.key === 'third'
    ? 'Komplet alternatywny może mieć też szachownicę i pasy skośne.'
    : 'Szachownica i pasy skośne są dostępne tylko w komplecie alternatywnym.';
}

function swatches(current, onPick) {
  const c = club(), k = kit();
  const base = [[c.colors[0], 'barwa 1'], [c.colors[1], 'barwa 2'], [D.WHITE, 'biel'], [D.BLACK, 'czerń'], [D.ANTHRACITE, 'grafit']];
  if (state.group === 'gk') base.push([k.shirt.c1, 'kolor bramkarza']);
  const seen = new Set(), list = [];
  for (const [hex, name] of base) { const h = D.normHex(hex); if (!seen.has(h)) { seen.add(h); list.push([h, name]); } }
  const wrap = document.createElement('div'); wrap.className = 'row';
  for (const [hex, name] of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sw'; b.style.background = hex; b.title = name; b.setAttribute('aria-label', name);
    b.setAttribute('aria-pressed', String(D.normHex(current) === hex));
    b.addEventListener('click', () => onPick(hex));
    wrap.appendChild(b);
  }
  const cw = document.createElement('label'); cw.className = 'sw custom'; cw.title = 'inny kolor';
  const inp = document.createElement('input'); inp.type = 'color'; inp.value = D.normHex(current).toLowerCase(); inp.setAttribute('aria-label', 'inny kolor');
  if (!seen.has(D.normHex(current))) cw.setAttribute('aria-pressed', 'true');
  inp.addEventListener('input', () => onPick(inp.value.toUpperCase(), true));
  inp.addEventListener('change', () => onPick(inp.value.toUpperCase()));
  cw.appendChild(inp); wrap.appendChild(cw);
  return wrap;
}
function colorRow(label, current, onPick) {
  const r = document.createElement('div'); r.className = 'crow';
  const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label;
  r.append(l, swatches(current, onPick));
  return r;
}
function renderColors() {
  const k = kit();
  fill($('partOpts'), [['shirt', 'koszulka'], ['shorts', 'spodenki'], ['socks', 'getry']].map(([id, l]) => opt(l, state.part === id, () => { state.part = id; renderColors(); })));
  const set = (obj, key) => (hex, live) => { obj[key] = hex; if (live) { repaint(); renderInk(); } else renderAll(); };
  const rows = [];
  if (state.part === 'shirt') {
    rows.push(colorRow('kolor główny', k.shirt.c1, set(k.shirt, 'c1')));
    if (k.shirt.pattern !== 'solid') rows.push(colorRow('kolor wzoru', k.shirt.c2, set(k.shirt, 'c2')));
    rows.push(colorRow('kołnierz i mankiety', k.shirt.trim, set(k.shirt, 'trim')));
  } else if (state.part === 'shorts') {
    rows.push(colorRow('kolor', k.shorts.color, set(k.shorts, 'color')));
    rows.push(colorRow('pas boczny i lamówka', k.shorts.trim, set(k.shorts, 'trim')));
    const ch = document.createElement('label'); ch.className = 'check';
    ch.innerHTML = '<input type="checkbox"> pas boczny';
    ch.querySelector('input').checked = k.shorts.sideStripe;
    ch.querySelector('input').addEventListener('change', (e) => { k.shorts.sideStripe = e.target.checked; renderAll(); });
    rows.push(ch);
  } else {
    rows.push(colorRow('kolor', k.socks.color, set(k.socks, 'color')));
    rows.push(colorRow('opaska', k.socks.trim, set(k.socks, 'trim')));
  }
  fill($('colorRows'), rows);
}

function renderInk() {
  const k = kit(), p = resolvePrint(k);
  const modes = [['auto', 'automatycznie'], ['white', 'biały'], ['black', 'czarny'], ['accent', 'kolor wykończeń'], ['custom', 'własny']];
  const items = modes.map(([m, l]) => opt(l, k.print.mode === m, () => { k.print.mode = m; if (m === 'custom' && !k.print.color) k.print.color = p.color; renderAll(); }));
  if (k.print.mode === 'custom') {
    const cw = document.createElement('label'); cw.className = 'sw custom'; cw.title = 'kolor nadruku';
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = (k.print.color ?? D.WHITE).toLowerCase(); inp.setAttribute('aria-label', 'kolor nadruku');
    inp.addEventListener('input', () => { k.print.color = inp.value.toUpperCase(); repaint(); renderStatus(); renderJson(); });
    inp.addEventListener('change', () => { k.print.color = inp.value.toUpperCase(); renderAll(); });
    cw.appendChild(inp); cw.style.background = k.print.color; items.push(cw);
  }
  fill($('inkOpts'), items);
  renderStatus();
}
function renderStatus() {
  const k = kit(), p = resolvePrint(k), c = fmt(p.contrast);
  const name = (hex) => (D.deltaE(hex, D.WHITE) < 4 ? 'biały' : hex === D.BLACK ? 'czarny' : hex === D.CREAM ? 'kremowy' : hex === k.shirt.trim ? 'kolor wykończeń'
    : hex === k.shirt.c1 ? 'kolor główny' : hex === k.shirt.c2 ? 'kolor wzoru' : hex);
  let cls = '', txt;
  if (p.plate) {
    const { c1, c2 } = k.shirt, pn = name(p.plate), plateName = pn[0] === '#' ? `przyciemniony ${name(D.luminance(c1) <= D.luminance(c2) ? c1 : c2)}` : pn;
    const nm = p.name?.outline ? ` Nazwisko w tym samym kolorze leży na pasach i ma cienki obrys (${name(p.name.outline)}).` : '';
    if (p.mode === 'auto') txt = `Pasy: numer na gładkiej płytce (${plateName}), numer ${name(p.color)}, kontrast ${c}:1.${p.outline ? ` Dodatkowy obrys (${name(p.outline)}).` : ''}${nm}`;
    else if (p.contrast < D.CONTRAST_WEAK) { cls = 'bad'; txt = `Bardzo słaby kontrast numeru z płytką (${c}:1). Numer będzie trudny do odczytania z trybun. Możesz zostawić ten kolor albo wrócić do automatycznego.`; }
    else if (p.contrast < D.CONTRAST_PLATE) { cls = 'warn'; txt = `Kontrast numeru z płytką ${c}:1, zalecane co najmniej 4,5:1.`; }
    else txt = `Kolor ręczny, kontrast z płytką ${c}:1.${nm}`;
  } else if (p.mode === 'auto') {
    txt = p.outline
      ? `Wzór łączy jasne i ciemne pola, więc nadruk (${name(p.color)}) dostał obrys (${name(p.outline)}). Dzięki temu numer jest czytelny na całym wzorze.`
      : `Automatycznie: ${name(p.color)}, kontrast ${c}:1.`;
    if (p.outline) cls = 'warn';
  } else if (p.contrast < D.CONTRAST_WEAK) {
    cls = 'bad'; txt = `Bardzo słaby kontrast (${c}:1). Numer będzie trudny do odczytania z trybun. Możesz zostawić ten kolor albo wrócić do automatycznego.`;
  } else if (p.contrast < D.CONTRAST_OK) {
    cls = 'warn'; txt = `Kontrast ${c}:1 jest niski, numer może być słabo widoczny.`;
  } else txt = `Kolor ręczny, kontrast ${c}:1.`;
  $('inkStatus').innerHTML = `<p class="status ${cls}">${esc(txt)}</p>`;
}

const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/></svg>';
function renderZones() {
  const box = $('zones'); box.innerHTML = '';
  let n = 0;
  for (const z of D.ZONES) {
    const st = state.zones[z.id]; if (st.on) n++;
    const row = document.createElement('div');
    row.className = 'zone' + (st.on ? '' : ' off') + (state.activeZone === z.id ? ' hot' : '');
    row.dataset.zone = z.id;
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = st.on; cb.id = 'z_' + z.id;
    cb.style.cssText = 'width:18px;height:18px;accent-color:var(--accent)';
    cb.addEventListener('change', () => { st.on = cb.checked; renderAll(); });
    const [w, h] = z.box.map((v) => Math.round(v * D.SIZE_SCALE[st.size] * 10) / 10);
    const nm = document.createElement('label'); nm.className = 'nm'; nm.htmlFor = cb.id;
    nm.innerHTML = `${esc(z.label)}${z.optional ? ' (opcjonalnie)' : ''}<small>${esc(z.where)}, ${esc(D.CONTRACT_NAMES[z.contract])}, ${String(w).replace('.', ',')}\u00a0×\u00a0${String(h).replace('.', ',')}\u00a0cm</small>`;
    const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Rozmiar logo, ' + z.label);
    for (const s of ['S', 'M', 'L']) { const o = document.createElement('option'); o.value = s; o.textContent = D.SIZE_NAMES[s]; o.selected = s === st.size; sel.appendChild(o); }
    sel.addEventListener('change', () => { st.size = sel.value; renderAll(); });
    const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'icon'; eye.innerHTML = EYE; eye.title = 'Pokaż strefę na stroju'; eye.setAttribute('aria-label', 'Pokaż strefę ' + z.label);
    eye.addEventListener('click', () => { focusZone(z.id); });
    row.addEventListener('mouseenter', () => setActive(z.id));
    row.addEventListener('mouseleave', () => setActive(null));
    row.append(cb, nm, sel, eye);
    box.appendChild(row);
  }
  $('count').textContent = `logo: ${n} z ${D.MAX_LOGOS}`;
  // płytka pod logo na wzorze: krótka informacja tylko wtedy, gdy jest na koszulce
  // (połowy: producent i lewy rękaw leżą na jednym kolorze, więc mogą nie mieć płytki, choć logo na piersi ją ma)
  const k = kit(), pr = resolvePrint(k), lp = logoPlate(k, pr), onHalf = !!logoPlate(k, pr, D.makerBacks(k.shirt))?.plate, st = $('logoStatus');
  const sponsor = (!!lp?.plate && ['chest', 'back', 'nape'].some((id) => state.zones[id].on)) || (onHalf && state.zones.sleeveL.on), maker = onHalf && state.maker;
  st.hidden = !sponsor && !maker;
  if (!st.hidden) {
    const pn = lp.plate === D.CREAM ? 'kremowa' : 'biała', nz = state.zones.nape, napeOn = nz.on;
    const napeH = D.ZONES.find((z) => z.id === 'nape').box[1] * D.SIZE_SCALE[nz.size];
    const who = [sponsor && 'sponsora', maker && 'producenta'].filter(Boolean).join(' i ');
    const pads = [sponsor && '1 cm', sponsor && napeOn && `na karku ${fmt(D.logoPlatePad(napeH))} cm`, maker && `${sponsor ? 'producent ' : ''}${fmt(D.logoPlatePad(D.FIXED.maker.box[0] * D.FIXED.maker.fill))} cm`].filter(Boolean).join(', ');
    st.textContent = `Na wzorze żaden kolor logo nie ma 4,5:1 z każdym polem, więc pod logo ${who} jest ${pn} płytka (kontrast ${fmt(D.contrast(lp.color, lp.plate))}:1, margines ${pads}).`;
  }
}
function setActive(id) {
  if (state.activeZone === id) return;
  state.activeZone = id;
  document.querySelectorAll('.zone').forEach((r) => r.classList.toggle('hot', r.dataset.zone === id));
  if (state.showZones) repaint();
}
function focusZone(id) {
  state.activeZone = id; state.showZones = true;
  viewer?.focusZone(id); state.preset = (id === 'shorts' ? 'shorts' : id === 'socks' ? 'socks' : 'shirt');
  renderToolbar(); renderZones(); repaint();
}

function renderToolbar() {
  const seg = (el, items, cur, fn) => fill(el, items.map(([id, l]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.setAttribute('aria-pressed', String(cur(id)));
    b.addEventListener('click', () => fn(id)); return b;
  }));
  seg($('viewSeg'), [['front', 'przód'], ['side', 'bok'], ['back', 'tył']], (id) => state.view === id, (id) => {
    state.view = id; viewer?.setYaw({ front: 0, side: -Math.PI / 2, back: Math.PI }[id]); state.spin = false; viewer?.setSpin(false); renderToolbar();
  });
  seg($('presetSeg'), [['full', 'cały strój'], ['shirt', 'koszulka'], ['shorts', 'spodenki'], ['socks', 'getry']], (id) => state.preset === id, (id) => {
    state.preset = id; if (viewer) { viewer.userZoomed = false; viewer.setPreset(id); } renderToolbar();
  });
  seg($('toggleSeg'), [['zones', 'strefy'], ['spin', 'obrót']], (id) => (id === 'zones' ? state.showZones : state.spin), (id) => {
    if (id === 'zones') { state.showZones = !state.showZones; repaint(); }
    else { state.spin = !state.spin; viewer?.setSpin(state.spin); if (state.spin) state.view = null; }
    renderToolbar();
  });
}

function renderMatch() {
  const sel = $('rivalSel');
  if (!sel.options.length || sel.dataset.club !== state.clubId) {
    sel.innerHTML = D.CLUBS.filter((c) => c.id !== state.clubId).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    if (state.rival === state.clubId) state.rival = D.CLUBS.find((c) => c.id !== state.clubId).id;
    sel.value = state.rival; sel.dataset.club = state.clubId;
  }
  const H = kitsOf(state.clubId), A = kitsOf(state.rival), m = D.matchKits(H, A), rc = D.CLUBS.find((c) => c.id === state.rival);
  const team = (name, K, r) => `<div class="team"><b>${esc(name)}</b><div class="pair">
      <figure>${shirtSvg(K.outfield[r.out], 'pole')}<figcaption>pole: ${esc(D.KIT_NAMES[r.out])}</figcaption></figure>
      <figure>${shirtSvg(K.gk[r.gk], 'bramkarz')}<figcaption>bramkarz: ${esc(D.KIT_NAMES[r.gk])}</figcaption></figure></div></div>`;
  $('match').innerHTML = team(club().name, H, m.home) + team(rc.name, A, m.away);
}

function renderJson() {
  const K = kitsOf(state.clubId), out = { version: 2, club: state.clubId, kits: { outfield: {}, gk: {} }, sponsors: [], maker: { on: state.maker } };
  for (const g of ['outfield', 'gk']) for (const key of D.KIT_KEYS) {
    const k = K[g][key], p = resolvePrint(k);
    out.kits[g][key] = {
      cut: k.cut, shirt: { pattern: k.shirt.pattern, color1: k.shirt.c1, color2: k.shirt.c2, trim: k.shirt.trim },
      shorts: { color: k.shorts.color, trim: k.shorts.trim, sideStripe: k.shorts.sideStripe }, socks: { color: k.socks.color, trim: k.socks.trim },
      print: { mode: k.print.mode, color: p.color, outline: p.outline, plate: p.plate ?? null, nameOutline: p.name?.outline ?? null, logoPlate: logoPlate(k, p)?.plate ?? null, makerPlate: (state.maker && logoPlate(k, p, D.makerBacks(k.shirt))?.plate) || null },
    };
  }
  for (const z of D.ZONES) if (state.zones[z.id].on) out.sponsors.push({ zone: z.id, size: state.zones[z.id].size, contract: z.contract, logoId: null });
  out.lettering = { showName: state.showName, shortsNumber: state.shortsNumber };
  out.leaguePatch = { level: state.league, shown: !!league().patch }; // w grze: z ligi klubu, nie z zapisu stroju
  $('json').textContent = JSON.stringify(out, null, 1);
}

function renderPatch() {
  const l = league();
  $('patchNote').textContent = l.patch
    ? `${l.name}: neutralna tarcza z nazwą ligi, 7 cm, środek 7,5 cm pod szwem barku [SZAC]. Bez znaków towarowych rozgrywek.`
    : `${l.name}: bez naszywki, prawy rękaw zostaje czysty.`;
}

function renderAll() {
  renderKits(); renderPatch(); renderCut(); renderColors(); renderInk(); renderZones(); renderToolbar(); renderMatch(); renderJson();
  repaint();
}

// ---------------------------------------------------------------- start
function init() {
  $('clubSel').innerHTML = D.CLUBS.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('clubSel').value = state.clubId;
  $('crest').src = `herby/${state.clubId}.webp`;
  $('clubSel').addEventListener('change', (e) => { state.clubId = e.target.value; $('crest').src = `herby/${state.clubId}.webp`; renderAll(); });
  $('rivalSel').addEventListener('change', (e) => { state.rival = e.target.value; renderMatch(); });
  $('nameIn').value = state.name; $('numIn').value = state.number;
  $('nameIn').addEventListener('input', (e) => {
    state.name = e.target.value.replace(/[^A-Za-zÀ-žĄąĆćĘęŁłŃńÓóŚśŹźŻż' -]/g, '').slice(0, 14);
    if (e.target.value !== state.name) e.target.value = state.name; // pole pokazuje to, co trafi na koszulkę
    repaint(); renderJson();
  });
  $('numIn').addEventListener('change', (e) => { const n = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)); state.number = n; e.target.value = n; repaint(); });
  $('showName').checked = state.showName; $('shortsNum').checked = state.shortsNumber; $('makerOn').checked = state.maker;
  $('showName').addEventListener('change', (e) => { state.showName = e.target.checked; renderAll(); });
  $('shortsNum').addEventListener('change', (e) => { state.shortsNumber = e.target.checked; renderAll(); });
  $('makerOn').addEventListener('change', (e) => { state.maker = e.target.checked; renderAll(); });
  $('leagueSel').innerHTML = D.LEAGUES.map((l) => `<option value="${l.level}">${esc(l.name)}</option>`).join('');
  $('leagueSel').value = String(state.league);
  $('leagueSel').addEventListener('change', (e) => { state.league = Number(e.target.value); renderAll(); });
  $('resetKit').addEventListener('click', () => { const fresh = D.deriveClubKits(club()); kitsOf(state.clubId)[state.group][state.key] = fresh[state.group][state.key]; renderAll(); });
  renderAll();
  const tip = $('tip'), stage = $('stage');
  KitViewer.create($('view'), {
    reducedMotion: reduced,
    onRotate: () => { if (state.view || state.spin) { state.view = null; state.spin = false; renderToolbar(); } },
    onZone: (id) => { if (!state.zones[id]) return; state.zones[id].on = !state.zones[id].on; renderAll(); },
    onHover: (id, x, y) => {
      if (!id) { tip.style.display = 'none'; setActive(null); return; }
      const z = D.ZONES.find((q) => q.id === id), r = stage.getBoundingClientRect();
      tip.innerHTML = z
        ? `<b>${esc(z.label)}</b><small>${state.zones[id].on ? 'kliknij, aby zdjąć logo' : 'kliknij, aby dodać logo'}</small>`
        : `<b>Naszywka ligi</b><small>${esc(league().name)}, element stały</small>`;
      tip.style.left = x - r.left + 'px'; tip.style.top = y - r.top + 'px'; tip.style.display = 'block';
      setActive(id);
    },
  }).then(async (v) => {
    viewer = v; window.__viewer = v;
    v.setKit(await viewerKit());
    $('loading').remove();
    document.body.dataset.ready = '1';
  }).catch((e) => { $('loading').textContent = 'Podgląd 3D niedostępny w tej przeglądarce.'; console.error(e); });
}
init();
