// Własny klub w IV lidze (etap 3, docs/iv-liga.md): tworzenie, zapis i wczytanie zachowują tożsamość, nowa kariera po nim
// w tej samej sesji ma oryginalne kluby, poziom finansów daje siłę kadry (F2) i budżet (F1), rollover jednego sezonu,
// walidacja formularza i widok menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { CLUBS_PL, clubById } from '../src/data/clubs_pl.js';
import { CLUBS_L4 } from '../src/data/clubs_l4.js';
import { applyLeagueState, knownClub, fourthLeagueMembers } from '../src/season/leagues.js';
import { applySeasonState, rolloverSeason } from '../src/season/rollover.js';
import { syncL4Result, playFourthLeagueUntil } from '../src/season/fourthLeague.js';
import { loadLevel6 } from '../src/data/level6.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { createTactics } from '../src/engine/lineup.js';
import { clubPlan } from '../src/career/finance.js';
import { applyPack, applyOwnClub, restoreOriginals, clubNamesSnapshot } from '../src/career/editor.js';
import { checkOwnClub, ownReplaceable, ownL, previewOwn } from '../src/data/ownClub.js';
import { OWN } from '../src/config/ownClub.js';
import { L5 } from '../src/config/fourthLeaguePlay.js';
import { renderCareer, newCareerState, ownSpecOf } from '../src/ui/menuView.js';
import '../src/season/dailySystems.js';

const REPLACED = 'mks-piaseczno'; // IV liga, grupa mazowiecka, waga 5
const SPEC = { v: 1, level: 'sredni', name: 'Orły Testowo', short: 'ORT', colors: ['#112233', '#FFEEAA'], city: 'Testowo', stadium: 'Stadion Orłów', cap: 1800 };

/** Nowa kariera własnym klubem (jak newGame w src/app.js). */
function newGameOwn(seed, spec = SPEC, id = REPLACED) {
  applySeasonState({});
  restoreOriginals();
  const g = { seed, clubId: id, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.customClub = { ...spec, id };
  g.leagueState = { year: 2026, tiers: {}, groups: {}, l4play: knownClub(id).voiv };
  applyLeagueState(g);
  applyOwnClub(g);
  g.season = createSeason(seed, { playerClub: id, l4Seed: seed });
  g.fixtures = g.season.fixtures;
  g.world = generateWorld(seed);
  g.names = clubNamesSnapshot();
  g.tactics = createTactics(squadOf(g.world, id), { benchSize: 9 });
  ensureCareer(g);
  return g;
}
/** Wczytanie zapisu (jak ensureGameShape): liga sezonu, potem nazwy i edytor. */
function load(g) {
  const saved = JSON.parse(JSON.stringify(g));
  applySeasonState(saved);
  applyPack(saved);
  return saved;
}
const snapshot = () => JSON.stringify(CLUBS_L4);
const top14 = (xs) => { const s = [...xs].sort((a, b) => b.ovr - a.ovr).slice(0, 14); return s.reduce((a, p) => a + p.ovr, 0) / s.length; };

test('Własny klub: przejmuje miejsce zastąpionego klubu, dawny klub znika z gry', () => {
  applySeasonState({}); restoreOriginals();
  const before = snapshot();
  const old = { ...knownClub(REPLACED) };
  assert.ok(ownReplaceable(knownClub(REPLACED)));
  const g = newGameOwn(7);
  const c = clubById(REPLACED);
  assert.equal(c.name, SPEC.name); assert.equal(c.short, 'ORT');
  assert.deepEqual(c.colors, SPEC.colors); assert.equal(c.city, 'Testowo');
  assert.equal(c.stadium, 'Stadion Orłów'); assert.equal(c.cap, 1800);
  assert.notEqual(c.region, old.region, 'bez derbów lokalnych dawnego klubu');
  assert.equal(c.weight, 3); assert.equal(c.prestige, 3);
  assert.equal(c.L, Math.round((ownL(3) + L5.squadOff) * 100) / 100);
  assert.equal(c.voiv, 'mazowiecka'); // województwo z grupy
  const names = [...CLUBS_PL, ...CLUBS_L4].map((x) => x.name);
  assert.ok(!names.includes(old.name), 'dawna nazwa nie występuje w grze');
  assert.equal(fourthLeagueMembers().mazowiecka.length, 18);
  assert.ok(g.fixtures.filter((f) => f.comp === 'liga4' && (f.home === REPLACED || f.away === REPLACED)).length === 34);
  assert.ok(g.world.clubs[REPLACED].squad.length >= 22);
  assert.ok(clubPlan(c).cap === 1800);
  assert.equal(g.names[REPLACED][0], SPEC.name);
  // Nowa kariera w tej samej sesji: oryginalne kluby (bez śladu własnego)
  applySeasonState({}); restoreOriginals();
  assert.equal(snapshot(), before);
  const g2 = newGameOwn(8, SPEC, 'ursus-warszawa');
  assert.equal(clubById('ursus-warszawa').name, SPEC.name);
  assert.equal(knownClub(REPLACED).name, old.name, 'poprzednio zastąpiony klub jest znów oryginalny');
  applySeasonState({}); restoreOriginals();
  assert.equal(snapshot(), before);
  assert.ok(g2.customClub);
});

test('Własny klub: zapis i wczytanie zachowują tożsamość i siłę, inna kariera widzi oryginały', () => {
  applySeasonState({}); restoreOriginals();
  const before = snapshot();
  const g = newGameOwn(11);
  const L = clubById(REPLACED).L;
  const saved = JSON.parse(JSON.stringify(g));
  // Menu: powrót do ekranu startowego i nowa kariera bez własnego klubu
  applySeasonState({}); restoreOriginals();
  assert.equal(snapshot(), before);
  // Wczytanie zapisu
  const loaded = load(saved);
  const c = clubById(REPLACED);
  assert.equal(c.name, SPEC.name); assert.equal(c.short, 'ORT'); assert.deepEqual(c.colors, SPEC.colors);
  assert.equal(c.city, 'Testowo'); assert.equal(c.stadium, 'Stadion Orłów'); assert.equal(c.cap, 1800);
  assert.equal(c.L, L); assert.equal(c.weight, 3);
  assert.equal(loaded.customClub.name, SPEC.name);
  // Wczytanie zapisu bez własnego klubu zaraz po nim: oryginalne dane (także siła)
  const plain = JSON.parse(JSON.stringify({ ...saved, customClub: undefined, names: undefined }));
  applySeasonState(plain); applyPack(plain);
  assert.notEqual(clubById(REPLACED).name, SPEC.name);
  assert.equal(clubById(REPLACED).weight, 5);
  applySeasonState({}); restoreOriginals();
  assert.equal(snapshot(), before);
});

test('Własny klub: edycja w Edytorze i podgląd w menu nie zostawiają śladu', () => {
  applySeasonState({}); restoreOriginals();
  const before = snapshot();
  previewOwn({ ...SPEC, id: REPLACED }, () => { assert.equal(knownClub(REPLACED).name, SPEC.name); assert.equal(knownClub(REPLACED).weight, 3); });
  assert.equal(snapshot(), before);
  const g = newGameOwn(5);
  const saved = load(g);
  saved.editor = { v: 8, seed: saved.seed, clubs: { [REPLACED]: { name: 'Edytowany FC' } }, players: {} };
  applySeasonState(saved); applyPack(saved);
  assert.equal(clubById(REPLACED).name, 'Edytowany FC', 'edytor nadpisuje własny klub');
  applySeasonState({}); restoreOriginals();
  assert.equal(snapshot(), before);
});

test('Poziom finansów (F1, F2): budżet i siła kadry rosną od skromnego do zamożnego, E4 zachowane', () => {
  const sq = {}; const wages = {};
  for (const level of ['skromny', 'sredni', 'zamozny']) {
    let sum = 0; let w = 0;
    for (const seed of [3, 4, 5]) {
      const g = newGameOwn(seed, { ...SPEC, level });
      sum += top14(squadOf(g.world, REPLACED));
      w += clubPlan(clubById(REPLACED)).wages;
    }
    sq[level] = sum / 3; wages[level] = w / 3;
  }
  assert.ok(sq.skromny < sq.sredni && sq.sredni < sq.zamozny, JSON.stringify(sq));
  assert.ok(wages.skromny < wages.sredni && wages.sredni < wages.zamozny, JSON.stringify(wages));
  // E4: najlepsza kadra IV ligi słabsza od średniej III ligi
  applySeasonState({});
  const w3 = generateWorld(4);
  const l3 = CLUBS_PL.filter((c) => c.tier === 4).map((c) => top14(squadOf(w3, c.id)));
  assert.ok(sq.zamozny < l3.reduce((a, b) => a + b, 0) / l3.length, `zamożny ${sq.zamozny.toFixed(2)}`);
  applySeasonState({}); restoreOriginals();
});

async function quickSeason(mode, seed = 3) {
  await loadLevel6();
  const g = newGameOwn(seed);
  for (const f of g.fixtures) {
    if (!f.home || !f.away || f.comp === 'pp') continue;
    const me = f.home === REPLACED ? 0 : f.away === REPLACED ? 1 : -1;
    const sc = me < 0 || mode === 'mid' ? [1, 1] : (mode === 'win') === (me === 0) ? [2, 0] : [0, 2];
    f.played = true; f.result = { score: sc };
    if (f.l4k != null) syncL4Result(g, f);
  }
  playFourthLeagueUntil(g, '2027-06-30');
  g.date = '2027-07-01';
  return { g, r: rolloverSeason(g) };
}

test('Rollover jednego sezonu: własny klub zostaje w grupie z nazwą, siłą i kadrą', async () => {
  const { g, r } = await quickSeason('mid');
  assert.deepEqual(r.errors, []);
  const c = clubById(REPLACED);
  assert.equal(c.tier, 5);
  assert.equal(c.name, SPEC.name); assert.equal(c.city, 'Testowo'); assert.equal(c.weight, 3);
  assert.ok(g.world.clubs[REPLACED].squad.length >= 18);
  assert.ok(g.customClub && g.customClub.name === SPEC.name);
  // Wczytanie zapisu po sezonie
  load(g);
  assert.equal(clubById(REPLACED).name, SPEC.name);
  applySeasonState({}); restoreOriginals();
});

test('Rollover z awansem: własny klub w III lidze i po zwolnieniu gracza zostaje klubem AI z tą samą tożsamością', async () => {
  const { g, r } = await quickSeason('win');
  assert.deepEqual(r.errors, []);
  const c = knownClub(REPLACED);
  assert.equal(c.tier, 4);
  assert.equal(c.name, SPEC.name); assert.equal(c.short, 'ORT'); assert.deepEqual(c.colors, SPEC.colors);
  // Gracz zmienia pracę: klub zostaje jak każdy klub AI
  g.clubId = CLUBS_PL.find((x) => x.tier === 4 && x.id !== REPLACED && !x.parent).id;
  const saved = load(g);
  assert.equal(clubById(REPLACED).name, SPEC.name);
  assert.equal(saved.customClub.id, REPLACED);
  applySeasonState({}); restoreOriginals();
  assert.notEqual(knownClub(REPLACED).name, SPEC.name);
});

test('Walidacja formularza: puste pola, długość, skrót, barwy, pojemność, poziom i duplikat nazwy', () => {
  const ok = { name: 'Orły', short: 'ort', c1: '#112233', c2: '#ffeeaa', city: 'Testowo', stadium: 'Stadion', cap: '1 800', level: 'zamozny' };
  const r = checkOwnClub(ok);
  assert.deepEqual(r.errors, {});
  assert.equal(r.value.short, 'ORT'); assert.equal(r.value.cap, 1800); assert.deepEqual(r.value.colors, ['#112233', '#FFEEAA']);
  const e = (o, f = {}) => checkOwnClub({ ...ok, ...o }, f).errors;
  assert.match(e({ name: '' }).name, /Wpisz nazwę/);
  assert.match(e({ name: 'Ab' }).name, /co najmniej 3/);
  assert.match(e({ name: 'x'.repeat(41) }).name, /najwyżej 40/);
  assert.match(e({ name: 'Orły' }, { nameTaken: (n) => n === 'orły' }).name, /już w grze/);
  assert.match(e({ short: 'AB' }).short, /dokładnie 3/);
  assert.match(e({ short: '' }).short, /Wpisz skrót/);
  assert.match(e({ c2: '#112233' }).colors, /różnić/);
  assert.match(e({ c1: 'zielony' }).colors, /dwie barwy/);
  assert.match(e({ city: '' }).city, /miasta/);
  assert.match(e({ stadium: '' }).stadium, /stadionu/);
  assert.match(e({ cap: '100' }).cap, /od 300 do 5000/);
  assert.match(e({ cap: '12000' }).cap, /od 300 do 5000/);
  assert.match(e({ cap: 'abc' }).cap, /od 300 do 5000/);
  assert.match(e({ level: 'bogaty' }).level, /poziom finansów/);
  assert.match(e({ crest: 'javascript:alert(1)' }).crest, /Herb/);
  assert.equal(OWN.levels.length, 3);
});

test('Menu Nowej kariery: formularz własnego klubu, wybór klubu do zastąpienia i umowa z nazwą własnego klubu (esc)', () => {
  applySeasonState({}); restoreOriginals();
  const nc = { ...newCareerState(1), step: 2, tier: 5, voiv: 'mazowiecka', clubId: REPLACED, first: 'Jan', last: 'Test', age: 40,
    own: { on: true, name: 'Orły <b>Testowo</b>', short: 'ORT', city: 'Testowo', stadium: 'Stadion', cap: '1800', c1: '#112233', c2: '#FFEEAA', level: 'zamozny', crest: '', errors: {} } };
  const html = renderCareer(nc, { wide: true });
  assert.match(html, /id="own-form"/);
  assert.match(html, /data-act="own-level"/);
  assert.match(html, /Do zastąpienia/);
  assert.ok(!html.includes('<b>Testowo</b>'), 'nazwa przez esc()');
  assert.match(html, /Orły &lt;b&gt;Testowo&lt;\/b&gt;/);
  assert.match(html, /mln zł na sezon/);
  const spec = ownSpecOf(nc);
  assert.equal(spec.id, REPLACED); assert.equal(spec.level, 'zamozny');
  const contract = renderCareer({ ...nc, step: 3 });
  assert.match(contract, /Orły &lt;b&gt;Testowo&lt;\/b&gt;/);
  assert.ok(!contract.includes('MKS Piaseczno'));
  assert.equal(knownClub(REPLACED).name, 'MKS Piaseczno', 'podgląd w menu nie zmienia danych gry');
  // Nieprawidłowy formularz: brak umowy własnego klubu
  assert.equal(ownSpecOf({ ...nc, own: { ...nc.own, name: '' } }), null);
  // Zwykły klub z listy: bez formularza
  assert.ok(!renderCareer({ ...nc, own: null }, { wide: true }).includes('id="own-form"'));
  const was = OWN.on;
  OWN.on = false;
  try { assert.ok(!renderCareer(nc, { wide: true }).includes('own__toggle')); } finally { OWN.on = was; }
});
