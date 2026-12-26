// Zmiany wyglądu stadionu w grze: zakup od razu (buyLook) i budowa przez wniosek (kind 'look' w infrastructure.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/world/worldGen.js';
import { createFinance } from '../src/career/finance.js';
import { clubById } from '../src/data/clubs_pl.js';
import {
  submitRequest, startProject, quote, buyLook, infraRequestsDay, infraMonth, infraSeason, infraOf, ensureInfra, capacityOf, licenceNeeds, licenceUnderway, projectLabel, INFRA,
} from '../src/career/infrastructure.js';
import { stadiumSpec, lookQuote } from '../src/career/stadiumSpec.js';
import { infraView } from '../src/ui/infraView.js';
import { handleClubAction } from '../src/ui/klubView.js';
import { stadiumHash, readStadiumHash } from '../src/ui/stadiumLink.js';

const M = 1e6;
const world = generateWorld(3);
function newGame(id = 'widzew', balance = null) {
  const g = { seed: 3, clubId: id, date: '2026-07-02', inbox: [], world };
  g.finance = createFinance(world); ensureInfra(g);
  if (balance != null) g.finance.clubs[id].balance = balance;
  return g;
}
const fin = (g) => g.finance.clubs[g.clubId];
const paid = (g, kind) => Object.values(fin(g).ledger).reduce((s, m) => s + (m.out[kind] ?? 0), 0);
/** Dni gry (tylko infrastruktura) do spełnienia warunku; zwraca wiadomości. */
function run(g, until, max = 500) {
  const out = [];
  for (let i = 0; i < max && !until(); i++) {
    g.date = new Date(Date.parse(`${g.date}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
    if (g.date.endsWith('-01')) out.push(...infraMonth(g, g.date));
    out.push(...infraRequestsDay(g, g.date));
  }
  return out;
}
const ROOF = { element: 'roofForm', variant: 'cushion' };

test('Budowa elementu: wniosek, zarząd, miasto, raty; koszt co do złotówki, poziom i plan sezonu bez zmian', () => {
  const g = newGame(); const I = infraOf(g, 'widzew'); const L = I.stadium;
  const plan = JSON.stringify(fin(g).plan); const b0 = fin(g).balance; const cap = capacityOf(g, 'widzew');
  const r = submitRequest(g, 'widzew', 'stadium', ROOF);
  assert.equal(r.ok, true, r.text); assert.deepEqual(r.req.pipeline, ['board', 'city']); assert.equal(r.req.licence, false);
  assert.equal(fin(g).balance, b0, 'wniosek nic nie kosztuje');
  run(g, () => I.proj.stadium);
  assert.equal(b0 - fin(g).balance, 3072000, '20 % na start');
  assert.deepEqual([I.proj.stadium.kind, I.proj.stadium.element, I.proj.stadium.variant], ['look', 'roofForm', 'cushion']);
  assert.deepEqual(capacityOf(g, 'widzew'), cap, 'miejsc nie ubywa');
  assert.notEqual(stadiumSpec(g, 'widzew').look.roofForm, 'cushion');
  // Zapis i wczytanie w trakcie budowy
  g.infra = JSON.parse(JSON.stringify(g.infra)); const J = infraOf(g, 'widzew');
  const msgs = run(g, () => !J.proj.stadium);
  assert.ok(msgs.some((m) => /Stadion, gotowe: konstrukcja dachu: membrana z poduszek/.test(m.subject)));
  assert.equal(b0 - fin(g).balance, 15360000); assert.equal(paid(g, 'infra'), 15360000);
  assert.equal(J.stadium, L); assert.deepEqual(J.look, { roofForm: 'cushion' });
  assert.equal(JSON.stringify(fin(g).plan), plan);
  assert.equal(stadiumSpec(g, 'widzew').look.roofForm, 'cushion');
});

test('Zakup od razu: cała kwota i zmiana tego samego dnia, bez wniosku i budowy', () => {
  const g = newGame(); const I = infraOf(g, 'widzew'); const b0 = fin(g).balance;
  const r = buyLook(g, 'widzew', 'board', 'center');
  assert.equal(r.ok, true, r.text);
  assert.equal(b0 - fin(g).balance, 3.2 * M); assert.equal(paid(g, 'infra'), 3.2 * M);
  assert.equal(stadiumSpec(g, 'widzew').look.board, 'center');
  assert.deepEqual([I.proj, I.req], [{}, {}]);
  assert.equal(buyLook(g, 'widzew', 'board', 'center').ok, false, 'ten sam wariant');
  assert.equal(buyLook(g, 'widzew', 'roofType', 'ring').ok, false, 'dach tylko przez wniosek');
  assert.equal(buyLook(g, 'widzew', 'board', 'constructor').ok, false);
  assert.equal(b0 - fin(g).balance, 3.2 * M, 'odmowa nic nie kosztuje');
  const poor = newGame('widzew', M);
  assert.equal(buyLook(poor, 'widzew', 'board', 'center').ok, false);
  assert.equal(fin(poor).balance, M); assert.equal(infraOf(poor, 'widzew').look, undefined);
});

test('Element płatny od razu nie idzie przez wniosek ani budowę, a wygląd nie idzie przez bazę i akademię', () => {
  const g = newGame(); const I = infraOf(g, 'widzew'); const b0 = fin(g).balance;
  const bad = [['stadium', { element: 'board', variant: 'center' }], ['stadium', { element: 'seats', variant: 'first' }], ['training', ROOF], ['academy', ROOF], ['stadium', { element: 'nie', variant: 'ma' }]];
  for (const [track, o] of bad) {
    assert.equal(quote(g, 'widzew', track, o).ok, false, `${track} ${o.element}`);
    assert.equal(submitRequest(g, 'widzew', track, o).ok, false, `${track} ${o.element}`);
    assert.equal(startProject(g, 'widzew', track, { ...o, skipReq: true }).ok, false, `${track} ${o.element}`);
  }
  assert.deepEqual([I.proj, I.req, fin(g).balance], [{}, {}, b0]);
});

test('Licencja: wniosek albo budowa elementu nie chroni przed karą, a wniosek o poziom chroni', () => {
  const fined = (setup) => {
    const g = newGame('korona'); const I = infraOf(g, 'korona');
    I.stadium = 3; I.licence = { since: '2026-07-01', tier: clubById('korona').tier }; fin(g).balance = 100 * M;
    assert.ok(licenceNeeds(g, 'korona').some((n) => n.track === 'stadium'));
    setup(g, I); g.date = '2027-07-01'; infraSeason(g, g.date);
    return paid(g, 'fines');
  };
  const roof = { element: 'roofForm', variant: 'plate' };
  const look = { element: 'track', variant: 'yes' };
  const small = (g) => { infraOf(g, 'korona').seats = 6000 - capacityOf(g, 'korona').full; }; // bieżnia mieści się do 12 180 miejsc
  assert.equal(fined(() => {}), INFRA.LICENCE_FINE);
  assert.equal(fined((g) => { small(g); const r = submitRequest(g, 'korona', 'stadium', look); assert.ok(r.ok, r.text); }), INFRA.LICENCE_FINE, 'wniosek look');
  assert.equal(fined((g, I) => { small(g); const r = startProject(g, 'korona', 'stadium', look); assert.ok(r.ok, r.text); assert.equal(I.proj.stadium.kind, 'look'); assert.equal(licenceUnderway(g, 'korona', { track: 'stadium' }), false); }), INFRA.LICENCE_FINE, 'budowa look');
  assert.equal(fined((g) => assert.ok(submitRequest(g, 'korona', 'stadium').ok)), 0, 'wniosek o poziom');
  assert.equal(fined((g) => assert.ok(startProject(g, 'korona', 'stadium').ok)), 0, 'budowa poziomu');
  assert.equal(lookQuote(newGame('korona'), 'korona', roof.element, 'cushion').ok, false);
});

test('Odmowa zmiany dachu: ta sama blokada do 1 lipca dla wyglądu, poziomu i trybun, zakup od razu wolny', () => {
  const g = newGame(); const I = infraOf(g, 'widzew');
  assert.equal(submitRequest(g, 'widzew', 'stadium', ROOF).ok, true);
  fin(g).balance = 0; // zarząd odmawia: saldo nie pokrywa pierwszej wpłaty
  const msgs = run(g, () => !I.req.stadium);
  const letter = msgs.find((m) => /Odmowa zarządu: konstrukcja dachu/.test(m.subject));
  assert.match(letter.body, /można złożyć od 1 lip 2027/);
  fin(g).balance = 100 * M;
  const again = lookQuote(g, 'widzew', 'roofForm', 'cushion');
  assert.deepEqual([again.ok, again.blocked], [false, true]); assert.match(again.why, /Zarząd odrzucił wniosek, kolejny można złożyć od 1 lip 2027/);
  assert.equal(submitRequest(g, 'widzew', 'stadium', { element: 'facade', variant: 'glass' }).ok, false);
  assert.equal(quote(g, 'widzew', 'stadium').blocked, true);
  assert.equal(buyLook(g, 'widzew', 'board', 'center').ok, true);
  g.date = '2027-07-01';
  assert.equal(submitRequest(g, 'widzew', 'stadium', ROOF).ok, true);
});

test('Widok: zmiana wyglądu to zakup elementu, bez „Budowa poziomu” i bez spadku pojemności', () => {
  const g = newGame(); const I = infraOf(g, 'widzew');
  submitRequest(g, 'widzew', 'stadium', ROOF);
  let html = infraView(g);
  assert.match(html, /Stadion: zakup, konstrukcja dachu: membrana z poduszek/);
  run(g, () => I.proj.stadium);
  html = infraView(g);
  assert.match(html, /Zakup: konstrukcja dachu: membrana z poduszek/);
  assert.match(html, /Pojemność w czasie prac bez zmian/);
  assert.doesNotMatch(html, /Budowa poziomu|W czasie budowy pojemność|undefined|NaN/);
  // Podniesienie poziomu i trybuny: opis jak dotąd
  const h = newGame(); startProject(h, 'widzew', 'stadium');
  assert.match(infraView(h), /Budowa poziomu 7[\s\S]*W czasie budowy pojemność/);
});

test('Nazwy: „za bramką A” z wielką literą trybuny', () => {
  const g = newGame();
  assert.equal(projectLabel(lookQuote(g, 'widzew', 'board', 'end1')), 'tablica wyników: za bramką A');
  assert.equal(projectLabel(lookQuote(g, 'widzew', 'board', 'corner')), 'tablica wyników: narożnik przy bramce B');
});

/** Klik w widoku: stan UI jak w src/app.js. */
const click = (g, ui, act, ds = {}) => { const r = handleClubAction(g, act, ds); Object.assign(ui, r.ui); return r; };
const tile = (html, v) => html.match(new RegExp(`<button class="inf-tile"[^>]*data-v="${v}"[^>]*>.*?</button>`))?.[0] ?? '';

test('panel: wybór kafla nic nie kupuje, zakup dopiero po potwierdzeniu', () => {
  const g = newGame('widzew', 60 * M); const ui = {};
  click(g, ui, 'inf-el', { el: 'board', g: '1' });
  assert.match(tile(infraView(g, ui), 'end2'), /data-s="own".*masz to/);
  assert.equal(click(g, ui, 'inf-pick', { el: 'board', v: 'center' }).save, undefined);
  const q = lookQuote(g, 'widzew', 'board', 'center');
  let h = infraView(g, ui);
  assert.match(h, /<dt>Zostanie<\/dt>/); assert.match(h, /data-act="inf-look-ask"/); assert.ok(!h.includes('data-act="inf-look-ok"'));
  click(g, ui, 'inf-look-ask', { el: 'board', v: 'center' });
  h = infraView(g, ui);
  assert.match(h, /Zatwierdź zakup/); assert.equal(fin(g).balance, 60 * M);
  click(g, ui, 'inf-cancel'); assert.ok(!infraView(g, ui).includes('Zatwierdź zakup'));
  assert.equal(click(g, ui, 'inf-look-ok', { el: 'board', v: 'center' }).save, true);
  assert.equal(fin(g).balance, 60 * M - q.cost);
  h = infraView(g, ui);
  assert.match(h, /Kupiono:/); assert.match(tile(h, 'center'), /data-s="own"/);
  assert.equal(click(g, ui, 'inf-look-ok', { el: 'board', v: 'center' }).save, false, 'drugi raz tego samego nie kupi');
});

test('panel: brak pieniędzy, blokada poziomem, wniosek i budowa', () => {
  const g = newGame('widzew', 1 * M); const ui = {}; const I = infraOf(g, 'widzew');
  click(g, ui, 'inf-pick', { el: 'board', v: 'center' });
  let h = infraView(g, ui);
  assert.match(tile(h, 'center'), /data-s="poor"/); assert.match(h, /Brakuje [^<]*Saldo/); assert.match(h, /disabled aria-describedby="infWhy"/);
  assert.equal(click(g, ui, 'inf-look-ok', { el: 'board', v: 'center' }).save, false); assert.match(ui.infMsg.text, /^Nie kupiono\./);
  I.stadium = 4; h = infraView(g, ui);
  assert.match(tile(h, 'center'), /data-s="locked".*od poziomu 6/); assert.match(h, /data-act="inf-goto"/);
  I.stadium = 6; fin(g).balance = 60 * M;
  assert.equal(click(g, ui, 'inf-look-ok', { el: 'roofForm', v: 'cushion' }).save, true);
  click(g, ui, 'inf-pick', { el: 'roofForm', v: 'cushion' });
  h = infraView(g, ui);
  assert.match(tile(h, 'cushion'), /data-s="wait".*czeka na zgodę/); assert.match(h, /data-act="inf-withdraw" data-track="stadium"/);
  run(g, () => I.proj.stadium);
  assert.match(tile(infraView(g, ui), 'cushion'), /data-s="works".*w budowie/);
  run(g, () => !I.proj.stadium);
  assert.equal(stadiumSpec(g, 'widzew').look.roofForm, 'cushion');
});

test('pas trybun: otwarte, zamknięte i nowe miejsca; nieznane dane nie psują widoku', () => {
  const g = newGame('widzew', 60 * M); const I = infraOf(g, 'widzew');
  assert.ok(!infraView(g).includes('inf-stands'));
  I.proj.stadium = { kind: 'seats', to: I.stadium, seats: 4000, cost: 40 * M, owner: 0, club: 40 * M, paid: 10 * M, months: 10, m: 4, start: '2026-07-01' };
  const cap = capacityOf(g, 'widzew'); const h = infraView(g).replace(/\s/g, ' ');
  assert.equal(cap.now, Math.round(cap.full * 0.75));
  assert.match(h, /inf-stands" role="img" aria-label="Otwarte [\d ]+ miejsc, zamknięte/);
  assert.match(h, /40 %/); assert.match(h, /1 maj 2027/); assert.match(h, /data-phase="after"/);
  assert.equal(readStadiumHash(stadiumHash(stadiumSpec(g, 'widzew'))) !== null, true);
  for (const ds of [{}, { el: 'x', v: 'y' }, { el: 'board', v: '__proto__' }, { el: 'constructor', v: 'name' }]) {
    for (const act of ['inf-el', 'inf-pick', 'inf-look-ask', 'inf-look-ok']) assert.ok(!handleClubAction(g, act, ds).save);
  }
  const ui = { infEl: 'roofForm', infVar: 'cushion' };
  assert.ok(!/undefined|NaN|\u2014/.test(infraView(g, ui)));
});

test('panel działa dla każdego klubu, także rezerw', () => {
  for (const id of Object.keys(newGame().finance.clubs)) {
    const g = newGame(); g.clubId = id;
    if (!infraOf(g, id)) continue;
    const h = infraView(g, { infEl: 'lights', infVar: 'none', infGrp: 1 });
    assert.ok(!/undefined|NaN/.test(h), id);
    if (clubById(id)?.parent) assert.match(h, /Rezerwy grają/, id);
  }
});
