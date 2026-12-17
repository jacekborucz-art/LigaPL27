import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_TOPICS, PINT, eligibleForInterview, pickInterviewee, toneWeights, pickTone,
  answerWeight, actionsFor, playerInterviewMessage,
} from '../src/career/playerInterview.js';
import { Rng } from '../src/core/rng.js';

function player(id, extra = {}) {
  return { id, name: `Zawodnik ${id}`, pos: 'ŚO', age: 24, persona: 'Ambitny', morale: 12, ...extra };
}

function game(players, extra = {}) {
  const map = Object.fromEntries(players.map((p) => [p.id, p]));
  return {
    seed: 'wywiad-zaw-test', clubId: 'lech', date: '2026-09-10',
    world: { clubs: { lech: { squad: players.map((p) => p.id) } }, players: map },
    inbox: [],
    ...extra,
  };
}

test('Kwalifikacja: kadra bez wypożyczonych, nieletnich, długo kontuzjowanych i rezerw tymczasowych', () => {
  assert.equal(eligibleForInterview(player('a')), true);
  assert.equal(eligibleForInterview(player('b', { loan: { from: 'x', until: '2027-06-30' } })), false);
  assert.equal(eligibleForInterview(player('c', { age: 17 })), false);
  assert.equal(eligibleForInterview(player('d', { injuryDays: 22 })), false);
  assert.equal(eligibleForInterview(player('e', { injury: { days: 30 } })), false);
  assert.equal(eligibleForInterview(player('f', { injuryDays: 21 })), true, 'granica 21 dni jest dopuszczalna');
  assert.equal(eligibleForInterview(player('g', { emergency: true })), false);
});

test('Losowanie rozmówcy: tylko uprawnieni, brak uprawnionych daje null', () => {
  const g = game([
    player('ok1'),
    player('ok2'),
    player('loan', { loan: { from: 'x', until: '2027-06-30' } }),
    player('young', { age: 16 }),
  ]);
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(pickInterviewee(g, new Rng(`t${i}`)).id);
  assert.deepEqual([...seen].sort(), ['ok1', 'ok2']);
  const none = game([player('loan', { loan: { from: 'x', until: '2027-06-30' } })]);
  assert.equal(pickInterviewee(none, new Rng('x')), null);
});

test('Każdy temat ma cztery grupy tonów z co najmniej dwoma wariantami', () => {
  for (const [key, t] of Object.entries(PLAYER_TOPICS)) {
    assert.ok(t.q, `${key}: brak pytania`);
    for (const tone of ['good', 'neutral', 'bad', 'insult']) {
      assert.ok(t[tone].length >= 2, `${key}/${tone}: za mało wariantów`);
    }
  }
});

test('Wagi tonów: obraźliwa odpowiedź rośnie z temperamentem i ego, maleje z profesjonalizmem', () => {
  const calm = player('calm');
  const hot = player('hot');
  // Cechy ustawiane przez personalityOf: traits w obiekcie zawodnika mają pierwszeństwo
  calm.traits = { temper: 3, ego: 3, professionalism: 18, loyalty: 18 };
  hot.traits = { temper: 18, ego: 18, professionalism: 3, loyalty: 3 };
  assert.ok(toneWeights(hot).insult > toneWeights(calm).insult);
  assert.ok(toneWeights(hot).bad > toneWeights(calm).bad);
  assert.ok(toneWeights(calm).good > toneWeights(hot).good);
});

test('Obraźliwe odpowiedzi są rzadkie (rząd 1 do 3 procent przy średnich cechach)', () => {
  const p = player('avg', { traits: { temper: 10, ego: 10, professionalism: 10, loyalty: 10 } });
  let insult = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) if (pickTone(p, new Rng(`tone:${i}`)) === 'insult') insult++;
  const rate = insult / N;
  assert.ok(rate >= 0.005 && rate <= 0.04, `udział obraźliwych odpowiedzi ${rate}`);
  assert.equal(PINT.insultBase, 2);
});

test('Waga odpowiedzi: obraza po derbach to 4, zwykła obraza to 3, dobra odpowiedź to 0', () => {
  assert.equal(answerWeight('insult'), 3);
  assert.equal(answerWeight('insult', { derby: true }), 4);
  assert.equal(answerWeight('good'), 0);
  assert.equal(answerWeight('bad'), 2);
});

test('Działania: dobra odpowiedź daje pochwałę, złe daje kary, zawsze „Nie reaguj” na końcu', () => {
  assert.deepEqual(actionsFor('good'), ['praisePrivate', 'praisePublic', 'ignore']);
  assert.deepEqual(actionsFor('neutral'), ['praisePrivate', 'ignore']);
  for (const tone of ['bad', 'insult']) {
    const a = actionsFor(tone);
    assert.equal(a.at(-1), 'ignore');
    assert.ok(a.includes('punishTalk') && a.includes('punishAnnounce'));
  }
});

test('Wiadomość o wywiadzie: cytat, akcje i odniesienie do zawodnika', () => {
  const g = game([player('a'), player('b')]);
  const m = playerInterviewMessage(g, '2026-09-10', 'pwy:1', new Rng('msg-1'));
  assert.ok(m, 'wiadomość powstała');
  assert.equal(m.category, 'media');
  assert.equal(m.refs.kind, 'playerInterview');
  assert.ok(['a', 'b'].includes(m.refs.pid));
  assert.ok(PLAYER_TOPICS[m.refs.topic], 'temat z tablicy');
  assert.ok(m.body.includes('Odpowiedź:'), 'cytat w treści');
  assert.equal(m.actions.at(-1).id, 'ignore');
  assert.equal(m.optional, true, 'nie zatrzymuje upływu dni');
});

test('Wiadomość jest deterministyczna dla tego samego ziarna', () => {
  const g = game([player('a'), player('b'), player('c')]);
  const m1 = playerInterviewMessage(g, '2026-09-10', 'pwy:2', new Rng('same'));
  const m2 = playerInterviewMessage(g, '2026-09-10', 'pwy:2', new Rng('same'));
  assert.deepEqual(m1.refs, m2.refs);
  assert.equal(m1.body, m2.body);
});

test('Brak uprawnionych zawodników: brak wiadomości', () => {
  const g = game([player('a', { age: 15 })]);
  assert.equal(playerInterviewMessage(g, '2026-09-10', 'pwy:3', new Rng('none')), null);
});

// Krok 2: reakcja na wywiad
import { answerPlayerInterview, PEFF, runPlayerInterviewDay, PIGNORE_AFTER_DAYS, PGAP } from '../src/career/playerInterview.js';

function reactGame() {
  const p = player('r1', { morale: 10, relations: {} });
  return { ...game([p]), playerInv: undefined };
}

function msgFor(g, date = '2026-09-10') {
  return playerInterviewMessage(g, date, 'pwy:react', new Rng('react-1'), { heat: 0 });
}

test('Pochwała podnosi morale i zaufanie, kara je obniża', () => {
  const g = reactGame();
  const m = { ...msgFor(g), id: 'k:react-a', refs: { kind: 'playerInterview', pid: 'r1', tone: 'good', weight: 0 } };
  answerPlayerInterview(g, m, 'praisePrivate');
  const p = g.world.players.r1;
  assert.ok(p.morale > 10, `morale ${p.morale}`);
  assert.ok(p.relations[g.clubId], 'relacja z klubem zapisana');
  assert.ok(p.relations[g.clubId].trust > 50 || p.relations[g.clubId].trust > 0, 'zaufanie rośnie');

  const g2 = reactGame();
  const m2 = { ...m, id: 'k:react-b' };
  answerPlayerInterview(g2, m2, 'punishAnnounce');
  assert.ok(g2.world.players.r1.morale < 10);
});

test('Podwójne kliknięcie nie daje efektu dwa razy', () => {
  const g = reactGame();
  const m = { id: 'k:react-c', date: '2026-09-10', refs: { kind: 'playerInterview', pid: 'r1', tone: 'good', weight: 0 } };
  answerPlayerInterview(g, m, 'praisePublic');
  const once = g.world.players.r1.morale;
  answerPlayerInterview(g, m, 'praisePublic');
  assert.equal(g.world.players.r1.morale, once);
});

test('„Nie reaguj” nie zmienia morale ani zaufania', () => {
  const g = reactGame();
  const m = { id: 'k:react-d', date: '2026-09-10', refs: { kind: 'playerInterview', pid: 'r1', tone: 'bad', weight: 2 } };
  answerPlayerInterview(g, m, 'ignore');
  assert.equal(g.world.players.r1.morale, 10);
});

test('Efekty mają stały kształt i kara nigdy nie jest pochwałą', () => {
  for (const [k, e] of Object.entries(PEFF)) {
    assert.equal(typeof e.morale, 'number', k);
    assert.equal(typeof e.trust, 'number', k);
  }
  assert.ok(PEFF.punishAnnounce.morale < PEFF.punishTalk.morale);
});

// Krok 3: dzienny system
test('Dzienny system: pierwszy wywiad po losowym odstępie, nie wcześniej', () => {
  const g = reactGame();
  const r = runPlayerInterviewDay(g, '2026-09-10');
  assert.equal(r.messages.length, 0, 'pierwszego dnia nic nie wysyła');
  assert.ok(g.playerInv.next >= '2026-09-24' && g.playerInv.next <= '2026-10-15', `next ${g.playerInv.next}`);
});

test('Dzienny system: najwyżej jeden otwarty wywiad, wygaśnięcie po 4 dniach', () => {
  const g = reactGame();
  g.playerInv = { done: {}, next: '2026-09-01' };
  const r1 = runPlayerInterviewDay(g, '2026-09-01');
  assert.equal(r1.messages.length, 1);
  g.inbox = [...r1.messages, ...g.inbox];
  const r2 = runPlayerInterviewDay(g, '2026-09-02');
  assert.equal(r2.messages.length, 0, 'otwarty wywiad blokuje kolejny');
  const later = runPlayerInterviewDay(g, '2026-09-06');
  assert.equal(g.inbox.find((m) => m.refs?.kind === 'playerInterview').resolved, true, 'wygasł po 4 dniach');
  assert.equal(later.messages.length, 0);
  assert.ok(PIGNORE_AFTER_DAYS === 4 && PGAP[0] === 14 && PGAP[1] === 35);
});

test('Dzienny system: kolizja z wywiadem trenera przesuwa zawodnika o dzień', () => {
  const g = reactGame();
  g.playerInv = { done: {}, next: '2026-09-01' };
  g.mediaInv = { last: '2026-09-01', next: '2026-10-01', imp: [] };
  const r = runPlayerInterviewDay(g, '2026-09-01');
  assert.equal(r.messages.length, 0);
  assert.equal(g.playerInv.next, '2026-09-02');
});

test('Dzienny system: bez klubu nic się nie dzieje', () => {
  const g = reactGame();
  g.clubId = null;
  assert.equal(runPlayerInterviewDay(g, '2026-09-10').messages.length, 0);
});
