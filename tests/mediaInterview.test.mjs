import test from 'node:test';
import assert from 'node:assert/strict';
import { interviewMessage, answerInterview, importantFixture, INTERVIEW_TYPES, INTERVIEW_STYLES } from '../src/career/mediaInterview.js';
import { Rng } from '../src/core/rng.js';

function game(extra = {}) {
  return {
    seed: 'wywiad-test', clubId: 'lech', date: '2026-09-10', inbox: [],
    board: { trust: 60, fansMood: 55 },
    world: { clubs: { lech: { squad: ['p1', 'p2'] } }, players: { p1: { persona: 'Wrażliwy', morale: 12 }, p2: { persona: 'Lider', morale: 12 } } },
    fixtures: [],
    ...extra,
  };
}

test('Zaproszenie na wywiad: pięć typów pytań, pięć odpowiedzi i „ignoruj”, opcjonalne', () => {
  const m = interviewMessage(game(), '2026-09-10', 'wywiad:test', new Rng('a'), 'praise');
  assert.equal(m.category, 'media');
  assert.equal(m.refs.kind, 'mediaInterview');
  assert.equal(m.optional, true);
  assert.equal(m.resolved, false);
  const ids = m.actions.map((a) => a.id);
  assert.deepEqual(ids, [...Object.keys(INTERVIEW_STYLES), 'ignore']);
  assert.equal(Object.keys(INTERVIEW_TYPES).length, 5);
  for (const t of Object.values(INTERVIEW_TYPES)) assert.ok(t.q.length >= 4);
  assert.ok(!/[—–]/.test(m.body), 'bez pauz');
});

test('Odpowiedź zmienia zarząd, kibiców, relację z mediami i morale kadry, z limitami', () => {
  const g = game();
  const m = interviewMessage(g, g.date, 'k1', new Rng('b'), 'criticism');
  const reply = answerInterview(g, m, 'firm', g.date);
  assert.equal(g.board.fansMood, 57); // firm: kibice +2
  assert.equal(g.board.trust, 59); // firm: zarząd -1
  assert.equal(g.press.relation, 50); // firm: media 0
  assert.ok(g.world.players.p1.morale !== 12 || g.world.players.p2.morale !== 12, 'morale kadry się zmienia');
  assert.equal(reply.length, 1);
  assert.equal(reply[0].category, 'media');
});

test('Ostra odpowiedź obniża relację z mediami; ograniczenia nie przekraczają [SZAC]', () => {
  const g = game({ board: { trust: 1, fansMood: 99 } });
  const m = interviewMessage(g, g.date, 'k2', new Rng('c'), 'malicious');
  answerInterview(g, m, 'sharp', g.date);
  assert.equal(g.board.trust, 0); // zarząd -2 nie schodzi poniżej 0
  assert.equal(g.board.fansMood, 100); // kibice +2 nie przekraczają 100
  assert.ok(g.press.relation < 50, 'ostre słowa obniżają relację');
});

test('Brak odpowiedzi („ignoruj”) nie daje odpowiedzi w Poczcie i lekko obniża relację', () => {
  const g = game();
  const m = interviewMessage(g, g.date, 'k3', new Rng('d'), 'condemn');
  const reply = answerInterview(g, m, 'ignore', g.date);
  assert.deepEqual(reply, []);
  assert.equal(g.press.relation, 49.5);
});

test('Ważny mecz: europejski albo ostatnie 3 kolejki ligi w ciągu 3 dni', () => {
  const base = game({ date: '2026-09-10' });
  base.fixtures = [{ id: 'uefa-1', comp: 'uefa', home: 'lech', away: 'x', date: '2026-09-12', played: false }];
  assert.equal(importantFixture(base, '2026-09-10')?.id, 'uefa-1');
  const late = game({ date: '2027-05-01' });
  late.fixtures = [{ id: 'ek-33', comp: 'ekstraklasa', round: 33, home: 'lech', away: 'y', date: '2027-05-03', played: false }];
  assert.equal(importantFixture(late, '2027-05-01')?.id, 'ek-33');
  const plain = game({ date: '2026-09-10' });
  plain.fixtures = [{ id: 'ek-3', comp: 'ekstraklasa', round: 3, home: 'lech', away: 'z', date: '2026-09-12', played: false }];
  assert.equal(importantFixture(plain, '2026-09-10'), undefined);
});
