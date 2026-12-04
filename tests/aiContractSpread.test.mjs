// Paczka 1 (Dec 4, 2026), punkt 6: (a) przyjęta oferta klubu AI za zawodnika gracza: zawodnik rozpatruje warunki
// kilka dni, chyba że to ostatni dzień okna; (b) propozycje prekontraktów klubów AI rozłożone na dni miesiąca
// (każdy klub ma swój dzień), a zawodnik rozpatruje ofertę najwcześniej po PRE.think dniach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay, addDays } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { applySeasonState } from '../src/season/rollover.js';
import { answerIncoming } from '../src/career/transfers.js';
import { aiPreProposals, preDecisions, preDayOf, ensurePre, PRE } from '../src/career/preContracts.js';
import { DOMESTIC } from '../src/config/calendar2026.js';
import '../src/season/dailySystems.js';

function newGame(seed = 41) {
  applySeasonState({});
  const g = { seed, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(seed);
  g.season = createSeason(seed, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 });
  ensureCareer(g);
  processDay(g);
  return g;
}

/** Oferta klubu AI za zawodnika gracza, przyjęta przez gracza w dniu date. Zwraca { r, prop } dla pierwszego udanego. */
function acceptOn(g, date) {
  g.date = date;
  const buyers = ['legia', 'lech', 'rakow', 'pogon', 'jagiellonia'];
  for (const p of squadOf(g.world, 'widzew').filter((x) => !x.loan).sort((a, b) => a.ovr - b.ovr)) {
    for (const from of buyers) {
      const o = { id: `of-test-${p.id}-${from}-${date}`, kind: 'incoming', playerId: p.id, from, fee: Math.max(500000, (p.value ?? 0) * 2), status: 'open', date, expires: addDays(date, 6), dirOk: true };
      g.market.offers.unshift(o);
      const r = answerIncoming(g, o.id, 'accept');
      if (r.deal && o.prop) return { r, prop: g.market.pending.find((x) => x.id === o.prop), p };
    }
  }
  return null;
}

test('Przyjęta oferta za zawodnika gracza: namysł kilka dni, w ostatnim dniu okna odpowiedź od razu', () => {
  const w = DOMESTIC.transferWindows[0];
  const mid = acceptOn(newGame(), '2026-07-20');
  assert.ok(mid, 'jakaś oferta doszła do propozycji');
  assert.match(mid.r.text, /rozważa warunki/);
  assert.ok(mid.prop.decide > '2026-07-20' && mid.prop.decide <= addDays('2026-07-20', 5), `namysł 3-5 dni (${mid.prop.decide})`);
  const last = acceptOn(newGame(), w.to);
  assert.ok(last, 'oferta w ostatnim dniu okna');
  assert.match(last.r.text, /ostatni dzień okna/);
  assert.ok(!last.prop || last.prop.decide <= w.to);
});

test('Prekontrakty AI: propozycje rozłożone na dni miesiąca, nie w jeden dzień; zawodnik czeka z decyzją PRE.think dni', () => {
  const g = newGame(5);
  const byDay = new Map();
  for (let d = 1; d <= 31; d++) {
    g.date = `2027-01-${String(d).padStart(2, '0')}`;
    const before = ensurePre(g).offers.length;
    aiPreProposals(g, g.date);
    const made = ensurePre(g).offers.slice(before);
    byDay.set(d, made.length);
    for (const o of made) if (o.to) assert.equal(preDayOf(g, o.to, g.date), d, 'klub składa propozycję w swoim dniu');
  }
  const total = [...byDay.values()].reduce((a, b) => a + b, 0);
  const days = [...byDay.values()].filter((n) => n > 0).length;
  assert.ok(total >= 40, `propozycje w styczniu: ${total}`);
  assert.ok(days >= 15, `propozycje w ${days} dniach`);
  assert.ok(byDay.get(1) < total * 0.25, `1 stycznia tylko część propozycji (${byDay.get(1)} z ${total})`);
  for (let d = 29; d <= 31; d++) assert.equal(byDay.get(d), 0);
  // Świeże oferty nie są rozpatrywane: decyzja w poniedziałek tylko z ofert sprzed PRE.think dni
  const P = ensurePre(g);
  const monday = '2027-02-01';
  const fresh = P.offers.filter((o) => o.status === 'open').slice(0, 5);
  for (const o of fresh) o.date = addDays(monday, -(PRE.think - 1));
  const snap = fresh.map((o) => o.status);
  g.date = monday;
  preDecisions(g, monday);
  assert.deepEqual(fresh.map((o) => o.status), snap, 'świeże oferty czekają');
});
