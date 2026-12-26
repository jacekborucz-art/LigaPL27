// Stroje klubu (src/career/kits.js, docs/stroje-gra.md): komplety z barw, strefy z umów, logo i dane widoku (src/ui/kitView.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  kitForClub, kitBySet, kitZones, zonePrints, kitPlayer, resolvePrint, deltaE, backdrop, contrast, minContrast, logoOnPattern,
  deriveClubKits, DEFAULT_COLORS, KIT_LOGOS, ZONES, CLASH,
} from '../src/career/kits.js';
import * as demo from '../tools/stroje/kitdata.js';
import { CLUBS_PL } from '../src/data/clubs_pl.js';
import { KIT_ZONES } from '../src/career/sponsors.js';
import { KIT_PLACES } from '../src/ui/sponsorsView.js';
import { KIT_SETS } from '../src/ui/kitPanel.js';
import { kitViewData } from '../src/ui/kitView.js';

const contract = (slot, name, end = '2028-06-30') => ({ id: `sp-${slot}`, slot, name, end });
const ALL = [contract('main', 'Kodex Systemy IT'), contract('sleeve', 'Bank Kupiecki Warta'), contract('partners', 'Pakiet partnerów lokalnych', '2027-06-30'), contract('kit', 'Tarvo')];
const outfield = (k) => [k.main, k.away, k.alt];
const gks = (k) => [k.gk.main, k.gk.away, k.gk.alt];

test('Komplety z barw: główny w pierwszej barwie, wyjazdowy i alternatywny wyraźnie inne, bez zmiany danych klubu', () => {
  const club = { id: 'x', colors: ['#C8102E', '#FFFFFF'] }; const was = JSON.stringify(club);
  const k = kitForClub(club);
  assert.equal(k.main.shirt.c1, '#C8102E'); assert.equal(k.away.shirt.c1, '#FFFFFF'); assert.equal(k.missing, false);
  assert.equal(JSON.stringify(club), was); assert.deepEqual(kitForClub(club), k);
  for (const c of CLUBS_PL) {
    const [a, b] = outfield(kitForClub(c)).map((x) => x.shirt.c1);
    assert.ok(deltaE(a, b) >= CLASH, `${c.id}: wyjazdowy za podobny do głównego (${a}, ${b})`);
  }
});

test('Bramkarz: długi rękaw, kolor inny niż komplety z pola, trzy różne komplety', () => {
  for (const c of CLUBS_PL) {
    const k = kitForClub(c); const field = outfield(k).flatMap((x) => backdrop(x.shirt));
    assert.equal(new Set(gks(k).map((x) => x.shirt.c1)).size, 3, c.id);
    assert.ok(gks(k).every((x) => x.cut.sleeve === 'long'));
    assert.ok(field.every((f) => deltaE(f, k.gk.main.shirt.c1) >= CLASH), `${c.id}: bramkarz jak pole`);
  }
  const k = kitForClub(CLUBS_PL[0]);
  assert.equal(kitBySet(k, 'gk'), k.gk.main); assert.equal(kitBySet(k, 'gkAway'), k.gk.away); assert.equal(kitBySet(k, 'gkThird'), k.gk.alt); assert.equal(kitBySet(k, 'third'), k.alt); assert.equal(kitBySet(k, 'nie ma'), k.main);
});

test('Brak barw: barwy domyślne i znacznik missing; jedna barwa albo zły zapis nie psują kompletów', () => {
  for (const club of [null, {}, { colors: [] }, { colors: ['czerwony', null] }]) {
    const k = kitForClub(club);
    assert.equal(k.missing, true); assert.equal(k.main.shirt.c1, DEFAULT_COLORS[0]);
  }
  const one = kitForClub({ colors: ['#000000'] });
  assert.equal(one.missing, false); assert.ok(deltaE(one.main.shirt.c1, one.main.shirt.trim) > 50);
});

test('Demo korzysta z tej samej funkcji co gra', () => {
  assert.equal(demo.deriveClubKits, deriveClubKits); assert.equal(demo.resolvePrint, resolvePrint); assert.equal(demo.ZONES, ZONES);
  for (const z of ZONES) assert.ok(demo.BRANDS[z.id], `demo: marka strefy ${z.id}`);
});

test('Strefy z umów: brak umowy, umowa, umowa po terminie; nazwy tylko z umów', () => {
  const z = Object.fromEntries(kitZones(ALL, '2026-07-01').map((x) => [x.id, x]));
  assert.equal(z.chest.name, 'Kodex Systemy IT'); assert.equal(z.chest.state, 'active');
  assert.equal(z.sleeveL.contractId, z.back.contractId); assert.equal(z.maker.name, 'Tarvo');
  assert.equal(z.shortsBack.contractId, z.shorts.contractId, 'spodenki przód i tył: jeden pakiet partnerów'); assert.equal(z.shortsBack.state, 'active');
  const late = kitZones(ALL, '2027-07-01').find((x) => x.id === 'nape');
  assert.equal(late.state, 'expired'); assert.equal('nape' in zonePrints(kitZones(ALL, '2027-07-01')), false);
  assert.deepEqual(zonePrints(kitZones([], '2026-07-01')), {}); assert.deepEqual(zonePrints(kitZones(undefined, '2026-07-01')), {});
});

test('Strefy zgodne z umowami gry i z listą w zakładce Sponsorzy', () => {
  for (const slot of Object.keys(KIT_ZONES)) assert.ok(ZONES.some((z) => z.contract === slot), slot);
  assert.deepEqual(KIT_PLACES.map((p) => [p.id, p.slot]), ZONES.map((z) => [z.id, z.contract]));
});

test('Logo: domyślnie włączone, wyłącznik daje same nazwy, pakiet partnerów też ma znak', () => {
  assert.equal(KIT_LOGOS, true);
  const zones = kitZones(ALL, '2026-07-01');
  const on = zonePrints(zones); const off = zonePrints(zones, { logos: false });
  assert.deepEqual(on.chest, { text: 'Kodex Systemy IT', mark: true, pack: null });
  for (const id of ['nape', 'shorts', 'shortsBack', 'socks']) assert.deepEqual([on[id].mark, on[id].pack], [true, []], id); assert.ok(Object.values(off).every((p) => !p.mark && p.text));
});

test('Pakiet partnerów: do 3 firm z umów partnerów dodatkowych, od najwyższej kwoty, bez wygasłych', () => {
  const extra = (name, annual, end = '2027-06-30') => ({ id: name, slot: 'extra', name, annual, end });
  const list = [...ALL, extra('Telekom Fala', 100), extra('Salony Aut Rondo', 400), extra('Markety Swojskie', 300), extra('Warsztaty Tłok', 200), extra('Paliwa Bałtyckie', 900, '2026-06-30')];
  const p = zonePrints(kitZones(list, '2026-07-01'));
  for (const id of ['nape', 'shorts', 'shortsBack', 'socks']) assert.deepEqual(p[id].pack, ['Salony Aut Rondo', 'Markety Swojskie', 'Warsztaty Tłok'], id);
  assert.equal(p.chest.pack, null);
});

test('Przełącznik kompletów: trzy z pola i trzy bramkarskie, każdy inny', () => {
  const k = kitForClub(CLUBS_PL[0]);
  assert.equal(KIT_SETS.length, 6);
  assert.equal(new Set(KIT_SETS.map(([s]) => kitBySet(k, s))).size, 6);
});

test('Kontrast: nadruk 3:1 na jednolitej koszulce, logo na wzorze 4,5:1 albo na płytce', () => {
  for (const c of CLUBS_PL) {
    const k = kitForClub(c);
    for (const x of [...outfield(k), ...gks(k)]) { const p = resolvePrint(x); assert.ok(p.contrast >= 3 || p.outline, `${c.id}: ${p.contrast}`); }
    const [a, b] = [k.main.shirt.c1, k.main.shirt.trim]; const l = logoOnPattern([a, b], [], [a, b]);
    assert.ok(l.plate ? contrast(l.color, l.plate) >= 4.5 : minContrast(l.color, [a, b]) >= 4.5, c.id);
  }
});

test('Dane widoku: zawodnik bez kontraktu, brak numerów i umów; gra bez zmian', () => {
  const g = { clubId: 'widzew', date: '2026-07-01', world: { players: {
    a: { id: 'a', name: 'Jan Kowalski', pos: 'NAP', ovr: 12, clubId: 'widzew', contract: null },
    b: { id: 'b', name: 'Adam Nowak', pos: 'BR', ovr: 14, clubId: 'widzew' }, c: { id: 'c', name: 'Był Gracz', pos: 'NAP', ovr: 19, clubId: null },
  } }, shirts: { widzew: { a: 9, b: 1, c: 10 } } };
  const was = JSON.stringify(g);
  assert.deepEqual(kitPlayer(g), { name: 'Kowalski', number: 9 }); assert.deepEqual(kitPlayer(g, true), { name: 'Nowak', number: 1 });
  const d = kitViewData(g, 'gk', 'chest');
  assert.equal(d.spec.cut.sleeve, 'long'); assert.equal(d.zone, 'chest'); assert.deepEqual(d.spec.prints, {}); assert.equal(d.spec.league.name, 'Ekstraklasa');
  assert.equal(kitViewData(g, 'home', 'none').zone, null);
  assert.equal(JSON.stringify(g), was, 'widok nie zapisuje niczego w grze');
  assert.deepEqual(kitPlayer({ clubId: 'widzew' }), { name: '', number: 9 });
});

test('Pakiet partnerów z listą firm: logo od pierwszego dnia, razem z partnerem dodatkowym najwyżej 3 od najwyższej kwoty', () => {
  const list = ALL.map((c) => (c.slot === 'partners' ? { ...c, annual: 900, firms: ['Telekom Fala', 'Markety Swojskie', 'Warsztaty Tłok'] } : c));
  const nape = (l) => zonePrints(kitZones(l, '2026-07-01')).nape.pack;
  assert.deepEqual(nape(list), ['Telekom Fala', 'Markety Swojskie', 'Warsztaty Tłok']);
  const extra = (annual) => ({ id: 'e', slot: 'extra', name: 'Salony Aut Rondo', annual, end: '2027-06-30' });
  assert.deepEqual(nape([...list, extra(500)]), ['Salony Aut Rondo', 'Telekom Fala', 'Markety Swojskie']);
  assert.deepEqual(nape([...list, extra(100)]), ['Telekom Fala', 'Markety Swojskie', 'Warsztaty Tłok']);
});
