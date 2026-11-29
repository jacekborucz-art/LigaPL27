// Własny klub w IV lidze (etap 3, docs/iv-liga.md): tożsamość i siła klubu gracza z formularza Nowej kariery.
// Własny klub przejmuje identyfikator zastąpionego klubu IV ligi (terminarz, grupa, województwo, miejsce zostają),
// a jego dane z formularza zapisuje game.customClub = { v, id, level, name, short, colors, city, stadium, cap, crest? }.
// Nakładanie na wspólny obiekt klubu (CLUBS_L4) jest odwracalne, więc kolejna kariera w tej samej sesji ma oryginalne
// kluby. Dwie niezależne części (każda ma własną kopię danych gry):
//  - siła (L, waga, renoma, region): applyOwnStrength, wołana z applyLeagueState przed obniżeniem L klubów grupy,
//    przywracana przy kolejnym applyLeagueState (nowa gra, wczytanie innego zapisu),
//  - tożsamość (nazwa, skrót, barwy, miasto, stadion, pojemność, herb): applyOwnIdentity, wołana z applyPack,
//    przywracana przez restoreOriginals edytora.
// Moduł nie importuje nic poza danymi klubów i ustawieniami (bez cykli zależności).

import { CLUBS_L4 } from './clubs_l4.js';
import { OWN } from '../config/ownClub.js';

const BY_ID = new Map(CLUBS_L4.map((c) => [c.id, c]));
const IDENT = ['name', 'short', 'colors', 'city', 'stadium', 'cap', 'crest'];
const STRENGTH = ['weight', 'prestige', 'region'];
const HEX = /^#[0-9A-Fa-f]{6}$/;
const CREST_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
export const OWN_CREST_MAX = 120000; // jak CREST_MAX w edytorze

/** Poziom finansów po kluczu (nieznany: średni). */
export const ownLevel = (key) => OWN.levels.find((l) => l.key === key) ?? OWN.levels[1];
/** Siła L z wagi klubu (jak w danych IV ligi). */
export const ownL = (weight) => Math.round((6.15 + 0.25 * (weight - 1)) * 100) / 100;

/** Klub IV ligi, który można zastąpić: z danych IV ligi, bez rezerw. */
export const ownReplaceable = (c) => !!c && BY_ID.get(c.id) === c && !c.parent;

let SI = null; // { id, vals }: tożsamość z danych gry
let SS = null; // { id, vals, L }: siła z danych gry

const copy = (v) => (Array.isArray(v) ? [...v] : v);
const validSpec = (s) => !!s && typeof s === 'object' && typeof s.id === 'string' && BY_ID.has(s.id) && typeof s.name === 'string' && !!s.name;

function put(c, vals) {
  for (const [k, v] of Object.entries(vals)) { if (v === undefined) delete c[k]; else c[k] = copy(v); }
}

/** Przywraca dane gry: tożsamość klubu (restoreOriginals w edytorze). */
export function restoreOwnIdentity() {
  if (SI) { const c = BY_ID.get(SI.id); if (c) { put(c, SI.vals); delete c.own; } }
  SI = null;
}
/** Przywraca dane gry: siłę klubu (applyLeagueState). */
export function restoreOwnStrength() {
  if (SS) {
    const c = BY_ID.get(SS.id);
    if (c) { put(c, SS.vals); if (SS.L != null) c.L = SS.L; delete c.L5base; delete c.Lup; delete c.own; }
  }
  SS = null;
}
/** Przywraca wszystko. */
export function restoreOwn() { restoreOwnIdentity(); restoreOwnStrength(); }

/**
 * Siła własnego klubu (F2): waga, renoma i siła L z poziomu finansów, region tylko tego klubu (bez derbów lokalnych).
 * Wołać tuż po przywróceniu L klubów (applyLeagueState), przed obniżeniem L klubów grupy. Zawsze najpierw przywraca dane gry.
 */
export function applyOwnStrength(spec) {
  restoreOwnStrength();
  if (!validSpec(spec)) return false;
  const c = BY_ID.get(spec.id);
  SS = { id: c.id, vals: Object.fromEntries(STRENGTH.map((k) => [k, copy(c[k])])), L: c.L5base ?? c.Lup ?? c.L };
  const lv = ownLevel(spec.level);
  c.weight = lv.weight; c.prestige = lv.prestige; c.L = ownL(lv.weight); c.region = `wlasny-${c.id}`; c.own = true;
  return true;
}

/** Tożsamość własnego klubu (nazwa, skrót, barwy, miasto, stadion, pojemność, herb) nałożona na obiekt klubu. */
export function applyOwnIdentity(spec) {
  restoreOwnIdentity();
  if (!validSpec(spec)) return null;
  const c = BY_ID.get(spec.id);
  SI = { id: c.id, vals: Object.fromEntries(IDENT.map((k) => [k, copy(c[k])])) };
  c.name = spec.name; if (spec.short) c.short = spec.short;
  if (Array.isArray(spec.colors) && spec.colors.length >= 2 && spec.colors.every((x) => HEX.test(x))) c.colors = [...spec.colors];
  if (spec.city) c.city = spec.city;
  if (spec.stadium) c.stadium = spec.stadium; else delete c.stadium;
  if (Number.isInteger(spec.cap)) c.cap = spec.cap;
  if (typeof spec.crest === 'string' && CREST_RE.test(spec.crest)) c.crest = spec.crest; else delete c.crest;
  c.own = true;
  return c;
}

/** Podgląd w menu: siła i tożsamość nałożone na czas fn, potem dane gry wracają (bez śladu w grze). */
export function previewOwn(spec, fn) {
  if (!validSpec(spec)) return fn();
  restoreOwn();
  try {
    applyOwnStrength(spec); applyOwnIdentity(spec);
    return fn();
  } finally { restoreOwn(); }
}

/** Identyfikator własnego klubu gry albo null. */
export const ownClubId = (game) => (validSpec(game?.customClub) ? game.customClub.id : null);

// ------------------------------------------------------------ Walidacja formularza
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Sprawdza formularz własnego klubu. src: { name, short, c1, c2, city, stadium, cap, level, crest }.
 * nameTaken(nazwa małymi literami) i shortTaken(skrót wielkimi): true, gdy jest już w grze (poza zastępowanym klubem).
 * Zwraca { value: spec bez id albo null, errors: { pole: komunikat } }.
 */
export function checkOwnClub(src, { nameTaken = () => false, shortTaken = () => false } = {}) {
  const e = {};
  const name = clean(src?.name);
  if (!name) e.name = 'Wpisz nazwę klubu.';
  else if (name.length < OWN.name.min) e.name = `Nazwa klubu ma mieć co najmniej ${OWN.name.min} znaki.`;
  else if (name.length > OWN.name.max) e.name = `Nazwa klubu ma mieć najwyżej ${OWN.name.max} znaków.`;
  else if (nameTaken(name.toLowerCase())) e.name = 'Klub o takiej nazwie jest już w grze. Wybierz inną nazwę.';
  const short = clean(src?.short).toUpperCase();
  if (!short) e.short = 'Wpisz skrót (3 litery albo cyfry).';
  else if (!/^[\p{L}\p{N}]{3}$/u.test(short)) e.short = 'Skrót ma mieć dokładnie 3 litery albo cyfry.';
  else if (shortTaken(short)) e.short = 'Taki skrót ma już inny klub. Wybierz inny.';
  const colors = [clean(src?.c1).toUpperCase(), clean(src?.c2).toUpperCase()];
  if (!colors.every((x) => HEX.test(x))) e.colors = 'Wybierz dwie barwy klubu.';
  else if (colors[0] === colors[1]) e.colors = 'Barwy klubu mają się różnić.';
  const city = clean(src?.city);
  if (!city) e.city = 'Wpisz nazwę miasta.';
  else if (city.length < OWN.city.min || city.length > OWN.city.max) e.city = `Nazwa miasta ma mieć od ${OWN.city.min} do ${OWN.city.max} znaków.`;
  const stadium = clean(src?.stadium);
  if (!stadium) e.stadium = 'Wpisz nazwę stadionu.';
  else if (stadium.length < OWN.stadium.min || stadium.length > OWN.stadium.max) e.stadium = `Nazwa stadionu ma mieć od ${OWN.stadium.min} do ${OWN.stadium.max} znaków.`;
  const capRaw = clean(src?.cap).replace(/\s/g, '');
  const cap = /^\d+$/.test(capRaw) ? Number(capRaw) : NaN;
  if (!capRaw) e.cap = 'Wpisz pojemność stadionu.';
  else if (!Number.isInteger(cap) || cap < OWN.cap.min || cap > OWN.cap.max) e.cap = `Pojemność w IV lidze: od ${OWN.cap.min} do ${OWN.cap.max} miejsc.`;
  if (!OWN.levels.some((l) => l.key === src?.level)) e.level = 'Wybierz poziom finansów.';
  const crest = typeof src?.crest === 'string' && src.crest ? src.crest : '';
  if (crest && (crest.length > OWN_CREST_MAX || !CREST_RE.test(crest))) e.crest = 'Herb ma być obrazkiem PNG, JPG albo WEBP.';
  if (Object.keys(e).length) return { value: null, errors: e };
  return { value: { v: 1, level: src.level, name, short, colors, city, stadium, cap, ...(crest ? { crest } : {}) }, errors: {} };
}
