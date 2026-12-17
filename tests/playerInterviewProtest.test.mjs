import test from 'node:test';
import assert from 'node:assert/strict';
import { protestChance, demandChance, protestAfterInsult, heatBand, PROTEST } from '../src/career/playerInterview.js';
import { ensureFans } from '../src/career/fans.js';

const always = { chance: () => true };
const never = { chance: () => false };

function gameWith(p = {}) {
  const g = {
    seed: 'protest', clubId: 'lech', date: '2026-09-10', board: { trust: 60, fansMood: 55 }, inbox: [], fixtures: [],
    playerInv: { done: {} },
    world: { clubs: { lech: { squad: ['a'], academy: [] } }, players: { a: { id: 'a', name: 'Adam', pos: 'ŚO', age: 24, morale: 12, persona: 'Ambitny', contract: { signedOn: '2020-01-01' }, ...p } } },
  };
  ensureFans(g);
  return g;
}

test('Pasma ciepła: 0 poniżej 22, 1 od 22, 2 od 54', () => {
  assert.equal(heatBand(0), 0);
  assert.equal(heatBand(21.9), 0);
  assert.equal(heatBand(22), 1);
  assert.equal(heatBand(53), 1);
  assert.equal(heatBand(54), 2);
});

test('Szansa na protest rośnie z wagą i ciepłem (tabela)', () => {
  // Mnożnik ultras 3 wynosi 1, więc wartości są równe tabeli
  assert.equal(protestChance(3, { heat: 10, ultras: 3 }), 0.15);
  assert.equal(protestChance(3, { heat: 30, ultras: 3 }), 0.3);
  assert.equal(protestChance(3, { heat: 60, ultras: 3 }), 0.45);
  assert.equal(protestChance(4, { heat: 60, ultras: 3 }), 0.75);
});

test('Mnożniki: ultras 1 do 2 osłabia, 4 do 5 wzmacnia, wychowanek i krótki staż zmieniają szansę', () => {
  const base = protestChance(3, { heat: 30, ultras: 3 });
  assert.ok(protestChance(3, { heat: 30, ultras: 1 }) < base);
  assert.ok(protestChance(3, { heat: 30, ultras: 5 }) > base);
  assert.ok(protestChance(3, { heat: 30, ultras: 3, academy: true }) < base);
  assert.ok(protestChance(3, { heat: 30, ultras: 3, recent: true }) > base);
});

test('Żądanie odejścia rośnie z ciepłem i ultras', () => {
  assert.equal(demandChance({ heat: 10, ultras: 3 }), 0.25);
  assert.equal(demandChance({ heat: 60, ultras: 3 }), 0.6);
  assert.ok(demandChance({ heat: 60, ultras: 5 }) > demandChance({ heat: 60, ultras: 3 }));
});

test('Protest obniża morale o 3, zapisuje stan na 45 dni i wysyła wiadomość', () => {
  const g = gameWith();
  const msgs = protestAfterInsult(g, 'a', 3, always, '2026-09-10');
  assert.equal(g.world.players.a.morale, 9);
  assert.equal(g.playerInv.protest.pid, 'a');
  assert.equal(g.playerInv.protest.until, '2026-10-25');
  assert.ok(msgs.some((m) => m.subject.startsWith('Protest kibiców')));
});

test('Brak protestu przy nieudanym losowaniu: bez zmian', () => {
  const g = gameWith();
  const msgs = protestAfterInsult(g, 'a', 3, never, '2026-09-10');
  assert.equal(msgs.length, 0);
  assert.equal(g.world.players.a.morale, 12);
  assert.equal(g.playerInv.protest, undefined);
});

test('Żądanie odejścia wymaga szczebla 4 lub wyżej: sprawdzamy, że przy słabym klubie go nie ma', () => {
  // Klub bez wysokiego szczebla kibiców: samo losowanie „tak” nie wystarcza
  const g = gameWith();
  g.clubId = 'maly-klub-testowy';
  g.world.clubs['maly-klub-testowy'] = { squad: ['a'], academy: [] };
  ensureFans(g);
  const msgs = protestAfterInsult(g, 'a', 3, always, '2026-09-10');
  assert.equal(msgs.some((m) => m.subject.startsWith('Kibice domagają się odejścia')), false);
  assert.equal(g.world.players.a.moveWish, undefined);
});
