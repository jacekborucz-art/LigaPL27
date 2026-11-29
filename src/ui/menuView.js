// Ekran startowy gry: intro (raz na sesję), menu główne z zapisami i kreator nowej kariery
// (trener, klub, kontrakt). Widok składa HTML; stan i akcje trzyma src/app.js.
// Każdy tekst wpisany przez gracza przechodzi przez esc(). Profil trenera nie opuszcza urządzenia.

import { rivalVersion } from '../data/kibice.js';
import { CLUBS_PL, LEAGUE_NAMES, L3_GROUP_NAMES, leagueLabel } from '../data/clubs_pl.js';
import { POLISH_EUROPE_2026, SEASON, SEASON_YEAR, GAME_START } from '../config/calendar2026.js';
import { clubFinanceData, previewL5 } from '../data/finanse_klubow.js';
import { NAT_NAMES, NATIONALITIES, randomName, UEFA } from '../data/names.js';
import { seasonGoalFor } from '../career/board.js';
import { clubPlan, initClub, stadiumCapacity } from '../career/finance.js';
import { rivalry, fmtZl } from '../career/fans.js';
import { Rng } from '../core/rng.js';
import { crestHtml } from './crest.js';
import { FICTIONAL, realNamesOn } from '../data/clubNames.js';
import { esc, fmtDate } from './dom.js';
import { GAME_VERSION } from '../config/version.js';
import { CHANGELOG } from '../config/changelog.js';
import { IV2 } from '../config/fourthLeaguePlay.js'; // grywalna IV liga (etap 2, docs/iv-liga.md)
import { VOIVODESHIPS, VOIV } from '../data/voivodeships.js';
import { knownClub, fourthLeagueMembers } from '../season/leagues.js';
import { OWN } from '../config/ownClub.js'; // własny klub w IV lidze (etap 3, docs/iv-liga.md)
import { checkOwnClub, ownReplaceable, previewOwn, ownLevel } from '../data/ownClub.js';
import { CLUBS_L4 } from '../data/clubs_l4.js';

const clubsById = new Map(CLUBS_PL.map((c) => [c.id, c]));
/** Klub z listy startowej: ligi 1-4 albo IV liga (dane startowe, poziom 5). */
export const ncClub = (id) => (id ? clubsById.get(id) ?? knownClub(id) : null);
const HEX = /^#[0-9a-fA-F]{6}$/;
const crest = (club, size) => crestHtml(club, { size, clubsById, ...(club?.realNames != null ? { real: club.realNames } : {}) });
/** Klub zapisu z nazwą i herbem, z którymi kariera została rozpoczęta (zapis bez znacznika: prawdziwe nazwy). */
function slotClub(s) {
  const c = ncClub(s.summary?.clubId);
  // Nazwa z zapisu kariery (datapack kariery albo nazwy, z którymi ją rozpoczęto; core/store.js slotClubInfo)
  if (c && s.club?.name) return { ...c, name: s.club.name, short: s.club.short ?? c.short, ...(s.club.crest ? { crest: s.club.crest } : {}) };
  const f = c && FICTIONAL[c.id];
  if (!f) return c;
  const real = s.summary?.names ? s.summary.names === 'real' : true;
  if (real === realNamesOn()) return c;
  return real ? { ...c, name: f.real, short: f.realShort ?? c.short, realNames: true } : { ...c, name: f.name, short: f.short, realNames: false };
}
const num = (n) => Math.round(n).toLocaleString('pl-PL');

// ------------------------------------------------------------ Motyw (preferencja tej przeglądarki)
const THEME_KEY = 'ligapl27-theme';
export const THEMES = { auto: 'Automatyczny', light: 'Jasny', dark: 'Ciemny' };

export function readTheme() {
  try { const t = localStorage.getItem(THEME_KEY); return THEMES[t] ? t : 'auto'; } catch { return 'auto'; }
}
export function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  try { localStorage.setItem(THEME_KEY, t); } catch { /* tryb prywatny: motyw tylko na tę wizytę */ }
}
export const nextTheme = (t) => ({ auto: 'light', light: 'dark', dark: 'auto' }[t] ?? 'auto');

// ------------------------------------------------------------ Logo
/** Logo gry: LIGAPL kredą i rocznik 27 na tablicy wyników LED. */
export function lockupHtml({ tag = 'h1', id = '' } = {}) {
  const letters = [...'LIGAPL'].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
  return `<${tag} class="lockup"${id ? ` id="${id}"` : ''}>
    <span class="lockup__word" aria-hidden="true">${letters}</span>
    <span class="lockup__plate" aria-hidden="true"><span class="lockup__num">27</span></span>
    <span class="sr-only">LigaPL 27</span>
  </${tag}>`;
}

// ------------------------------------------------------------ Intro
const INTRO_KEY = 'ligapl27-intro';

/** Boisko w perspektywie: pasy koszenia i linie kredą (SVG, bez plików). */
function pitchSvg() {
  // Pasy poprzeczne zwężające się ku horyzontowi
  const bands = []; let y = 400; let h = 40;
  for (let i = 0; i < 14 && y > 170; i++) {
    const top = i === 13 ? 170 : Math.max(170, y - h); // ostatni pas domyka boisko do horyzontu
    bands.push(`<rect x="0" y="${top.toFixed(1)}" width="1000" height="${(y - top).toFixed(1)}" fill="${i % 2 ? '#1c6337' : '#226f3e'}"/>`);
    y = top; h *= 0.86;
  }
  return `<svg class="intro__pitch" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><clipPath id="intro-field"><path d="M-260 400 L300 170 L700 170 L1260 400 Z"/></clipPath></defs>
    <g clip-path="url(#intro-field)">${bands.join('')}</g>
    <g class="intro__chalk" fill="none" stroke="#F3F6F1" stroke-width="2.4" stroke-linejoin="round">
      <path pathLength="1" d="M-200 392 L310 178 L690 178 L1200 392"/>
      <path pathLength="1" d="M172 236 L828 236"/>
      <ellipse pathLength="1" cx="500" cy="236" rx="118" ry="24"/>
    </g>
  </svg>`;
}

function mastHtml(side) {
  const lamps = Array.from({ length: 12 }, (_, i) => `<i style="--i:${side === 'l' ? i : 11 - i}"></i>`).join('');
  return `<div class="intro__mast intro__mast--${side}" aria-hidden="true">${lamps}</div>`;
}

/**
 * Intro przy pierwszym otwarciu w sesji: zapalają się jupitery, pojawia się boisko i logo na tablicy LED.
 * Pomijane kliknięciem, Enter, Esc albo spacją. Przy ograniczonym ruchu i w testach automatycznych
 * (navigator.webdriver) od razu menu; adres z ?intro wymusza pokaz.
 */
export function maybePlayIntro(app, { onDone } = {}) {
  let seen = false;
  try { seen = sessionStorage.getItem(INTRO_KEY) === '1'; } catch { /* brak sessionStorage: intro przy każdym starcie */ }
  const force = /[?&]intro\b/.test(location.search);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!force && (seen || reduce || navigator.webdriver)) return false;
  try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* jw. */ }

  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'LigaPL 27');
  el.innerHTML = `
    <div class="intro__glow" aria-hidden="true"></div>
    ${mastHtml('l')}${mastHtml('r')}
    <div class="intro__beam intro__beam--l" aria-hidden="true"></div>
    <div class="intro__beam intro__beam--r" aria-hidden="true"></div>
    ${pitchSvg()}
    <div class="intro__center">
      ${lockupHtml({ tag: 'p' })}
      <p class="intro__tag">Polski manager piłkarski. Sezon ${esc(SEASON)}.</p>
    </div>
    <button type="button" class="intro__skip">Pomiń intro <kbd>Enter</kbd></button>`;
  document.body.append(el);
  app.inert = true;
  el.querySelector('.intro__skip').focus({ preventScroll: true });

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey, true);
    el.classList.add('is-leaving');
    app.inert = false;
    setTimeout(() => { el.remove(); onDone?.(); }, reduce ? 0 : 300);
  };
  const onKey = (ev) => {
    if (!['Enter', 'Escape', ' ', 'Spacebar'].includes(ev.key)) return;
    ev.preventDefault(); ev.stopPropagation(); finish();
  };
  document.addEventListener('keydown', onKey, true);
  el.addEventListener('click', finish);
  const timer = setTimeout(finish, 4200);
  return true;
}

// ------------------------------------------------------------ Menu główne
const savedAtText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${fmtDate(day)}, ${d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`;
};

/** Ostatnio zapisana kariera (do „Kontynuuj”). */
export const latestSlot = (slots) => slots.filter((s) => !s.empty).sort((a, b) => String(b.savedAt ?? '').localeCompare(String(a.savedAt ?? '')))[0] ?? null;

function saveRow(s, confirmDel) {
  if (s.empty) {
    return `<li class="save save--empty">
      <span class="save__no" aria-hidden="true">${s.slot}</span>
      <div class="save__body"><b class="save__club">Wolny slot ${s.slot}</b><span class="save__meta">Miejsce na nową karierę</span></div>
      <div class="save__actions"><button class="btn btn--primary" data-act="new" data-slot="${s.slot}">Nowa kariera</button></div>
    </li>`;
  }
  const club = slotClub(s);
  const name = club?.name ?? 'Nieznany klub';
  const manager = s.summary?.managerName || 'Trener';
  const actions = confirmDel === s.slot
    ? `<p class="save__confirm" id="del-q-${s.slot}">Usunąć karierę ${esc(name)} na zawsze? Tego nie da się cofnąć.</p>
       <button class="btn btn--danger" data-act="deleteYes" data-slot="${s.slot}" aria-describedby="del-q-${s.slot}">Usuń zapis</button>
       <button class="btn btn--quiet" data-act="deleteNo" data-slot="${s.slot}">Zostaw</button>`
    : `<button class="btn btn--primary" data-act="load" data-slot="${s.slot}" aria-label="Graj: ${esc(name)}, slot ${s.slot}">Graj</button>
       <button class="btn btn--quiet" data-act="export" data-slot="${s.slot}" aria-label="Eksportuj zapis ze slotu ${s.slot} do pliku">Eksportuj</button>
       <button class="btn btn--quiet" data-act="delete" data-slot="${s.slot}" aria-label="Usuń zapis ze slotu ${s.slot}">Usuń</button>`;
  return `<li class="save">
    <span class="save__no" aria-hidden="true">${s.slot}</span>
    ${club ? crestHtml(club, { size: 40, clubsById, hidden: !!s.club?.pack, real: s.summary?.names ? s.summary.names === 'real' : true }) : ''}
    <div class="save__body">
      <b class="save__club">${esc(name)}</b>
      <span class="save__meta">${esc(manager)}${typeof s.summary?.season === 'string' ? `, sezon ${esc(s.summary.season)}` : ''}</span>
      <span class="save__meta">Data w grze: ${esc(fmtDate(s.summary?.date ?? GAME_START))}</span>
      ${s.savedAt ? `<span class="save__meta save__meta--quiet">Zapisano ${esc(savedAtText(s.savedAt))}</span>` : ''}
    </div>
    <div class="save__actions${confirmDel === s.slot ? ' save__actions--confirm' : ''}">${actions}</div>
  </li>`;
}

/**
 * Menu główne. ctx: { slots, notice, memoryOnly, theme, confirmDel }.
 * Na PC dwie kolumny (logo i menu, zapisane kariery), na telefonie jedna pod drugą.
 */
export function renderMenu(ctx) {
  const { slots, notice, memoryOnly, theme, confirmDel } = ctx;
  const last = latestSlot(slots);
  const free = slots.find((s) => s.empty);
  const used = slots.filter((s) => !s.empty).length;
  const lastClub = last && slotClub(last);
  const items = [];
  if (last) {
    items.push(`<li><button class="mi mi--lead" data-act="continue" data-slot="${last.slot}">
      <span class="mi__label">Kontynuuj</span>
      <span class="mi__sub">${lastClub ? crest(lastClub, 28) : ''}<span>${esc(lastClub?.name ?? 'Ostatnia kariera')}, ${esc(fmtDate(last.summary?.date ?? GAME_START))}</span></span>
    </button></li>`);
  }
  items.push(`<li><button class="mi${last ? '' : ' mi--lead'}" data-act="newcareer">
    <span class="mi__label">Nowa kariera</span>
    <span class="mi__sub">${free ? `Trener, klub i kontrakt. Wolny slot ${free.slot}.` : 'Wszystkie sloty są zajęte. Usuń jeden zapis.'}</span>
  </button></li>`);
  items.push(`<li><button class="mi" data-act="slots">
    <span class="mi__label">Wczytaj grę</span>
    <span class="mi__sub">${used ? `${used} z 3 zapisów` : 'Brak zapisów'}, import z pliku</span>
  </button></li>`);
  items.push(`<li><button class="mi" data-act="news">
    <span class="mi__label">Co nowego</span>
    <span class="mi__sub">Zmiany w wersji ${esc(CHANGELOG[0].ver)}</span>
  </button></li>`);
  items.push(`<li><button class="mi" data-act="theme" aria-label="Motyw: ${esc(THEMES[theme])}. Zmień motyw">
    <span class="mi__label">Motyw</span>
    <span class="mi__sub">${esc(THEMES[theme])}${theme === 'auto' ? ', jak w systemie' : ''}</span>
  </button></li>`);

  return `
  <div class="menu-screen">
    <svg class="menu-screen__chalk" viewBox="0 0 600 600" aria-hidden="true" focusable="false">
      <circle cx="300" cy="300" r="182" fill="none" stroke="currentColor" stroke-width="3"/>
      <circle cx="300" cy="300" r="5" fill="currentColor"/>
      <path d="M300 0 V600" stroke="currentColor" stroke-width="3"/>
    </svg>
    <main class="menu" id="main">
      <section class="menu__lead" aria-labelledby="menu-title">
        ${lockupHtml({ id: 'menu-title' })}
        <p class="menu__tagline">Polski manager piłkarski. Ekstraklasa, 1 Liga, 2 Liga i III liga, Puchar Polski i europejskie puchary. Sezon ${esc(SEASON)}.</p>
        <nav aria-label="Menu główne"><ul class="menu__list" data-menu>${items.join('')}</ul></nav>
      </section>
      <section class="saves" id="saves" aria-labelledby="saves-title">
        <h2 id="saves-title" tabindex="-1">Zapisane kariery</h2>
        ${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}
        ${memoryOnly ? '<p class="notice" role="status">Ta przeglądarka nie pozwala zapisać gry na stałe. Postęp zniknie po zamknięciu karty; użyj eksportu.</p>' : ''}
        <ol class="saves__list">${slots.map((s) => saveRow(s, confirmDel)).join('')}</ol>
        <label class="btn saves__import">Wczytaj zapisaną karierę
          <small class="saves__import-hint">Tutaj nie wczytuj datapacku</small>
          <input type="file" data-act="import" class="sr-only">
        </label>
        <p class="saves__note">Zapisy zostają w tej przeglądarce. Gra działa bez internetu.</p>
        <p class="menu__ver">Wersja gry <b>${esc(GAME_VERSION)}</b></p>
      </section>
    </main>
  </div>`;
}

// ------------------------------------------------------------ Kreator: dane i walidacja
const NAT_EXTRA = { ROU: 'Rumunia', SUI: 'Szwajcaria', EST: 'Estonia', ALB: 'Albania', JPN: 'Japonia', KOR: 'Korea Południowa', MEX: 'Meksyk', USA: 'Stany Zjednoczone', URU: 'Urugwaj', AUS: 'Australia', ARM: 'Armenia', KAZ: 'Kazachstan', MDA: 'Mołdawia', KOS: 'Kosowo' };
const NAT_ALL = { ...NAT_EXTRA, ...NAT_NAMES };
const WORLD = new Set(Object.keys(NAT_ALL).filter((k) => !UEFA.has(k))); // poza Europą (federacje spoza UEFA)
const byName = (a, b) => NAT_ALL[a].localeCompare(NAT_ALL[b], 'pl');
const NAT_EUROPE = Object.keys(NAT_ALL).filter((k) => k !== 'POL' && !WORLD.has(k)).sort(byName);
const NAT_WORLD = [...WORLD].filter((k) => NAT_ALL[k]).sort(byName);
export const natName = (code) => NAT_ALL[code] ?? code;
export const isNationality = (code) => Boolean(NAT_ALL[code]);

export const AGE_MIN = 28;
export const AGE_MAX = 70;
const NAME_RE = /^[\p{L}\p{M}]+(?:[ '’-][\p{L}\p{M}]+)*$/u;
export const cleanName = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** Komunikat błędu albo '' (pole poprawne). */
export function nameError(v, which) {
  const s = cleanName(v);
  const word = which === 'first' ? 'imię' : 'nazwisko';
  if (!s) return `Wpisz ${word} trenera.`;
  if (s.length < 2) return `${which === 'first' ? 'Imię' : 'Nazwisko'} musi mieć co najmniej 2 znaki.`;
  if (s.length > 30) return 'Skróć do 30 znaków.';
  if (!NAME_RE.test(s)) return 'Użyj liter; między słowami może być spacja, łącznik lub apostrof.';
  return '';
}
export function ageError(v) {
  const n = Number(v);
  if (String(v ?? '').trim() === '' || !Number.isInteger(n)) return `Podaj wiek liczbą od ${AGE_MIN} do ${AGE_MAX}.`;
  if (n < AGE_MIN || n > AGE_MAX) return `Podaj wiek od ${AGE_MIN} do ${AGE_MAX} lat.`;
  return '';
}
const lat = (n) => { const d = n % 10; const t = n % 100; return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'lata' : 'lat'; };
export const ageText = (n) => `${n} ${lat(n)}`;

/** Profil trenera zapisywany w grze. */
export function profileOf(nc) {
  const age = Number(nc.age);
  return { firstName: cleanName(nc.first), lastName: cleanName(nc.last), nationality: nc.nat, age, birthYear: SEASON_YEAR - age };
}

/** Losowe imię i nazwisko z puli narodowości (pule z src/data/names.js, inaczej polskie). */
export function randomCoach(nat) {
  const code = NATIONALITIES.includes(nat) ? nat : 'POL';
  const rng = new Rng(`trener:${Date.now()}:${Math.random()}`);
  for (let i = 0; i < 20; i++) {
    const n = randomName(code, rng);
    if (!nameError(n.first, 'first') && !nameError(n.last, 'last')) return n;
  }
  return { first: 'Jan', last: 'Nowak' };
}

// ------------------------------------------------------------ Kreator: wspólne elementy
const STEPS = ['Trener', 'Klub', 'Kontrakt'];

function stepsHtml(step) {
  return `<ol class="steps" aria-label="Kroki nowej kariery">${STEPS.map((s, i) => {
    const n = i + 1;
    const st = n < step ? 'done' : n === step ? 'current' : 'todo';
    return `<li class="steps__item" data-state="${st}"${n === step ? ' aria-current="step"' : ''}><span class="steps__no">${n}</span><span class="steps__label">${s}</span>${st === 'done' ? '<span class="sr-only"> (gotowe)</span>' : ''}</li>`;
  }).join('')}</ol>`;
}

function shell(nc, body, foot) {
  return `
  <div class="nc" data-step="${nc.step}">
    <header class="nc__head">
      <button class="btn btn--quiet nc__menu" data-act="back">Menu</button>
      <div class="nc__title"><h1>Nowa kariera</h1><span class="nc__slot">Slot ${nc.slot}</span></div>
      ${stepsHtml(nc.step)}
    </header>
    <main class="nc__main" id="main">${body}</main>
    <footer class="nc__foot">
      <div class="nc__foot-in">
        ${nc.step === 1 ? '' : '<button class="btn btn--quiet" data-act="ncBack">Wstecz</button>'}
        <p class="nc__msg" id="nc-msg" role="status">${esc(nc.msg ?? '')}</p>
        ${foot}
      </div>
    </footer>
  </div>`;
}

// ------------------------------------------------------------ Krok 1: trener
function field(id, label, inner, err, hint) {
  return `<div class="fld${err ? ' is-invalid' : ''}" data-fld="${id}">
    <label class="fld__label" for="nc-${id}">${label}</label>
    ${inner}
    <p class="fld__help" id="nc-${id}-help">${err ? '' : esc(hint ?? '')}</p>
    <p class="fld__err" id="nc-${id}-err"${err ? '' : ' hidden'}>${esc(err ?? '')}</p>
  </div>`;
}

const initials = (nc) => `${cleanName(nc.first)[0] ?? ''}${cleanName(nc.last)[0] ?? ''}`.toUpperCase() || '?';

function coachCardHtml(nc) {
  const full = `${cleanName(nc.first)} ${cleanName(nc.last)}`.trim();
  const age = Number(nc.age);
  const okAge = !ageError(nc.age);
  return `<aside class="card-id" aria-label="Podgląd karty trenera">
    <div class="card-id__top"><span>Akredytacja</span><span>Sezon ${esc(SEASON)}</span></div>
    <div class="card-id__main">
      <span class="card-id__mono" data-preview="mono" aria-hidden="true">${esc(initials(nc))}</span>
      <div class="card-id__who">
        <span class="card-id__role">Pierwszy trener</span>
        <b class="card-id__name" data-preview="name">${esc(full || 'Imię i nazwisko')}</b>
        <span class="card-id__line"><span class="nat-code" data-preview="code">${esc(nc.nat)}</span> <span data-preview="nat">${esc(natName(nc.nat))}</span></span>
        <span class="card-id__line" data-preview="age">${okAge ? `${esc(ageText(age))}, rocznik ${SEASON_YEAR - age}` : 'Wiek do uzupełnienia'}</span>
      </div>
    </div>
    <div class="card-id__foot"><span>Klub</span><b>wybierasz w następnym kroku</b></div>
  </aside>`;
}

function natOptions(sel) {
  const opt = (k) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(NAT_ALL[k])}</option>`;
  return `${opt('POL')}<optgroup label="Europa">${NAT_EUROPE.map(opt).join('')}</optgroup><optgroup label="Reszta świata">${NAT_WORLD.map(opt).join('')}</optgroup>`;
}

function stepCoach(nc) {
  const e = nc.errors ?? {};
  const desc = (id) => `aria-describedby="nc-${id}-help nc-${id}-err"`;
  const inv = (id) => (e[id] ? ' aria-invalid="true"' : '');
  const body = `
  <div class="coach">
    <form class="coach__form" data-nc-form novalidate>
      <h2 class="nc__h">Kim jest nowy trener?</h2>
      <p class="nc__lead">Te dane zobaczysz w nagłówku gry, w zapisie i w kontrakcie.</p>
      <div class="coach__names">
        ${field('first', 'Imię', `<input id="nc-first" name="first" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="40" required value="${esc(nc.first)}" ${desc('first')}${inv('first')}>`, e.first, 'Od 2 do 30 liter.')}
        ${field('last', 'Nazwisko', `<input id="nc-last" name="last" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="40" required value="${esc(nc.last)}" ${desc('last')}${inv('last')}>`, e.last, 'Łącznik dla nazwisk dwuczłonowych.')}
      </div>
      <button type="button" class="btn btn--quiet coach__dice" data-act="ncRandom">Losuj imię i nazwisko</button>
      ${field('nat', 'Narodowość', `<div class="sel"><span class="nat-code" data-preview="code2" aria-hidden="true">${esc(nc.nat)}</span><select id="nc-nat" name="nat" ${desc('nat')}>${natOptions(nc.nat)}</select></div>`, '', 'Losowanie podpowiada imiona z tego kraju.')}
      ${field('age', 'Wiek', `<div class="stepper">
          <button type="button" class="stepper__btn" data-act="ageDec" aria-label="Odejmij rok" aria-controls="nc-age">&minus;</button>
          <input id="nc-age" name="age" type="number" inputmode="numeric" min="${AGE_MIN}" max="${AGE_MAX}" step="1" required value="${esc(nc.age)}" ${desc('age')}${inv('age')}>
          <button type="button" class="stepper__btn" data-act="ageInc" aria-label="Dodaj rok" aria-controls="nc-age">+</button>
        </div>`, e.age, `Od ${AGE_MIN} do ${AGE_MAX} lat.`)}
    </form>
    ${coachCardHtml(nc)}
  </div>`;
  return shell(nc, body, '<button class="btn btn--primary nc__next" data-act="profileNext">Dalej: wybór klubu</button>');
}

/** Odświeża podgląd karty bez przerysowania formularza (fokus zostaje w polu). */
export function updateCoachPreview(root, nc) {
  const set = (k, v) => root.querySelectorAll(`[data-preview="${k}"]`).forEach((n) => { n.textContent = v; });
  const full = `${cleanName(nc.first)} ${cleanName(nc.last)}`.trim();
  set('name', full || 'Imię i nazwisko');
  set('mono', initials(nc));
  set('code', nc.nat); set('code2', nc.nat);
  set('nat', natName(nc.nat));
  const age = Number(nc.age);
  set('age', ageError(nc.age) ? 'Wiek do uzupełnienia' : `${ageText(age)}, rocznik ${SEASON_YEAR - age}`);
}

/** Pokazuje albo chowa błąd pola (bez przerysowania). */
export function setFieldError(root, id, msg) {
  const box = root.querySelector(`[data-fld="${id}"]`);
  if (!box) return;
  const input = box.querySelector('input, select');
  const err = box.querySelector('.fld__err');
  const help = box.querySelector('.fld__help');
  box.classList.toggle('is-invalid', Boolean(msg));
  if (msg) input?.setAttribute('aria-invalid', 'true'); else input?.removeAttribute('aria-invalid');
  err.textContent = msg || '';
  err.hidden = !msg;
  help.hidden = Boolean(msg);
}

// ------------------------------------------------------------ Krok 2: klub
/** Pasmo celu do koloru: góra tabeli (żółty), środek (zielony), walka o utrzymanie (czerwony). */
function goalBand(club, goal) {
  if (/utrzymanie/i.test(goal.text)) return 'low';
  return goal.target <= (club.tier >= 4 ? 4 : 6) ? 'top' : 'mid';
}
/** Kluby grupy IV ligi województwa (start kariery, bez rezerw albo z rezerwami: all). */
const l4Group = (voiv, all = false) => (fourthLeagueMembers()[voiv] ?? []).map(knownClub).filter((c) => c && (all || !c.parent));
function strengthOf(club) {
  // III liga: średnia siła grupy klubu (4 grupy o różnym poziomie); IV liga: grupy wojewódzkiej
  const grp = club.tier === 4 ? CLUBS_PL.filter((c) => c.tier === 4 && c.group === club.group) : club.tier === 5 ? l4Group(club.voiv, true) : [];
  const avg = club.tier >= 4 ? grp.reduce((s, c) => s + c.L, 0) / Math.max(1, grp.length) : { 1: 11.5, 2: 10, 3: 8.5 }[club.tier];
  const d = club.L - avg;
  return d >= 0.7 ? 'Faworyt' : d >= 0.2 ? 'Czołówka' : d > -0.25 ? 'Środek' : d > -0.45 ? 'Dół tabeli' : 'Outsider';
}
const EURO = { LM: 'Liga Mistrzów', LE: 'Liga Europy', LK: 'Liga Konferencji' };
const ENTRY = { Q1: 'od 1. rundy eliminacji', Q2: 'od 2. rundy eliminacji', Q3: 'od 3. rundy eliminacji', PO: 'od rundy play-off', league: 'od fazy ligowej' };
const europeOf = (club) => POLISH_EUROPE_2026.find((e) => e.club === club.id) ?? null;
const OWNER = { miliarder: 'bogaty właściciel', prywatny: 'właściciel prywatny', miasto: 'miasto', spolka: 'spółka', klub: 'stowarzyszenie' };
const RIVAL = { 3: 'wielkie derby', 2: 'zacięta rywalizacja', 1: 'lokalny rywal' };
const colorsOf = (club) => {
  const [a, b] = club.colors ?? [];
  return `--c1:${HEX.test(a) ? a : '#1E6B3A'};--c2:${HEX.test(b) ? b : '#F3F6F1'}`;
};
const pickable = (tier) => (tier === 5 ? VOIVODESHIPS.flatMap((v) => l4Group(v.key)) : CLUBS_PL.filter((c) => c.tier === tier && !c.parent));

const factsCache = new Map();
/** Dane klubu do panelu: wyłącznie z danych i wzorów gry (finanse jak na starcie kariery). */
export function clubFacts(club) {
  const ck = `${club.id}:${rivalVersion()}:${club.name}:${club.weight}:${club.cap}`; // rywale z datapacku i własny klub zmieniają fakty klubu
  if (factsCache.has(ck)) return factsCache.get(ck);
  // Klub IV ligi przed startem kariery: finanse jak w grywalnej grupie (jawna flaga podglądu, src/data/finanse_klubow.js)
  if (club.tier === 5) return previewL5(() => factsOf(club, ck));
  return factsOf(club, ck);
}
function factsOf(club, ck) {
  const goal = seasonGoalFor(club);
  const plan = clubPlan(club);
  const start = initClub({ clubs: {}, players: {} }, club); // ten sam wzór co createFinance na starcie gry
  const data = clubFinanceData(club);
  const est = new Set(data.szac ?? []);
  const rivals = CLUBS_PL.filter((c) => c.id !== club.id && !c.parent)
    .map((c) => ({ c, v: rivalry(club.id, c.id) })).filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v || b.c.prestige - a.c.prestige).slice(0, 3);
  const f = {
    goal, strength: strengthOf(club), size: club.tier === 5 ? l4Group(club.voiv, true).length : pickable(club.tier).filter((c) => club.tier !== 4 || c.group === club.group).length, europe: europeOf(club),
    transfer: start.transferBudget, wages: plan.wages, cap: stadiumCapacity(club), att: plan.att,
    capEst: est.has('pojemnosc'), attEst: est.has('frekwencja'),
    owner: plan.ownerName, ownerType: OWNER[plan.ownerType] ?? '', rivals,
  };
  factsCache.set(ck, f);
  return f;
}

function clubCard(club, selected, { own = false } = {}) {
  const f = own ? null : clubFacts(club);
  const eu = f?.europe;
  // Własny klub: lista pokazuje kluby do zastąpienia, więc bez celu i siły dawnego klubu (nie dotyczą nowego)
  const goal = own
    ? `<span class="cc__goal"><small>${selected ? 'Własny klub zajmie to miejsce' : 'Do zastąpienia'}</small></span>`
    : `<span class="cc__goal"><small>Przewidywany cel</small><b data-band="${goalBand(club, f.goal)}">${esc(f.goal.text)}</b></span>`;
  return `<li class="cc-item"><button class="cc" data-act="pick" data-club="${esc(club.id)}" aria-pressed="${selected}" style="${colorsOf(club)}">
    <span class="cc__band" aria-hidden="true"></span>
    ${crest(club, 44)}
    <span class="cc__body">
      <span class="cc__name">${esc(club.name)}</span>
      ${goal}
    </span>
    <span class="cc__meta">
      ${eu ? `<span class="tag" title="${esc(EURO[eu.comp])}">${esc(eu.comp)}</span>` : ''}
    </span>
  </button></li>`;
}

function clubDetail(club, { inline }) {
  const f = clubFacts(club);
  const eu = f.europe;
  const row = (k, v) => `<div class="cd__row"><dt>${k}</dt><dd>${v}</dd></div>`;
  const rivals = f.rivals.length
    ? `<ul class="cd__rivals">${f.rivals.map(({ c, v }) => `<li>${crest(c, 24)}<span>${esc(c.name)}</span><small>${RIVAL[v]}</small></li>`).join('')}</ul>`
    : '<p class="cd__none">Brak wielkich derbów w danych gry.</p>';
  return `<section class="cd${inline ? ' cd--inline' : ''}" id="club-detail" aria-labelledby="cd-title" style="${colorsOf(club)}">
    <header class="cd__head">
      ${crest(club, 64)}
      <div><h2 id="cd-title" class="cd__name">${esc(club.name)}</h2><span class="cd__league">${esc(leagueLabel(club))}, renoma ${club.prestige}/10</span></div>
    </header>
    <div class="cd__goal"><span>Zarząd oczekuje</span><b>${esc(f.goal.text)}</b><small>Przewidywany cel: ${f.goal.target <= 1 ? (club.tier === 1 ? 'mistrzostwo' : 'pierwsze miejsce') : `miejsce ${f.goal.target} lub wyżej`}</small></div>
    <dl class="cd__facts">
      ${row('Siła kadry', `${f.goal.rank}. w lidze na ${f.size}`)}
      ${row(`Europa ${esc(SEASON)}`, eu ? `${esc(EURO[eu.comp])}, ${esc(ENTRY[eu.entry] ?? eu.entry)}` : 'Bez europejskich pucharów')}
      ${row('Budżet transferowy', esc(fmtZl(f.transfer)))}
      ${row('Płace kadry', `${esc(fmtZl(f.wages))} na sezon`)}
      ${row('Stadion', `${club.stadium ? `${esc(club.stadium)}, ` : ''}${num(f.cap)} miejsc${f.capEst && !club.cap ? ' (szacunek)' : ''}`)}
      ${row('Frekwencja', `średnio ${num(f.att)}${f.attEst ? ' (szacunek)' : ''}`)}
      ${f.owner ? row('Właściciel', `${esc(f.owner)}${f.ownerType ? `, ${esc(f.ownerType)}` : ''}`) : ''}
    </dl>
    <h3 class="cd__sub">Rywale</h3>
    ${rivals}
  </section>`;
}

function stepClub(nc, { wide }) {
  const l3g = nc.l3group ?? 1;
  const voiv = VOIV[nc.voiv] ? nc.voiv : 'mazowiecka';
  const list = nc.tier === 5 ? l4Group(voiv) : pickable(nc.tier).filter((c) => nc.tier !== 4 || c.group === l3g);
  const sel = ncClub(nc.clubId);
  const selInTier = sel && sel.tier === nc.tier && (nc.tier !== 4 || sel.group === l3g) && (nc.tier !== 5 || sel.voiv === voiv);
  // Własny klub (etap 3): formularz nad listą, lista = kluby do zastąpienia, podgląd z danymi formularza
  const ownMode = ownCanOffer() && nc.tier === 5 && !!nc.own?.on;
  const ownRes = ownMode ? ownCheck(nc) : null;
  const ownSpec = ownMode && ownRes.value && sel && sel.tier === 5 && ownReplaceable(sel) ? { ...ownRes.value, id: sel.id } : null;
  // III liga: 4 grupy po 18 (przełącznik grup; bez rezerw, jak w 2 Lidze)
  const groups = nc.tier === 4 ? `<div class="chips chips--sub nc__groups" role="group" aria-label="Grupa III ligi">${[1, 2, 3, 4].map((g) => `<button class="chip chip--sm" data-act="ncgroup" data-g="${g}" aria-pressed="${g === l3g}">Grupa ${L3_GROUP_NAMES[g]}</button>`).join('')}</div>`
    // IV liga (etap 2): 16 grup wojewódzkich, wybór w polu wyboru (zmiana: listener change w app.js)
    // Panel grupy: pole wyboru (natywne na telefonie) w wyraźnej ramce z ikoną, etykietą i opisem zasad
    : nc.tier === 5 ? `<section class="grp" aria-labelledby="nc-voiv-l">
        <div class="grp__head">
          <svg class="grp__ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.6 6.5 12.5 6.5 12.5s6.5-7.9 6.5-12.5A6.5 6.5 0 0 0 12 2.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="9" r="2.4" fill="currentColor"/></svg>
          <label class="grp__label" id="nc-voiv-l" for="nc-voiv">Grupa wojewódzka</label>
        </div>
        <div class="grp__sel"><select id="nc-voiv">${VOIVODESHIPS.map((v) => `<option value="${esc(v.key)}"${v.key === voiv ? ' selected' : ''}>${esc(`${v.name}, ${l4Group(v.key, true).length} drużyn`)}</option>`).join('')}</select></div>
        <p class="grp__note">${esc('Kadry, finanse i sztab ma tylko ta grupa, pozostałe 15 grup gra w tle (same wyniki). Mistrz grupy awansuje do III ligi, wicemistrz gra baraże. Spadek na poziom 6 kończy pracę w klubie.')}</p>
      </section>` : '';
  const tiers = IV2.on ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];
  const tabs = tiers.map((t) => `<button role="tab" id="tier-${t}" aria-controls="club-grid" aria-selected="${t === nc.tier}" tabindex="${t === nc.tier ? 0 : -1}" class="ltab" data-act="tier" data-tier="${t}">${esc(LEAGUE_NAMES[t])}<span class="ltab__n">${pickable(t).length}</span></button>`).join('');
  const cards = list.map((c) => {
    const on = c.id === nc.clubId;
    const detail = on && !wide && (!ownMode || ownSpec) ? `<li class="cc-detail">${ownSpec ? previewOwn(ownSpec, () => clubDetail(c, { inline: true })) : clubDetail(c, { inline: true })}</li>` : '';
    return clubCard(c, on, { own: ownMode }) + detail;
  }).join('');
  const ownEmpty = '<div class="cd cd--empty"><p class="cd__empty-title">Podgląd własnego klubu</p><p>Wypełnij formularz i wybierz klub do zastąpienia. Zobaczysz cel zarządu, budżet, stadion i rywali.</p></div>';
  const side = wide
    ? `<div class="pick2__side">${ownMode ? (ownSpec ? previewOwn(ownSpec, () => clubDetail(sel, { inline: false })) : ownEmpty) : sel ? clubDetail(sel, { inline: false }) : `<div class="cd cd--empty"><p class="cd__empty-title">Wybierz klub z listy</p><p>Zobaczysz cel zarządu, budżet, stadion i rywali.</p></div>`}</div>`
    : '';
  // Wezwanie do działania: tekst przycisku mówi, co dalej; stan oczekiwania (aria-disabled) tłumaczy, czego brakuje
  const wait = ownMode ? !ownSpec : !sel;
  const label = ownMode ? (ownRes.value ? (ownSpec ? `Dalej: ${esc(ownSpec.name)}` : 'Dalej: wybierz klub do zastąpienia') : 'Dalej: uzupełnij dane klubu') : sel ? `Dalej: ${esc(sel.name)}` : 'Dalej: wybierz klub z listy';
  const goHint = ownMode ? (ownRes.value ? (ownSpec ? 'Następny krok: umowa trenera w Twoim klubie.' : 'Dane klubu są gotowe. Wybierz z listy klub, którego miejsce zajmie Twój klub.') : `Najpierw uzupełnij: ${ownMissing(ownRes.errors)}.`) : sel ? 'Następny krok: umowa trenera.' : 'Kliknij klub na liście, potem przejdź dalej.';
  const body = `
  <div class="pick2">
    <div class="pick2__main">
      <div class="pick2__top">
        <h2 class="nc__h">Gdzie zaczynasz?</h2>
        <div class="ltabs${tiers.length === 5 ? ' ltabs--5' : ''}" role="tablist" aria-label="Liga">${tabs}</div>
      </div>
      ${groups}
      ${ownCanOffer() && nc.tier === 5 ? ownBox(nc) : ''}
      ${ownMode ? '' : packBox(nc)}
      ${ownMode
        ? `<div class="own-pick" data-ready="${ownRes.value ? 'tak' : 'nie'}"><span class="own-pick__no" aria-hidden="true">2</span><div><h3 class="own-pick__h">Wybierz klub do zastąpienia</h3><p>Twój klub zajmie jego miejsce w grupie. Dawny klub zniknie z gry razem z historią i rywalami. Kadrę wylosujemy po podpisaniu kontraktu, jej siła zależy od poziomu finansów.</p></div></div>`
        : `<p class="nc__lead">Siła to kadra na tle ligi. Od niej zależy cel zarządu. ${nc.pack ? 'Kadry pochodzą z wczytanego datapacku.' : 'Kadry wylosujemy po podpisaniu kontraktu.'}</p>`}
      <ul class="cc-grid" id="club-grid" role="tabpanel" aria-labelledby="tier-${nc.tier}">${cards}</ul>
      ${sel && !selInTier ? `<p class="pick2__other">Wybrany klub: ${esc(sel.name)} (${esc(leagueLabel(sel))}).</p>` : ''}
      ${list.length ? `<div class="pick2__go"><button class="btn btn--primary pick2__gobtn" data-act="pickConfirm" aria-disabled="${wait}">${label}</button><p class="pick2__gohint">${esc(goHint)}</p></div>` : ''}
    </div>
    ${side}
  </div>`;
  return shell(nc, body, `<button class="btn btn--primary nc__next" data-act="pickConfirm" aria-disabled="${wait}">${label}</button>`);
}

// ------------------------------------------------------------ Własny klub (etap 3, docs/iv-liga.md)
/** Przycisk i formularz własnego klubu są w menu tylko przy włączonej grywalnej IV lidze i OWN.on. */
export const ownCanOffer = () => IV2.on && OWN.on;
/** Sprawdza formularz nc.own: { value, errors }. Nazwa nie może powtarzać nazwy klubu z gry (poza zastępowanym klubem). */
export function ownCheck(nc) {
  const taken = new Set([...CLUBS_PL, ...CLUBS_L4].filter((c) => c.id !== nc.clubId).map((c) => String(c.name).toLowerCase()));
  return checkOwnClub(nc.own, { nameTaken: (n) => taken.has(n) });
}
/** Dane własnego klubu do newGame i umowy: formularz poprawny, wybrany klub IV ligi do zastąpienia. Inaczej null. */
export function ownSpecOf(nc) {
  if (!ownCanOffer() || !nc?.own?.on) return null;
  const sel = ncClub(nc.clubId);
  if (!sel || sel.tier !== 5 || !ownReplaceable(sel)) return null;
  const r = ownCheck(nc);
  return r.value ? { ...r.value, id: sel.id } : null;
}
const ZL = (n) => `${(Math.round(n / 1e4) / 100).toFixed(2).replace('.', ',')} mln zł`;
/** Budżet na sezon poziomu finansów (komercja, dopłata miasta, widownia) z tych samych wzorów co gra. */
function ownBudget(level, cap) {
  return previewL5(() => {
    const pl = clubPlan({ id: 'wlasny-podglad', tier: 5, tier0: 5, weight: ownLevel(level).weight, cap });
    return pl.domestic + pl.owner;
  });
}
/** Pola formularza własnego klubu do uzupełnienia (do podpowiedzi „Najpierw uzupełnij: ...”). */
const OWN_FIELD = { name: 'nazwa klubu', short: 'skrót', city: 'miasto', stadium: 'stadion', cap: 'pojemność stadionu', colors: 'barwy', level: 'poziom finansów', crest: 'herb' };
const ownMissing = (errors) => Object.keys(OWN_FIELD).filter((k) => errors?.[k]).map((k) => OWN_FIELD[k]).join(', ') || 'dane klubu';
const OWN_CREST_SVG = '<svg class="own-cta__crest" viewBox="0 0 64 72" width="56" height="63" aria-hidden="true" focusable="false"><path d="M8 6h48v30c0 16-13 26-24 31C21 62 8 52 8 36Z" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="7 5" stroke-linejoin="round"/><path d="M32 24v22M21 35h22" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
function ownBox(nc) {
  const o = nc.own ?? {};
  const open = !!o.on;
  const blocked = !!nc.pack;
  if (!open) {
    // Baner: główne miejsce przycisku „Własny klub”; przy wczytanym datapacku stan nieaktywny z wyjaśnieniem i wyjściem
    const text = blocked
      ? '<p class="own-cta__t" id="own-cta-t">Własny klub nie łączy się z datapackiem. Usuń wczytany datapack, aby go stworzyć.</p>'
      : '<p class="own-cta__t" id="own-cta-t">Wymyśl nazwę, barwy i herb. Twój klub zajmie miejsce wybranego klubu IV ligi, razem z jego terminarzem.</p>';
    const act = blocked
      ? '<button type="button" class="btn own-cta__btn" data-act="own-toggle" aria-expanded="false" aria-controls="own-form" aria-describedby="own-cta-t" disabled>Stwórz własny klub</button><button type="button" class="btn btn--sm own-cta__alt" data-act="ncPackClear">Usuń datapack</button>'
      : '<button type="button" class="btn own-cta__btn" data-act="own-toggle" aria-expanded="false" aria-controls="own-form" aria-describedby="own-cta-t">Stwórz własny klub</button>';
    return `<section class="own-cta${blocked ? ' is-off' : ''}" aria-labelledby="own-cta-h">
      ${OWN_CREST_SVG}
      <div class="own-cta__body"><h3 id="own-cta-h" class="own-cta__h">Własny klub</h3>${text}</div>
      <div class="own-cta__act">${act}</div>
    </section>`;
  }
  const toggle = '<button type="button" class="btn btn--sm own__toggle" data-act="own-toggle" aria-expanded="true" aria-controls="own-form">Wybierz klub z listy</button>';
  const e = o.errors ?? {};
  const res = ownCheck(nc);
  const sel = ncClub(nc.clubId);
  const picked = !!(res.value && sel && sel.tier === 5 && ownReplaceable(sel) && (!nc.voiv || sel.voiv === nc.voiv));
  const stp = (n, label, state) => `<li class="own__stp" data-state="${state}"${state === 'current' ? ' aria-current="step"' : ''}><span class="own__stpno" aria-hidden="true">${state === 'done' ? '&#10003;' : n}</span><span>${label}${state === 'done' ? '<span class="sr-only"> (gotowe)</span>' : ''}</span></li>`;
  const steps = `<ol class="own__steps" aria-label="Postęp tworzenia własnego klubu">${stp(1, 'Dane klubu', res.value ? 'done' : 'current')}${stp(2, 'Miejsce w lidze', picked ? 'done' : res.value ? 'current' : 'todo')}</ol>`;
  const inv = (k) => (e[k] ? ' aria-invalid="true"' : '');
  const d = (k) => `aria-describedby="nc-own-${k}-help nc-own-${k}-err"`;
  const txt = (k, label, max, hint2, extra = '') => field(`own-${k}`, label, `<input id="nc-own-${k}" data-own="${k}" type="text" autocomplete="off" spellcheck="false" maxlength="${max}" value="${esc(o[k] ?? '')}" ${d(k)}${inv(k)}${extra}>`, e[k], hint2);
  const cap = Number(String(o.cap ?? '').replace(/\s/g, '')) || OWN.cap.def;
  const levels = OWN.levels.map((l) => `<button type="button" class="own__lv" data-act="own-level" data-level="${esc(l.key)}" aria-pressed="${o.level === l.key}">
      <b>${esc(l.label)}</b><span>ok. ${esc(ZL(ownBudget(l.key, Math.min(OWN.cap.max, Math.max(OWN.cap.min, cap)))))} na sezon</span><small>${esc(l.text)}</small></button>`).join('');
  const c1 = HEX.test(o.c1) ? o.c1 : '#1E6B3A'; const c2 = HEX.test(o.c2) ? o.c2 : '#F3F6F1';
  const prev = { id: 'wlasny-podglad', name: o.name || 'Własny klub', short: (o.short || 'WŁA').toUpperCase(), colors: [c1, c2], ...(o.crest ? { crest: o.crest } : {}) };
  const goHint = res.value ? (picked ? 'Klub i miejsce w lidze są gotowe.' : 'Dane klubu są gotowe. Teraz wybierz z listy klub, którego miejsce zajmie Twój klub.') : `Najpierw uzupełnij: ${ownMissing(res.errors)}.`;
  return `<section class="own" id="own-form" aria-labelledby="own-h">
    <div class="own__head"><h3 id="own-h" class="own__h">Własny klub</h3>${toggle}</div>
    ${steps}
    <p class="own__lead">Wymyśl klub. Zajmie miejsce klubu wybranego niżej, z jego terminarzem i województwem. Miasto, stadion, barwy i herb ustalasz sam.</p>
    <div class="own__grid">
      ${txt('name', 'Nazwa klubu', OWN.name.max, 'Od 3 do 40 znaków.')}
      ${txt('short', 'Skrót (3 znaki)', 3, 'Np. PIA.', ' autocapitalize="characters"')}
      ${txt('city', 'Miasto', OWN.city.max, 'Województwo ustala wybrana grupa.')}
      ${txt('stadium', 'Stadion', OWN.stadium.max, 'Nazwa obiektu.')}
      ${txt('cap', 'Pojemność stadionu', 6, `Od ${OWN.cap.min} do ${OWN.cap.max} miejsc.`, ' inputmode="numeric"')}
      ${field('own-colors', 'Barwy klubu', `<div class="own__colors"><input id="nc-own-colors" data-own="c1" type="color" value="${esc(c1)}" ${d('colors')}${inv('colors')}><input data-own="c2" type="color" value="${esc(c2)}" aria-label="Druga barwa klubu"></div>`, e.colors, 'Dwie różne barwy, z nich powstaje herb.')}
    </div>
    <div class="fld own__fin${e.level ? ' is-invalid' : ''}" data-fld="own-level" role="group" aria-labelledby="own-fin-l">
      <span class="fld__label" id="own-fin-l">Poziom finansów</span>
      <div class="own__lvs">${levels}</div>
      <p class="fld__err" id="nc-own-level-err"${e.level ? '' : ' hidden'}>${esc(e.level ?? '')}</p>
    </div>
    <div class="fld own__crest" data-fld="own-crest">
      <span class="fld__label">Herb klubu</span>
      <div class="own__crestrow">
        <span class="own__crestpv">${crest(prev, 56)}</span>
        <label class="btn btn--sm own__file">${o.crest ? 'Wgraj inny herb' : 'Wgraj własny herb'}<input type="file" accept="image/png,image/jpeg,image/webp" data-own-crest hidden></label>
        ${o.crest ? '<button type="button" class="btn btn--quiet btn--sm" data-act="own-crest-clear">Usuń własny herb</button>' : ''}
      </div>
      <p class="fld__help">Bez wgrania herbem jest tarcza w barwach klubu. Obrazek zmniejszymy do 128 px.</p>
      <p class="fld__err" role="alert"${o.crestMsg || e.crest ? '' : ' hidden'}>${esc(o.crestMsg || e.crest || '')}</p>
    </div>
    <div class="own__cta" data-ready="${res.value ? 'tak' : 'nie'}">
      <button type="button" class="btn btn--primary own__go" data-act="pickConfirm" aria-disabled="${!res.value}" aria-describedby="own-go-hint">${res.value ? (picked ? `Dalej: ${esc(res.value.name)}` : 'Dalej: wybierz klub do zastąpienia') : 'Dalej: uzupełnij dane klubu'}</button>
      <p class="own__gohint" id="own-go-hint">${esc(goHint)}</p>
    </div>
  </section>`;
}

/**
 * Datapack na start kariery (opcjonalnie, docs/edytor.md): plik z Edytora (najlepiej pełny eksport). Gra startuje
 * w świecie z ziarna pliku i z jego klubami i zawodnikami; bez pliku kadry są losowane jak dotąd.
 */
function packBox(nc) {
  const P = nc.pack;
  const info = P
    ? `<p class="nc-pack__ok"><b>${esc(P.fileName ?? 'Datapack')}</b>: ${P.clubs} klubów, ${P.players} zawodników${P.seed == null ? ' (bez ziarna świata: zastosujemy tylko kluby)' : ''}.</p>
       <button class="btn btn--quiet btn--sm" data-act="ncPackClear">Usuń datapack</button>`
    : '<p class="hint">Opcjonalnie: wczytaj datapack z Edytora (Opcje, Edytor, Eksportuj), żeby zacząć z jego kadrami. Bez pliku kadry zostaną wylosowane.</p>';
  return `<div class="nc-pack">${info}
    <label class="btn btn--sm nc-pack__load" title="Tutaj możesz wczytać swój datapack">${P ? 'Wczytaj inny datapack' : 'Wczytaj datapack'}<input type="file" data-act="nc-pack" hidden></label>
    ${nc.packMsg ? `<p class="nc-pack__err" role="alert">${esc(nc.packMsg)}</p>` : ''}</div>`;
}

// ------------------------------------------------------------ Krok 3: kontrakt
function stepContract(nc) {
  const spec = ownSpecOf(nc);
  return spec ? previewOwn(spec, () => contractHtml(nc)) : contractHtml(nc); // własny klub: umowa z jego nazwą, barwami i herbem
}
/** Własny klub, opcjonalny krok kreatora (F5): czy po podpisaniu kontraktu otworzyć Edytor na kadrze i sztabie. */
function ownEditAsk(nc) {
  const on = !!nc.ownEdit;
  const opt = (v, title, text) => {
    const sel = on === (v === '1');
    return `<button type="button" class="own-ask__opt" data-act="own-edit" data-v="${v}" aria-pressed="${sel}">
      <span class="own-ask__mark" aria-hidden="true">${sel ? '&#10003;' : ''}</span>
      <span class="own-ask__ot">${title}</span>
      <span class="own-ask__od">${text}</span>
    </button>`;
  };
  return `<section class="own-ask" aria-labelledby="own-ask-h">
    <h3 id="own-ask-h" class="own-ask__h">Chcesz edytować kadrę i sztab?</h3>
    <p class="own-ask__text">Zaznacz jedną z opcji. Wybór zadziała po kliknięciu przycisku podpisu na dole.</p>
    <div class="own-ask__opts" role="group" aria-labelledby="own-ask-h">
      ${opt('1', 'Tak, edytuję po podpisaniu', 'Po podpisaniu otworzy się Edytor na Twoim klubie: imiona, wiek, narodowości, pozycje i atrybuty zawodników oraz dane sztabu i prezesa. Atrybuty przesuwasz między osobami, a suma punktów zostaje taka, jaką wylosowała gra.')}
      ${opt('0', 'Nie, od razu gram', 'Po podpisaniu zaczynasz na Pulpicie z kadrą wylosowaną przez grę. Edytor otworzysz później w Opcjach.')}
    </div>
  </section>`;
}
function contractHtml(nc) {
  const club = ncClub(nc.clubId);
  const p = profileOf(nc);
  const f = clubFacts(club);
  const full = `${p.firstName} ${p.lastName}`;
  const own = !!ownSpecOf(nc);
  const body = `${own ? ownEditAsk(nc) : ''}
  <article class="contract" aria-labelledby="ct-title" style="${colorsOf(club)}">
    <header class="contract__head">
      ${crest(club, 72)}
      <div>
        <span class="contract__kind">Umowa o pracę trenera</span>
        <h2 id="ct-title" class="contract__club">${esc(club.name)}</h2>
        <span class="contract__date">Początek pracy: ${esc(fmtDate(GAME_START))}</span>
      </div>
    </header>
    <p class="contract__lead">Pierwszy trener: <b>${esc(full)}</b>. Umowa obowiązuje w sezonie ${esc(SEASON)} na warunkach poniżej.</p>
    <dl class="contract__terms">
      <div><dt>Trener</dt><dd>${esc(full)}</dd></div>
      <div><dt>Narodowość</dt><dd>${esc(natName(p.nationality))}</dd></div>
      <div><dt>Wiek</dt><dd>${esc(ageText(p.age))}, rocznik ${p.birthYear}</dd></div>
      <div><dt>Rozgrywki</dt><dd>${esc(leagueLabel(club))}${f.europe ? `, ${esc(EURO[f.europe.comp])}` : ''}, Puchar Polski</dd></div>
      <div class="contract__goal"><dt>Cel sezonu</dt><dd>${esc(f.goal.text)}</dd></div>
      <div><dt>Budżet transferowy</dt><dd>${esc(fmtZl(f.transfer))}</dd></div>
    </dl>
    <p class="contract__fine">Zarząd ocenia pracę trenera co miesiąc. Wyniki wyraźnie poniżej celu mogą skończyć się zwolnieniem.</p>
    <div class="contract__sign">
      <div class="contract__line"><span class="contract__slot"><span class="contract__sig" data-sig>${esc(full)}</span></span><small>Podpis trenera</small></div>
      <div class="contract__line"><span class="contract__slot"><span class="contract__sig contract__sig--club">Zarząd klubu</span></span><small>Za klub</small></div>
    </div>
  </article>`;
  return shell(nc, body, `<button class="btn btn--primary nc__next nc__sign" data-act="sign">${own && nc.ownEdit ? 'Podpisz kontrakt i otwórz Edytor' : 'Podpisz kontrakt'}</button>`);
}

/** Kreator nowej kariery. nc: { step, slot, first, last, nat, age, tier, clubId, errors, msg }. */
export function renderCareer(nc, { wide = false } = {}) {
  if (nc.step === 3 && ncClub(nc.clubId)) return stepContract(nc);
  if (nc.step >= 2) return stepClub(nc, { wide });
  return stepCoach(nc);
}

/** Nowy stan kreatora. */
export function newCareerState(slot) {
  return { step: 1, slot, first: '', last: '', nat: 'POL', age: 40, tier: 1, clubId: null, errors: {}, msg: '' };
}

/** Imię i nazwisko trenera z gry (stare zapisy bez profilu: „Trener”). */
export function managerName(game) {
  const p = game?.manager?.profile;
  const s = p ? cleanName(`${p.firstName ?? ''} ${p.lastName ?? ''}`) : '';
  return s || 'Trener';
}
