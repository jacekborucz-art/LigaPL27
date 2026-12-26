// Wygląd stadionu z danych gry (src/career/stadiumSpec.js) i adres podglądu 3D (src/ui/stadiumLink.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUBS_PL, clubById } from '../src/data/clubs_pl.js';
import { clubPlan } from '../src/career/finance.js';
import { startLevels, boardScore, LEVELS, INFRA, stadiumMul } from '../src/career/infrastructure.js';
import {
  stadiumSpec, lookQuote, elementCost, standardLook, lookOf, seatsOf, ELEMENTS, PRO_LEVEL, SIDES, MAX_3D, TRACK_MAX, COST,
} from '../src/career/stadiumSpec.js';
import { specToState, stadiumHash, readStadiumHash } from '../src/ui/stadiumLink.js';

const M = 1e6;
/** Minimalny stan gry: jeden klub z obiektami i finansami. */
function game(id = 'widzew', over = {}, balance = 100 * M) {
  const s = startLevels(clubById(id));
  const I = { ...s, start: { ...s }, seats: 0, fans: 0, fund: 0, proj: {}, req: {}, reqLast: {}, ...over };
  return { seed: 1, clubId: id, date: '2026-07-01', infra: { v: 3, clubs: { [id]: I }, july: null }, finance: { clubs: { [id]: { plan: clubPlan(clubById(id)), balance, history: [] } } } };
}
const total = (s) => seatsOf([...SIDES.map((k) => s.stands[k]), s.corners === 'low' ? 1 : 0], s.vip);
/** Dostawia miejsca tak, żeby pojemność klubu wyniosła cap. */
const withCap = (id, cap, over = {}) => { const g = game(id, over); g.infra.clubs[id].seats = cap - stadiumSpec(g, id).capacity.full; return g; };

test('Każdy klub ma poprawny wygląd, a odczyt nie zmienia stanu gry', () => {
  const g = { infra: { v: 3, clubs: {} } }; const before = JSON.stringify(g);
  for (const c of CLUBS_PL) {
    const s = stadiumSpec(g, c.id);
    assert.equal(s.known, true, c.id);
    assert.equal(s.level, startLevels(c).stadium, c.id);
    assert.equal(s.shown, total(s), c.id);
    assert.equal(s.vip, s.level >= PRO_LEVEL, c.id);
    assert.ok(readStadiumHash(stadiumHash(s)), c.id);
  }
  assert.equal(JSON.stringify(g), before);
  assert.deepEqual(stadiumSpec(g, 'widzew'), stadiumSpec(g, 'widzew'), 'ten sam wynik za każdym razem');
});

test('Klub nieznany, bez danych i gra bez infrastruktury: najprostszy obiekt zamiast błędu', () => {
  for (const g of [{}, null, { infra: { clubs: {} } }]) {
    const s = stadiumSpec(g, 'nie-ma-takiego');
    assert.equal(s.known, false); assert.equal(s.level, 1); assert.equal(s.capacity.full, 0);
    assert.deepEqual(s.stands, { main: 1, opp: 0, end1: 0, end2: 0 });
    assert.ok(readStadiumHash(stadiumHash(s)));
    assert.equal(lookQuote(g, 'nie-ma-takiego', 'board', 'corner').ok, false);
  }
  assert.equal(stadiumSpec(null, 'widzew').known, true);
});

test('Pojemność: większa nigdy nie zmniejsza trybuny, układ najbliższy pojemności, sufit modelu oznaczony', () => {
  for (const level of [2, 5, 6, 8]) {
    let prev = null;
    for (let cap = 300; cap <= 60000; cap += 300) {
      const s = stadiumSpec(withCap('widzew', cap, { stadium: level }), 'widzew');
      assert.equal(s.capacity.full, cap);
      assert.equal(s.capped, cap > MAX_3D);
      if (level >= PRO_LEVEL) assert.ok(s.stands.main >= 3, 'loże mieszczą się od poziomu 3 trybuny');
      if (prev) for (const k of SIDES) assert.ok(s.stands[k] >= prev.stands[k], `${level}/${cap} ${k}`);
      if (cap >= 4000 && cap <= MAX_3D) assert.ok(Math.abs(s.shown - cap) / cap < 0.2, `${level}/${cap}: ${s.shown}`);
      prev = s;
    }
  }
});

test('Standard poziomu: profesjonalny od progu, każdy wariant dostępny na swoim poziomie', () => {
  for (const c of CLUBS_PL.slice(0, 40)) for (let L = 1; L <= 10; L++) {
    const k = standardLook(c.id, L);
    for (const [el, x] of Object.entries(k)) {
      if (el === 'roofForm' && k.roofType === 'none') continue; // bez dachu konstrukcja nie ma znaczenia
      const w = ELEMENTS[el].variants[x];
      assert.ok(w && L >= w.min && L <= w.max, `${c.id} ${L} ${el} ${x}`);
    }
    if (L >= PRO_LEVEL) assert.ok(!['none', 'main'].includes(k.roofType) && k.facade !== 'open' && k.board !== 'none' && k.lights !== 'none');
  }
  // Zakup zostaje po awansie poziomu, słaby zastępuje standard od poziomu 6
  assert.equal(lookOf('korona', 7, { roofForm: 'mono' }).roofForm, 'mono');
  assert.equal(lookOf('korona', 6, { surface: 'artificial' }).surface, 'hybrid');
  assert.deepEqual(lookOf('korona', 5, { zle: 'x', board: '__proto__', roofForm: 'constructor' }), standardLook('korona', 5));
});

test('Budowa w toku: stare i nowe miejsca, trybuny w rusztowaniu, wygląd po budowie', () => {
  const p = { kind: 'seats', to: 5, seats: 4000, months: 10, m: 4 };
  const g = withCap('korona', 15000, { proj: { stadium: p } });
  const now = stadiumSpec(g, 'korona'); const after = stadiumSpec(g, 'korona', { phase: 'after' });
  assert.deepEqual(now.capacity, { full: 15000, now: 11250 });
  assert.equal(now.build.closed, 3750); assert.equal(now.build.seats, 4000); assert.equal(now.build.progress, 0.4);
  assert.deepEqual(now.build.sides, SIDES.filter((k) => after.stands[k] > now.stands[k]));
  assert.ok(now.build.sides.length > 0);
  assert.deepEqual(after.capacity, { full: 19000, now: 19000 }); assert.equal(after.build, null);
  // Mała rozbudowa nadal wskazuje trybunę; bardzo duży stadion też
  for (const [cap, seats] of [[15000, 500], [2500, 500], [40000, 2000], [14238, 500]]) {
    assert.ok(stadiumSpec(withCap('korona', cap, { proj: { stadium: { ...p, seats } } }), 'korona').build.sides.length > 0, `${cap}`);
  }
  // Podniesienie standardu do 6: -20 % miejsc, po budowie loże
  const g2 = game('korona', { proj: { stadium: { kind: 'level', to: 6, seats: 0, months: 24, m: 1 } } });
  const n2 = stadiumSpec(g2, 'korona');
  assert.equal(n2.vip, false); assert.equal(n2.capacity.now, Math.round(n2.capacity.full * 0.8)); assert.deepEqual(n2.build.sides, []);
  assert.equal(stadiumSpec(g2, 'korona', { phase: 'after' }).vip, true);
  // Zmiana elementu: miejsca bez zmian, nowy wariant dopiero po budowie
  const g3 = game('korona', { proj: { stadium: { kind: 'look', to: 5, element: 'facade', variant: 'brick', months: 2, m: 0 } }, look: { facade: 'concrete' } });
  assert.equal(stadiumSpec(g3, 'korona').look.facade, 'concrete');
  assert.equal(stadiumSpec(g3, 'korona').build.closed, 0);
  assert.equal(stadiumSpec(g3, 'korona', { phase: 'after' }).look.facade, 'brick');
});

test('Bieżnia: tylko przy małej pojemności, bez trybun za bramkami', () => {
  const s = stadiumSpec(withCap('korona', 8000, { look: { track: 'yes' } }), 'korona');
  assert.equal(s.track, true); assert.deepEqual([s.stands.end1, s.stands.end2, s.corners], [0, 0, 'open']);
  assert.equal(stadiumSpec(withCap('korona', TRACK_MAX + 1, { look: { track: 'yes' } }), 'korona').track, false);
  assert.match(lookQuote(withCap('korona', 15000), 'korona', 'track', 'yes').reasons.join(' '), /Bieżnia mieści się/);
});

test('Ceny: każdy wariant kosztuje, cena rośnie z poziomem i wynika z kosztu stadionu', () => {
  for (const [el, E] of Object.entries(ELEMENTS)) for (const x of Object.keys(E.variants)) {
    for (let L = 1; L <= 10; L++) {
      const c = elementCost(el, x, L, 5000);
      assert.ok(c > 0, `${el} ${x} ${L}`);
      if (L > 1) assert.ok(c >= elementCost(el, x, L - 1, 5000), `${el} ${x} ${L}`);
      if (el !== 'seats') assert.ok(c < LEVELS.stadium[Math.max(1, L - 1)].cost * M * 0.25, `${el} ${x} ${L}`);
    }
  }
  assert.equal(elementCost('roofForm', 'cushion', 6), 15360000);
  assert.equal(elementCost('board', 'center', 6), 3200000);
  assert.equal(elementCost('seats', 'first', 6, 18000), 18000 * INFRA.SEAT_COST * COST.SEAT_COLOUR * stadiumMul(6));
  assert.equal(elementCost('board', 'toString', 6), null);
  assert.equal(elementCost('constructor', 'name', 6), null);
});

test('Wycena: konstrukcja w ratach, wyposażenie od razu, płaci tylko klub także przy właścicielu miasto', () => {
  const g = game('jagiellonia');
  const a = lookQuote(g, 'jagiellonia', 'roofType', 'ring');
  assert.equal(a.ok, true, a.why);
  assert.deepEqual([a.cost, a.club, a.owner, a.upfront], [12 * M, 12 * M, 0, 2.4 * M]);
  assert.ok(Math.abs(a.upfront + a.monthly * a.months - a.cost) < 1000 * a.months);
  const b = lookQuote(g, 'jagiellonia', 'board', 'center');
  assert.deepEqual([b.ok, b.upfront, b.months, b.monthly], [true, 3.2 * M, 0, 0]);
  assert.ok(Number.isFinite(boardScore(g, 'jagiellonia', a).S), 'zarząd ocenia tę wycenę tym samym wzorem');
  // Zakup, potem powrót do poprzedniego wariantu: pełna cena
  const first = stadiumSpec(g, 'jagiellonia').look.facade;
  g.infra.clubs.jagiellonia.look = { facade: 'glass' };
  assert.equal(lookQuote(g, 'jagiellonia', 'facade', first).cost, elementCost('facade', first, 6));
});

test('Wycena: powody odmowy (poziom, słaby wariant, pieniądze, budowa, rezerwy, ten sam wariant)', () => {
  const why = (g, id, el, x) => { const q = lookQuote(g, id, el, x); assert.equal(q.ok, false, `${id} ${el} ${x}`); return q.reasons.join(' | '); };
  assert.match(why(game('korona'), 'korona', 'roofForm', 'cushion'), /Dostępne od poziomu 6/);
  assert.match(why(game('widzew'), 'widzew', 'roofType', 'none'), /musi być profesjonalny/);
  assert.match(why(game('widzew'), 'widzew', 'surface', 'artificial'), /musi być profesjonalny/);
  const poor = game('widzew', {}, 4 * M); const q = lookQuote(poor, 'widzew', 'board', 'center');
  assert.equal(q.ok, false); assert.ok(q.missing > 0); assert.match(q.why, /Za mało pieniędzy/);
  assert.match(why(game('widzew', { proj: { stadium: { kind: 'seats', seats: 1000, months: 7, m: 0 } } }), 'widzew', 'roofType', 'ring'), /trwa już inwestycja/);
  assert.match(why(game('widzew', { req: { stadium: {} } }), 'widzew', 'roofType', 'ring'), /czeka na decyzję/);
  assert.match(why(game('legia-ii'), 'legia-ii', 'seats', 'first'), /pierwszej drużyny/);
  const own = stadiumSpec(game('widzew'), 'widzew').look.board;
  assert.match(why(game('widzew'), 'widzew', 'board', own), /ma już ten wariant/);
});

test('Adres podglądu: odczyt odtwarza stan, obce wartości są odrzucane', () => {
  const g = withCap('korona', 15000, { proj: { stadium: { kind: 'seats', seats: 4000, months: 10, m: 4 } } });
  const s = stadiumSpec(g, 'korona'); const h = stadiumHash(s);
  assert.deepEqual(readStadiumHash(h), specToState(s));
  assert.ok(h.length < 300, `${h.length}`);
  for (const bad of ['', '#', null, '#gra2:s=1111', h.replace('s=', 's=9'), h.replace(/rf=\w+/, 'rf=%3Cscript%3E'), h.replace(/k=\w+/, 'k=red'), `${h}${'x'.repeat(3000)}`]) {
    assert.equal(readStadiumHash(bad), null, String(bad).slice(0, 40));
  }
});
