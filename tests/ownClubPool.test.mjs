// Pula punktów atrybutów własnego klubu (F6, F7, docs/iv-liga.md): przesunięcie punktów działa, przekroczenie puli jest
// odrzucone, potencjał i kontuzja są zablokowane, dodawanie zawodników do własnego klubu też, inne kluby bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { clubById, CLUBS_PL } from '../src/data/clubs_pl.js';
import { applyLeagueState, knownClub } from '../src/season/leagues.js';
import { applySeasonState } from '../src/season/rollover.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { createTactics } from '../src/engine/lineup.js';
import {
  applyOwnClub, restoreOriginals, clubNamesSnapshot, editPlayer, editStaff, editOwner, editClub, peopleValues, ensureOwnPoolFor,
  ownPoolView, ownPlayerPoolBlock, ownPeopleBlock, joinFromFree, joinBlock, releaseToFree, importPack, createFreePlayer, playerValues,
} from '../src/career/editor.js';
import { ATTRS } from '../src/data/attributes.js';
import '../src/season/dailySystems.js';

const REPLACED = 'mks-piaseczno';
const SPEC = { v: 1, level: 'sredni', name: 'Orły Testowo', short: 'ORT', colors: ['#112233', '#FFEEAA'], city: 'Testowo', stadium: 'Stadion Orłów', cap: 1800 };

function newGameOwn(seed) {
  applySeasonState({});
  restoreOriginals();
  const g = { seed, clubId: REPLACED, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.customClub = { ...SPEC, id: REPLACED };
  g.leagueState = { year: 2026, tiers: {}, groups: {}, l4play: knownClub(REPLACED).voiv };
  applyLeagueState(g);
  applyOwnClub(g);
  g.season = createSeason(seed, { playerClub: REPLACED, l4Seed: seed });
  g.fixtures = g.season.fixtures;
  g.world = generateWorld(seed);
  g.names = clubNamesSnapshot();
  g.tactics = createTactics(squadOf(g.world, REPLACED), { benchSize: 9 });
  ensureCareer(g);
  ensureOwnPoolFor(g);
  return g;
}
const own = (g) => squadOf(g.world, REPLACED);
const key = (p, min = 6) => Object.keys(ATTRS).find((k) => p.attr[k] >= min && p.attr[k] <= 17);

const left = (g, k = 'players') => ownPoolView(g, REPLACED)[k].left;

test('Pula: licznik startuje od 0, sprzedaż, odejście i rozwój zawodników nie dają punktów, stary zapis od 0', () => {
  const g = newGameOwn(21);
  assert.deepEqual(g.customClub.attrPool, { players: 0, people: 0 });
  const [a, b] = own(g).filter((p) => key(p));
  const ka = key(a); const kb = key(b);
  // sprzedaż i odejście zawodnika, spadek atrybutów w grze: licznik bez zmian
  const sold = own(g)[0];
  g.world.clubs[REPLACED].squad = g.world.clubs[REPLACED].squad.filter((id) => id !== sold.id); sold.clubId = null;
  for (const k of Object.keys(ATTRS)) a.attr[k] = Math.max(1, a.attr[k] - 1);
  assert.equal(left(g), 0);
  assert.match(ownPlayerPoolBlock(g, b.id, { [kb]: b.attr[kb] + 1 }), /zostało 0/, 'wolne punkty z odejść nie istnieją');
  assert.equal(editPlayer(g, b.id, { attrs: { [kb]: b.attr[kb] + 1 } }), 0);
  // stary zapis bez licznika: start od 0
  delete g.customClub.attrPool;
  assert.equal(left(g), 0);
  ensureOwnPoolFor(g);
  assert.deepEqual(g.customClub.attrPool, { players: 0, people: 0 });
  restoreOriginals(); applySeasonState({});
});

test('Zawodnicy własnego klubu: przesunięcie punktów dozwolone, przekroczenie odrzucone z komunikatem', () => {
  const g = newGameOwn(22);
  const [a, b] = own(g).filter((p) => key(p));
  const ka = key(a); const kb = key(b);
  assert.notEqual(ownPlayerPoolBlock(g, b.id, { [kb]: b.attr[kb] + 1 }), '', 'najpierw trzeba zabrać punkty');
  // zabranie 2 punktów A: dozwolone, w liczniku 2
  assert.equal(ownPlayerPoolBlock(g, a.id, { [ka]: a.attr[ka] - 2 }), '');
  assert.equal(editPlayer(g, a.id, { attrs: { [ka]: a.attr[ka] - 2 } }), 1);
  assert.equal(left(g), 2);
  // dodanie 2 punktów B: dozwolone, licznik wraca do zera
  assert.equal(ownPlayerPoolBlock(g, b.id, { [kb]: b.attr[kb] + 2 }), '');
  editPlayer(g, b.id, { attrs: { [kb]: b.attr[kb] + 2 } });
  assert.equal(left(g), 0);
  // jeszcze 1 punkt B: za dużo
  const before = b.attr[kb];
  const why = ownPlayerPoolBlock(g, b.id, { [kb]: before + 1 });
  assert.match(why, /Pula punktów atrybutów zawodników jest za mała/);
  assert.match(why, /zostało 0/);
  assert.equal(editPlayer(g, b.id, { attrs: { [kb]: before + 1 } }), 0, 'edytor core też nie pozwala');
  assert.equal(b.attr[kb], before);
  // jeden zapis przesuwa punkty między dwoma atrybutami jednego zawodnika
  const k2 = Object.keys(ATTRS).find((k) => k !== kb && b.attr[k] >= 3 && b.attr[k] <= 17);
  assert.equal(ownPlayerPoolBlock(g, b.id, { [kb]: b.attr[kb] + 1, [k2]: b.attr[k2] - 1 }), '');
  restoreOriginals(); applySeasonState({});
});

test('Finanse własnego klubu (F1): saldo i budżety zablokowane w edytorze, pojemność w zakresie kreatora', () => {
  const g = newGameOwn(28);
  g.finance = { clubs: { [REPLACED]: { balance: 100000, transferBudget: 30000, wageBudget: 9000 } } };
  editClub(g, REPLACED, { balance: 9e9, transferBudget: 9e9, wageBudget: 9e9, capacity: 90000, cap: 90000 });
  const F = g.finance.clubs[REPLACED];
  assert.deepEqual([F.balance, F.transferBudget, F.wageBudget], [100000, 30000, 9000]);
  assert.equal(clubById(REPLACED).cap, SPEC.cap, 'pojemność poza zakresem odrzucona');
  editClub(g, REPLACED, { name: 'Nowa Nazwa FC', cap: 2500 });
  assert.equal(clubById(REPLACED).name, 'Nowa Nazwa FC');
  assert.equal(clubById(REPLACED).cap, 2500);
  // inny klub z finansami: bez blokady
  const other = CLUBS_PL.find((c) => c.tier === 4 && g.world.clubs[c.id] && !c.parent).id;
  g.finance.clubs[other] = { balance: 1, transferBudget: 1, wageBudget: 1 };
  editClub(g, other, { balance: 5000 });
  assert.equal(g.finance.clubs[other].balance, 5000);
  restoreOriginals(); applySeasonState({});
});

test('Własny klub: imię, nazwisko, wiek i pozycja bez limitu, potencjał bez zmian, kontuzja zablokowana', () => {
  const g = newGameOwn(23);
  const p = own(g)[0];
  const pot = p.hidden.POT; const pos = p.pos === 'NAP' ? 'ŚP' : 'NAP';
  const n = editPlayer(g, p.id, { first: 'Zenon', last: 'Testowy', pos, birthDate: '1999-01-15', pot: 1, injury: { name: 'Naderwanie mięśnia', days: 30 } });
  assert.ok(n >= 3);
  assert.equal(p.name, 'Zenon Testowy'); assert.equal(p.pos, pos); assert.equal(p.birthDate, '1999-01-15');
  assert.equal(p.hidden.POT, pot, 'potencjał bez zmian przy zmianie wieku i próbie edycji');
  assert.ok(!(p.injuryDays > 0), 'kontuzja zablokowana');
  restoreOriginals(); applySeasonState({});
});

test('Własny klub: dodawanie zawodników, przenoszenie wolnych i zwalnianie z edytora zablokowane', () => {
  const g = newGameOwn(24);
  const free = createFreePlayer(g, { first: 'Wolny', last: 'Gracz', nat: 'POL', pos: 'ŚP', age: 25, level: 9 });
  const size = own(g).length;
  assert.match(joinBlock(g, free.id, REPLACED), /Własny klub/);
  assert.match(joinFromFree(g, free.id, REPLACED), /Własny klub/);
  assert.equal(own(g).length, size);
  assert.match(releaseToFree(g, own(g)[0].id), /Własny klub/);
  assert.equal(own(g).length, size);
  // inny klub z kadrą: bez zmian (dodanie działa)
  const other = CLUBS_PL.find((c) => c.tier === 4 && g.world.clubs[c.id] && !c.parent).id;
  assert.equal(joinBlock(g, free.id, other), '');
  assert.equal(joinFromFree(g, free.id, other), '');
  assert.equal(g.world.players[free.id].clubId, other);
  restoreOriginals(); applySeasonState({});
});

test('Inne kluby (F7): atrybuty, potencjał i kontuzja bez puli i bez blokad', () => {
  const g = newGameOwn(25);
  const other = CLUBS_PL.find((c) => c.tier === 4 && g.world.clubs[c.id] && !c.parent).id;
  const p = squadOf(g.world, other)[0];
  const k = key(p, 3);
  assert.equal(ownPlayerPoolBlock(g, p.id, { [k]: 20 }), '');
  assert.ok(editPlayer(g, p.id, { attrs: { [k]: 20 }, pot: 19, injury: { name: 'Naderwanie mięśnia', days: 20 } }) >= 2);
  assert.equal(p.attr[k], 20); assert.equal(p.hidden.POT, 19); assert.ok(p.injuryDays > 0);
  assert.equal(ownPeopleBlock(g, other, 'owner', { ambicja: 20 }), '');
  restoreOriginals(); applySeasonState({});
});

test('Sztab i prezes własnego klubu: osobna pula, przesunięcie dozwolone, przekroczenie odrzucone', () => {
  const g = newGameOwn(26);
  const pv = peopleValues(g, REPLACED);
  assert.ok(pv.owner && pv.staff);
  assert.equal(pv.coach, null, 'trenerem własnego klubu jest gracz');
  assert.equal(left(g, 'people'), 0);
  // prezes: -2 u jednej cechy, +2 u drugiej: dozwolone w kolejnych zapisach, potem +1 za dużo
  const ow = pv.owner;
  const [k1, k2] = ['ambicja', 'media'];
  assert.match(ownPeopleBlock(g, REPLACED, 'owner', { [k2]: ow[k2] + 1 }), /za mała/);
  assert.equal(ownPeopleBlock(g, REPLACED, 'owner', { [k1]: ow[k1] - 2 }), '');
  assert.equal(editOwner(g, REPLACED, { [k1]: ow[k1] - 2 }), 1);
  assert.equal(ownPeopleBlock(g, REPLACED, 'owner', { [k2]: ow[k2] + 2 }), '');
  editOwner(g, REPLACED, { [k2]: ow[k2] + 2 });
  assert.equal(left(g, 'people'), 0);
  const why = ownPeopleBlock(g, REPLACED, 'owner', { [k2]: ow[k2] + 3 });
  assert.match(why, /sztabu, trenera i prezesa jest za mała/);
  assert.equal(editOwner(g, REPLACED, { [k2]: ow[k2] + 3 }), 0);
  // sztab: podniesienie atrybutu bez zabrania punktów odrzucone, zmiana imienia przechodzi
  const role = Object.keys(pv.staff)[0]; const p0 = pv.staff[role][0];
  const ak = Object.keys(p0.a)[0];
  assert.match(ownPeopleBlock(g, REPLACED, 'staff', { [role]: [{ a: { [ak]: p0.a[ak] + 4 } }] }), /za mała/);
  const n = editStaff(g, REPLACED, { [role]: [{ name: 'Jan Nowak', a: { [ak]: p0.a[ak] + 4 } }] });
  assert.equal(n, 1, 'imię zmienione, atrybuty pominięte');
  assert.equal(peopleValues(g, REPLACED).staff[role][0].a[ak], p0.a[ak]);
  restoreOriginals(); applySeasonState({});
});

test('Datapack w trakcie gry (F7): atrybuty własnego klubu ponad pulę i dodawanie zawodników pominięte', () => {
  const g = newGameOwn(27);
  const p = own(g).find((x) => key(x)); const k = key(p);
  const q = squadOf(g.world, CLUBS_PL.find((c) => c.tier === 4 && g.world.clubs[c.id] && !c.parent).id)[0];
  const before = p.attr[k];
  const pack = { type: 'ligapl27-datapack', v: 8, seed: g.seed, clubs: {}, players: { [p.id]: { attrs: { [k]: before + 1 }, pot: 1 }, [q.id]: { team: REPLACED } } };
  const r = importPack(g, pack);
  assert.equal(p.attr[k], before, 'ponad pulę: pominięte');
  assert.notEqual(p.hidden.POT, 1);
  assert.equal(q.clubId === REPLACED, false, 'zawodnik innego klubu nie trafia do własnego');
  assert.ok(r.squadSkipped >= 1);
  restoreOriginals(); applySeasonState({});
  assert.ok(playerValues(p));
});
