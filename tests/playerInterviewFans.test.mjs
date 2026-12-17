import test from 'node:test';
import assert from 'node:assert/strict';
import { playerStatementFans } from '../src/career/fans.js';
import { answerPlayerInterview, runPlayerInterviewDay } from '../src/career/playerInterview.js';
import { ensureFans } from '../src/career/fans.js';

function gameWith(extra = {}) {
  const g = {
    seed: 'pfans', clubId: 'lech', date: '2026-09-10',
    board: { trust: 60, fansMood: 55 },
    world: { clubs: { lech: { squad: ['a'] } }, players: { a: { id: 'a', name: 'A', pos: 'ŚO', age: 24, morale: 12, persona: 'Ambitny', relations: {} } } },
    inbox: [], fixtures: [],
    ...extra,
  };
  ensureFans(g);
  g.fans.clubs.lech.heat = 20;
  return g;
}

test('Waga 2 o zarządzie obniża zaufanie zarządu, o trenerze już nie', () => {
  const g = gameWith();
  playerStatementFans(g, { weight: 2, board: true });
  assert.equal(g.board.trust, 59);
  const h = gameWith();
  playerStatementFans(h, { weight: 2, board: false });
  assert.equal(h.board.trust, 60);
  assert.equal(h.board.fansMood, 55);
});

test('Waga 3: zarząd -1, nastrój kibiców -2, ciepło rośnie', () => {
  const g = gameWith();
  const before = g.fans.clubs.lech.heat;
  playerStatementFans(g, { weight: 3 });
  assert.equal(g.board.trust, 59);
  assert.equal(g.board.fansMood, 53);
  assert.ok(g.fans.clubs.lech.heat > before, 'ciepło wzrosło');
});

test('Waga 4 mocniej uderza niż waga 3', () => {
  const a = gameWith();
  const b = gameWith();
  playerStatementFans(a, { weight: 3 });
  playerStatementFans(b, { weight: 4 });
  assert.ok(b.board.trust < a.board.trust);
  assert.ok(b.board.fansMood < a.board.fansMood);
  assert.ok(b.fans.clubs.lech.heat > a.fans.clubs.lech.heat);
});

test('Zignorowana obraza (waga 3) dokłada ciepło i nastrój, bez zarządu', () => {
  const g = gameWith();
  playerStatementFans(g, { weight: 3, ignored: true });
  assert.equal(g.board.trust, 60);
  assert.equal(g.board.fansMood, 54);
  assert.equal(g.fans.clubs.lech.heat, 23);
});

test('Ignorowanie wypowiedzi wagi 2 nie zmienia kibiców', () => {
  const g = gameWith();
  playerStatementFans(g, { weight: 2, ignored: true });
  assert.equal(g.board.fansMood, 55);
  assert.equal(g.fans.clubs.lech.heat, 20);
});

test('Obraza w dniu publikacji zmienia kibiców, a „Nie reaguj” dokłada kolejne skutki', () => {
  const g = gameWith();
  g.playerInv = { done: {}, next: '2026-09-01' };
  g.world.players.a.traits = { temper: 20, ego: 20, professionalism: 2, loyalty: 2 };
  // Szukamy dnia, w którym wylosuje się obraza (waga 3), i sprawdzamy skutki
  let found = null;
  for (let d = 1; d <= 60 && !found; d++) {
    const date = `2026-09-${String(d).padStart(2, '0')}`;
    const copy = JSON.parse(JSON.stringify(g));
    copy.playerInv = { done: {}, next: date };
    const r = runPlayerInterviewDay(copy, date);
    if (r.messages[0]?.refs?.weight === 3) found = { date, msg: r.messages[0] };
  }
  assert.ok(found, 'w 60 dniach trafia się obraza wagi 3 dla temperamentu 20');
  const before = g.board.fansMood;
  g.playerInv = { done: {}, next: found.date };
  const r = runPlayerInterviewDay(g, found.date);
  g.inbox = [...r.messages, ...g.inbox]; // wiadomość dodaje wywołujący, jak w grze
  assert.ok(g.board.fansMood < before, 'obraza obniża nastrój kibiców w dniu publikacji');
  const mood = g.board.fansMood;
  const msg = g.inbox.find((m) => m.refs?.kind === 'playerInterview');
  answerPlayerInterview(g, msg, 'ignore', found.date);
  assert.ok(g.board.fansMood < mood, 'zignorowanie obrazy dokłada spadek');
});
